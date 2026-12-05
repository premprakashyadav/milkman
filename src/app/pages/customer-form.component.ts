import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButton, IonButtons, IonContent, IonHeader, IonInput, IonTextarea, IonTitle, IonToggle, IonToolbar } from '@ionic/angular';
import { Customer, Item, db, q } from '../core/db';
import { StepperComponent } from '../core/shared';
import { Ui } from '../core/ui.service';

@Component({
  selector: 'app-customer-form',
  host: { class: 'ion-page' },
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, StepperComponent, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent,
    IonInput, IonTextarea, IonToggle],
  template: `<ion-header><ion-toolbar><ion-title>{{ customer ? 'Edit customer' : 'New customer' }}</ion-title>
    <ion-buttons slot="end"><ion-button (click)="closed.emit(null)">Close</ion-button></ion-buttons></ion-toolbar></ion-header>
  <ion-content><div class="wrap">
    <div class="stat">
      <ion-input label="Name" labelPlacement="stacked" [(ngModel)]="name"></ion-input>
      <ion-input label="Mobile (10 digits, WhatsApp)" labelPlacement="stacked" type="tel" inputmode="numeric"
        [maxlength]="16" [(ngModel)]="mobile"></ion-input>
      <ion-textarea label="Address" labelPlacement="stacked" [autoGrow]="true" [(ngModel)]="address"></ion-textarea>
      @if (customer) { <ion-toggle [(ngModel)]="active">Active customer</ion-toggle> }
    </div>
    <h3>Usual daily order</h3>
    @for (i of items(); track i.id) {
      <div class="stat row" style="margin-bottom:8px"><span class="grow">{{ i.name }}</span>
        <app-stepper [value]="usual[i.id] || 0" [step]="i.step" [unit]="i.unit" [label]="i.name"
          (valueChange)="usual[i.id] = $event"></app-stepper></div>
    }
    <ion-button expand="block" (click)="save()" [disabled]="busy()">Save customer</ion-button>
  </div></ion-content>`,
})
export class CustomerFormComponent implements OnInit {
  @Input() customer: Customer | null = null;
  @Output() closed = new EventEmitter<string | null>();
  private ui = inject(Ui);
  items = signal<Item[]>([]);
  usual: Record<string, number> = {};
  name = '';
  mobile = '';
  address = '';
  active = true;
  busy = signal(true);
  private id = '';

  async ngOnInit() {
    const c = this.customer;
    if (c) { this.id = c.id; this.name = c.name; this.mobile = c.mobile; this.address = c.address; this.active = c.active; }
    const ok = await this.ui.run(async () => {
      if (this.id) {
        const rows = await q<any[]>(db.from('customer_items').select('item_id,qty').eq('customer_id', this.id));
        this.usual = Object.fromEntries(rows.map((r) => [r.item_id, Number(r.qty)]));
      }
      this.items.set(await q<Item[]>(db.from('items').select('*').eq('active', true).order('sort').order('name')));
    });
    this.busy.set(!ok);
  }

  async save() {
    const mobile = this.mobile.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
    if (!this.name.trim() || !/^[6-9]\d{9}$/.test(mobile)) {
      this.ui.toast('Enter a name and a valid 10 digit mobile number', 'danger');
      return;
    }
    this.busy.set(true);
    const ok = await this.ui.run(async () => {
      const row = { name: this.name.trim(), mobile, address: this.address.trim(), active: this.active };
      if (this.id) await q(db.from('customers').update(row).eq('id', this.id));
      else this.id = (await q<{ id: string }>(db.from('customers').insert(row).select('id').single())).id;
      const lines = Object.entries(this.usual).map(([item_id, qty]) => ({ customer_id: this.id, item_id, qty }));
      const keep = lines.filter((l) => l.qty > 0);
      const drop = lines.filter((l) => !l.qty).map((l) => l.item_id);
      if (keep.length) await q(db.from('customer_items').upsert(keep));
      if (drop.length) await q(db.from('customer_items').delete().eq('customer_id', this.id).in('item_id', drop));
    }, 'Customer saved');
    this.busy.set(false);
    if (ok) this.closed.emit(this.id);
  }
}
