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
const configSource = readFileSync(fileURLToPath(new URL('../src/config.ts', import.meta.url)), 'utf8');
const telegramServiceSource = readFileSync(fileURLToPath(new URL('../src/services/telegram.ts', import.meta.url)), 'utf8');
const telegramRouteSource = readFileSync(fileURLToPath(new URL('../src/routes/telegram.ts', import.meta.url)), 'utf8');
const authRouteSource = readFileSync(fileURLToPath(new URL('../src/routes/auth.ts', import.meta.url)), 'utf8');
const telegramMigrationSource = readFileSync(fileURLToPath(new URL('../../supabase/migrations/20261226230000_telegram_member_companion.sql', import.meta.url)), 'utf8');

describe('admin portal static application', () => {
  it('provides an optional wallet-linked Telegram companion without replacing wallet authentication', () => {
    expect(notificationPage).toContain('id="telegram"');
    expect(notificationPage).toContain('Link Telegram');
    expect(notificationPage).toContain('Wallet signatures remain your sign-in method');
    expect(memberRouteSource).toContain("router.post('/telegram/link'");
    expect(memberRouteSource).toContain("createHash('sha256')");
    expect(memberRouteSource).toContain("randomBytes(32)");
    expect(telegramRouteSource).toContain('x-telegram-bot-api-secret-token');
    expect(telegramServiceSource).toContain('enqueueTelegramAnnouncement');
    expect(telegramServiceSource).toContain('startTelegramOutboxWorker');
    expect(telegramServiceSource).toContain('/referral');
    expect(telegramServiceSource).toContain('/notifications');
    expect(telegramMigrationSource).toContain('enable row level security');
    expect(telegramMigrationSource).toContain('revoke all on table public.telegram_member_links');
    expect(configSource).toContain('TELEGRAM_BOT_TOKEN');
    expect(configSource).toContain('TELEGRAM_WEBHOOK_SECRET');
    expect(html).toContain('Telegram linked members');
    expect(html).toContain('Failed Telegram deliveries');
    expect(adminRouteSource).toContain('telegram_failed');
    expect(memberRouteSource).toContain("delete from telegram_outbox where user_id=$1 and status in ('pending','sending')");
    expect(telegramServiceSource).toContain('delete from telegram_webhook_updates');
  });

  it('uses the current wallet session for notification push controls', () => {
    const enable = notificationPage.match(/async function enablePush\(\)\{([\s\S]*?)\}async function testPush/)?.[1] ?? '';
    const disable = notificationPage.match(/async function disablePush\(\)\{([\s\S]*?)\}async function telegramApi/)?.[1] ?? '';
    expect(enable).toContain("Authorization:'Bearer '+getToken()");
    expect(disable).toContain("Authorization:'Bearer '+getToken()");
    expect(enable).not.toContain("Authorization:'Bearer '+token");
    expect(disable).not.toContain("Authorization:'Bearer '+token");
  });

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
    expect(adminRouteSource).toContain("req.query.granularity??\u0027day\u0027");
    expect(adminRouteSource).toContain("date_trunc($2,created_at)");
    expect(adminRouteSource).toContain("type='deposit'");
    expect(adminRouteSource).toContain("from chain_settlement_evidence where observed_at");
    expect(html).toContain('Member growth');
    expect(html).toContain('Completed deposit trend');
    expect(html).toContain('Settlement evidence activity');
    expect(html).toContain('id="chartGranularity"');
    expect(html).toContain('Weekly');
    expect(html).toContain('Yearly');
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
    expect(adminRouteSource).toContain("p.active as program_enabled,count(n.id)");
    expect(html).toContain("Locked · Coming soon");
    expect(html).toContain('<svg viewBox="0 0 24 24" width="16" height="16"');
    expect(adminRouteSource).toContain("canFinancial?query(`select icon,title,description,status,occurred_at from activity_events");
    expect(adminRouteSource).toContain("query(`select icon,title,status,occurred_at from activity_events");
    expect(adminRouteSource).toContain("...(ledger?{ledger:ledger.rows}:{})");
    expect(adminRouteSource).not.toContain("as earned from app_users u left join matrix_memberships");
    expect(adminRouteSource).toContain("...(revenue?{revenue:revenue.rows[0]}:{})");
    expect(adminRouteSource).toContain("...(dailyRevenue?{dailyRevenue:dailyRevenue.rows}:{})");
    expect(script).toContain('const canRevenue=["super_admin","admin","finance","compliance"].includes(admin?.role)');
    expect(script).toContain('const canWithdrawals=["super_admin","admin","finance","compliance","operations"].includes(admin?.role)');
    expect(script).toContain('const revenuePanel=canRevenue?');
    expect(script).toContain('const canMemberFinancial=!!d.summary,canMemberPurchases=Array.isArray(d.purchases),canMemberMatrix=Array.isArray(d.matrix)');
    expect(script).toContain('const principalPanel=canMemberFinancial&&d.principal?');
    expect(adminRouteSource).toContain('principalHistory:principalHistory.rows');
    expect(adminRouteSource).toContain('principal:principalSummary.rows[0]');
    expect(adminRouteSource).toContain('principalAccounting:principalAccounting.rows[0]');
    expect(adminRouteSource).toContain("entry_type='activation_refund'");
    expect(script).toContain('["Verified member deposits",money(d.principalAccounting?.total_deposited)]');
    expect(script).toContain('Member principal is tracked separately from platform revenue and treasury wallet balances.');
    expect(script).toContain('const financialPanels=canMemberFinancial?');
    expect(script).not.toContain('money(x.earned),esc(x.account_status');
  });

  it('keeps the portal responsive and Super Admin actions role-gated in the UI', () => {
    expect(html).toContain('@media(max-width:900px)');
    expect(html).toContain('admin?.role==="super_admin"');
    expect(html).toContain('Member access changes are restricted to the Super Admin');
  });
});


describe('member support screenshot and admin notification usability', () => {
  it('keeps screenshot uploads bounded and private', () => {
    expect(memberRouteSource).toContain("attachments.length>3");
    expect(memberRouteSource).toContain("4*1024*1024");
    expect(memberRouteSource).toContain("member_support_attachments");
    expect(adminRouteSource).toContain("router.get('/support-messages/:messageId/attachments/:attachmentId'");
    expect(adminRouteSource).toContain("Support attachment access denied");
    expect(adminRouteSource).toContain("Cache-Control','private, no-store");
    expect(serverSource).toContain("express.json({limit:'20mb'})");
    expect(contactPage).toContain('id="screenshots"');
    expect(contactPage).toContain('image/jpeg,image/png,image/webp');
  });

  it('makes admin notification and support review controls actionable', () => {
    expect(html).toContain('id="adminNotificationBell"');
    expect(html).toContain('data-scroll-target="adminNotificationHistory"');
    expect(html).toContain('data-open-tab="support"');
    expect(html).toContain('data-notification-view');
    expect(html).toContain('data-support-attachment');
    expect(adminRouteSource).toContain('member_support_attachments');
  });

  it('provides a bounded Telegram FAQ and optional official-channel announcements', () => {
    expect(configSource).toContain('TELEGRAM_CHANNEL_ID');
    expect(configSource).toContain('telegramChannelId');
    expect(telegramServiceSource).toContain('publishTelegramChannelAnnouncement');
    expect(telegramServiceSource).toContain('getChatMember');
    expect(telegramServiceSource).toContain('can_post_messages');
    expect(telegramServiceSource).toContain('isTelegramChannelMember');
    expect(telegramServiceSource).toContain('Join official Zenith Protocol channel');
    expect(telegramServiceSource).toContain('Please join the official Zenith Protocol channel before using the companion bot');
    expect(adminRouteSource).toContain('getTelegramChannelStatus()');
    expect(html).toContain('Official channel:');
    expect(telegramServiceSource).toContain('answerKnownFaq');
    expect(telegramServiceSource).toContain("command:'faq'");
    expect(telegramServiceSource).toContain('ZENITH PROTOCOL IS NOT RESPONSIBLE FOR WALLET RECOVERY');
    expect(telegramServiceSource).toContain('secret phrase, secret key, private key, wallet password or withdrawal PIN');
    expect(telegramServiceSource).toContain('I will not guess about account balances');
    expect(adminRouteSource).toContain('publishTelegramChannelAnnouncement(title,body)');
    expect(telegramServiceSource).toContain('Wallet signatures remain the only sign-in method');
  });

  it('keeps wallet-only sign-in while delivering withdrawal PIN recovery through linked Telegram', () => {
    expect(authRouteSource).toContain("router.post('/pin/reset/request', requireAuth");
    expect(authRouteSource).toContain("router.post('/pin/reset/verify', requireAuth");
    expect(authRouteSource).toContain("sendTelegramPinRecoveryCode(linked.telegram_chat_id,code)");
    expect(authRouteSource).toContain("purpose:'withdrawal_pin_only'");
    expect(authRouteSource).toContain("interval '10 minutes'");
    expect(authRouteSource).toContain("attempts>=5");
    expect(authRouteSource).toContain("from telegram_member_links where user_id=$1");
    expect(authRouteSource).toContain("router.post('/pin/change', requireAuth");
    expect(telegramServiceSource).toContain("sendTelegramPinRecoveryCode");
    expect(telegramServiceSource).toContain("It only resets your withdrawal PIN");
    expect(authRouteSource).not.toContain('sendWhatsAppPinResetCode');
    expect(publicHtml).toContain('/api/auth/pin/reset/request');
    expect(publicHtml).toContain('/api/auth/pin/reset/verify');
  });
});
