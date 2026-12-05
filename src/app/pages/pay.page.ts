import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonButton, IonContent, IonIcon } from '@ionic/angular';
import { toDataURL } from 'qrcode';
import { db, q } from '../core/db';
import { dayName, inr, monthName, upiLink } from '../core/format';
import { Ui } from '../core/ui.service';

/** Public page opened by the customer from WhatsApp. No login. */
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [IonContent, IonButton, IonIcon],
  template: `<ion-content><div class="wrap" style="max-width:480px">
    @if (bill(); as b) {
      <div class="hero">{{ b.business }} · {{ b.phone }}<b>{{ money(b.total) }}</b>
        {{ b.customer }} · {{ month(b.period) }} · Bill {{ b.bill_no }}</div>
      @if (b.status === 'paid') {
        <div class="stat ion-text-center"><b>✅ Paid</b>Received on {{ day(b.paid_on) }}</div>
      } @else if (b.upi_id) {
        <div class="stat ion-text-center">
          <ion-button expand="block" [href]="link()"><ion-icon slot="start" name="flash"></ion-icon>Pay with UPI app</ion-button>
          <p class="muted">If the button does not work, scan this QR or pay to the UPI ID.</p>
          @if (qr()) { <img [src]="qr()" alt="UPI payment QR code" width="220" height="220" /> }
          <p><strong>{{ b.upi_id }}</strong></p>
          <ion-button size="small" fill="outline" (click)="copy(b.upi_id)"><ion-icon slot="start" name="copy"></ion-icon>Copy UPI ID</ion-button>
          <p class="muted">After paying, send the screenshot to your milkman.</p>
        </div>
      }
      <div class="stat" style="margin-top:10px"><table class="t">
        <tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr>
        @for (l of b.lines; track $index) { <tr><td>{{ l.name }}</td><td>{{ +l.qty }} {{ l.unit }}</td><td>{{ money(l.rate) }}</td><td>{{ money(l.amount) }}</td></tr> }
        <tr><th>Total</th><th></th><th></th><th>{{ money(b.total) }}</th></tr>
      </table></div>
      <details class="stat" style="margin-top:10px"><summary>Day-wise details</summary><table class="t">
        @for (d of b.days; track $index) { <tr><td>{{ day(d.day) }}</td><td>{{ d.name }} {{ +d.qty }} {{ d.unit }}</td><td>{{ money(d.amount) }}</td></tr> }
      </table></details>
    } @else { <div class="empty">{{ message() }}</div> }
  </div></ion-content>`,
})
export class PayPage {
  private ui = inject(Ui);
  bill = signal<any>(null);
  qr = signal('');
  link = signal('');
  message = signal('Loading bill…');
  money = inr;
  month = monthName;
  day = dayName;

  constructor() {
    const token = inject(ActivatedRoute).snapshot.paramMap.get('token');
    this.load(token!);
  }

  async load(token: string) {
    try {
      const b = await q<any>(db.rpc('public_bill', { p_token: token }));
      if (!b) { this.message.set('Bill not found.'); return; }
      this.bill.set(b);
      if (b.upi_id && b.status === 'unpaid') {
        const link = upiLink(b.upi_id, b.business, b.total, `Dairy bill ${b.bill_no}`);
        this.link.set(link);
        this.qr.set(await toDataURL(link, { width: 440, margin: 1 }));
      }
    } catch {
      this.message.set('Could not load the bill. Check your internet and try again.');
    }
  }

  copy(text: string) {
    this.ui.run(() => navigator.clipboard.writeText(text), 'UPI ID copied');
  }
}
