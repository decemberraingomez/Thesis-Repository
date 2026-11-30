/**
 * Author: Andrada, Jim Magnus C.
 * Co-author: Jezreel M. Onos
 * Co-author: December Rain Gomez
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

import { Routes } from '@angular/router';
import { adminGuard } from './guards/admin.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  {
    path: 'home',
    title: 'Home | Thesis Repository',
    loadComponent: () => import('./pages/landing/landing').then((m) => m.Landing),
  },
  {
    path: 'theses',
    title: 'Browse Theses | Thesis Repository',
    loadComponent: () => import('./pages/theses-list/theses-list').then((m) => m.ThesesList),
  },
  {
    path: 'theses/new',
    title: 'Add Thesis | Thesis Repository',
    canActivate: [adminGuard],
    loadComponent: () => import('./pages/thesis-form/thesis-form').then((m) => m.ThesisForm),
  },
  {
    path: 'theses/:id/edit',
    title: 'Edit Thesis | Thesis Repository',
    canActivate: [adminGuard],
    loadComponent: () => import('./pages/thesis-form/thesis-form').then((m) => m.ThesisForm),
  },
  {
    path: 'theses/:id',
    title: 'Thesis Details | Thesis Repository',
    loadComponent: () => import('./pages/thesis-detail/thesis-detail').then((m) => m.ThesisDetail),
  },
  {
    path: 'login',
    title: 'Admin Login | Thesis Repository',
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
  },
  {
    path: '**',
    title: 'Page Not Found | Thesis Repository',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFound),
  },
];
