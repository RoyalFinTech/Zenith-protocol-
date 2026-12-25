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
const publicNotificationsPage = readFileSync(fileURLToPath(new URL('../../frontend/notifications.html', import.meta.url)), 'utf8');
const memberContactPage = readFileSync(fileURLToPath(new URL('../../frontend/contact-admin.html', import.meta.url)), 'utf8');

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


describe('public communication and notification controls', () => {
  it('exposes general announcements and member support endpoints', () => {
    expect(adminRouteSource).toContain("router.post('/notifications'");
    expect(adminRouteSource).toContain("mode==='general'");
    expect(adminRouteSource).toContain("notification.personal_sent");
    expect(adminRouteSource).toContain("insert into notifications(user_id,title,message)");
    expect(adminRouteSource).toContain("Only Super Admin or Admin can publish general announcements");
    expect(adminRouteSource).toContain("router.get('/support-messages'");
    expect(adminRouteSource).toContain("router.patch('/support-messages/:messageId'");
    expect(serverSource).toContain("app.use('/api/public',publicRoutes)");
  });
  it('keeps notification pages separate from dropdown UI and provides a public top bell', () => {
    const publicHtml = readFileSync(fileURLToPath(new URL('../../frontend/index.html', import.meta.url)), 'utf8');
    expect(publicHtml).toContain('id="publicNotificationBell"');
    expect(publicHtml).toContain('id="publicTopbarBell"');
    expect(publicHtml).toContain('href="/notifications.html"');
    expect(publicHtml).not.toContain('id="notificationMenu"');
    expect(publicHtml).toContain('zenitReadAnnouncementsV1');
    expect(publicNotificationsPage).toContain('/api/public/announcements');
    expect(publicNotificationsPage).toContain('Contact support');
    expect(memberContactPage).toContain('/api/me/support-messages');
    expect(memberContactPage).toContain('Feedback or review');
  });
  it('includes admin notification and support inbox pages with sign out in the hamburger menu', () => {
    expect(html).toContain('data-tab="notifications"');
    expect(html).toContain('data-tab="support"');
    expect(html).toContain('id="menuSignout"');
    expect(html).toContain('🚪 Sign out');
    expect(html).toContain('notificationComposer');
    expect(html).toContain('data-support-save');
  });
});
