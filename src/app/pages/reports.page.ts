import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { IonButton, IonContent, IonIcon, ViewWillEnter } from '@ionic/angular';
import { db, q } from '../core/db';
import { inr, monthName, today } from '../core/format';
import { HeaderComponent } from '../core/shared';
import { Ui } from '../core/ui.service';

interface MonthRow { month: number; sales: number; income: number; pending: number; }
const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [HeaderComponent, IonContent, IonButton, IonIcon],
  template: `<app-header title="Sales and income"></app-header>
  <ion-content><div class="wrap">
    <div class="stat row">
      <ion-button fill="clear" aria-label="Previous year" (click)="go(-1)"><ion-icon slot="icon-only" name="chevron-back"></ion-icon></ion-button>
      <strong class="grow ion-text-center">{{ year() }}</strong>
      <ion-button fill="clear" aria-label="Next year" (click)="go(1)"><ion-icon slot="icon-only" name="chevron-forward"></ion-icon></ion-button>
    </div>
    <div class="grid2" style="margin-top:10px">
      <div class="stat"><small>Year sale</small><b>{{ money(total('sales')) }}</b></div>
      <div class="stat"><small>Year income</small><b>{{ money(total('income')) }}</b></div>
    </div>
    <div class="stat" style="margin-top:10px">
      <span class="key s"></span> Sale (delivered) &nbsp; <span class="key i"></span> Income (received)
      <div class="chart">
        @for (r of rows(); track r.month) {
          <button class="col" [class.on]="r.month === month()" (click)="select(r.month)"
            [attr.aria-label]="names[r.month - 1] + ' sale ' + money(r.sales) + ' income ' + money(r.income)">
            <span class="bars"><span class="bar s" [style.height.%]="pct(r.sales)"></span>
              <span class="bar i" [style.height.%]="pct(r.income)"></span></span>
            <small>{{ names[r.month - 1].charAt(0) }}</small>
          </button>
        }
      </div>
      <small class="muted">Tap a month for item-wise sale.</small>
    </div>
    <div class="stat" style="margin-top:10px">
      <strong>Item sale · {{ label() }}</strong>
      <table class="t">
        <tr><th>Item</th><th>Quantity</th><th>Amount</th></tr>
        @for (i of items(); track i.name) { <tr><td>{{ i.name }}</td><td>{{ +i.qty }} {{ i.unit }}</td><td>{{ money(i.amount) }}</td></tr> }
        @empty { <tr><td colspan="3">No sale in this month</td></tr> }
      </table>
    </div>
    <div class="stat" style="margin-top:10px">
      <table class="t">
        <tr><th>Month</th><th>Sale</th><th>Income</th><th>Pending</th></tr>
        @for (r of rows(); track r.month) {
          <tr><td>{{ names[r.month - 1] }}</td><td>{{ money(r.sales) }}</td><td>{{ money(r.income) }}</td><td>{{ money(r.pending) }}</td></tr>
        }
      </table>
    </div>
    <ion-button expand="block" fill="outline" (click)="exportCsv()"><ion-icon slot="start" name="download"></ion-icon>Export CSV (Excel)</ion-button>
  </div></ion-content>`,
  styles: `
    .chart { display: flex; gap: 4px; height: 170px; margin-top: 10px; }
    .col { flex: 1; display: flex; flex-direction: column; background: none; border: 0; border-radius: 8px; padding: 2px; color: inherit; }
    .col.on { background: #e8f3ef; }
    .bars { flex: 1; display: flex; align-items: flex-end; justify-content: center; gap: 2px; }
    .bar { width: 42%; border-radius: 3px 3px 0 0; }
    .s { background: #0f6b5c; } .i { background: #e39a1f; }
    .key { display: inline-block; width: 10px; height: 10px; border-radius: 2px; }`,
})
export class ReportsPage implements ViewWillEnter {
  private ui = inject(Ui);
  money = inr;
  names = NAMES;
  year = signal(Number(today().slice(0, 4)));
  month = signal(Number(today().slice(5, 7)));
  rows = signal<MonthRow[]>([]);
  items = signal<{ name: string; unit: string; qty: number; amount: number }[]>([]);
  private max = computed(() => Math.max(1, ...this.rows().flatMap((r) => [Number(r.sales), Number(r.income)])));
  private period = computed(() => `${this.year()}-${String(this.month()).padStart(2, '0')}-01`);
  label = computed(() => monthName(this.period()));

  pct(v: number) { return (Number(v) / this.max()) * 100; }
  total(k: 'sales' | 'income') { return this.rows().reduce((s, r) => s + Number(r[k]), 0); }
  ionViewWillEnter() { this.load(); }
  go(n: number) { this.year.update((y) => y + n); this.rows.set([]); this.load(); }
  select(m: number) { this.month.set(m); this.loadItems(); }

  load() {
    this.ui.run(async () => {
      const year = this.year();
      const rows = await q<MonthRow[]>(db.rpc('report_year', { p_year: year }));
      if (year === this.year()) this.rows.set(rows);
    });
    this.loadItems();
  }

  loadItems() {
    this.items.set([]);
    this.ui.run(async () => {
      const period = this.period();
      const rows = await q<any[]>(db.rpc('report_items', { p_period: period }));
      if (period === this.period()) this.items.set(rows);
    });
  }

  exportCsv() {
    const csv = ['Month,Sale,Income,Pending',
      ...this.rows().map((r) => `${NAMES[r.month - 1]} ${this.year()},${r.sales},${r.income},${r.pending}`),
      '', `Item sale ${this.label()},Quantity,Unit,Amount`,
      ...this.items().map((i) => `"${i.name.replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}",${i.qty},${i.unit},${i.amount}`),
    ].join('\n');
    const file = `sales-report-${this.year()}.csv`;
    this.ui.run(async () => {
      if (Capacitor.isNativePlatform()) {
        const { uri } = await Filesystem.writeFile({ path: file, data: csv, directory: Directory.Cache, encoding: Encoding.UTF8 });
        await Share.share({ title: file, files: [uri] });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
        a.download = file;
        a.click();
        URL.revokeObjectURL(a.href);
      }
    });
  }
}
