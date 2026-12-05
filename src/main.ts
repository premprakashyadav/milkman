import { provideZoneChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, RouteReuseStrategy } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';
import { addIcons } from 'ionicons';
import * as icons from 'ionicons/icons';
import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';

const used = ['home', 'today', 'people', 'receipt', 'barChart', 'pricetags', 'settings', 'add', 'remove', 'call',
  'logoWhatsapp', 'chevronBack', 'chevronForward', 'checkmarkCircle', 'ellipseOutline', 'create', 'trash',
  'download', 'flash', 'copy', 'logOut', 'arrowUndo'] as const;
addIcons(Object.fromEntries(used.map((n) => [n.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), (icons as any)[n]])));

bootstrapApplication(AppComponent, {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideIonicAngular({ mode: 'md' }),
    provideRouter(routes),
  ],
}).catch(console.error);
