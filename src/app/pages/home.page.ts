import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButton, IonContent, IonIcon, IonRefresher, IonRefresherContent, ViewWillEnter } from '@ionic/angular';
import { db, q } from '../core/db';
import { dayName, inr, today } from '../core/format';
import { HeaderComponent } from '../core/shared';
import { Ui } from '../core/ui.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterLink, HeaderComponent, IonContent, IonButton, IonIcon, IonRefresher, IonRefresherContent],
  template: `<app-header title="DoodhWala"></app-header>
  <ion-content>
    <ion-refresher slot="fixed" (ionRefresh)="load($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>
    <div class="wrap">
    @if (s(); as s) {
      <div class="hero">{{ date }} · Today's sale<b>{{ money(s.today_sales) }}</b>
        {{ s.today_done }} of {{ s.customers }} customers entered
        <div>@for (i of s.today_items; track i.name) { <span class="chip">{{ i.name }} {{ +i.qty }} {{ i.unit }}</span> }</div>
      </div>
      <div class="grid2">
        <div class="stat"><small>Month sale</small><b>{{ money(s.month_sales) }}</b></div>
        <div class="stat"><small>Month income</small><b>{{ money(s.month_income) }}</b></div>
        <div class="stat"><small>Pending to collect</small><b>{{ money(s.pending) }}</b></div>
        <div class="stat"><small>Active customers</small><b>{{ s.customers }}</b></div>
      </div>
    } @else { <div class="empty">Loading…</div> }
    <ion-button expand="block" class="ion-margin-top" routerLink="/tabs/delivery">
      <ion-icon slot="start" name="today"></ion-icon>Enter today's delivery</ion-button>
    <ion-button expand="block" fill="outline" routerLink="/tabs/prices">
      <ion-icon slot="start" name="pricetags"></ion-icon>Item prices</ion-button>
    <ion-button expand="block" fill="outline" routerLink="/tabs/settings">
      <ion-icon slot="start" name="settings"></ion-icon>Business and UPI settings</ion-button>
  </div></ion-content>`,
})
export class HomePage implements ViewWillEnter {
  private ui = inject(Ui);
  s = signal<any>(null);
  money = inr;
  date = '';

  ionViewWillEnter() { this.load(); }

  async load(ev?: any) {
    this.date = dayName(today());
    await this.ui.run(async () => this.s.set(await q(db.rpc('dashboard', { p_today: today() }))));
    ev?.target.complete();
  }
}
