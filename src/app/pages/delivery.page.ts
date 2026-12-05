import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonLabel,
  IonModal, IonProgressBar, IonSearchbar, IonSegment, IonSegmentButton, IonTitle, IonToolbar, ViewWillEnter,
} from '@ionic/angular';
import { Customer, Delivery, Item, all, db, q } from '../core/db';
import { addDays, dayName, inr, today } from '../core/format';
import { HeaderComponent, StepperComponent } from '../core/shared';
import { Ui } from '../core/ui.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, HeaderComponent, StepperComponent, IonContent, IonButton, IonButtons, IonIcon, IonSearchbar,
    IonSegment, IonSegmentButton, IonLabel, IonProgressBar, IonModal, IonHeader, IonToolbar, IonTitle,
    IonInfiniteScroll, IonInfiniteScrollContent],
  template: `<app-header title="Daily delivery"></app-header>
  <ion-content><div class="wrap">
    <div class="stat row">
      <ion-button fill="clear" aria-label="Previous day" (click)="go(-1)"><ion-icon slot="icon-only" name="chevron-back"></ion-icon></ion-button>
      <div class="grow ion-text-center"><strong>{{ label() }}</strong><br />
        <input type="date" [max]="max" [ngModel]="day()" (ngModelChange)="pick($event)" aria-label="Delivery date" /></div>
      <ion-button fill="clear" aria-label="Next day" [disabled]="day() >= max" (click)="go(1)"><ion-icon slot="icon-only" name="chevron-forward"></ion-icon></ion-button>
    </div>
    <ion-progress-bar [value]="customers().length ? done() / customers().length : 0"></ion-progress-bar>
    <p class="muted">{{ done() }} of {{ customers().length }} done · {{ money(total()) }}</p>
    <ion-button expand="block" (click)="fill()" [disabled]="busy()">
      <ion-icon slot="start" name="flash"></ion-icon>Give usual order to all remaining</ion-button>
    <ion-searchbar placeholder="Search name, mobile, address" (ionInput)="search.set($event.detail.value || ''); limit.set(50)"></ion-searchbar>
    <ion-segment [value]="filter()" (ionChange)="filter.set($any($event.detail.value)); limit.set(50)">
      <ion-segment-button value="all"><ion-label>All</ion-label></ion-segment-button>
      <ion-segment-button value="pending"><ion-label>Pending</ion-label></ion-segment-button>
      <ion-segment-button value="done"><ion-label>Done</ion-label></ion-segment-button>
    </ion-segment>
    @for (c of shown().slice(0, limit()); track c.id) {
      <button class="stat row card" (click)="edit(c)">
        <ion-icon [name]="isDone(c.id) ? 'checkmark-circle' : 'ellipse-outline'"
          [color]="isDone(c.id) ? 'success' : 'medium'" size="large"></ion-icon>
        <span class="grow"><strong>{{ c.name }}</strong><br /><small class="muted">{{ c.address }}</small><br />
          @for (d of entries().get(c.id) || []; track d.item_id) { <span class="chip">{{ itemName(d.item_id) }} {{ +d.qty }}</span> }
          @if (skips().has(c.id)) { <span class="chip warn">No delivery</span> }
        </span>
      </button>
    } @empty { <div class="empty">No customers here.</div> }
    <ion-infinite-scroll (ionInfinite)="more($event)" [disabled]="limit() >= shown().length">
      <ion-infinite-scroll-content></ion-infinite-scroll-content></ion-infinite-scroll>
  </div></ion-content>

  <ion-modal [isOpen]="!!current()" (didDismiss)="current.set(null)">
    <ng-template>
      <ion-header><ion-toolbar><ion-title>{{ current()?.name }}</ion-title>
        <ion-buttons slot="end"><ion-button (click)="current.set(null)">Close</ion-button></ion-buttons></ion-toolbar></ion-header>
      <ion-content><div class="wrap">
        <p class="muted">{{ label() }}</p>
        @for (i of items(); track i.id) {
          <div class="stat row" style="margin-bottom:8px">
            <span class="grow"><strong>{{ i.name }}</strong><br /><small class="muted">{{ money(i.price) }}/{{ i.unit }}</small></span>
            <app-stepper [value]="draft()[i.id] || 0" [step]="i.step" [unit]="i.unit" [label]="i.name"
              (valueChange)="setQty(i.id, $event)"></app-stepper>
          </div>
        }
        <ion-button fill="outline" expand="block" (click)="useUsual()">Fill usual order</ion-button>
        <ion-button fill="clear" expand="block" (click)="draft.set({})">Clear (no delivery)</ion-button>
        <ion-button expand="block" (click)="save()" [disabled]="busy()">Save</ion-button>
      </div></ion-content>
    </ng-template>
  </ion-modal>`,
  styles: `.card { width: 100%; text-align: left; border: 0; margin-top: 8px; font: inherit; color: inherit; }`,
})
export class DeliveryPage implements ViewWillEnter {
  private ui = inject(Ui);
  money = inr;
  max = today();
  day = signal(today());
  label = computed(() => dayName(this.day()));
  customers = signal<Customer[]>([]);
  items = signal<Item[]>([]);
  rows = signal<Delivery[]>([]);
  skips = signal(new Set<string>()); // customers marked "no delivery"
  usual = signal<{ customer_id: string; item_id: string; qty: number }[]>([]);
  search = signal('');
  filter = signal<'all' | 'pending' | 'done'>('all');
  limit = signal(50);
  current = signal<Customer | null>(null);
  draft = signal<Record<string, number>>({});
  busy = signal(false);

  entries = computed(() => {
    const m = new Map<string, Delivery[]>();
    for (const d of this.rows()) m.set(d.customer_id, [...(m.get(d.customer_id) ?? []), d]);
    return m;
  });
  done = computed(() => this.customers().filter((c) => this.isDone(c.id)).length);
  total = computed(() => this.rows().reduce((s, d) => s + Number(d.amount), 0));
  shown = computed(() => {
    const t = this.search().toLowerCase().trim();
    const f = this.filter();
    return this.customers().filter((c) =>
      `${c.name} ${c.mobile} ${c.address}`.toLowerCase().includes(t) &&
      (f === 'all' || (f === 'done') === this.isDone(c.id)));
  });

  ionViewWillEnter() {
    this.max = today();
    this.ui.run(async () => {
      const [c, i, u] = await Promise.all([
        all<Customer>(() => db.from('customers').select('*').eq('active', true).order('name').order('id')),
        q<Item[]>(db.from('items').select('*').eq('active', true).order('sort').order('name')),
        all(() => db.from('customer_items').select('*').order('customer_id').order('item_id')),
      ]);
      this.customers.set(c); this.items.set(i); this.usual.set(u);
      await this.loadDay();
    });
  }

  async loadDay() {
    const day = this.day();
    const [rows, skips] = await Promise.all([
      all<Delivery>(() => db.from('deliveries').select('*').eq('day', day).order('id')),
      all<{ customer_id: string }>(() => db.from('day_skips').select('customer_id').eq('day', day).order('customer_id')),
    ]);
    if (day !== this.day()) return; // ignore late replies after the date changed
    this.rows.set(rows);
    this.skips.set(new Set(skips.map((s) => s.customer_id)));
  }

  pick(day: string) {
    if (!day || day > this.max) return;
    this.day.set(day);
    this.rows.set([]);
    this.skips.set(new Set());
    this.ui.run(() => this.loadDay());
  }

  go(n: number) { this.pick(addDays(this.day(), n)); }
  isDone(id: string) { return this.entries().has(id) || this.skips().has(id); }
  itemName(id: string) { return this.items().find((i) => i.id === id)?.name ?? 'Item'; }
  setQty(id: string, v: number) { this.draft.update((d) => ({ ...d, [id]: v })); }

  edit(c: Customer) {
    const have = this.entries().get(c.id);
    this.current.set(c);
    if (have) this.draft.set(Object.fromEntries(have.map((d) => [d.item_id, Number(d.qty)])));
    else if (this.skips().has(c.id)) this.draft.set({});
    else this.useUsual();
  }

  useUsual() {
    const id = this.current()!.id;
    this.draft.set(Object.fromEntries(this.usual().filter((u) => u.customer_id === id).map((u) => [u.item_id, Number(u.qty)])));
  }

  async save() {
    // keep entries for items that were switched off after they were delivered
    const lines = Object.entries(this.draft()).map(([item_id, qty]) => ({ item_id, qty }));
    this.busy.set(true);
    if (await this.ui.run(() => q(db.rpc('save_day', { p_customer: this.current()!.id, p_day: this.day(), p_lines: lines })), 'Saved')) {
      this.current.set(null);
      await this.ui.run(() => this.loadDay());
    }
    this.busy.set(false);
  }

  async fill() {
    if (!(await this.ui.confirm('Fill usual order?', `Add the usual order for ${this.label()} to every customer without an entry.`, 'Fill'))) return;
    this.busy.set(true);
    await this.ui.run(async () => {
      const n = await q<number>(db.rpc('fill_usual', { p_day: this.day() }));
      await this.loadDay();
      this.ui.toast(`Added for ${n} customers`);
    });
    this.busy.set(false);
  }

  more(ev: any) { this.limit.update((n) => n + 50); ev.target.complete(); }
}
