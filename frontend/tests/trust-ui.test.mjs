import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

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
assert.match(html, /const starter=\(p\.packages\|\|\[\]\)\.find/);
assert.match(html, /matrix_distribution/);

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
assert.doesNotMatch(html, /zenit:pin-required|loginPinSubmit|forgotPinDuringChallenge/);
assert.match(html, /Your wallet is your member identity/);
assert.match(html, /Email confirmation is not required/);
assert.doesNotMatch(html, /Create your member identity and verify email/i);
assert.match(html, /WITHDRAWAL SECURITY/);
assert.ok(html.includes('<div class="splash-logo"><img src="/zenit-logo.png?zenit-official-20260928" data-logo alt="Zenit Protocol logo"></div>'));
assert.match(html, /POWERED BY ROYAL FINTECH/);
assert.doesNotMatch(html, /biometric|passkey|PublicKeyCredential|webauthn|zenitEnrollBiometric/i);
assert.ok(!html.includes("navigator.credentials"));
assert.doesNotMatch(html, /Professional woman|photo-1494790108377-be9c29b29330|photo-1762341121210|photo-1551288049-bebda4e38f71|photo-1556761175-b413da4baf72|photo-1556761175-4b46a572b786/);
assert.ok(html.includes('Publish readiness synchronously so routing never waits on a timer'));
assert.ok(!html.includes('const hasSession=Boolean(localStorage.getItem("zenitToken"))'));
assert.ok(html.includes('fetch(`${backendBase()}/api/me`'));
assert.doesNotMatch(html, /response\.getPublicKey\?\(\)/);
assert.doesNotMatch(html, /showVerificationSentModal/);
assert.doesNotMatch(html, /modalVerificationTimer/);
assert.doesNotMatch(html, /api\/auth\/register\/resend/);
assert.doesNotMatch(html, /FORGOT YOUR PIN\? GET ACCESS HELP/);
assert.match(html, /api\/auth\/pin\/reset\/request/);
assert.match(html, /api\/auth\/pin\/reset\/verify/);
assert.doesNotMatch(html, /SEND VERIFICATION EMAIL/);
assert.match(html, /function internationalWhatsAppValid\(value\)/);
assert.doesNotMatch(html, /EMAIL VERIFICATION/);
assert.doesNotMatch(html, /email_verified/);
assert.doesNotMatch(html, /email_verification/);
assert.doesNotMatch(html, /zenitPendingRegistrationDraft",JSON\.stringify\(\{[^}]*pin/);


assert.match(html, /aria-expanded="false" aria-controls="sidebar"/);
assert.match(html, /document\.addEventListener\("click",async e=>\{/);
assert.match(html, /@media \(max-width:820px\)\s*\{\s*\.mobile-menu \{ display:grid; flex:0 0 auto; \}/);
assert.match(html, /if\(e\.key==="Escape"&&window\.innerWidth<=820/);

assert.match(html, /data-action="compact-toggle"/);
assert.match(html, /data-action="activity-toggle"/);
const staticActions = [...html.matchAll(/data-action="([a-z0-9-]+)"/g)].map(match => match[1]);
const handledActions = new Set([...html.matchAll(/action===["']([a-z0-9-]+)["']/g)].map(match => match[1]));
for (const action of staticActions) {
  if (action === "registration-submit") {
    assert.match(html, /getElementById\("registrationForm"\)\?\.addEventListener\("submit"/);
    continue;
  }
  assert.ok(handledActions.has(action), "No click handler branch found for data-action="+action);
}
assert.match(html, /data-action="motion-toggle"/);
assert.match(html, /data-density="compact"/);
assert.match(html, /data-reduced-motion="true"/);
assert.match(html, /html\[data-reduced-motion="true"\] \.splash:not\(\.done\) \{ animation: splash-emergency-exit \.6s linear 2.2s forwards !important; \}/, "Reduced-motion preferences must not disable the splash emergency exit");


const inlineScripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(match => !match[1].toLowerCase().includes("src="))
  .map(match => match[2])
  .filter(Boolean);

assert.ok(inlineScripts.length >= 3, "Expected the application inline scripts to be present");
for (const [index, script] of inlineScripts.entries()) {
  assert.doesNotThrow(() => new Function(script), "Inline frontend script "+index+" must parse");
}

const expectedBackendPaths = [
  "/config/public",
  "/api/dashboard/summary",
  "/api/dashboard/team",
  "/api/dashboard/matrix/2x4",
  "/api/dashboard/matrix/2x6",
  "/api/dashboard/leaderboard",
  "/api/dashboard/referrals",
  "/api/me",
  "/api/me/profile",
  "/api/auth/register/request",
  "/api/auth/pin/reset/request",
  "/api/auth/pin/reset/verify",
  "/api/me/notifications",
  "/api/me/notifications/read-all",
  "/api/me/preferences",
  "/api/me/push/subscriptions",
  "/api/packages/catalog",
  "/api/transactions",
  "/api/transactions/withdrawals"
];
for (const route of expectedBackendPaths) {
  assert.match(html, new RegExp(route.replaceAll("/", "\\/")), "Frontend must retain backend route "+route);
}


assert.match(html, /http:\/\/royalfintechwebsite\.onrender\.com/);
assert.match(html, /class="royalfintech-link"/);
assert.match(html, /Built and powered by <a class="royalfintech-link"/);
assert.doesNotMatch(html, /data-page="admin"/, "Staff admin must not appear in member workspace navigation");
assert.match(html, /Expanded member matrix: give the actual placement diagram the full workspace width/);
assert.match(html, /\.matrix-breakdown\{display:grid!important;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);


const adminPortal = readFileSync(resolve(process.cwd(), '../admin-portal/index.html'), 'utf8');
assert.match(adminPortal, /\/api\/admin-portal/);
assert.match(adminPortal, /sessionStorage\.setItem\("zenitAdminPortalToken"/);
assert.match(adminPortal, /\/overview/);
assert.match(adminPortal, /\/withdrawals/);
assert.match(adminPortal, /\/audit/);
assert.match(adminPortal, /const esc=v=>/, "Admin portal must escape backend values before rendering");
assert.match(adminPortal, /credentials/);
assert.doesNotMatch(adminPortal, /service_role|DATABASE_URL|SUPABASE_SERVICE_ROLE_KEY/i);
const adminScripts = [...adminPortal.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(match => match[1]);
assert.equal(adminScripts.length, 1, "Dedicated admin portal must have one application script");
assert.doesNotThrow(() => new Function(adminScripts[0]), "Admin portal script must parse");
assert.match(adminPortal, /data-tab="staff"/, "Admin portal must expose the staff-management tab");
assert.match(adminPortal, /function applyRoleVisibility\(\)/, "Admin navigation must be filtered by the authenticated role");
assert.match(adminPortal, /Only the Super Admin can manage staff accounts/, "Staff screen must guard non-root roles");
assert.match(adminPortal, /\/staff\/audit/, "Staff screen must load its dedicated audit history");
assert.match(adminPortal, /data-staff-save/, "Staff screen must expose role changes");
assert.match(adminPortal, /data-staff-toggle/, "Staff screen must expose account suspension controls");
assert.match(adminPortal, /Their active sessions will be revoked/, "Staff suspension must require an explicit confirmation");
assert.match(adminPortal, /r==="super_admin"\?" disabled":""/, "The root role must not be assignable from the staff UI");
assert.match(adminPortal, /admin\?\.role==="finance"/, "Withdrawal mutation controls must be limited to finance and Super Admin");



assert.match(html, /function drawMatrix\(\)/, "Matrix page must render its backend node records into the SVG");
assert.match(html, /function renderNodePanel\(\)/, "Matrix selection must render position details");
assert.match(html, /aria-label="YOU, matrix root"/, "Matrix diagram must show the virtual YOU root");
assert.match(html, /const positions=new Map\(rows\.map\(n=>\[String\(n\.id\),Number\(n\.position\)\]\)\)/, "Matrix edges must resolve actual backend parent-node IDs");


assert.ok(adminPortal.includes("Confirmed package volume · last '+chartDays+' days"), "Analytics heading must reflect the selected reporting period");
assert.match(adminPortal, /Package mix/);
assert.match(adminPortal, /Unallocated direct/);
assert.match(adminPortal, /Confirm new password/);
assert.match(adminPortal, /The new passwords do not match/);

// Splash is removed from the critical rendering path entirely.
assert.ok(html.includes(".splash { display: none !important; }"), "Splash must never cover the wallet-first screen");
assert.ok(html.includes('window.__zenitSplashReady=true'), "Splash readiness is published synchronously");
assert.ok(html.includes('window.dispatchEvent(new CustomEvent("zenit:splash-ready"))'), "Wallet-first route receives immediate readiness");

const walletBridge = readFileSync(resolve(process.cwd(), 'src/wallet-bridge.ts'), 'utf8');
assert.ok(walletBridge.includes("signMessage(adapter.wagmiConfig, { message })"), "Wallet ownership must be explicitly signed");
assert.ok(walletBridge.includes("/api/auth/nonce"));
assert.ok(walletBridge.includes("/api/auth/verify"));
assert.ok(walletBridge.includes("/api/wallets/bind"));
assert.ok(walletBridge.includes("new CustomEvent('zenit:authenticated'"), "Verified wallet auth must hand off to the dashboard");
assert.ok(walletBridge.includes("function completeWalletLogin"));
assert.ok(walletBridge.includes("if (!allowAuthentication) return;"));
assert.ok(!walletBridge.includes("/api/auth/pin/verify"), "A login PIN must not be required for wallet sign-in");
console.log('✓ trust UI regression checks passed');


// Matrix and wallet UI must remain legible and branded at desktop and mobile sizes.
assert.match(dashboardCss, /\.matrix-node circle\{transform:scale\(1\.55\)/);
assert.match(dashboardCss, /\.matrix-node\.selected circle\{fill:#e7b94c/);
assert.match(dashboardCss, /\.matrix-viewport\{background:radial-gradient/);
assert.match(html, /Your place is assigned automatically/);
assert.match(html, /Select a circle to see its level/);
assert.ok(!dashboardCss.includes(".matrix-explain-grid .explain-card strong,.matrix-explain-grid .explain-card p{font-size:0!important;}"), "Matrix instructions must not be hidden and replaced with CSS-generated text");
assert.ok(html.includes("/wallet-icons/metamask.svg"), "Wallet page must use its self-hosted MetaMask brand mark");
assert.ok(html.includes("/wallet-icons/trustwallet.svg"), "Wallet page must use its self-hosted Trust Wallet brand mark");
assert.ok(html.includes("/wallet-icons/walletconnect.svg"), "Wallet page must use the locally hosted WalletConnect brand mark");
assert.match(dashboardCss, /@media\(max-width:760px\)/);

assert.match(dashboardCss, /Site-wide responsive layout safeguards/, "Shared responsive safeguards must be present");
assert.ok(dashboardCss.includes("#appShell .split{grid-template-columns:minmax(0,1fr)}"), "Content split layouts must collapse before columns become too narrow");
assert.ok(dashboardCss.includes(".matrix-breakdown{display:grid!important;grid-template-columns:minmax(0,1fr)!important"), "Matrix information cards must never be squeezed into narrow side-by-side columns");
assert.ok(dashboardCss.includes("matrix-explain-grid{grid-template-columns:repeat(auto-fit"), "Matrix explanation cards must reflow to available width");
assert.match(dashboardCss, /overflow-wrap:anywhere/, "Long dynamic values must wrap without forcing page overflow");


// Referral shares use the official branded landing URL and preserve attribution.
assert.match(html, /function ensureReferral\(\)[\s\S]*?appState\.referral\.link=\`\$\{origin\}\/r\//);
assert.match(html, /You’re invited to experience ZENIT Protocol/);
assert.match(html, /wallet-first blockchain ecosystem by Royal FinTech/);
assert.match(html, /navigator\.share\(\{title:"Welcome to ZENIT Protocol \\| Wallet-first Blockchain Ecosystem",text,url:r\.link\}\)/);
assert.match(html, /new URLSearchParams\(window\.location\.search\)\.get\("ref"\)/, "The landing page CTA must carry the referral code into registration");


// Matrix responsive regression: statistics and controls must span the page row,
// with readable four-column desktop / two-column narrow-screen metric cards.
assert.match(dashboardCss, /\.matrix-metrics\s*\{[\s\S]*?grid-template-columns:\s*repeat\(4,minmax\(0,1fr\)\)\s*!important/);
assert.match(dashboardCss, /\.matrix-metrics\s*\{[\s\S]*?grid-column:\s*1\s*\/\s*-1\s*!important/);
assert.match(dashboardCss, /\.matrix-metric span\s*\{[\s\S]*?white-space:\s*normal\s*!important/);
assert.match(dashboardCss, /\.matrix-metric strong\s*\{[\s\S]*?white-space:\s*nowrap\s*!important/);
assert.match(dashboardCss, /@media\s*\(max-width:\s*900px\)[\s\S]*?\.matrix-metrics\s*\{\s*grid-template-columns:\s*repeat\(2,minmax\(0,1fr\)\)/);
assert.match(dashboardCss, /\.matrix-architecture-grid\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0,1fr\)\s*!important/);


// The structural overview KPI cards are separate from the lower matrix-metrics row.
assert.match(dashboardCss, /#appShell \.matrix-command-stats\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2,minmax\(0,1fr\)\)\s*!important/);
assert.match(dashboardCss, /#appShell \.matrix-command-stats > div > span\s*\{[\s\S]*?white-space:\s*normal\s*!important/);
assert.match(dashboardCss, /#appShell \.matrix-command-stats > div > strong\s*\{[\s\S]*?white-space:\s*nowrap\s*!important/);

// All wallet brand marks are served locally to avoid broken third-party CDN images.
assert.ok(html.includes("/wallet-icons/walletconnect.svg"), "Wallet page must use its self-hosted WalletConnect brand mark");

// Splash progress must be CSS-driven so a stalled JavaScript timer cannot freeze it at 42%.
assert.ok(html.includes("@keyframes splash-loader-fill { from { transform:scaleX(0); } to { transform:scaleX(1); } }"));
assert.ok(html.includes("@keyframes splash-loader-jet { from { transform:translate3d(0,-52%,0); } to { transform:translate3d(calc(min(88vw, 520px) - 34px),-52%,0); } }"));
assert.ok(html.includes("transform-origin:left center") && html.includes("will-change:transform"), "Loader progress must animate on the compositor using transforms, not layout-bound width/left");
assert.ok(!html.includes("@keyframes splash-loader-fill { from { width:0%; } to { width:100%; } }"));
assert.ok(!html.includes("@keyframes splash-loader-jet { from { left:0%; } to { left:100%; } }"));
assert.ok(html.includes("animation:splash-loader-fill 2.4s linear forwards"));
assert.ok(html.includes("Preparing wallet access"));
assert.ok(html.includes("animation-delay: 0s, 2.2s !important"));

// Mobile welcome scrolling is verified against the final document-level scroll contract below.

// A saved-session API request cannot delay the wallet-first entry screen.
const splashRouterStart = html.indexOf('async function handleSplashReady(){');
const splashRouterEnd = html.indexOf('window.addEventListener("zenit:splash-ready", runSplashRouter', splashRouterStart);
const splashRouter = html.slice(splashRouterStart, splashRouterEnd);
assert.ok(splashRouter.indexOf('showWalletWelcome();') < splashRouter.indexOf('await fetch('));
assert.ok(splashRouter.includes('AbortController'));
assert.ok(splashRouter.includes('setTimeout(()=>controller.abort(),4500)'));


// The welcome route is exposed by a small post-markup script, independent of the app controller.
const immediateRoute = html.indexOf('<script id="zenitImmediateWalletRoute">');
const welcomeMarkup = html.indexOf('<section class="onboarding" id="onboarding"');
const referralMarkup = html.indexOf('<script id="zenitWelcomeReferralPreview">');
assert.ok(immediateRoute > welcomeMarkup && immediateRoute < referralMarkup);
assert.ok(html.slice(immediateRoute, referralMarkup).includes('welcome?.classList.remove("hidden-screen")'));
assert.ok(html.slice(immediateRoute, referralMarkup).includes('window.__zenitImmediateWalletRouteReady = true'));


// Mobile welcome restores the known-good dedicated touch scroller (PR #108 baseline).
const scrollRoot = html.slice(html.indexOf('/* Wallet welcome uses the original dedicated mobile scroll surface.'));
assert.ok(scrollRoot.includes('html, body {'));
assert.ok(scrollRoot.includes('overflow:hidden !important;'));
assert.ok(scrollRoot.includes('#onboarding {'));
assert.ok(scrollRoot.includes('position:fixed !important;'));
assert.ok(scrollRoot.includes('height:100dvh !important;'));
assert.ok(scrollRoot.includes('overflow-y:auto !important;'));
assert.ok(scrollRoot.includes('-webkit-overflow-scrolling:touch !important;'));
assert.ok(scrollRoot.includes('touch-action:pan-y !important;'));
assert.ok(!html.includes('id="registrationScreen"'), 'Retired registration page must not ship');
assert.ok(!html.includes('zenitFrozenRegistrationGuard'), 'Registration freeze guard must be removed with its page');
assert.ok(html.includes('<script type="module" id="zenitDeferredWalletBridge">'));
assert.ok(html.includes("import('/src/wallet-bridge.ts')"));
assert.ok(html.includes("window.requestIdleCallback(bootWalletBridge, { timeout: 1400 })"));


// Security trust-centre copy must be positive, evidence-led and use visible SVG artwork.
assert.match(html, /Security & protocol transparency/);
assert.match(html, /function renderSecurity\(\)/);
assert.match(html, /Verify before recording/);
assert.match(html, /Wallets prove ownership/);
assert.match(html, /Build toward open verification/);
assert.match(html, /SMART-CONTRACT DEVELOPMENT/i);
assert.match(html, /progressive decentralization/);
assert.match(html, /security-principle-icon/);
assert.match(html, /aria-label="Verified transaction"/);
assert.match(html, /aria-label="Wallet ownership"/);
assert.match(html, /aria-label="Smart contract development"/);
assert.match(html, /dash-smart-contract-card/);
assert.match(html, /A stronger protocol, built on verifiable foundations/);
assert.doesNotMatch(html, /Never fabricate deployment/);
assert.doesNotMatch(html, /Contract address and audit status remain unset/);
assert.doesNotMatch(html, /Audit status<\/div><h2[^>]*>PENDING/);
assert.doesNotMatch(html, /ZENIT smart contract<\/span><strong>Not deployed \/ not claimed/);


// Public brand copy must distinguish current BNB Smart Chain integration from the
// longer-term decentralization roadmap.
assert.match(html, /Wallet-first Blockchain Ecosystem/);
assert.match(html, /A wallet-first blockchain ecosystem built on BNB Smart Chain/);
assert.match(html, /roadmap toward transparent smart-contract infrastructure/);
assert.doesNotMatch(html, /DECENTRALIZED WEB3 WEALTH ECOSYSTEM/);
assert.doesNotMatch(html, /connected decentralized digital wealth ecosystem built on BNB Smart Chain/);


// Withdrawal PIN is proactively manageable from the member profile, not hidden
// behind the first withdrawal attempt. The same wallet-authenticated endpoint
// supports initial creation and subsequent changes.
assert.match(html, /data-legacy-profile-pin/);
assert.match(html, /WITHDRAWAL SECURITY/);
assert.doesNotMatch(html, /style="margin-top:14px;display:none" data-legacy-profile-pin/);
assert.match(html, /CREATE WITHDRAWAL PIN/);
assert.match(html, /CHANGE WITHDRAWAL PIN/);
assert.match(html, /data-action="profile-pin-save"/);
assert.match(html, /\/api\/auth\/pin\/change/);
assert.match(html, /PIN_SETUP_REQUIRED/);
assert.match(html, /Create your withdrawal PIN/);
assert.match(html, /hasPin\?"CHANGE WITHDRAWAL PIN/);


// Wallet custody and recovery warnings must remain visible at the main member touchpoints.
assert.match(html, /Protect your wallet:/);
assert.match(html, /function walletSafetyNotice\(\)/);
assert.match(html, /Your wallet is your ZENIT account identity/);
assert.match(html, /Keep your recovery phrase written down and stored securely offline/);
assert.match(html, /Zenith Protocol staff and our Telegram bot will never ask you to send them/);
assert.match(html, /we cannot recover the wallet or its keys/);
assert.match(html, /walletSafetyNotice\(\)/);

assert.doesNotMatch(html, /api\/auth\/pin\/reset\/(?:request|verify)/);
assert.doesNotMatch(html, /SEND RECOVERY CODE|Enter recovery code|ACCOUNT RECOVERY/);
assert.match(html, /OTP recovery is disabled/);
assert.match(html, /No OTP or wallet account recovery is offered/);
