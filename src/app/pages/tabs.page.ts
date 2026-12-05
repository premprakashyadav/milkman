import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel],
  template: `<ion-tabs><ion-tab-bar slot="bottom">
    @for (t of tabs; track t.tab) {
      <ion-tab-button [tab]="t.tab"><ion-icon [name]="t.icon"></ion-icon><ion-label>{{ t.label }}</ion-label></ion-tab-button>
    }
  </ion-tab-bar></ion-tabs>`,
})
export class TabsPage {
  tabs = [
    { tab: 'home', icon: 'home', label: 'Home' },
    { tab: 'delivery', icon: 'today', label: 'Delivery' },
    { tab: 'customers', icon: 'people', label: 'Customers' },
    { tab: 'bills', icon: 'receipt', label: 'Bills' },
    { tab: 'reports', icon: 'bar-chart', label: 'Reports' },
  ];
}
