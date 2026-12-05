import { Injectable, inject } from '@angular/core';
import { ActionSheetController } from '@ionic/angular';
import { environment } from '../../environment';
import { Bill, Profile, db, q } from './db';
import { inr, monthName, today } from './format';
import { Ui } from './ui.service';

@Injectable({ providedIn: 'root' })
export class BillService {
  private ui = inject(Ui);
  private sheets = inject(ActionSheetController);

  profile = () => q<Profile>(db.from('profiles').select('*').single());

  /** Opens WhatsApp with the bill message. Must be called straight from a tap (no await before it). */
  share(bill: Bill, profile: Profile | null) {
    if (!bill.customers) return;
    if (!profile?.upi_id) { this.ui.toast('Add your UPI ID in Settings first', 'danger'); return; }
    const text = [
      `Namaste ${bill.customers.name} ji,`,
      `Your ${monthName(bill.period)} dairy bill from ${profile.business_name} is *${inr(bill.total)}*.`,
      '',
      `View details and pay by UPI:`,
      `${environment.appUrl}/pay/${bill.public_token}`,
      '',
      `UPI ID: ${profile.upi_id}`,
      'Thank you 🙏',
    ].join('\n');
    window.open(`https://wa.me/91${bill.customers.mobile}?text=${encodeURIComponent(text)}`, '_blank');
  }

  async markPaid(bill: Bill, done: () => void) {
    const pay = (mode: string) => async () => {
      if (await this.ui.run(() => q(db.from('bills')
        .update({ status: 'paid', paid_on: today(), paid_mode: mode }).eq('id', bill.id)), 'Marked as paid')) done();
    };
    (await this.sheets.create({
      header: `Received ${inr(bill.total)} by`,
      buttons: [
        { text: 'UPI', handler: () => { pay('UPI')(); } },
        { text: 'Cash', handler: () => { pay('Cash')(); } },
        { text: 'Bank transfer', handler: () => { pay('Bank')(); } },
        { text: 'Cancel', role: 'cancel' },
      ],
    })).present();
  }

  async markUnpaid(bill: Bill, done: () => void) {
    if (!(await this.ui.confirm('Undo payment?', 'The bill will show as unpaid again.', 'Undo'))) return;
    if (await this.ui.run(() => q(db.from('bills')
      .update({ status: 'unpaid', paid_on: null, paid_mode: null }).eq('id', bill.id)), 'Marked as unpaid')) done();
  }
}
