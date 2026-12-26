import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const portalPath = fileURLToPath(new URL('../../admin-portal/index.html', import.meta.url));
const html = readFileSync(portalPath, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '';
const adminRouteSource = readFileSync(fileURLToPath(new URL('../src/routes/admin-portal.ts', import.meta.url)), 'utf8');
const serverSource = readFileSync(fileURLToPath(new URL('../src/server.ts', import.meta.url)), 'utf8');
const adminAlertServiceSource = readFileSync(fileURLToPath(new URL('../src/services/admin-alerts.ts', import.meta.url)), 'utf8');
const publicHtml = readFileSync(fileURLToPath(new URL('../../frontend/index.html', import.meta.url)), 'utf8');
const notificationPage = readFileSync(fileURLToPath(new URL('../../frontend/notifications.html', import.meta.url)), 'utf8');
const contactPage = readFileSync(fileURLToPath(new URL('../../frontend/contact-admin.html', import.meta.url)), 'utf8');
const publicRouteSource = readFileSync(fileURLToPath(new URL('../src/routes/public.ts', import.meta.url)), 'utf8');
const memberRouteSource = readFileSync(fileURLToPath(new URL('../src/routes/me.ts', import.meta.url)), 'utf8');

describe('admin portal static application', () => {
  it('contains a syntactically valid browser application script', () => {
    expect(script.length).toBeGreaterThan(1000);
    expect(() => new Script(script, { filename: 'admin-portal/index.html' })).not.toThrow();
  });

  it('exposes member access, revenue analysis, and read-only blockchain monitoring', () => {
    expect(html).toContain('data-member-access');
    expect(html).toContain('data-member-view');
    expect(html).toContain('Member profile');
    expect(html).toContain('/users/');
    expect(html).toContain('Daily accrued platform revenue');
    expect(html).toContain('/chain-health');
    expect(html).toContain('data-tab="transactions"');
    expect(html).toContain('/transactions?limit=500');
    expect(adminRouteSource).toContain("router.get('/transactions'");
    expect(adminRouteSource).toContain('from ledger_transactions lt join app_users');
    expect(adminRouteSource).toContain('from package_purchases pp join app_users');
    expect(adminRouteSource).toContain('from withdrawal_requests w join app_users');
    expect(html).toContain('On-chain transaction lookup');
    expect(html).toContain('Wallet address transaction history');
    expect(html).toContain('/chain-address/');
    expect(adminRouteSource).toContain("router.get('/chain-address/:address/history'");
    expect(adminRouteSource).toContain("fetchAccountHistory('txlist')");
    expect(adminRouteSource).toContain("fetchAccountHistory('txlistinternal')");
    expect(adminRouteSource).toContain("fetchAccountHistory('tokentx')");
    expect(configSource).toContain('BSC_SCAN_API_KEY');
    expect(html).toContain('/chain-transaction/');
    expect(adminRouteSource).toContain("router.get('/chain-transaction/:hash'");
    expect(adminRouteSource).toContain("router.get('/notifications'");
    expect(adminRouteSource).toContain("router.post('/notifications'");
    expect(adminRouteSource).toContain("router.get('/support-messages'");
    expect(adminRouteSource).toContain("router.post('/support-messages/:messageId/reply'");
    expect(serverSource).toContain("app.use('/api/public',publicRoutes)");
    expect(adminRouteSource).toContain('getTransactionReceipt');
    expect(adminRouteSource).toContain("mode:'read-only'");
    expect(html).toContain('In-app alerts & operations');
    expect(html).toContain('/alerts?limit=150');
    expect(html).toContain('Acknowledge');
    expect(html).toContain('Resolve');
    expect(html).toContain('Save assignment');
    expect(html).toContain('canManageAlerts');
    expect(html).toContain('Read-only alert access for this staff role.');
    expect(html).toContain('/alert-assignees');
    expect(adminRouteSource).toContain('assigned_to_email');
    expect(adminRouteSource).toContain('Assigned staff member');
    expect(adminRouteSource).toContain('alert.assigned');
    expect(adminRouteSource).toContain('Resolved alerts cannot be reassigned');
    expect(adminAlertServiceSource).toContain('settlement evidence needs investigation');
    expect(adminAlertServiceSource).toContain('withdrawal-queue-monitor');
    expect(html).toContain('Blockchain settlement evidence');
    const badgeSource = script.slice(script.indexOf('async function refreshAlertBadge'), script.indexOf('function showError'));
    expect(badgeSource).not.toContain('api("/chain-health")');
    expect(serverSource).toContain('startAdminAlertMonitor()');
    const alertsRoute = adminRouteSource.slice(adminRouteSource.indexOf("router.get('/alerts'"), adminRouteSource.indexOf("router.patch('/alerts/:alertId'"));
    expect(alertsRoute).not.toContain('from withdrawal_requests');
    expect(alertsRoute).not.toContain('from chain_settlement_evidence');
  });

  it('publishes announcements, member notifications and wallet-authenticated support with explicit UI routes', () => {
    expect(html).toContain('data-tab="notifications"');
    expect(html).toContain('data-tab="support"');
    expect(html).toContain('notificationComposer');
    expect(html).toContain('data-support-save');
    expect(html).toContain('data-support-reply-send');
    expect(publicHtml).toContain('id="publicNotificationBell"');
    expect(publicHtml).toContain('href="/notifications.html"');
    expect(publicHtml).toContain('id="publicMenuPanel"');
    expect(publicHtml).not.toContain('id="notificationMenu"');
    expect(notificationPage).toContain('/api/public/announcements');
    expect(notificationPage).toContain('/api/me/notifications');
    expect(contactPage).toContain('/api/me/support-messages');
    expect(() => new Script(notificationPage.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '', { filename: 'frontend/notifications.html' })).not.toThrow();
    expect(notificationPage).toContain('Enable phone alerts');
    expect(notificationPage).toContain('/api/me/push/subscriptions');
    expect(publicRouteSource).toContain("router.get('/announcements'");
    expect(memberRouteSource).toContain("router.post('/support-messages'");
    expect(memberRouteSource).toContain('router.use(requireAuth)');
    expect(adminRouteSource).toContain("router.post('/support-messages/:messageId/reply'");
  });

  it('limits dashboard and chart payloads to the signed-in staff permissions', () => {
    expect(adminRouteSource).toContain("hasAdminPermission(role,'revenue.read')");
    expect(adminRouteSource).toContain("hasAdminPermission(role,'withdrawals.read')");
    expect(adminRouteSource).toContain("hasAdminPermission(role,'matrix.read')");
    expect(adminRouteSource).toContain("hasAdminPermission(role,'audit.read')");
    expect(adminRouteSource).toContain("hasAdminPermission(req.admin!.role,'members.financial.read')");
    expect(adminRouteSource).toContain("canFinancial?query(");
    expect(adminRouteSource).toContain("canPurchases?query(");
    expect(adminRouteSource).toContain("canMatrix?query(");
    expect(adminRouteSource).toContain("canFinancial?query(`select icon,title,description,status,occurred_at from activity_events");
    expect(adminRouteSource).toContain("query(`select icon,title,status,occurred_at from activity_events");
    expect(adminRouteSource).toContain("...(ledger?{ledger:ledger.rows}:{})");
    expect(adminRouteSource).not.toContain("as earned from app_users u left join matrix_memberships");
    expect(adminRouteSource).toContain("...(revenue?{revenue:revenue.rows[0]}:{})");
    expect(adminRouteSource).toContain("...(dailyRevenue?{dailyRevenue:dailyRevenue.rows}:{})");
    expect(script).toContain('const canRevenue=["super_admin","admin","finance","compliance"].includes(admin?.role)');
    expect(script).toContain('const canWithdrawals=["super_admin","admin","finance","compliance","operations"].includes(admin?.role)');
    expect(script).toContain('const revenuePanel=canRevenue?');
    expect(script).toContain('const canMemberFinancial=["super_admin","admin","compliance"].includes(admin?.role)');
    expect(script).toContain('canMemberPurchases=["super_admin","admin","support","finance","compliance","operations"].includes(admin?.role)');
    expect(script).toContain('canMemberMatrix=["super_admin","admin","compliance","operations"].includes(admin?.role)');
    expect(script).toContain('const financialPanels=canMemberFinancial?');
    expect(script).not.toContain('money(x.earned),esc(x.account_status');
  });

  it('keeps the portal responsive and Super Admin actions role-gated in the UI', () => {
    expect(html).toContain('@media(max-width:900px)');
    expect(html).toContain('admin?.role==="super_admin"');
    expect(html).toContain('Member access changes are restricted to the Super Admin');
  });
});
