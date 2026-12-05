import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonButton, IonContent, IonInput } from '@ionic/angular';
import { db } from '../core/db';
import { Ui } from '../core/ui.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, IonContent, IonInput, IonButton],
  template: `<ion-content><div class="wrap" style="max-width:420px;padding-top:48px">
    <div class="hero"><b>🥛 DoodhWala</b>Daily delivery, bills and payments</div>
    <form class="stat" (ngSubmit)="submit()">
      <ion-input name="email" type="email" label="Email" labelPlacement="stacked" fill="outline"
        autocomplete="email" [(ngModel)]="email" required></ion-input>
      <ion-input class="ion-margin-top" name="password" type="password" label="Password (min 6)"
        labelPlacement="stacked" fill="outline" [(ngModel)]="password" required></ion-input>
      <ion-button class="ion-margin-top" expand="block" type="submit" [disabled]="busy()">
        {{ signup() ? 'Create account' : 'Sign in' }}</ion-button>
      <ion-button expand="block" fill="clear" (click)="signup.set(!signup())">
        {{ signup() ? 'I already have an account' : 'New milkman? Register' }}</ion-button>
    </form>
  </div></ion-content>`,
})
export class LoginPage {
  private ui = inject(Ui);
  private router = inject(Router);
  email = '';
  password = '';
  signup = signal(false);
  busy = signal(false);

  async submit() {
    if (this.busy()) return;
    this.busy.set(true);
    await this.ui.run(async () => {
      const cred = { email: this.email.trim(), password: this.password };
      const { data, error } = this.signup() ? await db.auth.signUp(cred) : await db.auth.signInWithPassword(cred);
      if (error) throw error;
      if (data.session) await this.router.navigateByUrl('/tabs/home', { replaceUrl: true });
      else this.ui.toast('Check your email to confirm, then sign in');
    });
    this.busy.set(false);
  }
}
