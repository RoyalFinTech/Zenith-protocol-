import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
const dashboardCss = readFileSync(resolve(process.cwd(), 'src/dashboard-experience.css'), 'utf8');
const whatsappSvg = readFileSync(resolve(process.cwd(), 'public/whatsapp.svg'), 'utf8');
const financialHeroSvg = readFileSync(resolve(process.cwd(), 'public/zenit-financial-workspace.svg'), 'utf8');
assert.match(financialHeroSvg, /<title id="title">ZENIT financial trading workspace<\/title>/);
assert.match(financialHeroSvg, /USDT/);
assert.match(whatsappSvg, /<path fill="#ffffff" d="/);
assert.match(whatsappSvg, /<title>WhatsApp<\/title>/);

assert.match(html, /function formatWalletAddress\(address\)/);
assert.match(html, /href="https:\/\/wa\.me\/220874071510"/);
assert.match(html, /\+220 874071510/);
assert.match(html, /href="mailto:zenithprotocolwallet@gmail\.com"/);
assert.match(html, /zenithprotocolwallet@gmail\.com/);
assert.doesNotMatch(html, /royalfintechcompany@gmail\.com/);
assert.match(html, /document\.documentElement\.style\.colorScheme=light\?'light':'dark'/);
assert.match(html, /prefers-color-scheme: light/);
assert.match(dashboardCss, /System-wide accessible light theme/);
assert.ok(dashboardCss.includes("Complete daylight palette for legacy member surfaces"));
assert.ok(dashboardCss.includes("html.theme-light #appShell :is(.dash-balance-card"));
assert.ok(dashboardCss.includes("html.theme-light #appShell :is(.sidebar,.topbar,.notification-menu"));
assert.ok(dashboardCss.includes("html.theme-light #appShell :is(.field,.select,input,select,textarea)"));
assert.ok(dashboardCss.includes("html.theme-light #appShell .table-wrap tbody tr:hover"));
assert.ok(dashboardCss.includes("html.theme-light #appShell .site-footer"));

assert.match(dashboardCss, /--bg:#f3f6fb/);
assert.match(dashboardCss, /--text:#172334/);
assert.match(dashboardCss, /--muted:#52657b/);
assert.match(dashboardCss, /html\.theme-light #appShell :is\(p,small,label/);
assert.match(dashboardCss, /\.support-contact-link/);
assert.match(html, /data-action="copy"/);
assert.match(html, /Copy full wallet address/);
assert.doesNotMatch(html, /wallet-address-value" title="\$\{esc\(appState\.wallet\.address\)\}">\$\{esc\(appState\.wallet\.address\)\}/);

assert.doesNotMatch(html, /id="registrationScreen"/, "The legacy registration page must not be shipped");

assert.match(html, /\/api\/packages\/catalog/);
assert.match(html, /Backend package catalog/);
assert.doesNotMatch(html, /packages\.starter\?\.price\?\?\(/);
assert.doesNotMatch(html, /const starterPrice=p\.levels===4\?10:30/);
assert.match(html, /const packageRows=\(p\.packages\|\|\[\]\)\.filter/);
assert.match(html, /packageBreakdownMarkup/);
assert.match(html, /matrix_distribution/);
assert.match(html, /\["starter","growth","elite"\]/);
assert.match(html, /LEVEL DISTRIBUTION/);
assert.match(html, /package-tier-breakdown/);
assert.doesNotMatch(html, /starterPrice|distributionForLevel/);

assert.doesNotMatch(html, /\b20% direct referral, 70% matrix pool and 10% platform administration\b/);

assert.match(html, /leaderboard/);
assert.match(html, /settlement-flow/);
assert.match(html, /settlementFlowMarkup\(\)/);
assert.match(html, /src="\$\{ZENIT_LOGO\}"/);
assert.match(html, /dash-hero/);
assert.match(html, /dash-package-grid/);
assert.match(html, /function dashHeroVisual\(\)/);
assert.match(html, /ZENIT MEMBER CARD/);
assert.match(html, /COMING SOON/);
assert.match(html, /CONNECTED WALLET/);
assert.match(html, /rawAddress\.slice\(0,6\).*rawAddress\.slice\(-4\)/);
assert.match(html, /WALLET NOT CONNECTED/);
assert.match(html, /zenit-card-reflect/);
assert.match(html, /prefers-reduced-motion:reduce/);
assert.doesNotMatch(html, /dash-3d-scene|dash-coin-stack/);
assert.match(html, /function wallet3DVisual\(\)/);
assert.match(html, /wallet-premium-hero/);
assert.match(html, /wallet-3d-stage/);
assert.match(html, /YOUR REFERRAL CODE/);
assert.match(html, /CONTINUE WITH REFERRAL/);
assert.match(html, /This invitation will be linked to your wallet and used for your Starter package sponsor and matrix placement/);

assert.match(html, /data-action="package-preview"/);
assert.match(html, /function withdrawalModal\(\)/);
assert.match(html, /data-action="withdraw-submit"/);
assert.doesNotMatch(html, /const amount=prompt\("Withdrawal amount in USDT"\)/);
assert.doesNotMatch(html, /const address=prompt\("Destination BNB Smart Chain address"\)/);

assert.match(html, /action==="package-preview"/);
assert.match(html, /src="\/zenit-financial-workspace\.svg"/);
assert.match(html, /badge-mark[^>]*><img src="\/zenit-logo\.png/);
assert.match(html, /window\.zenitOpenReturningLogin=openReturningLogin/);
assert.match(html, /function openReturningLogin\(\)[\s\S]*?classList\.remove\("hidden-screen"\)/);
assert.doesNotMatch(html, /VERIFY PIN & OPEN DASHBOARD|CREATE PIN & OPEN DASHBOARD/);
assert.match(html, /data-action="profile-pin-forgot"/);
assert.match(html, /profile-pin-reset-confirm/);
assert.ok(html.includes('/api/auth/pin/reset/request'));
assert.ok(html.includes('/api/auth/pin/reset/verify'));
assert.match(html, /linked private Telegram chat/);
assert.match(html, /This code resets only your withdrawal PIN/);


// Support confirmation page must have syntactically valid inline JavaScript.
// A parse-time failure prevents the submit handler from registering and can
// silently reload/clear the member's form without showing the success modal.
const supportHtml = readFileSync(resolve(process.cwd(), 'contact-admin.html'), 'utf8');
const supportScripts = [...supportHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.ok(supportScripts.length > 0, 'Support page must include its controller script');
assert.doesNotThrow(() => new vm.Script(supportScripts.at(-1)[1]), 'Support page controller must parse before registering form and modal handlers');
assert.match(supportHtml, /id="supportSuccess" class="success-overlay hidden"/);
assert.match(supportHtml, /id="successTitle">Thank you for contacting Zenith Protocol/);
assert.match(supportHtml, /respond within 24 hours/);
assert.match(supportHtml, /classList\.remove\('hidden'\)/);


// Dashboard activation notice must remain fully visible in the lower-left
// workspace area on desktop, adapt to mobile safe areas, and scroll when tall.
assert.match(html, /\.package-status-dock\{position:fixed;left:calc\(var\(--sidebar\) \+ 20px\)/);
assert.match(html, /max-height:calc\(100dvh - 32px/);
assert.match(html, /overscroll-behavior:contain/);
assert.match(html, /aria-label="Hide"/);
assert.match(html, /@media\(max-width:820px\)\{\.package-status-dock\{left:12px;right:12px/);

// Live wallet/backend states use a pulsing green indicator in both themes.
assert.match(html, /\.status-dot-live\{background:#35e879!important/);
assert.match(html, /@keyframes zenit-status-pulse/);
assert.match(html, /WALLET CONNECTED/);
assert.match(html, /BACKEND SYNCED/);
assert.match(html, /walletReady\?"status-dot-live":""/);
assert.match(html, /backendReady\?"status-dot-live":""/);

assert.match(html, /notification-count-badge/);
assert.match(html, /topbarNotificationCount/);
assert.match(html, /publicNotificationCount/);
assert.match(html, /unread>99\?"99\+"/);
assert.match(html, /zenitHideTransactionPopupsV1/);
assert.match(html, /transaction-popup-toggle/);
assert.match(html, /zenitDismissedPackageStatusesV1/);
assert.match(html, /zenitDismissedWithdrawalStatusesV1/);
assert.match(html, /Don’t show this package update again/);
assert.match(html, /Don’t show this withdrawal update again/);
assert.match(html, /async function downloadPdfStatement\(\)/);
assert.match(html, /application\/pdf/);
assert.match(html, /Zenit-Protocol-Transaction-Statement-/);
assert.match(html, /\/Width "\+logoWidth\+" \/Height "\+logoHeight\+"/);
assert.doesNotMatch(html, /zenit-transactions\.csv/);
assert.match(html, /\/api\/me\/profile\/avatar/);
for (const id of ["zenitWithdrawalStatusController", "zenitPackageStatusController"]) {
  const match = html.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)<\\/script>'));
  assert.ok(match, id + " must be present");
  assert.doesNotThrow(() => new vm.Script(match[1]), id + " controller must parse");
}
const pdfStart = html.indexOf("async function downloadPdfStatement()");
const pdfEnd = html.indexOf("\n\n    loadReferralState();", pdfStart);
assert.ok(pdfStart >= 0 && pdfEnd > pdfStart, "PDF statement function must be complete");
assert.doesNotThrow(() => new vm.Script(html.slice(pdfStart, pdfEnd)), "PDF statement generator must parse");

assert.match(html, /payoutText=payout===null\?"—":\(Math\.abs\(payout\*100-Math\.round\(payout\*100\)\)/);
assert.match(html, /payout\.toFixed\(3\)/);

assert.match(html, /\.matrix-architecture-grid\{display:grid;grid-template-columns:minmax\(0,1fr\);gap:14px\}/);


// Demo dashboard identity, earnings split, upload and 2x4 tier filter regression coverage.
const dashboardRoute = readFileSync(resolve(process.cwd(), "../backend/src/routes/dashboard.ts"), "utf8");
const memberRoute = readFileSync(resolve(process.cwd(), "../backend/src/routes/me.ts"), "utf8");
assert.match(dashboardRoute, /direct_earned/);
assert.match(dashboardRoute, /level_earned/);
assert.match(dashboardRoute, /reference like '%:direct:%'/);
assert.match(dashboardRoute, /reference like '%:matrix:%'/);
assert.match(memberRoute, /router\.put\('\/profile\/avatar'/);
assert.match(memberRoute, /update app_users set avatar_url=\$1/);
assert.match(html, /DIRECT EARNINGS/);
assert.match(html, /LEVEL EARNINGS/);
assert.match(html, /TOTAL EARNINGS/);
assert.match(html, /dash-member-identity/);
assert.match(html, /ID No\./);
assert.match(html, /topAvatar\.innerHTML=avatarFace/);
assert.match(html, /sideAvatar\.innerHTML=avatarFace/);
assert.doesNotMatch(html, /topAvatar\.textContent=initials/);
assert.doesNotMatch(html, /sideAvatar\.textContent=initials/);
assert.match(html, /id="profilePhotoButton" data-action="profile-photo-pick"/);
assert.match(html, /file\.size>12\*1024\*1024/);
assert.match(html, /ctx\.drawImage\(image,Math\.round\(\(420-w\)\/2\)/);
assert.match(html, /id="tierSelect"/);
assert.match(html, /tierFilter=String\(\$\("#tierSelect"\)/);
assert.match(html, /matrix-you-marker/);
assert.match(dashboardCss, /dash-earnings-highlights/);
assert.match(dashboardCss, /matrix-tier-summary/);

assert.match(html, /const ownPosition=getMatrix\(\)\.find\(node=>node\.participant==="Assigned member"\)/);

assert.match(html, /Your membership, your matrix, all in one clear view\./);
assert.match(html, /All balances and activity shown here belong to the demo environment\./);

assert.match(html, /function usdt\(value\)\{return Number\.isFinite\(Number\(value\)\)\?Number\(value\)\.toFixed\(2\):"0\.00";\}/);
assert.match(html, /usdt\(appState\.earnings\.direct\)/);
assert.match(html, /usdt\(appState\.earnings\.level\)/);
assert.match(html, /usdt\(appState\.earnings\.total\)/);
