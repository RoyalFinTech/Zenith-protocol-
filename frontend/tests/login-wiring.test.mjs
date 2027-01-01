import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const html=readFileSync(resolve(process.cwd(),'index.html'),'utf8');
const walletBridge=readFileSync(resolve(process.cwd(),'src/wallet-bridge.ts'),'utf8');
const dashboardCss=readFileSync(resolve(process.cwd(),'src/dashboard-experience.css'),'utf8');
const supportPage=readFileSync(resolve(process.cwd(),'contact-admin.html'),'utf8');
const adminPortal=readFileSync(resolve(process.cwd(),'../admin-portal/index.html'),'utf8');

assert.ok(html.includes('<div class="splash-logo"><img src="/zenit-logo.png'));
assert.match(html,/id="onboarding"/);
assert.match(html,/WELCOME · CONNECT WALLET/);
assert.match(html,/Connect your BNB Smart Chain wallet to create your secure ZENIT account/);
assert.match(html,/id="onboardNext">CONNECT WALLET/);
assert.match(html,/id="onboardPager"[^>]*style="display:none"/);
assert.doesNotMatch(html, /id="registrationScreen"/, "Retired registration screen must be removed");
assert.match(html,/async function handleSplashReady/);
assert.match(html,/Wallet-first entry: registration handoffs and login PIN challenges are retired/);
assert.match(html,/localStorage\.removeItem\(key\)/);
assert.doesNotMatch(walletBridge,/zenit:pin-required/);
assert.match(html,/id="appShell"/);
assert.match(walletBridge,/referralCode: localStorage\.getItem\('zenitPendingReferral'\)/);
assert.ok(html.includes('const referralPathMatch=window.location.pathname.match'));
assert.ok(html.includes('referralPathMatch?.[1]'));
assert.match(html,/id="welcomeReferral"/);
assert.match(html,/zenitWelcomeReferralPreview/);
assert.match(html,/YOUR REFERRAL CODE/);
assert.match(html,/CONTINUE WITH REFERRAL/);
assert.match(html,/This invitation will be linked to your wallet and used for your Starter package sponsor and matrix placement/);
assert.ok(html.includes('/^[A-F0-9]{12}$/'));
assert.match(walletBridge,/signMessage\(adapter\.wagmiConfig, \{ message \}\)/);
assert.doesNotMatch(walletBridge,/zenitAuthMode|walletHandoffToken|zenitWalletHandoffToken|zenitPendingRegistration/, "Wallet authentication must not depend on retired registration handoff state");
assert.match(walletBridge,/Wallet connection is not the same as application authentication/);
assert.match(dashboardCss,/\.dash-/);
assert.match(html,/function matrixLockSvg\(/);
assert.match(html,/function show2x6ComingSoon\(/);
assert.match(html,/2×6 Matrix — Coming Soon/);
assert.match(html,/2×6 · Coming soon/);
assert.doesNotMatch(html,/api\/dashboard\/matrix\/2x6/);
assert.match(html,/packageCode\.startsWith\("2x6-"\)/);
assert.match(html,/Only the 2×4 Matrix is currently available/);

assert.equal((html.match(/<style\b/gi)??[]).length,1);
assert.match(html,/src="\/IMG-20270101-WA0001\.jpg\?v=20270101"/);
assert.match(html,/badge-mark[^>]*><img src="\/zenit-logo\.png/);
assert.doesNotMatch(html,/Professional woman|photo-1494790108377-be9c29b29330|photo-1762341121210/);
assert.match(html,/zenit:splash-ready/);
assert.match(html,/window\.__zenitSplashReady=true/);
assert.match(html,/function bindWhatsAppPicker\(/);
assert.match(html,/function countryFlagUrl\(iso\)/);
assert.match(html,/class="whatsapp-flag-image"/);
assert.match(html,/https:\/\/flagcdn\.com\/w40\/pk\.png/);
assert.match(html,/\.modal-backdrop \{ position: fixed; z-index: 110;/);
assert.match(html,/@media \(max-width:\s*820px\)[\s\S]*?\.onboard-art \{\s*display:flex;/);
assert.match(walletBridge,/const modalOpenResult = kit\.open\(reopenConnectView \? \{ view: 'Connect' \} : undefined\)/);
assert.doesNotMatch(walletBridge,/await kit\.open\(\)/);
assert.match(walletBridge,/reconcileAppKitAccount\(address\)/);
assert.ok(html.includes('if(!/^(?:0|[1-9]\\d*)(?:\\.\\d{1,8})?$/.test(amount)'), 'Withdrawal amount validation must accept ordinary decimal numbers');
assert.ok(html.includes('if(!/^\\d{4}$/.test(pin)||pin!==confirmation)'), 'First-withdrawal PIN setup must accept exactly four digits');
assert.ok(html.includes('Forgot PIN?'));
assert.ok(html.includes('profile-pin-forgot'));
assert.ok(html.includes('profile-pin-reset-confirm'));
assert.ok(html.includes('/api/auth/pin/reset/request'));
assert.ok(html.includes('/api/auth/pin/reset/verify'));
assert.doesNotMatch(html, /id="registrationScreen"/, "Retired registration screen must be removed");
assert.doesNotMatch(html, /zenitFrozenRegistrationGuard/, "Retired registration guard must be removed");
assert.match(html, /data-route="wallet-welcome"/);
assert.match(html, /WELCOME · CONNECT WALLET/);
assert.match(html, /Your wallet signature was verified/);

assert.match(html,/This PIN protects withdrawals only/);
assert.match(walletBridge,/connectorIsReady\(account\)/);
assert.match(walletBridge,/const ready = allowAuthentication\s*\? await waitForConnectorReady\(account\.address, 8000\)\s*: connectorIsReady\(account\)/, 'Passive wallet events must not block an explicit sign-in tap for the full connector hydration timeout');
assert.match(walletBridge,/wallet is already connected; we are now waiting for ownership[\s\S]*?setWalletButtonsBusy\(false\);[\s\S]*?completeWalletLogin\(\)/i, 'Already-connected wallet sign-in must release the CHECKING WALLET button while waiting for approval');
assert.match(walletBridge,/Date\.now\(\) \+ 120000/);
assert.match(walletBridge,/const cfg = PROJECT_ID \? null : await loadPublicConfig/);
assert.match(walletBridge,/if \(allowAuthentication && !appHandoffComplete\) return syncCurrentAccount\(true\)/);
assert.match(walletBridge,/105000/);
assert.match(walletBridge,/zenit:wallet-ready/);
assert.match(walletBridge,/document\.querySelectorAll<HTMLElement>\('\[data-action="wallet"\], #onboardNext'\)/);
assert.match(walletBridge,/void init\(\)\s*\.then\(\(\) =>/);
assert.match(walletBridge,/const existing = currentWalletAccount\(\)/);
assert.match(walletBridge,/if \(!appKit \|\| !adapter\) \{[\s\S]*?await init\(\);[\s\S]*?setWalletButtonsBusy\(false\);[\s\S]*?Wallet selector is not ready yet/);
assert.doesNotMatch(walletBridge,/let existing = await waitForConnectedAccount\(1800\)/);
assert.match(walletBridge,/transient user activation and can prevent/);
assert.ok(walletBridge.includes(".trim().replace(/"));


const startupRecovery = html.split('<script id="zenitIndependentStartupRecovery">')[1]?.split('</script>')[0] ?? '';
assert.ok(startupRecovery.length > 0, 'Independent startup recovery must remain available');
assert.doesNotMatch(startupRecovery, /zenitKnownMember|zenitPinChallenge|zenitOpenReturningLogin|loginPin|PIN/i, 'Startup recovery must not route returning members into retired PIN login');
assert.match(startupRecovery, /Restored wallet-first welcome screen/);
assert.match(startupRecovery, /onboarding\?\.classList\.remove\("hidden-screen"\)/);
assert.doesNotMatch(walletBridge, /VERIFY WALLET & CONTINUE TO PIN|signature and PIN verification complete|PIN verification is a separate required step/i, 'Wallet-first retry guidance must not refer to the retired login PIN flow');

console.log('✓ wallet-first welcome, referral, and dashboard access regression checks passed');


assert.match(html,/\.splash \{ display: none !important; \}/, 'Splash overlay must never block the wallet-first welcome screen');
const splashBootstrap = html.slice(html.indexOf('<script id="zenitSplashBootstrap">'), html.indexOf('</script>', html.indexOf('<script id="zenitSplashBootstrap">')));
assert.match(splashBootstrap,/window.__zenitSplashReady=true/);
assert.match(splashBootstrap,/window.dispatchEvent\(new CustomEvent\("zenit:splash-ready"\)\)/);
assert.doesNotMatch(splashBootstrap,/setTimeout|requestAnimationFrame|fetch\(/, 'Splash readiness must not wait for timers, frames, or network requests');

assert.match(walletBridge,/setWalletButtonsBusy\(true, 'PREPARING WALLET…'\)/);
assert.match(walletBridge,/void reconcileAppKitAccount\(address\)[\s\S]*?syncCurrentAccount\(false\)/);
assert.match(walletBridge,/void syncCurrentAccount\(false\)\.catch\(\(\) => undefined\)/);
assert.match(html,/Built and powered by <a class="royalfintech-link" href="http:\/\/royalfintechwebsite\.onrender\.com"/);
assert.match(html,/class="welcome-footer"/);

assert.match(html,/html\.wallet-welcome-active,\s*body\.wallet-welcome-active/);
assert.doesNotMatch(html,/html, body \{[^}]*overflow:hidden !important/s, "The dashboard must not inherit the wallet welcome page's global scroll lock");
assert.match(html,/classList\.add\("wallet-welcome-active"\)/);
assert.match(html,/classList\.remove\("wallet-welcome-active"\)/);
assert.match(walletBridge,/switchChain\(adapter\.wagmiConfig, \{ chainId: BSC_CHAIN_ID \}\)/);
assert.match(walletBridge,/async function ensureBscNetwork\(\)/);

assert.match(html,/Activation time remaining/);
assert.match(html,/Start a new activation/);
assert.match(html,/html\.theme-light \.package-status-dock/);
assert.match(walletBridge,/\/api\/packages\/purchases\/\$\{purchase\.id\}\/submit/);

assert.match(supportPage,/class="success-logo" src="\/zenit-logo\.png"/);
assert.match(supportPage,/respond within 24 hours/i);
assert.match(supportPage,/id="successClose"/);
assert.match(adminPortal,/id="supportCount"/);
assert.match(adminPortal,/open_messages/);

assert.match(walletBridge,/zenit:account-suspended/);
assert.match(walletBridge,/zenitSubmitSuspensionReview/);
assert.match(html,/Your account is suspended/);
assert.match(html,/Submit account review/);
assert.match(html,/within 24 hours/);


// The live member hamburger/sidebar must expose the demo handoff immediately,
// with copy that distinguishes the simulated workspace from the live account.
assert.match(html, /<nav class="nav demo-entry-nav" aria-label="Demo workspace">/);
assert.match(html, /data-action="switch-demo"[^>]*aria-label="Switch to Zenith Demo/);
assert.ok(html.includes("<strong>Switch to Zenith Demo</strong>"));
assert.match(html, /Open simulated workspace · no real funds/);
assert.match(html, /Switching to Zenith Demo/);


// Workspace switch is a high-contrast premium control in both color modes.
assert.match(html, /Switch to Zenith Demo/);
assert.match(html, /html\.theme-light \.demo-switch-nav/);
assert.match(html, /#ffe27a/);
assert.match(html, /Open simulated workspace · no real funds/);

// Both live/demo workspace-switch links must brighten and glow on hover, focus and press.
assert.match(html,/\.demo-switch-nav:hover,\.demo-switch-nav:focus,\.demo-switch-nav:focus-visible,\.demo-switch-nav:active/);
assert.match(html,/demo-switch-gold-glow/);
assert.match(html,/0 0 38px rgba\(255,174,24,\.48\)/);
assert.match(html,/\.demo-switch-nav:active\{transform:translateY\(0\) scale\(\.985\)!important/);
assert.match(html,/@media\(prefers-reduced-motion:reduce\)\{\.demo-switch-nav/);

// Regression guard: explicitly pin the gold background image and colour over generic hover styles.
assert.ok(html.includes("html body #appShell .sidebar .nav .demo-switch-nav:hover"));
assert.ok(html.includes("background-color:#f4bd36!important"));
assert.ok(html.includes("background-image:linear-gradient(112deg,#fff0a8 0%,#ffdc68 44%,#f2b52a 100%)!important"));
assert.ok(html.includes("forced-color-adjust:none"));
assert.ok(html.includes("demo-switch-nav:active"));

assert.match(html,/walletPrincipalMarkup\(\) \+ walletSafetyNotice\(\)/, 'production wallet page must place principal and security notices after wallet actions and history');
assert.ok(html.includes('Available principal can be used for package activation; it is not included in your withdrawable earnings balance.'), 'principal wording must distinguish activation funds from withdrawable earnings');

assert.match(html,/function depositModal\(\)/, 'The production member workspace must expose a dedicated USDT deposit modal');
assert.match(html,/data-action="deposit">Deposit USDT/, 'Production navigation must expose a clearly labelled Deposit USDT action');
assert.match(html,/if\(action==="deposit"\)[\s\S]*?depositModal\(\);return;/, 'Deposit action must open the real USDT deposit flow');
assert.doesNotMatch(html,/if\(action==="deposit"\)[\s\S]{0,300}?purchaseModal\(\)/, 'Deposit must not be routed to package purchase');
assert.match(html,/data-action="deposit-submit"/, 'Deposit modal must submit the real wallet transfer');
assert.match(walletBridge,/api\/deposits\/intents/, 'Wallet bridge must create an authenticated deposit intent');
assert.match(walletBridge,/functionName:'transfer'[\s\S]*?args:\[intent\.receiver_address,parseUnits\(amount,intent\.decimals\)\]/, 'Wallet bridge must transfer exact USDT amount to the server-provided receiver');
assert.match(walletBridge,/api\/deposits\/intents\/\$\{intent\.id\}\/submit/, 'Wallet bridge must submit the on-chain transaction hash');
assert.match(walletBridge,/api\/deposits\/intents\/\$\{intent\.id\}\/confirm/, 'Wallet bridge must request server-side on-chain confirmation');

assert.ok(html.includes('id="onboardHeroImage" src="/IMG-20270101-WA0001.jpg?v=20270101"'), 'Wallet welcome must use the uploaded ZENIT promo image');
assert.ok(html.includes('object-fit: contain;'), 'Promo artwork must remain fully visible without cropping');
assert.ok(html.includes('aspect-ratio: 3 / 2;'), 'Promo artwork must preserve its native 3:2 aspect ratio');
assert.ok(html.includes('.onboard-art {\n        display: flex !important;'), 'Promo artwork must remain visible on mobile');
