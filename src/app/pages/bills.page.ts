import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  IonButton, IonContent, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonLabel, IonSearchbar,
  IonSegment, IonSegmentButton, ViewWillEnter,
} from '@ionic/angular';
import { BillService } from '../core/bill.service';
import { Bill, Profile, all, db, q } from '../core/db';
import { addMonths, inr, monthName, monthStart, today } from '../core/format';
import { BillCardComponent, HeaderComponent } from '../core/shared';
import { Ui } from '../core/ui.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [HeaderComponent, BillCardComponent, IonContent, IonButton, IonIcon, IonSearchbar, IonSegment,
    IonSegmentButton, IonLabel, IonInfiniteScroll, IonInfiniteScrollContent],
  template: `<app-header title="Monthly bills"></app-header>
  <ion-content><div class="wrap">
    <div class="stat row">
      <ion-button fill="clear" aria-label="Previous month" (click)="go(-1)"><ion-icon slot="icon-only" name="chevron-back"></ion-icon></ion-button>
      <strong class="grow ion-text-center">{{ title() }}</strong>
      <ion-button fill="clear" aria-label="Next month" (click)="go(1)"><ion-icon slot="icon-only" name="chevron-forward"></ion-icon></ion-button>
    </div>
    <div class="grid2" style="margin-top:10px">
      <div class="stat"><small>Collected</small><b>{{ money(sum('paid')) }}</b></div>
      <div class="stat"><small>Pending</small><b>{{ money(sum('unpaid')) }}</b></div>
    </div>
    <ion-button expand="block" class="ion-margin-top" (click)="generate()" [disabled]="busy()">
      <ion-icon slot="start" name="receipt"></ion-icon>Generate all bills</ion-button>
    <ion-searchbar placeholder="Search name or mobile" (ionInput)="search.set($event.detail.value || ''); limit.set(30)"></ion-searchbar>
    <ion-segment [value]="filter()" (ionChange)="filter.set($any($event.detail.value)); limit.set(30)">
      <ion-segment-button value="all"><ion-label>All</ion-label></ion-segment-button>
      <ion-segment-button value="unpaid"><ion-label>Unpaid</ion-label></ion-segment-button>
      <ion-segment-button value="paid"><ion-label>Paid</ion-label></ion-segment-button>
    </ion-segment>
    @for (b of shown().slice(0, limit()); track b.id) {
      <app-bill-card [bill]="b" [profile]="profile()" (changed)="load()"></app-bill-card>
    } @empty { <div class="empty">No bills. Tap "Generate all bills" after entering deliveries.</div> }
    <ion-infinite-scroll (ionInfinite)="more($event)" [disabled]="limit() >= shown().length">
      <ion-infinite-scroll-content></ion-infinite-scroll-content></ion-infinite-scroll>
  </div></ion-content>`,
})
export class BillsPage implements ViewWillEnter {
  private ui = inject(Ui);
  private billing = inject(BillService);
  money = inr;
  month = signal(monthStart(today()));
  title = computed(() => monthName(this.month()));
  bills = signal<Bill[]>([]);
  profile = signal<Profile | null>(null);
  filter = signal<'all' | 'paid' | 'unpaid'>('all');
  search = signal('');
  limit = signal(30);
  busy = signal(false);
  shown = computed(() => {
    const t = this.search().toLowerCase().trim();
    return this.bills()
      .filter((b) => (this.filter() === 'all' || b.status === this.filter()) &&
        `${b.customers?.name} ${b.customers?.mobile}`.toLowerCase().includes(t))
      .sort((a, b) => (a.customers?.name ?? '').localeCompare(b.customers?.name ?? ''));
  });

  sum(status: string) { return this.bills().filter((b) => b.status === status).reduce((s, b) => s + Number(b.total), 0); }
  ionViewWillEnter() { this.load(); }
  go(n: number) { this.month.set(addMonths(this.month(), n)); this.bills.set([]); this.limit.set(30); this.load(); }
  more(ev: any) { this.limit.update((n) => n + 30); ev.target.complete(); }

  load() {
    return this.ui.run(async () => {
      const month = this.month();
      const [rows, profile] = await Promise.all([
        all<Bill>(() => db.from('bills').select('*, customers(name,mobile)').eq('period', month).order('id')),
        this.billing.profile(),
      ]);
      this.profile.set(profile);
      if (month === this.month()) this.bills.set(rows);
    });
  }

  async generate() {
    if (!(await this.ui.confirm('Generate bills?', `Bill all unbilled deliveries of ${this.title()}.`, 'Generate'))) return;
    this.busy.set(true);
    await this.ui.run(async () => {
      const n = await q<number>(db.rpc('generate_bills', { p_period: this.month() }));
      await this.load();
      this.ui.toast(n ? `${n} bills prepared` : 'Nothing new to bill');
    });
    this.busy.set(false);
  }
}
