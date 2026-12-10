import { lazy } from 'react';
import { CUSTODY_PAGE_TITLE } from './lib/constants';

const AssetsPage = lazy(() => import('./pages/AssetsPage'));

export const appRoutes = [
  {
    path: '/', navLabel: 'Overview', title: 'Operations Dashboard', eyebrow: 'StarPlus Energy • Inventory portal',
    Page: lazy(() => import('./pages/OverviewPage')),
  },
  {
    path: '/assets', navLabel: 'Assets', title: 'Asset Register', eyebrow: 'Hardware & equipment register',
    Page: AssetsPage, countKey: 'assets',
  },
  {
    path: '/mes', navLabel: 'MES', title: 'MES', eyebrow: 'Manufacturing equipment register',
    Page: AssetsPage, pageProps: { mes: true }, countKey: 'mes',
  },
  {
    path: '/loans', navLabel: CUSTODY_PAGE_TITLE, title: CUSTODY_PAGE_TITLE, eyebrow: 'Employee assignments & traveler pickup schedule',
    description: 'Manage employee laptop assignments and business-traveler equipment checkouts together, with shared pickup schedules, handovers, and returns. Click any row to view details.',
    Page: lazy(() => import('./pages/LoansPage')),
  },
  {
    path: '/calendar', aliases: ['/in-out-calendar'], navLabel: 'In & Out Calendar', title: 'In & Out Calendar', eyebrow: 'Equipment checkout & return schedule',
    Page: lazy(() => import('./pages/CalendarPage')),
  },
  {
    path: '/business-travelers', aliases: ['/travelers'], navLabel: 'Business Travelers', title: 'Business Travelers', eyebrow: 'Field deployments & mobile workforce',
    Page: lazy(() => import('./pages/BusinessTravelersPage')), countKey: 'travelers',
  },
  {
    path: '/directory', navLabel: 'Directory', title: 'Asset & Organization Directory', eyebrow: 'Reference lists & organization data',
    Page: lazy(() => import('./pages/DirectoryPage')),
  },
  {
    path: '/exchange', navLabel: 'Data Exchange', title: 'Data Exchange', eyebrow: 'Import & export',
    Page: lazy(() => import('./pages/ExchangePage')),
  },
  {
    path: '/backups', navLabel: 'Backup & Restore', title: 'Backup & Restore', eyebrow: 'Administration',
    Page: lazy(() => import('./pages/BackupsPage')), adminOnly: true,
  },
  {
    path: '/users', navLabel: 'User Management', title: 'User Management', eyebrow: 'Administration',
    Page: lazy(() => import('./pages/UsersPage')), adminOnly: true,
  },
  {
    path: '/profile', title: 'My Account', eyebrow: 'My account',
    Page: lazy(() => import('./pages/ProfilePage')),
  },
  {
    path: '/patch-history', aliases: ['/changelog'], title: 'Patch History & Release Notes', eyebrow: 'System releases & changelog',
    Page: lazy(() => import('./pages/PatchHistoryPage')),
  },
];

export function currentAppRoute(pathname) {
  const path = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  return appRoutes.find((route) => route.path === path || route.aliases?.includes(path));
}
