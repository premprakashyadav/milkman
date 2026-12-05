import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { db } from './core/db';

const auth: CanActivateFn = async () => {
  const router = inject(Router);
  const { data } = await db.auth.getSession();
  return data.session ? true : router.parseUrl('/login');
};

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login.page').then((m) => m.LoginPage) },
  { path: 'pay/:token', loadComponent: () => import('./pages/pay.page').then((m) => m.PayPage) },
  {
    path: 'tabs',
    canActivate: [auth],
    loadComponent: () => import('./pages/tabs.page').then((m) => m.TabsPage),
    children: [
      { path: 'home', loadComponent: () => import('./pages/home.page').then((m) => m.HomePage) },
      { path: 'delivery', loadComponent: () => import('./pages/delivery.page').then((m) => m.DeliveryPage) },
      { path: 'customers', loadComponent: () => import('./pages/customers.page').then((m) => m.CustomersPage) },
      { path: 'customers/:id', loadComponent: () => import('./pages/customer.page').then((m) => m.CustomerPage) },
      { path: 'bills', loadComponent: () => import('./pages/bills.page').then((m) => m.BillsPage) },
      { path: 'reports', loadComponent: () => import('./pages/reports.page').then((m) => m.ReportsPage) },
      { path: 'prices', loadComponent: () => import('./pages/prices.page').then((m) => m.PricesPage) },
      { path: 'settings', loadComponent: () => import('./pages/settings.page').then((m) => m.SettingsPage) },
      { path: '', pathMatch: 'full', redirectTo: 'home' },
    ],
  },
  { path: '**', redirectTo: 'tabs' },
];
