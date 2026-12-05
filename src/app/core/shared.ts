import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { IonBackButton, IonButton, IonButtons, IonHeader, IonIcon, IonTitle, IonToolbar } from '@ionic/angular';
import { environment } from '../../environment';
import { BillService } from './bill.service';
import { Bill, Profile } from './db';
import { inr, monthName } from './format';

@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton],
  template: `<ion-header><ion-toolbar>
    @if (back) { <ion-buttons slot="start"><ion-back-button [defaultHref]="back"></ion-back-button></ion-buttons> }
    <ion-title>{{ title }}</ion-title>
  </ion-toolbar></ion-header>`,
})
export class HeaderComponent {
  @Input() title = '';
  @Input() back = '';
}

@Component({
  selector: 'app-bill-card',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [IonButton, IonIcon],
  template: `<div class="stat" style="margin-top:10px">
    <div class="row">
      <div class="grow"><strong>{{ title }}</strong><br />
        <span class="chip" [class.warn]="bill.status === 'unpaid'">
          {{ bill.status === 'paid' ? 'Paid by ' + bill.paid_mode : 'Unpaid' }}</span></div>
      <strong style="font-size:1.2rem">{{ money(bill.total) }}</strong>
    </div>
    <div class="row" style="flex-wrap:wrap;margin-top:6px">
      <ion-button size="small" color="success" (click)="bills.share(bill, profile)">
        <ion-icon slot="start" name="logo-whatsapp"></ion-icon>Share</ion-button>
      <ion-button size="small" fill="outline" [href]="appUrl + '/pay/' + bill.public_token" target="_blank">View</ion-button>
      @if (bill.status === 'unpaid') {
        <ion-button size="small" (click)="bills.markPaid(bill, emit)">Mark paid</ion-button>
      } @else {
        <ion-button size="small" fill="clear" (click)="bills.markUnpaid(bill, emit)">
          <ion-icon slot="start" name="arrow-undo"></ion-icon>Undo</ion-button>
      }
    </div>
  </div>`,
})
export class BillCardComponent {
  @Input({ required: true }) bill!: Bill;
  @Input() profile: Profile | null = null;
  @Input() showName = true;
  @Output() changed = new EventEmitter<void>();
  bills = inject(BillService);
  money = inr;
  appUrl = environment.appUrl;
  emit = () => this.changed.emit();
  get title() { return this.showName ? this.bill.customers?.name ?? '' : monthName(this.bill.period); }
}

@Component({
  selector: 'app-stepper',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [IonButton, IonIcon],
  template: `<div class="stepper">
    <ion-button size="small" fill="outline" [attr.aria-label]="'Less ' + label" (click)="set(value - +step)">
      <ion-icon slot="icon-only" name="remove"></ion-icon></ion-button>
    <b>{{ value }} {{ unit }}</b>
    <ion-button size="small" [attr.aria-label]="'More ' + label" (click)="set(value + +step)">
      <ion-icon slot="icon-only" name="add"></ion-icon></ion-button>
  </div>`,
})
export class StepperComponent {
  @Input() value = 0;
  @Input() step: number | string = 0.5;
  @Input() unit = '';
  @Input() label = '';
  @Output() valueChange = new EventEmitter<number>();
  set(v: number) { this.valueChange.emit(Math.max(0, Math.round(v * 1000) / 1000)); }
}
