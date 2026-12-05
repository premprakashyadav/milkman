import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IonButton, IonContent, IonIcon, IonModal, ViewWillEnter } from '@ionic/angular';
import { BillService } from '../core/bill.service';
import { Bill, Customer, Delivery, Item, Profile, all, db, q } from '../core/db';
import { addMonths, dayName, inr, monthName, monthStart, today } from '../core/format';
import { BillCardComponent, HeaderComponent } from '../core/shared';
import { Ui } from '../core/ui.service';
import { CustomerFormComponent } from './customer-form.component';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [HeaderComponent, BillCardComponent, CustomerFormComponent, IonContent, IonButton, IonIcon, IonModal],
  template: `<app-header title="Customer details" back="/tabs/customers"></app-header>
  <ion-content><div class="wrap">
    @if (customer(); as c) {
      <div class="hero"><b>{{ c.name }}</b>{{ c.mobile }}<br />{{ c.address }}<br />Pending: {{ money(due()) }}</div>
      <div class="row" style="flex-wrap:wrap">
        <ion-button size="small" [href]="'tel:+91' + c.mobile"><ion-icon slot="start" name="call"></ion-icon>Call</ion-button>
        <ion-button size="small" color="success" [href]="'https://wa.me/91' + c.mobile" target="_blank">
          <ion-icon slot="start" name="logo-whatsapp"></ion-icon>Chat</ion-button>
        <ion-button size="small" fill="outline" (click)="editing.set(true)"><ion-icon slot="start" name="create"></ion-icon>Edit</ion-button>
        <ion-button size="small" fill="clear" color="danger" (click)="remove()"><ion-icon slot="start" name="trash"></ion-icon>Delete</ion-button>
      </div>
      <p><strong>Usual order:</strong>
        @for (u of usual(); track u.item_id) { <span class="chip">{{ name(u.item_id) }} {{ +u.qty }}</span> } @empty { not set }</p>

      <div class="stat row">
        <ion-button fill="clear" aria-label="Previous month" (click)="go(-1)"><ion-icon slot="icon-only" name="chevron-back"></ion-icon></ion-button>
        <strong class="grow ion-text-center">{{ title() }}</strong>
        <ion-button fill="clear" aria-label="Next month" (click)="go(1)"><ion-icon slot="icon-only" name="chevron-forward"></ion-icon></ion-button>
      </div>
      <div class="stat" style="margin-top:8px">
        @if (days().length) {
          <table class="t">
            @for (d of days(); track d.day) { <tr><td>{{ d.label }}</td><td>{{ d.text }}</td><td>{{ money(d.amount) }}</td></tr> }
            <tr><th>Total</th><th></th><th>{{ money(monthTotal()) }}</th></tr>
          </table>
        } @else { <div class="empty">No delivery this month.</div> }
      </div>
      <ion-button expand="block" [disabled]="!unbilled()" (click)="generate()">
        {{ unbilled() ? 'Generate bill for ' + title() : 'Nothing new to bill' }}</ion-button>

      <h3>Bills</h3>
      @for (b of bills(); track b.id) {
        <app-bill-card [bill]="b" [profile]="profile()" [showName]="false" (changed)="load()"></app-bill-card>
      } @empty { <p class="muted">No bills yet.</p> }
    }
  </div></ion-content>
  <ion-modal [isOpen]="editing()" (didDismiss)="editing.set(false)">
    <ng-template><app-customer-form [customer]="customer()" (closed)="editing.set(false); load()"></app-customer-form></ng-template>
  </ion-modal>`,
})
export class CustomerPage implements ViewWillEnter {
  private ui = inject(Ui);
  private router = inject(Router);
  private billing = inject(BillService);
  private id = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
  money = inr;
  customer = signal<Customer | null>(null);
  profile = signal<Profile | null>(null);
  items = signal<Item[]>([]);
  usual = signal<any[]>([]);
  rows = signal<Delivery[]>([]);
  bills = signal<Bill[]>([]);
  month = signal(monthStart(today()));
  editing = signal(false);

  title = computed(() => monthName(this.month()));
  due = computed(() => this.bills().filter((b) => b.status === 'unpaid').reduce((s, b) => s + Number(b.total), 0));
  monthTotal = computed(() => this.rows().reduce((s, r) => s + Number(r.amount), 0));
  unbilled = computed(() => this.rows().some((r) => !r.bill_id));
  days = computed(() => {
    const m = new Map<string, Delivery[]>();
    for (const r of this.rows()) m.set(r.day, [...(m.get(r.day) ?? []), r]);
    return [...m].map(([day, list]) => ({
      day, label: dayName(day),
      text: list.map((r) => `${this.name(r.item_id)} ${Number(r.qty)}`).join(', '),
      amount: list.reduce((s, r) => s + Number(r.amount), 0),
    }));
  });

  ionViewWillEnter() { this.load(); }
  name(id: string) { return this.items().find((i) => i.id === id)?.name ?? 'Item'; }
  go(n: number) { this.month.set(addMonths(this.month(), n)); this.rows.set([]); this.load(); }

  load() {
    return this.ui.run(async () => {
      const month = this.month();
      const [c, p, i, u, r, b] = await Promise.all([
        q<Customer>(db.from('customers').select('*').eq('id', this.id).single()),
        this.billing.profile(),
        q<Item[]>(db.from('items').select('*')),
        q<any[]>(db.from('customer_items').select('*').eq('customer_id', this.id)),
        all<Delivery>(() => db.from('deliveries').select('*').eq('customer_id', this.id)
          .gte('day', month).lt('day', addMonths(month, 1)).order('day').order('id')),
        q<Bill[]>(db.from('bills').select('*, customers(name,mobile)').eq('customer_id', this.id)
          .order('period', { ascending: false }).order('created_at', { ascending: false })),
      ]);
      if (month !== this.month()) return;
      this.customer.set(c); this.profile.set(p); this.items.set(i); this.usual.set(u); this.rows.set(r); this.bills.set(b);
    });
  }

  async generate() {
    if (await this.ui.run(() => q(db.rpc('generate_bills', { p_period: this.month(), p_customer: this.id })), 'Bill ready')) this.load();
  }

  async remove() {
    if (!(await this.ui.confirm('Delete customer?', 'Only possible when there is no delivery history. Otherwise use Edit and switch off "Active".', 'Delete'))) return;
    const ok = await this.ui.run(async () => {
      const { error } = await db.from('customers').delete().eq('id', this.id);
      if (error) throw new Error(error.code === '23503' ? 'This customer has history. Make them inactive instead.' : error.message);
    }, 'Deleted');
    if (ok) this.router.navigateByUrl('/tabs/customers');
  }
}
