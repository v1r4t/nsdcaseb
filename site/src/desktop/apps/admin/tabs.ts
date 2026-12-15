import { lazy } from 'react';
import type { ComponentType, LazyExoticComponent } from 'react';
import type { PanelProps } from '../../../components/admin/AdminOverview';

/**
 * Shared by the standalone `/admin-console.html` page and the native 98
 * Control Panel inside the desktop. Keep the tab ids, labels and order here.
 */
export const ADMIN_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'events', label: 'Events' },
  { id: 'registrations', label: 'Registrations' },
  { id: 'recruitment', label: 'Recruitment' },
  { id: 'email', label: 'Email' },
  { id: 'projects', label: 'Projects' },
  { id: 'media', label: 'Gallery' },
  { id: 'content', label: 'Content' },
  { id: 'accounts', label: 'Accounts' },
] as const;

export type AdminTabId = (typeof ADMIN_TABS)[number]['id'];

type PanelComponent = ComponentType<PanelProps>;

export const ADMIN_PANELS: Record<AdminTabId, LazyExoticComponent<PanelComponent>> = {
  overview: lazy(() => import('../../../components/admin/AdminOverview')),
  events: lazy(() => import('../../../components/admin/AdminEvents')),
  registrations: lazy(() => import('../../../components/admin/AdminRegistrations')),
  recruitment: lazy(() => import('../../../components/admin/AdminRecruitment')),
  email: lazy(() => import('../../../components/admin/AdminEmail')),
  projects: lazy(() => import('../../../components/admin/AdminProjects')),
  media: lazy(() => import('../../../components/admin/AdminMedia')),
  content: lazy(() => import('../../../components/admin/AdminContent')),
  accounts: lazy(() => import('../../../components/admin/AdminAccounts')),
};
