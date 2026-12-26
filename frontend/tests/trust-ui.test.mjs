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
assert.match(html, /data-action="copy"/);
assert.match(html, /Copy full wallet address/);
assert.doesNotMatch(html, /wallet-address-value" title="\$\{esc\(appState\.wallet\.address\)\}">\$\{esc\(appState\.wallet\.address\)\}/);

assert.match(html, /class="username-input-prefix"[^>]*>@<\/span>/);
assert.match(html, /registrationUsername/);
assert.match(html, /registrationEmail/);
assert.match(html, /registrationWhatsapp/);
assert.match(html, /id="registrationWhatsappCountry"/);

const registrationSelectStart = html.indexOf('<select id="registrationWhatsappCountry"');
const registrationSelectEnd = html.indexOf('</select>', registrationSelectStart);
const registrationSelect = registrationSelectStart >= 0 && registrationSelectEnd > registrationSelectStart
  ? html.slice(registrationSelectStart, registrationSelectEnd)
  : "";
const staticCountryOptions = [...registrationSelect.matchAll(/<option value="[A-Z]{2}" data-dial="\d+"(?: selected)?>([^<]+)<\/option>/g)];
assert.ok(staticCountryOptions.length >= 200, "Registration picker must render a broad country list before runtime initialization");
assert.match(registrationSelect, /<option value="PK" data-dial="92" selected>Pakistan \(\+92\)<\/option>/);
assert.match(html, /select\.addEventListener\("change", sync\)/);
assert.match(html, /Pakistan \(\+92\)/);
assert.match(html, /placeholder="3XX XXXXXXX"/);
assert.doesNotMatch(html, /placeholder="\+220/);
assert.match(html, /function whatsappCountryOptions\(selected="PK"\)/);
const whatsappOptionsLine = html.slice(html.indexOf("function whatsappCountryOptions"), html.indexOf("function setWhatsAppPicker"));
assert.ok(whatsappOptionsLine.includes('return WHATSAPP_COUNTRIES.map(c=>`<option value="${c.iso}" data-dial="${c.dial}"${c.iso===selected?" selected":""}>${c.name} (+${c.dial})</option>`).join("");'), "Country options must be emitted as valid HTML with correct selected attributes");
assert.doesNotMatch(whatsappOptionsLine, /selected\?"selected":""\)\+['"]>/, "Country option selected attribute must be emitted as valid HTML");
assert.match(html, /function countryFlagUrl\(iso\)/);
assert.match(html, /https:\/\/flagcdn\.com\/w40\/pk\.png/);
const countryBlockStart = html.indexOf("const WHATSAPP_COUNTRIES = [");
const countryBlockEnd = html.indexOf("].map(([iso,name,dial])=>", countryBlockStart);
const countryBlock = countryBlockStart >= 0 && countryBlockEnd > countryBlockStart ? html.slice(countryBlockStart, countryBlockEnd) : "";
assert.ok((countryBlock.match(/\["[A-Z]{2}"/g) ?? []).length >= 200, "WhatsApp country picker must retain a broad country list");
assert.match(html, /function bindWhatsAppPicker\(/);
assert.match(html, /registrationWhatsappUpdates/);
assert.match(html, /WhatsApp number <em class="muted">\(optional\)<\/em>/);
assert.doesNotMatch(html, /showRegistrationWhatsAppReminder|registrationWhatsappReminderShown/);
assert.doesNotMatch(html, /Continue without WhatsApp|An unregistered number cannot be used to reset your PIN/);
assert.match(html, /class="whatsapp-glyph"/);
assert.match(html, /<path fill="currentColor" d="/);
assert.match(html, /id="whatsappPickerFallback"/);
assert.match(html, /replace\(\/\[\^a-z0-9_\]\/g,""\)/);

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
assert.match(html, /dash-3d-scene/);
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
assert.match(html, /connected decentralized digital wealth ecosystem built on BNB Smart Chain/);
assert.match(html, /navigator\.share\(\{title:"Welcome to ZENIT Protocol \\| Decentralized Web3 Wealth Ecosystem",text,url:r\.link\}\)/);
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

// Mobile wallet welcome must scroll as one document, not nested touch areas.
assert.ok(html.includes('grid-template-rows:auto auto !important;'));
assert.ok(html.includes('#onboarding .onboard-copy {'));
assert.ok(html.includes('overflow-y:visible !important;'));
assert.ok(html.includes('env(safe-area-inset-bottom, 0px)'));

// The welcome page has one dedicated touch-scroll container; inner copy does not trap swipes.
assert.ok(html.includes('overflow-y:scroll !important;'));
assert.ok(html.includes('-webkit-overflow-scrolling:touch !important;'));
assert.ok(html.includes('grid-template-rows:auto auto !important;'));
assert.ok(html.includes('overflow-y:visible !important;'));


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


// Final mobile welcome layout must scroll as the document, not a fixed nested panel.
const naturalScrollCss = html.slice(html.lastIndexOf('/* Final mobile welcome fix:'));
assert.ok(naturalScrollCss.indexOf('position:relative !important;') < naturalScrollCss.indexOf('</style>'));
assert.ok(naturalScrollCss.includes('height:auto !important;'));
assert.ok(naturalScrollCss.includes('overflow:visible !important;'));
assert.ok(naturalScrollCss.includes('html, body'));
assert.ok(naturalScrollCss.includes('overflow-y:auto !important;'));
assert.ok(naturalScrollCss.includes('#onboarding.hidden-screen { display:none !important; }'));
assert.ok(naturalScrollCss.includes('min-height:58px !important;'));


// Mobile entry must scroll at the document root and wallet AppKit loads after first paint.
const scrollRoot = html.slice(html.indexOf('/* Final Android/mobile scroll root:'));
assert.ok(scrollRoot.includes('html {'));
assert.ok(scrollRoot.includes('overflow-y:auto !important;'));
assert.ok(scrollRoot.includes('body {'));
assert.ok(scrollRoot.includes('overflow:visible !important;'));
assert.ok(scrollRoot.includes('position:relative !important;'));
assert.ok(!/position:fixed !important/.test(scrollRoot));
assert.ok(html.includes('<script type="module" id="zenitDeferredWalletBridge">'));
assert.ok(html.includes("import('/src/wallet-bridge.ts')"));
assert.ok(html.includes("window.requestIdleCallback(bootWalletBridge, { timeout: 1400 })"));
