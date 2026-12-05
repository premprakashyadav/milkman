import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButton, IonCheckbox, IonContent, IonInput, IonSelect, IonSelectOption, IonToggle, ViewWillEnter } from '@ionic/angular';
import { Item, db, q } from '../core/db';
import { inr, monthStart, today } from '../core/format';
import { HeaderComponent } from '../core/shared';
import { Ui } from '../core/ui.service';

type Row = Item & { next: number | string };

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, HeaderComponent, IonContent, IonButton, IonCheckbox, IonInput, IonSelect, IonSelectOption, IonToggle],
  template: `<app-header title="Master price list" back="/tabs/home"></app-header>
  <ion-content><div class="wrap">
    <div class="stat">
      <ion-checkbox [(ngModel)]="reprice" labelPlacement="end">Also change entries not yet billed</ion-checkbox>
      @if (reprice) { <p>From date <input type="date" [(ngModel)]="from" /></p> }
      <p class="muted">New deliveries always use the new price. Billed entries never change.</p>
    </div>
    @for (i of items(); track i.id) {
      <div class="stat" style="margin-top:10px">
        <div class="row"><strong class="grow">{{ i.name }}</strong><span class="muted">now {{ money(i.price) }}/{{ i.unit }}</span></div>
        <div class="row">
          <ion-input class="grow" type="number" min="0" inputmode="decimal" [label]="'Price per ' + i.unit"
            labelPlacement="stacked" [(ngModel)]="i.next"></ion-input>
          <ion-button size="small" [disabled]="i.next === '' || +i.next === +i.price" (click)="save(i)">Update</ion-button>
        </div>
        <ion-toggle [checked]="i.active" (ionChange)="toggle(i, $event.detail.checked)">Selling this item</ion-toggle>
      </div>
    }
    <div class="stat" style="margin-top:16px">
      <strong>Add new item</strong>
      <ion-input label="Name" labelPlacement="stacked" [(ngModel)]="name"></ion-input>
      <ion-select label="Unit" [(ngModel)]="unit"><ion-select-option value="L">Litre</ion-select-option>
        <ion-select-option value="kg">Kilogram</ion-select-option></ion-select>
      <ion-input label="Price" labelPlacement="stacked" type="number" [(ngModel)]="price"></ion-input>
      <ion-button expand="block" (click)="add()">Add item</ion-button>
    </div>
  </div></ion-content>`,
})
export class PricesPage implements ViewWillEnter {
  private ui = inject(Ui);
  money = inr;
  items = signal<Row[]>([]);
  reprice = false;
  from = monthStart(today());
  name = '';
  unit: 'L' | 'kg' = 'L';
  price: number | string = '';

  ionViewWillEnter() { this.load(); }

  load() {
    return this.ui.run(async () => {
      const rows = await q<Item[]>(db.from('items').select('*').order('sort').order('name'));
      this.items.set(rows.map((r) => ({ ...r, next: r.price })));
    });
  }

  async save(i: Row) {
    const price = Number(i.next);
    if (!(price >= 0)) { this.ui.toast('Enter a valid price', 'danger'); return; }
    if (this.reprice && !this.from) { this.ui.toast('Choose the from date', 'danger'); return; }
    if (!(await this.ui.confirm(`${i.name}: ${inr(price)}`, this.reprice
      ? `Unbilled entries from ${this.from} will also change.` : 'Applies to new entries only.', 'Update'))) return;
    await this.ui.run(async () => {
      const n = await q<number>(db.rpc('set_item_price', { p_item: i.id, p_price: price, p_from: this.reprice ? this.from : null }));
      await this.load();
      this.ui.toast(n ? `Price updated, ${n} entries re-priced` : 'Price updated');
    });
  }

  async toggle(i: Row, active: boolean) {
    if (active === i.active) return;
    if (await this.ui.run(() => q(db.from('items').update({ active }).eq('id', i.id)))) i.active = active;
  }

  async add() {
    if (!this.name.trim() || this.price === '' || !(Number(this.price) >= 0)) { this.ui.toast('Enter name and price', 'danger'); return; }
    const row = { name: this.name.trim(), unit: this.unit, price: Number(this.price), step: this.unit === 'L' ? 0.5 : 0.25, sort: this.items().length + 1 };
    if (await this.ui.run(() => q(db.from('items').insert(row)), 'Item added')) { this.name = ''; this.price = ''; this.load(); }
  }
}
