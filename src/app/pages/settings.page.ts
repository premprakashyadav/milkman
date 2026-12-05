import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButton, IonContent, IonIcon, IonInput, ViewWillEnter } from '@ionic/angular';
import { BillService } from '../core/bill.service';
import { Profile, db, q } from '../core/db';
import { HeaderComponent } from '../core/shared';
import { Ui } from '../core/ui.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, HeaderComponent, IonContent, IonInput, IonButton, IonIcon],
  template: `<app-header title="Settings" back="/tabs/home"></app-header>
  <ion-content><div class="wrap">
    @if (p(); as p) {
      <div class="stat">
        <ion-input label="Business name" labelPlacement="stacked" [(ngModel)]="p.business_name"></ion-input>
        <ion-input label="Your mobile" labelPlacement="stacked" type="tel" [(ngModel)]="p.phone"></ion-input>
        <ion-input label="UPI ID (example: dairy@okaxis)" labelPlacement="stacked" [(ngModel)]="p.upi_id"></ion-input>
        <p class="muted">Check the UPI ID carefully. Customers pay this account.</p>
        <ion-button expand="block" (click)="save()">Save</ion-button>
      </div>
    }
    <ion-button expand="block" fill="outline" color="danger" (click)="logout()"><ion-icon slot="start" name="log-out"></ion-icon>Sign out</ion-button>
  </div></ion-content>`,
})
export class SettingsPage implements ViewWillEnter {
  private ui = inject(Ui);
  private billing = inject(BillService);
  p = signal<Profile | null>(null);

  ionViewWillEnter() { this.ui.run(async () => this.p.set(await this.billing.profile())); }

  save() {
    const p = this.p()!;
    const upi_id = p.upi_id.trim();
    if (upi_id && !/^[\w.\-]{2,}@[a-zA-Z][\w]{1,}$/.test(upi_id)) { this.ui.toast('UPI ID looks wrong', 'danger'); return; }
    this.ui.run(() => q(db.from('profiles').update({
      business_name: p.business_name.trim(), phone: p.phone.trim(), upi_id,
    }).eq('id', p.id)), 'Saved');
  }

  async logout() {
    await db.auth.signOut();
    location.href = '/login'; // full reload clears cached pages of the previous account
  }
}
