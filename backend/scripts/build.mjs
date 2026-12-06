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
run(npm, ['run', 'build'], frontendDir);

const builtIndex = path.join(frontendDist, 'index.html');
if (!existsSync(builtIndex)) {
  throw new Error('Frontend build did not produce frontend/dist/index.html');
}

// Release gate refreshed 2026-11-28: rebuild against the current main tree so the
// guarded splash recovery, browser favicon, and installable PWA manifest ship together.
// The production frontend keeps the matrix UI in the existing index.html.
// Preserve that UI, but correct the binary-tree indexing before the bundled
// artifact is served. The root "YOU" is outside the numbered matrix nodes:
// positions 1-2 are level 1, 3-6 level 2, 7-14 level 3, etc.
const indexHtml = readFileSync(builtIndex, 'utf8');
const walletBridgeSource = readFileSync(path.join(frontendDir, 'src', 'wallet-bridge.ts'), 'utf8');
const dashboardCssSource = readFileSync(path.join(frontendDir, 'src', 'dashboard-experience.css'), 'utf8');
const authSource = readFileSync(path.join(backendDir, 'src', 'routes', 'auth.ts'), 'utf8');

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

const pinChallengeLifecycleContract = [
  'Do not wait for the independent 15-second watchdog',
  'function showReturningStartupLoading(){',
  'zenitPinChallengeExpiresAt',
  'Wallet verification expired',
  'Your PIN was not rejected',
  'expiresAt: pinChallenge.expires_at'
];
for (const requirement of pinChallengeLifecycleContract) {
  if (!indexHtml.includes(requirement) && !authSource.includes(requirement) && !walletBridgeSource.includes(requirement)) {
    throw new Error('PIN challenge lifecycle contract failed: ' + requirement);
  }
}

const connectedWalletResumeContract = [
  'let appHandoffComplete = false;',
  'function hasAppKitConnection()',
  'async function tryExistingWalletLogin()',
  'let existing = await waitForConnectedAccount(1800);',
  'if (appHandoffComplete) return true;',
  'async function hasRestoredWalletConnection(): Promise<boolean>',
  'zenitGetConnectedWalletAddress = () =>',
  "if (pinChallengePending || localStorage.getItem('zenitPinChallenge')) return false;",
  '(window as any).zenitTryExistingWalletLogin = () => tryExistingWalletLogin();',
  '(window as any).zenitHasRestoredWalletConnection = () => hasRestoredWalletConnection();',
  'async function reconcileAppKitAccount(address: string, timeoutMs = 20000)',
  'reconcileAppKitAccount(address).catch(() => undefined)',
  'const modalOpenResult = kit.open();',
  'Promise.resolve(modalOpenResult).catch(error =>',
  'const deadline = Date.now() + 30000'
];
const missingWalletResumeContract = connectedWalletResumeContract.filter(fragment => !walletBridgeSource.includes(fragment));
if (missingWalletResumeContract.length > 0) {
  throw new Error(`Connected-wallet login contract failed: missing ${missingWalletResumeContract.join(', ')}`);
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


const returningLoginUiContract = [
  'id="returningLoginStatus"',
  'Checking this device for your registered wallet',
  'Wallet connected. Select “VERIFY WALLET & CONTINUE TO PIN” and approve the ZENIT ownership signature. Your PIN screen opens after server verification.',
  'VERIFY WALLET & CONTINUE TO PIN',
  'Your PIN is the only active sign-in verification step'
];
const missingReturningLoginUi = returningLoginUiContract.filter(fragment => !indexHtml.includes(fragment));
if (missingReturningLoginUi.length > 0) {
  throw new Error(`Returning-login UI contract failed: missing ${missingReturningLoginUi.join(', ')}`);
}
const returningWalletStartupContract = [
  'const finishSplash=()=>document.getElementById("splash")?.classList.add("done")',
  'id="cancelReturningLogin"',
  'backdrop.classList.add("returning-auth-open","open")',
  'async function waitForWalletBridgeReady',
  'async function waitForReturningLoginReady(timeoutMs=8000)',
  'window.addEventListener("zenit:app-ready",finish,{once:true})',
  '<script id="zenitIndependentStartupRecovery">',
  '<section class="onboarding" id="onboarding" aria-label="Zenit Protocol introduction">',
  'if (visible(onboarding)) {',
  'const showReturningRecovery = (reason) =>',
  'const recordStartupFault = (kind, message, file = "", line = 0, column = 0) =>',
  'First captured fault:',
  'PIN event: ',
  'RECEIVED BUT NOT RENDERED',
  'App controller: ',
  'Wallet bridge: ',
  'const pinVisible = Boolean(modalOpen && modal?.querySelector("#loginPin"))',
  'the PIN/login controller did not produce a visible screen',
  'RELOAD SECURE LOGIN',
  'startup route did not become visible within 15 seconds',
  'armIndependentRecovery(20000)',
  'Dispatch routing readiness before touching optional browser storage',
  'window.addEventListener("unhandledrejection", event =>',
  'window.dispatchEvent(new CustomEvent("zenit:startup-route-ready"))',
  'function showStartupFallback(error)',
  'function runSplashRouter()',
  'handleSplashReady().catch(error=>showStartupFallback(error))',
  'window.addEventListener("zenit:splash-ready", runSplashRouter, { once: true })',
  'rel="icon" type="image/png" href="/zenit-logo.png',
  'rel="apple-touch-icon" href="/zenit-logo.png',
  'function restorePendingRegistration()',
  'async function handleSplashReady()',
  'window.zenitHasRestoredWalletConnection()',
  'window.zenitOpenReturningLogin()',
  'zenitWalletHandoffIssuedAt',
  'const pendingPinChallenge=localStorage.getItem("zenitPinChallenge")',
  'const savedPinChallenge=localStorage.getItem("zenitPinChallenge")',
  'localStorage.setItem("zenitPinChallengeSetup",detail.setup?"1":"0")'
];
const missingReturningWalletStartup = returningWalletStartupContract.filter(fragment => !indexHtml.includes(fragment));
if (missingReturningWalletStartup.length > 0) {
  throw new Error(`Returning-wallet startup contract failed: missing ${missingReturningWalletStartup.join(', ')}`);
}
const restoreSessionBody = walletBridgeSource.split('async function restoreSession')[1]?.split('async function authenticate')[0] ?? '';
if (!restoreSessionBody.includes('const controller = new AbortController()') || !restoreSessionBody.includes('controller.abort()') || !restoreSessionBody.includes('setTimeout(() => controller.abort(), 10000)')) {
  throw new Error('Returning-wallet recovery contract failed: stale /api/me session restoration must be abortable and time-bounded');
}
const boundedReturningWalletSourceContract = [
  'async function withTimeout<T>',
  'No wallet signature was received within 90 seconds.',
  'Wallet verification request timed out.',
  'withTimeout(syncCurrentAccount(true), 75000'
];
boundedReturningWalletSourceContract.push('async function syncCurrentAccount(allowAuthentication = false)', 'if (!allowAuthentication) return', 'syncCurrentAccount(false)', 'zenit:wallet-auth-progress');
const missingBoundedReturningWalletSource = boundedReturningWalletSourceContract.filter(fragment => !walletBridgeSource.includes(fragment));
if (missingBoundedReturningWalletSource.length > 0) {
  throw new Error(`Bounded returning-wallet source contract failed: missing ${missingBoundedReturningWalletSource.join(', ')}`);
}
const boundedReturningWalletUiContract = [
  'Always release the login control after a completed/failed attempt',
  'if(button && !localStorage.getItem("zenitPinChallenge")'
];
const missingBoundedReturningWalletUi = boundedReturningWalletUiContract.filter(fragment => !indexHtml.includes(fragment));
if (missingBoundedReturningWalletUi.length > 0) {
  throw new Error(`Bounded returning-wallet UI contract failed: missing ${missingBoundedReturningWalletUi.join(', ')}`);
}

// QR-wallet return can close the selector backdrop while leaving an existing
// PIN input mounted. Re-dispatching the same server-issued challenge must reopen
// that modal; otherwise the connected wallet lands on a visually blank page.
const duplicatePinChallengeRecoveryContract = [
  'if(document.getElementById("loginPin") && localStorage.getItem("zenitPinChallenge")===detail.challengeId){',
  'document.getElementById("modalBackdrop")?.classList.add("returning-auth-open","open")',
  'document.getElementById("onboarding")?.classList.add("hidden-screen")'
];
const missingDuplicatePinChallengeRecovery = duplicatePinChallengeRecoveryContract.filter(fragment => !indexHtml.includes(fragment));
if (missingDuplicatePinChallengeRecovery.length > 0) {
  throw new Error(`Duplicate PIN challenge recovery contract failed: missing ${missingDuplicatePinChallengeRecovery.join(', ')}`);
}

const pinOnlyAuthContract = [
  'id="loginPinSubmit"',
  'id="restartPinLogin"',
  'VERIFY PIN & OPEN DASHBOARD',
  'CREATE PIN & OPEN DASHBOARD',
  'data-action="profile-pin-save"',
  'id="profilePinConfirm"',
  '/api/auth/pin/change'
];
const missingPinOnlyAuth = pinOnlyAuthContract.filter(fragment => !indexHtml.includes(fragment));
if (missingPinOnlyAuth.length > 0) {
  throw new Error(`PIN-only authentication contract failed: missing ${missingPinOnlyAuth.join(', ')}`);
}
if (/biometric|passkey|PublicKeyCredential|webauthn|navigator\.credentials/i.test(indexHtml)) {
  throw new Error('PIN-only authentication contract failed: paused biometric/passkey frontend code remains');
}
if (/verify (your )?email|email verification/i.test(indexHtml)) {
  throw new Error('Email-free registration contract failed: email verification language remains in the frontend');
}

// The Render service's rootDir is backend, but this build intentionally bundles the
// sibling frontend directory. Guard that the registration WhatsApp country picker
// contract is present before publishing the bundled HTML; otherwise a stale or
// partially updated selector can ship as a one-option Pakistan fallback.
const countryDataStart = indexHtml.indexOf('const WHATSAPP_COUNTRIES = [');
const countryDataEnd = indexHtml.indexOf('].map(([iso,name,dial])=>', countryDataStart);
const countryCount = countryDataStart >= 0 && countryDataEnd > countryDataStart
  ? (indexHtml.slice(countryDataStart, countryDataEnd).match(/\["[A-Z]{2}"/g) ?? []).length
  : 0;
const pickerFunctionIndex = indexHtml.indexOf('function bindWhatsAppPicker(');
const registrationBindingIndex = indexHtml.indexOf('bindWhatsAppPicker("#registrationWhatsappCountry"');

const registrationSelectStart = indexHtml.indexOf('<select id="registrationWhatsappCountry"');
const registrationSelectEnd = indexHtml.indexOf('</select>', registrationSelectStart);
const registrationSelectHtml = registrationSelectStart >= 0 && registrationSelectEnd > registrationSelectStart
  ? indexHtml.slice(registrationSelectStart, registrationSelectEnd)
  : '';
const staticOptionCount = (registrationSelectHtml.match(/<option value="[A-Z]{2}" data-dial="\d+"/g) ?? []).length;
if (countryCount < 200) {
  throw new Error(`Frontend country picker contract failed: expected at least 200 countries, found ${countryCount}`);
}
if (staticOptionCount < 200) {
  throw new Error(`Frontend country picker contract failed: expected at least 200 static registration options, found ${staticOptionCount}`);
}
if (!indexHtml.includes('id="whatsappPickerFallback"') || !indexHtml.includes('class="whatsapp-glyph"') || !indexHtml.includes('<path fill="currentColor" d="')) {
  throw new Error('Frontend country picker contract failed: resilient inline picker or WhatsApp glyph is missing');
}
if (pickerFunctionIndex < 0 || registrationBindingIndex <= pickerFunctionIndex) {
  throw new Error('Frontend country picker contract failed: registration binding must follow picker initialization helpers');
}
if (!indexHtml.includes('function countryFlagUrl(iso)') || !indexHtml.includes('https://flagcdn.com/w40/pk.png')) {
  throw new Error('Frontend country picker contract failed: image-based country flag rendering is missing');
}

const registrationHandoffContract = [
  '<form id="registrationForm" novalidate>',
  '<button type="submit" class="btn primary registration-submit" id="registrationSubmit" data-action="registration-submit">',
  'getElementById("registrationForm")?.addEventListener("submit",event=>{',
  '<button type="button" class="btn primary registration-submit" data-action="registration-wallet">',
  'const openWallet=window.zenitOpenWallet;if(typeof openWallet!=="function")'
];
const missingRegistrationHandoffContract = registrationHandoffContract.filter(fragment => !indexHtml.includes(fragment));
if (missingRegistrationHandoffContract.length > 0) {
  throw new Error(`Frontend registration-to-wallet handoff contract failed: missing ${missingRegistrationHandoffContract.join(', ')}`);
}
if (/showRegistrationWhatsAppReminder|registrationWhatsappReminderShown/.test(indexHtml)) {
  throw new Error('Frontend registration-to-wallet handoff contract failed: optional WhatsApp reminder must not block submission');
}
if (/id="skipOptionalPin"|SKIP FOR NOW · OPEN DASHBOARD/i.test(indexHtml)) {
  throw new Error('Frontend wallet-auth contract failed: returning-member PIN verification must not be skippable');
}
const serverSource = readFileSync(path.join(backendDir, 'src', 'server.ts'), 'utf8');
const emailServiceSource = readFileSync(path.join(backendDir, 'src', 'services', 'email.ts'), 'utf8');
if (/sendVerificationEmail|VerificationEmailInput/.test(emailServiceSource)) {
  throw new Error('Email-free registration contract failed: obsolete verification-email sender remains');
}
if (/\/api\/auth\/register\/resend/.test(serverSource) || /router\.(get|post)\(['"]\/register\/(verify|resend)/.test(authSource)) {
  throw new Error('Email-free registration contract failed: email-verification or resend route remains active');
}
if (/verified_at\s+is\s+not\s+null/i.test(authSource)) {
  throw new Error('Email-free registration contract failed: wallet handoff still requires email verification');
}
if (!authSource.includes("router.use('/webauthn'") || !authSource.includes('status(410)')) {
  throw new Error('PIN-only authentication contract failed: WebAuthn endpoints are not frozen');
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


const returningMemberRecoveryContract = [
  'const returningMember = (() => {',
  'localStorage.getItem("zenitAuthMode") === "existing" || localStorage.getItem("zenitKnownMember") === "1" || !!localStorage.getItem("zenitPinChallenge")',
  'onboarding?.classList.add("hidden-screen")',
  'id="returningWalletActiveDot"',
  'id="returningWalletAddress"',
  'id="verifiedWalletIdentity"',
  'WALLET VERIFIED',
  'VERIFY WALLET & CONTINUE TO PIN',
  'window.zenitRenderReturningWalletState?.(appState.wallet.connected,appState.wallet.address,status)'
];
const missingReturningMemberRecovery = returningMemberRecoveryContract.filter(fragment => !indexHtml.includes(fragment));
if (missingReturningMemberRecovery.length > 0) {
  throw new Error(`Returning-member no-onboarding contract failed: missing ${missingReturningMemberRecovery.join(', ')}`);
}
if (!indexHtml.includes('const returnTarget=""; // Returning members must never navigate back to first-time onboarding.')) {
  throw new Error('Returning-member no-onboarding contract failed: cancel route can still reveal first-time onboarding');
}


const returningStartupVisibilityContract = [
  'function showReturningStartupLoading(){',
  'id="zenitReturningStartupLoading"',
  'Preparing secure login',
  'function hideReturningStartupLoading(){'
];
const missingReturningStartupVisibility = returningStartupVisibilityContract.filter(fragment => !indexHtml.includes(fragment));
if (missingReturningStartupVisibility.length > 0) {
  throw new Error(`Returning-login startup visibility contract failed: missing ${missingReturningStartupVisibility.join(', ')}`);
}


const postPinDashboardContract = [
  'window.startApp?.();',
  'window.zenitSetWallet?.(true,data.user?.walletAddress||"");',
  'try { await window.zenitLoadBackend?.(data.token); }',
  'Dashboard render failed after authentication',
  'SECURE SIGN-IN COMPLETE',
  'RELOAD DASHBOARD'
];
const missingPostPinDashboard = postPinDashboardContract.filter(fragment => !indexHtml.includes(fragment));
if (missingPostPinDashboard.length > 0) {
  throw new Error(`Post-PIN dashboard visibility contract failed: missing ${missingPostPinDashboard.join(', ')}`);
}


const returningWalletNextStepContract = [
  'VERIFY WALLET & CONTINUE TO PIN',
  'Your PIN screen opens after server verification.',
  'Wallet connected. Select',
  'WALLET CONNECTED · SIGNATURE REQUIRED'
];
const missingReturningWalletNextStep = returningWalletNextStepContract.filter(fragment => !indexHtml.includes(fragment));
if (missingReturningWalletNextStep.length > 0) {
  throw new Error(`Returning-wallet next-step contract failed: missing ${missingReturningWalletNextStep.join(', ')}`);
}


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
