import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonContent, IonFab, IonFabButton, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonItem, IonLabel,
  IonList, IonModal, IonNote, IonSearchbar, ViewWillEnter,
} from '@ionic/angular';
import { Customer, all, db } from '../core/db';
import { inr } from '../core/format';
import { HeaderComponent } from '../core/shared';
import { Ui } from '../core/ui.service';
import { CustomerFormComponent } from './customer-form.component';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterLink, HeaderComponent, CustomerFormComponent, IonContent, IonSearchbar, IonList, IonItem, IonLabel,
    IonNote, IonFab, IonFabButton, IonIcon, IonModal, IonInfiniteScroll, IonInfiniteScrollContent],
  template: `<app-header title="Customers"></app-header>
  <ion-content><div class="wrap">
    <ion-searchbar placeholder="Search name, mobile or address" [debounce]="250"
      (ionInput)="find($event.detail.value || '')"></ion-searchbar>
    <ion-list>
      @for (c of list().slice(0, limit()); track c.id) {
        <ion-item [routerLink]="['/tabs/customers', c.id]" detail="true">
          <ion-label><h2>{{ c.name }} @if (!c.active) { <span class="chip warn">Inactive</span> }</h2>
            <p>{{ c.mobile }} · {{ c.address }}</p></ion-label>
          @if (c.due) { <ion-note slot="end" color="danger">{{ money(c.due) }} due</ion-note> }
        </ion-item>
      }
    </ion-list>
    @if (!list().length) { <div class="empty">No customers found. Tap + to add one.</div> }
    <ion-infinite-scroll (ionInfinite)="more($event)" [disabled]="limit() >= list().length">
      <ion-infinite-scroll-content></ion-infinite-scroll-content></ion-infinite-scroll>
  </div>
  <ion-fab slot="fixed" vertical="bottom" horizontal="end">
    <ion-fab-button aria-label="Add customer" (click)="adding.set(true)"><ion-icon name="add"></ion-icon></ion-fab-button>
  </ion-fab></ion-content>
  <ion-modal [isOpen]="adding()" (didDismiss)="adding.set(false)">
    <ng-template><app-customer-form (closed)="added($event)"></app-customer-form></ng-template>
  </ion-modal>`,
})
export class CustomersPage implements ViewWillEnter {
  private ui = inject(Ui);
  money = inr;
  list = signal<Customer[]>([]);
  limit = signal(50);
  adding = signal(false);
  private term = '';
  private seq = 0;

  ionViewWillEnter() { this.load(); }
  find(t: string) { this.term = t; this.limit.set(50); this.load(); }
  more(ev: any) { this.limit.update((n) => n + 50); ev.target.complete(); }
  added(id: string | null) { this.adding.set(false); if (id) this.load(); }

  load() {
    const n = ++this.seq;
    this.ui.run(async () => {
      const rows = await all<Customer>(() => db.rpc('search_customers', { p_q: this.term }).order('active', { ascending: false }).order('name').order('id'));
      if (n === this.seq) this.list.set(rows);
    });
  }
}
