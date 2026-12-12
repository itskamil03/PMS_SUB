import {
  LayoutDashboard, Building2, Layers, KeyRound, ReceiptText, Gauge, Bell, Users, Settings, CreditCard, BarChart3,
} from 'lucide-react';

/**
 * Sidebar, as in the design mockups: top-level entries, some with expandable sub-items.
 * `module`/`action` tie an entry to a permission. `status` selects a tab of the Licences page.
 */
export const NAV = [
  { id: 'dashboard', label: 'Dashboard', path: '/', icon: LayoutDashboard, exact: true },
  { id: 'companies', label: 'Companies', icon: Building2, module: 'companies', children: [
    { label: 'All Companies', path: '/companies', exact: true },
    { label: 'Add Company', path: '/companies/new', action: 'add' },
  ] },
  { id: 'subscriptions', label: 'Subscriptions', icon: Layers, module: 'subscriptions', children: [
    { label: 'Subscription Plans', path: '/subscriptions/plans' },
    { label: 'Assign Subscription', path: '/subscriptions/assign', action: 'add' },
    { label: 'Renewals & Upgrades', path: '/subscriptions/renewals' },
  ] },
  { id: 'licences', label: 'Licences & Activation', icon: KeyRound, module: 'licences', children: [
    { label: 'Generate Activation Key', path: '/licences/generate', action: 'add' },
    { label: 'All Licences', path: '/licences', exact: true, status: '' },
    { label: 'Active Licences', path: '/licences', status: 'Activated' },
    { label: 'Expired Licences', path: '/licences', status: 'Expired' },
    { label: 'Suspended Licences', path: '/licences', status: 'Suspended' },
    { label: 'Activation History', path: '/licences/history' },
    { label: 'Licence Settings', path: '/licences/settings' },
  ] },
  { id: 'billing', label: 'Billing & Payments', icon: CreditCard, module: 'billing', children: [
    { label: 'Billing Dashboard', path: '/billing', exact: true },
    { label: 'Invoices', path: '/billing/invoices' },
    { label: 'Payments', path: '/billing/payments', exact: true, children: [
      { label: 'All Payments', path: '/billing/payments', exact: true },
      { label: 'Record Payment', path: '/billing/payments/record', action: 'add' },
      { label: 'Update Payment Status', path: '/billing/payments/status', action: 'edit' },
      { label: 'Payment History', path: '/billing/payments/history' },
    ] },
    { label: 'Payment Settings', path: '/billing/settings' },
  ] },
  { id: 'usage', label: 'Usage & Limits', icon: Gauge, module: 'usage', children: [
    { label: 'Usage Dashboard', path: '/usage', exact: true },
    { label: 'Company Usage', path: '/usage/companies' },
    { label: 'Usage Reports', path: '/usage/reports' },
  ] },
  { id: 'notifications', label: 'Notifications', icon: Bell, module: 'notifications', badge: true, children: [
    { label: 'Notification Dashboard', path: '/notifications', exact: true },
    { label: 'All Notifications', path: '/notifications/all' },
    { label: 'Notification Settings', path: '/notifications/settings' },
    { label: 'Templates', path: '/notifications/templates' },
  ] },
  { id: 'reports', label: 'Reports', icon: BarChart3, module: 'subscriptions', children: [
    { label: 'Reports Dashboard', path: '/reports', exact: true },
    { label: 'Subscription Report', path: '/reports/subscriptions' },
    { label: 'Revenue Report', path: '/reports/revenue' },
    { label: 'Licence Report', path: '/reports/licences' },
  ] },
  { id: 'admin', label: 'Admin & Access', icon: Users, module: 'admin', children: [
    { label: 'Dashboard', path: '/admin', exact: true },
    { label: 'Users', path: '/admin/users' },
    { label: 'Roles & Permissions', path: '/admin/roles' },
    { label: 'Access Control', path: '/admin/access' },
    { label: 'Activity Logs', path: '/admin/logs' },
  ] },
  { id: 'settings', label: 'Settings', icon: Settings, module: 'settings', children: [
    { label: 'Settings Dashboard', path: '/settings', exact: true },
    { label: 'Company & Platform', path: '/settings/platform' },
    { label: 'Subscription & Plans', path: '/subscriptions/plans', alias: true },
    { label: 'Billing & Payments', path: '/billing/settings', alias: true },
    { label: 'Integrations', path: '/settings/integrations' },
    { label: 'System Configuration', path: '/settings/system' },
    { label: 'Data & Maintenance', path: '/settings/maintenance' },
  ] },
];

export const isActive = (item, pathname, status = '') => {
  if (!item.path || item.alias) return false; // alias = a second link to a page that already has its own entry
  const pathHit = item.exact ? pathname === item.path : pathname === item.path || pathname.startsWith(`${item.path}/`);
  if (!pathHit) return false;
  if (item.status !== undefined) return (item.status || '') === (status || '');
  return true;
};

const flat = (children, group) => children.flatMap((c) => [{ group, item: c }, ...(c.children ? flat(c.children, group) : [])]);

/** Finds the nav entry (and its group) for a path, for breadcrumbs and page icons. */
export function findNav(pathname) {
  let best = null;
  for (const top of NAV) {
    const entries = top.children ? flat(top.children, top) : [{ group: null, item: top }];
    for (const { group, item } of entries) {
      if (item.path && !item.children && isActive({ ...item, status: undefined }, pathname) && (!best || item.path.length > best.item.path.length)) best = { group, item, top };
    }
  }
  return best;
}
