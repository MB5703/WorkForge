import { Routes } from '@angular/router';
import { RoleId } from './core/auth/auth.models';
import { authGuard, guestGuard, roleGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'login',
    title: 'Sign in · WorkForge',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    // Authenticated layout (header, tabs, notification bell)
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./core/layout/shell').then((m) => m.Shell),
    children: [
      {
        path: 'dashboard',
        title: 'My Leave · WorkForge',
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'leave/approvals',
        title: 'Approvals · WorkForge',
        data: { mode: 'approvals' },
        canActivate: [roleGuard(RoleId.Manager, RoleId.Admin)],
        loadComponent: () => import('./features/leave/approvals/approvals').then((m) => m.Approvals),
      },
      {
        path: 'leave/history',
        title: 'Team History · WorkForge',
        data: { mode: 'history' },
        canActivate: [roleGuard(RoleId.Manager, RoleId.Admin)],
        loadComponent: () => import('./features/leave/approvals/approvals').then((m) => m.Approvals),
      },
      {
        path: 'admin/leave',
        title: 'Leave Admin · WorkForge',
        canActivate: [roleGuard(RoleId.Admin)],
        loadComponent: () => import('./features/admin/leave-admin').then((m) => m.LeaveAdmin),
      },
      {
        path: 'notifications',
        title: 'Notifications · WorkForge',
        loadComponent: () => import('./features/notifications/notifications').then((m) => m.Notifications),
      },
    ],
  },
  { path: '**', redirectTo: 'login' },
];
