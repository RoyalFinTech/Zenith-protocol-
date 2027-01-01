import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoDir = path.resolve(backendDir, '..');
const frontendDir = path.join(repoDir, 'frontend');
const frontendDist = path.join(frontendDir, 'dist');
const bundledFrontendDir = path.join(backendDir, 'frontend-dist');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', shell: false });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run('npx', ['tsc', '-p', 'tsconfig.json'], backendDir);

if (!existsSync(path.join(frontendDir, 'package.json'))) {
  throw new Error('Frontend package.json not found');
}

run(npm, ['install', '--no-package-lock', '--no-audit', '--no-fund'], frontendDir);
// Inject the server-managed WalletConnect project ID into Vite at build time.
// This removes the /config/public network round-trip before the selector opens.
process.env.VITE_REOWN_PROJECT_ID ||= process.env.WALLETCONNECT_PROJECT_ID || '';
run(npm, ['run', 'build'], frontendDir);

const builtIndex = path.join(frontendDist, 'index.html');
if (!existsSync(builtIndex)) {
  throw new Error('Frontend build did not produce frontend/dist/index.html');
}
for (const page of ['notifications.html', 'contact-admin.html', 'telegram-app.html']) {
  if (!existsSync(path.join(frontendDist, page))) {
    throw new Error(`Frontend build did not produce frontend/dist/${page}; multi-page navigation must not fall back to index.html`);
  }
}

// Release gate refreshed 2026-11-28: rebuild against the current main tree so the
// guarded splash recovery, browser favicon, and installable PWA manifest ship together.
// The production frontend keeps the matrix UI in the existing index.html.
// Preserve that UI, but correct the binary-tree indexing before the bundled
// artifact is served. The root "YOU" is outside the numbered matrix nodes:
// positions 1-2 are level 1, 3-6 level 2, 7-14 level 3, etc.
const indexHtml = readFileSync(builtIndex, 'utf8');
const sourceIndexHtml = readFileSync(path.join(frontendDir, 'index.html'), 'utf8');

// Render watches only backend/ because the production service rootDir is backend.
// The wallet-first welcome screen must never be hidden behind a splash animation,
// timer, service worker, wallet provider, or API request.
if (!/\.splash\s*\{[^}]*display:\s*none\s*!important/.test(indexHtml) ||
    !indexHtml.includes('window.__zenitSplashReady=true') ||
    !indexHtml.includes('window.dispatchEvent(new CustomEvent("zenit:splash-ready"))') ||
    !indexHtml.includes('document.body?.classList.remove("startup-pending")')) {
  throw new Error('Wallet-first startup contract failed: splash must be hidden and routing readiness dispatched synchronously');
}
const walletBridgeSource = readFileSync(path.join(frontendDir, 'src', 'wallet-bridge.ts'), 'utf8');
if (/zenitAuthMode|walletHandoffToken|zenitWalletHandoffToken|zenitPendingRegistration/.test(walletBridgeSource)) {
  throw new Error('Wallet-only authentication contract failed: legacy registration handoff remains in the wallet bridge');
}
if (/html,\s*body\s*\{[^}]*overflow:\s*hidden\s*!important/s.test(sourceIndexHtml) ||
    !sourceIndexHtml.includes('html.wallet-welcome-active') ||
    !sourceIndexHtml.includes('classList.add("wallet-welcome-active")') ||
    !sourceIndexHtml.includes('classList.remove("wallet-welcome-active")')) {
  throw new Error('Mobile scroll contract failed: document scroll lock must apply only while the wallet welcome screen is active and must be released on authentication');
}
if (!walletBridgeSource.includes("import { getAccount, signMessage, writeContract, waitForTransactionReceipt, switchChain } from '@wagmi/core';") ||
    !walletBridgeSource.includes('async function ensureBscNetwork()') ||
    !walletBridgeSource.includes('switchChain(adapter.wagmiConfig, { chainId: BSC_CHAIN_ID })')) {
  throw new Error('BSC wallet recovery contract failed: explicit BNB Smart Chain switching must be available before authentication');
}
const dashboardCssSource = readFileSync(path.join(frontendDir, 'src', 'dashboard-experience.css'), 'utf8');
const authSource = readFileSync(path.join(backendDir, 'src', 'routes', 'auth.ts'), 'utf8');
const transactionRouteSource = readFileSync(path.join(backendDir, 'src', 'routes', 'transactions.ts'), 'utf8');
const meRouteSource = readFileSync(path.join(backendDir, 'src', 'routes', 'me.ts'), 'utf8');
const dashboardRouteSource = readFileSync(path.join(backendDir, 'src', 'routes', 'dashboard.ts'), 'utf8');

const pwaManifestPath = path.join(frontendDir, 'public', 'manifest.webmanifest');
const rasterBrandIconPath = path.join(frontendDir, 'public', 'zenit-logo.png');
if (!existsSync(pwaManifestPath) || !existsSync(rasterBrandIconPath)) {
  throw new Error('PWA branding contract failed: raster ZENIT logo and web manifest must be bundled');
}
const pwaManifest = readFileSync(pwaManifestPath, 'utf8');
if (!pwaManifest.includes('"name": "Zenith Protocol"') || !pwaManifest.includes('"short_name": "Zenith"') || !pwaManifest.includes('/zenit-logo.png')) {
  throw new Error('PWA branding contract failed: install name and raster app icon must use Zenith Protocol branding');
}
const financialHeroPath = path.join(frontendDir, 'public', 'zenit-financial-workspace.svg');
if (!existsSync(financialHeroPath)) {
  throw new Error('Onboarding artwork contract failed: local financial workspace asset is missing');
}
if (!indexHtml.includes('/zenit-financial-workspace.svg') || /Professional woman|photo-1494790108377-be9c29b29330|photo-1762341121210/.test(indexHtml)) {
  throw new Error('Onboarding artwork contract failed: local finance hero must replace the woman-focused external image');
}
if (!indexHtml.includes('<span class="badge-mark" aria-hidden="true"><img src="/zenit-logo.png')) {
  throw new Error('Onboarding artwork contract failed: real ZENIT logo must replace the decorative star badge');
}

// Startup safety: $() returns one Element; only $$() returns a collection.
if (/(^|[^$])\$\("\.nav-link"\)\.forEach\(/m.test(indexHtml)) {
  throw new Error('Frontend startup contract failed: .nav-link collection must use $$(), otherwise the app controller throws before readiness');
}

const connectedWalletResumeContract = [
  'let appHandoffComplete = false;',
  'function hasAppKitConnection()',
  'async function tryExistingWalletLogin()',
  'const existing = currentWalletAccount();',
  'transient user activation and can prevent',
  'if (appHandoffComplete) return true;',
  'async function hasRestoredWalletConnection(): Promise<boolean>',
  'zenitGetConnectedWalletAddress = () =>',
  '(window as any).zenitTryExistingWalletLogin = () => tryExistingWalletLogin();',
  '(window as any).zenitHasRestoredWalletConnection = () => hasRestoredWalletConnection();',
  'async function reconcileAppKitAccount(address: string, timeoutMs = 20000)',
  'void reconcileAppKitAccount(address)',
  'void syncCurrentAccount(false).catch(() => undefined)',
  "const modalOpenResult = kit.open(reopenConnectView ? { view: 'Connect' } : undefined);",
  '[data-action="wallet"], #onboardNext',
  'void init()\n  .then(() => {',
  'Promise.resolve(modalOpenResult).catch(error =>',
  'const deadline = Date.now() + 120000',
  'const cfg = PROJECT_ID ? null : await loadPublicConfig',
  "setWalletButtonsBusy(true, 'PREPARING WALLET…')",
  "void reconcileAppKitAccount(address)",
  'if (allowAuthentication && !appHandoffComplete) return syncCurrentAccount(true)',
  'withTimeout(syncCurrentAccount(true), 105000',
  "window.dispatchEvent(new CustomEvent('zenit:authenticated', { detail: data.user }));",
  '(window as any).startApp?.();'
];
const royalFinTechFooterContract = [
  'Built and powered by',
  'href="http://royalfintechwebsite.onrender.com"',
  'class="welcome-footer"'
];
const missingRoyalFinTechFooter = royalFinTechFooterContract.filter(fragment => !indexHtml.includes(fragment));
if (missingRoyalFinTechFooter.length) {
  throw new Error(`Royal FinTech footer contract failed: missing ${missingRoyalFinTechFooter.join(', ')}`);
}
const progressiveDashboardHydrationContract = [
  'Critical path: fetch identity and headline summary first, then paint the dashboard.',
  'Secondary panels hydrate independently after the first useful dashboard paint.',
  "appState.backendLoaded=true; appState.backendError=''; render();"
];
const missingProgressiveDashboardHydration = progressiveDashboardHydrationContract.filter(fragment => !indexHtml.includes(fragment));
if (missingProgressiveDashboardHydration.length > 0) {
  throw new Error(`Progressive dashboard hydration contract failed: missing ${missingProgressiveDashboardHydration.join(', ')}`);
}
const walletHydrationNonBlockingContract = [
  'Profile, matrix and notification requests are dashboard hydration, not authentication.',
  "void Promise.resolve().then(() => (window as any).zenitLoadBackend?.(authToken))",
  'Dashboard hydration failed after wallet authentication'
];
const missingWalletHydrationContract = walletHydrationNonBlockingContract.filter(fragment => !walletBridgeSource.includes(fragment));
if (missingWalletHydrationContract.length > 0) {
  throw new Error(`Wallet dashboard handoff contract failed: missing ${missingWalletHydrationContract.join(', ')}`);
}
const missingWalletResumeContract = connectedWalletResumeContract.filter(fragment => {
  if (fragment === 'void init()\\n  .then(() => {') return !/void init\\(\\)\\s*\\.then\\(\\(\\) => \\{/.test(walletBridgeSource);
  return !walletBridgeSource.includes(fragment);
});
if (missingWalletResumeContract.length > 0) {
  throw new Error(`Connected-wallet login contract failed: missing ${missingWalletResumeContract.join(', ')}`);
}

const walletSessionRecoveryContract = [
  'if (response.status === 401 || response.status === 403)',
  'Session check temporarily unavailable (HTTP',
  'const existingConnectorReady = Boolean(existing?.isConnected && existing.address && connectorIsReady(existing));',
  'if (existing?.isConnected && existing.address && existingConnectorReady)',
  'setWalletButtonsBusy(false);',
  "setWalletButtonsBusy(true, 'PREPARING WALLET…')"
];
const missingWalletSessionRecovery = walletSessionRecoveryContract.filter(fragment => !walletBridgeSource.includes(fragment));
if (missingWalletSessionRecovery.length > 0) {
  throw new Error(`Wallet session/selector recovery contract failed: missing ${missingWalletSessionRecovery.join(', ')}`);
}
if (/if \(account\?\.isConnected && account\.address\) break;/.test(walletBridgeSource)) {
  throw new Error('Connected-wallet login contract failed: wallet connection must not short-circuit authentication/dashboard handoff');
}
if (/await kit\.open\(\)/.test(walletBridgeSource)) {
  throw new Error('Connected-wallet login contract failed: wallet selector modal lifecycle must not block mobile wallet handoff polling');
}
const passiveProbeBody = walletBridgeSource.split('async function tryExistingWalletLogin')[1]?.split('\n}')[0] ?? '';
const reconcileBody = walletBridgeSource.split('async function reconcileAppKitAccount')[1]?.split('\n}')[0] ?? '';
if (passiveProbeBody.includes('completeWalletLogin(')) {
  throw new Error('Connected-wallet login contract failed: passive wallet detection must never initiate a signature or PIN login');
}
if (reconcileBody.includes('syncCurrentAccount(')) {
  throw new Error('Connected-wallet login contract failed: connector reconciliation must remain observation-only');
}
if (!walletBridgeSource.includes('controller.abort(), 6000')) {
  throw new Error('Connected-wallet login contract failed: public wallet configuration fetch must have a finite timeout');
}
if (walletBridgeSource.includes('setupWatchers()')) {
  throw new Error('Connected-wallet login contract failed: legacy watcher must not trigger implicit authentication on page startup');
}


const walletFirstAuthContract = [
  'member_referrals',
  'referralCode',
  'Wallet ownership is the member sign-in factor',
  'PIN is retained only for',
];
for (const fragment of walletFirstAuthContract) {
  if (!authSource.includes(fragment)) throw new Error(`Wallet-first auth contract failed: missing ${fragment}`);
}
if (!indexHtml.includes('WELCOME · CONNECT WALLET') || !indexHtml.includes('Connect your BNB Smart Chain wallet')) {
  throw new Error('Wallet-first welcome contract failed: the single welcome/connect-wallet screen is missing');
}
if (!walletBridgeSource.includes("referralCode: localStorage.getItem('zenitPendingReferral')")) {
  throw new Error('Wallet-first referral contract failed: referral code is not sent with wallet authentication');
}
if (!dashboardRouteSource.includes('member_referrals') || !dashboardRouteSource.includes("'referred'::text")) {
  throw new Error('Referral dashboard contract failed: wallet-first referral attribution must appear in team/referral views');
}
if (!transactionRouteSource.includes('PIN_SETUP_REQUIRED') || !transactionRouteSource.includes('verifyTransactionPin')) {
  throw new Error('Withdrawal security contract failed: transaction PIN must be enforced only on withdrawals');
}
if (!meRouteSource.includes('full_name') || !meRouteSource.includes('coalesce(nullif($1,\'\'),username)')) {
  throw new Error('Optional member profile contract failed: profile fields must remain optional');
}
if (!indexHtml.includes('id="onboarding"') || indexHtml.includes('id="registrationScreen"')) {
  throw new Error('Wallet-first welcome must ship without the retired registration page');
}
const authenticatedStartupGuardContract = [
  'window.addEventListener("zenit:authenticated", () => {',
  'window.__zenitAuthenticatedHandoff = true;',
  'if(window.__zenitAuthenticatedHandoff || localStorage.getItem("zenitToken"))',
  'document.getElementById("appShell")?.classList.remove("hidden");'
];
for (const fragment of authenticatedStartupGuardContract) {
  if (!indexHtml.includes(fragment)) {
    throw new Error(`Authenticated startup guard contract failed: missing ${fragment}`);
  }
}

// Registration-only country picker is retired with the registration screen.
const serverSource = readFileSync(path.join(backendDir, 'src', 'server.ts'), 'utf8');
if (!serverSource.includes("Cache-Control','no-store, no-cache, must-revalidate'") || !serverSource.includes("req.path==='/sw.js'")) {
  throw new Error('Frontend cache contract failed: HTML shell and service-worker script must not be cached between releases');
}
const emailServiceSource = readFileSync(path.join(backendDir, 'src', 'services', 'email.ts'), 'utf8');
if (/sendVerificationEmail|VerificationEmailInput/.test(emailServiceSource)) {
  throw new Error('Wallet-first registration contract failed: obsolete verification-email sender remains');
}
if (!authSource.includes("router.use('/webauthn'") || !authSource.includes('status(410)')) {
  throw new Error('Wallet-first authentication contract failed: legacy WebAuthn routes are not frozen');
}
const walletFirstUiContract = [
  'WELCOME · CONNECT WALLET',
  'Connect your BNB Smart Chain wallet to create your secure ZENIT account',
  'id="onboardNext">CONNECT WALLET',
  'Wallet-first entry: registration handoffs and login PIN challenges are retired'
];
for (const fragment of walletFirstUiContract) {
  if (!indexHtml.includes(fragment)) throw new Error('Wallet-first UI contract failed: ' + fragment);
}
if (!walletBridgeSource.includes("referralCode: localStorage.getItem('zenitPendingReferral')")) {
  throw new Error('Wallet-first referral contract failed: referral attribution must be sent with the signed wallet authentication');
}
if (!transactionRouteSource.includes('PIN_SETUP_REQUIRED') || !transactionRouteSource.includes('verifyTransactionPin')) {
  throw new Error('Withdrawal PIN contract failed: PIN must be enforced for withdrawals only');
}
if (!meRouteSource.includes('full_name') || !meRouteSource.includes("coalesce(nullif($1,''),username)")) {
  throw new Error('Optional profile contract failed: member profile fields must remain optional');
}

const bundledWhatsAppSvg = readFileSync(path.join(frontendDist, 'whatsapp.svg'), 'utf8');
if (!bundledWhatsAppSvg.includes('<title>WhatsApp</title>') || !bundledWhatsAppSvg.includes('<path fill="#ffffff" d="')) {
  throw new Error('Frontend country picker contract failed: official WhatsApp glyph asset is missing or malformed');
}
let patchedIndex = indexHtml;

// Backend rows must use the zero-based index within their binary level.
const legacyFixedNodeMapping = 'index:n.position-(2**(n.level-1)),parentId:n.level>1?';
const brokenNodeMapping = 'index:0,parentId:n.level>1?';
const fixedNodeMapping = 'index:n.position-(2**n.level-1),parentId:n.level>1?';
patchedIndex = patchedIndex.replaceAll(legacyFixedNodeMapping, fixedNodeMapping);
patchedIndex = patchedIndex.replaceAll(brokenNodeMapping, fixedNodeMapping);

// The frontend's structural fallback must match the same 2xN numbering:
// position 1/2 are level 1 and parented to YOU; every later node has parent
// floor((position - 1) / 2). This also prevents a final partial level from
// being omitted or producing an undefined SVG coordinate.
patchedIndex = patchedIndex.replaceAll(
  'const level=Math.floor(Math.log2(position))+1;const firstAtLevel=(2**(level-1));',
  'const level=Math.floor(Math.log2(position+1));const firstAtLevel=(2**level-1);'
);
patchedIndex = patchedIndex.replaceAll(
  'parentId:level===1?null:Math.floor(index/2)+firstAtLevel/2',
  'parentId:level===1?null:Math.floor((position-1)/2)'
);

// Matrix rendering must include the actual deepest node level. Program metadata
// (2x4/2x6) describes the named program, while capacity determines the number
// of descendant positions. For 30 and 126 positions this produces 4 and 6
// numbered levels respectively.
patchedIndex = patchedIndex.replaceAll(
  'const levels=p.levels, maxCount=2**levels;',
  'const levels=Math.max(p.levels, nodes.reduce((max,n)=>Math.max(max,n.level),0)), maxCount=2**levels;'
);

if (patchedIndex !== indexHtml) {
  writeFileSync(builtIndex, patchedIndex, 'utf8');
  console.log('Patched binary matrix structure in frontend/dist/index.html');
}

rmSync(bundledFrontendDir, { recursive: true, force: true });
mkdirSync(bundledFrontendDir, { recursive: true });
cpSync(frontendDist, bundledFrontendDir, { recursive: true });

console.log(`Frontend bundled into ${path.relative(repoDir, bundledFrontendDir)}`);


const walletSignatureApprovalContract = [
  'APPROVE IN YOUR CONNECTED WALLET',
  'Trust Wallet',
  'desktop QR connections',
  'phone-browser connections',
  'A push notification is not guaranteed',
  'No wallet signature was received within 90 seconds',
  'signMessage(adapter.wagmiConfig, { message }), 90000'
];
const missingWalletSignatureApproval = walletSignatureApprovalContract.filter(fragment => !walletBridgeSource.includes(fragment));
if (missingWalletSignatureApproval.length > 0) {
  throw new Error(`Wallet signature approval contract failed: missing ${missingWalletSignatureApproval.join(', ')}`);
}


const memberCardContract = [
  'function dashHeroVisual(){',
  'ZENIT MEMBER CARD',
  'COMING SOON',
  'CONNECTED WALLET',
  'appState.wallet.address',
  'zenit-card-reflect',
  'WALLET NOT CONNECTED'
];
const missingMemberCardContract = memberCardContract.filter(fragment => !indexHtml.includes(fragment));
if (missingMemberCardContract.length > 0) {
  throw new Error('Responsive member card contract failed: missing ' + missingMemberCardContract.join(', '));
}
if (indexHtml.includes('dash-coin-stack') || indexHtml.includes('dash-coin</div>')) {
  throw new Error('Dashboard member card contract failed: retired Z coin illustration must not ship');
}

const dashboardExperienceContract = [
  'Where does your package payment go?',
  'Sponsor referral',
  'Matrix pool',
  'Platform operations',
  'A payment is not treated as confirmed until the payment process verifies it',
  'Number.isFinite(Number(appState.economics.directPercent))'
];
const missingDashboardExperience = dashboardExperienceContract.filter(fragment => !indexHtml.includes(fragment));
if (missingDashboardExperience.length > 0) {
  throw new Error('Dashboard purchase explanation contract failed: missing ' + missingDashboardExperience.join(', '));
}
const matrixLayoutContract = [
  '.matrix-command{grid-template-columns:minmax(0,1fr) minmax(220px,260px)',
  '.matrix-metrics{grid-template-columns:repeat(4,minmax(0,1fr))',
  '@media(max-width:760px){.matrix-command{grid-template-columns:minmax(0,1fr)}'
];
const missingMatrixLayout = matrixLayoutContract.filter(fragment => !dashboardCssSource.includes(fragment));
if (missingMatrixLayout.length > 0) {
  throw new Error('Responsive matrix layout contract failed: missing ' + missingMatrixLayout.join(', '));
}
if (!indexHtml.includes('wallet-approval-pending') || !dashboardCssSource.includes('.wallet-approval-pending{')) {
  throw new Error('Wallet approval visibility contract failed: pending guidance must remain styled and visible');
}


// The welcome screen uses one bounded native touch scroller, restored from the
// original wallet-first implementation. The retired registration page is absent.
const finalMobileScrollCss = sourceIndexHtml.slice(sourceIndexHtml.indexOf('/* Wallet welcome uses the original dedicated mobile scroll surface.'));
const mobileWelcomeScrollContract = [
  'html, body {',
  'overflow:hidden !important;',
  '#onboarding {',
  'position:fixed !important;',
  'height:100dvh !important;',
  'overflow-y:auto !important;',
  '-webkit-overflow-scrolling:touch !important;',
  'touch-action:pan-y !important;'
];
const missingMobileWelcomeScroll = mobileWelcomeScrollContract.filter(fragment => !finalMobileScrollCss.includes(fragment));
if (missingMobileWelcomeScroll.length) {
  throw new Error(`Mobile touch-scroll contract failed: missing ${missingMobileWelcomeScroll.join(', ')}`);
}
if (sourceIndexHtml.includes('id="registrationScreen"') || sourceIndexHtml.includes('zenitFrozenRegistrationGuard')) {
  throw new Error('Retired registration page/guard must not ship in wallet-only member access');
}

// The heavy wallet/AppKit module must not block the first welcome-page paint.
const deferredWalletModuleContract = [
  '<script type="module" id="zenitDeferredWalletBridge">',
  "import('/src/wallet-bridge.ts')",
  "requestAnimationFrame(() => requestAnimationFrame(() => {",
  "window.requestIdleCallback(bootWalletBridge, { timeout: 1400 })"
];
const missingDeferredWalletModule = deferredWalletModuleContract.filter(fragment => !sourceIndexHtml.includes(fragment));
if (missingDeferredWalletModule.length) throw new Error(`Deferred wallet startup contract failed: missing ${missingDeferredWalletModule.join(', ')}`);

const systemThemeAndSupportContract = [
  "document.documentElement.style.colorScheme=light?'light':'dark'",
  "prefers-color-scheme: light",
  'System-wide accessible light theme',
  '--bg:#f3f6fb',
  '--text:#172334',
  '--muted:#52657b',
  'https://wa.me/220874071510',
  'mailto:zenithprotocolwallet@gmail.com',
  '+220 874071510'
];
const missingSystemThemeAndSupport = systemThemeAndSupportContract.filter(fragment => !indexHtml.includes(fragment) && !dashboardCssSource.includes(fragment));
if (missingSystemThemeAndSupport.length) throw new Error(`Theme/support production contract failed: missing ${missingSystemThemeAndSupport.join(', ')}`);

// Live builds reveal the wallet entry before session restore. The demo build instead
// requires a backend-validated, one-time handoff and must never fall back to wallet auth.
const demoHandoffBuild = indexHtml.includes('meta name="zenit-demo-build" content="true"')
  && indexHtml.includes('const demoTicket=params.get("demo_ticket")')
  && indexHtml.includes('/api/auth/demo-launch')
  && indexHtml.includes('await window.zenitLoadBackend?.(token)')
  && indexHtml.includes('window.zenitShowDemoEntryRequired?.()');
if (demoHandoffBuild) {
  const demoHandoffContract = [
    'const showDemoEntryRequired=',
    'history.replaceState({},document.title,location.pathname+location.hash);',
    'No wallet app, signature, blockchain transfer or real-funds action is requested here.',
    'DEMO IDENTITY ACTIVE'
  ];
  const missingDemoHandoff = demoHandoffContract.filter(fragment => !indexHtml.includes(fragment));
  if (missingDemoHandoff.length) throw new Error(`Demo handoff contract failed: missing ${missingDemoHandoff.join(', ')}`);
} else {
  const nonBlockingWalletRouteContract = [
    'const showWalletWelcome=()=>{',
    'showWalletWelcome();',
    'const timeout=setTimeout(()=>controller.abort(),4500);',
    'signal:controller.signal',
    'Only the backend-validated token may promote a returning member.'
  ];
  const missingNonBlockingWalletRoute = nonBlockingWalletRouteContract.filter(fragment => !indexHtml.includes(fragment));
  if (missingNonBlockingWalletRoute.length) throw new Error(`Non-blocking wallet route contract failed: missing ${missingNonBlockingWalletRoute.join(', ')}`);
}


// Guarantee the wallet welcome DOM is exposed before the large app controller runs.
const immediateWalletRouteContract = [
  '<script id="zenitImmediateWalletRoute">',
  'const welcome = document.getElementById("onboarding");',
  'welcome?.classList.remove("hidden-screen");',
  'splash.style.setProperty("display", "none", "important");',
  'window.__zenitImmediateWalletRouteReady = true;'
];
const missingImmediateWalletRoute = immediateWalletRouteContract.filter(fragment => !indexHtml.includes(fragment));
if (missingImmediateWalletRoute.length) throw new Error(`Immediate wallet route contract failed: missing ${missingImmediateWalletRoute.join(', ')}`);


// Trust-centre content must explain implemented controls and the smart-contract
// roadmap without presenting deployment/audit placeholders as member-facing status.
const securityTrustCentreContract = [
  'function renderSecurity()',
  'Verify before recording',
  'Wallets prove ownership',
  'Build toward open verification',
  'security-principle-icon',
  'dash-smart-contract-card',
  'progressive decentralization',
  'aria-label="Verified transaction"',
  'aria-label="Wallet ownership"',
  'aria-label="Smart contract development"'
];
const missingSecurityTrustCentre = securityTrustCentreContract.filter(fragment => !indexHtml.includes(fragment));
if (missingSecurityTrustCentre.length) throw new Error('Security trust-centre contract failed: missing ' + missingSecurityTrustCentre.join(', '));
if (/Never fabricate deployment|Contract address and audit status remain unset|Audit status.{0,80}PENDING|ZENIT smart contract.{0,80}Not deployed \/ not claimed/.test(indexHtml)) {
  throw new Error('Security trust-centre must not ship discouraging deployment/audit placeholder copy');
}


// Public-facing brand copy must not imply that the current hybrid application is
// already fully decentralized.
const accurateBlockchainBrandContract = [
  'ZENIT PROTOCOL · Wallet-first Blockchain Ecosystem',
  'WALLET-FIRST BLOCKCHAIN ECOSYSTEM',
  'A wallet-first blockchain ecosystem built on BNB Smart Chain.',
  'roadmap toward transparent smart-contract infrastructure',
  'Welcome to ZENIT Protocol | Wallet-first Blockchain Ecosystem'
];
const missingAccurateBrandCopy = accurateBlockchainBrandContract.filter(fragment => !indexHtml.includes(fragment));
if (missingAccurateBrandCopy.length) throw new Error('Blockchain brand copy contract failed: missing ' + missingAccurateBrandCopy.join(', '));
if (/DECENTRALIZED WEB3 WEALTH ECOSYSTEM|connected decentralized digital wealth ecosystem built on BNB Smart Chain/.test(indexHtml)) {
  throw new Error('Public copy must not describe the hybrid application as already fully decentralized');
}
