import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
const dashboardCss = readFileSync(resolve(process.cwd(), 'src/dashboard-experience.css'), 'utf8');
assert.equal((html.match(/<style\b/gi) ?? []).length, 1);
assert.equal((html.match(/<\/style>/gi) ?? []).length, 1);
assert.match(html, /<div class="splash-logo"><img src="\/zenit-logo\.png\?zenit-official-20260928"/);
assert.match(html, /src="\/zenit-financial-workspace\.svg"/);
assert.match(html, /badge-mark[^>]*><img src="\/zenit-logo\.png/);
assert.doesNotMatch(html, /Professional woman|photo-1494790108377-be9c29b29330|photo-1762341121210/);
assert.match(html, /minimum=1800/);
assert.match(html, /maximum=4200/);
assert.match(html, /zenit:splash-ready/);
assert.match(html, /window\.__zenitSplashReady=true/);
assert.match(html, /if\(window\.__zenitSplashReady\) runSplashRouter\(\)/);
assert.match(html, /async function waitForReturningLoginReady\(timeoutMs=8000\)/);
assert.match(html, /window\.addEventListener\("zenit:app-ready",finish,\{once:true\}\)/);
assert.match(html, /if\(!await waitForReturningLoginReady\(\)\)\{showStartupFallback\(\);return;\}/);
assert.match(html, /window\.zenitOpenReturningLogin\(\);/);
assert.match(html, /function showStartupFallback\(error\)/);

assert.match(html, /const pendingPinChallenge=localStorage\.getItem\("zenitPinChallenge"\)/);
assert.match(html, /if\(pendingPinChallenge\)\{[\s\S]*?localStorage\.setItem\("zenitAuthMode","existing"\)[\s\S]*?finishSplash\(\);\s*return;/);
assert.doesNotMatch(html, /localStorage\.removeItem\("zenitPinChallenge"\);\s*localStorage\.setItem\("zenitAuthMode","existing"\);/);
assert.match(html, /if\(localStorage.getItem\("zenitAuthMode"\)==="existing" \|\| localStorage.getItem\("zenitKnownMember"\)==="1"\)\{[\s\S]*?showReturningStartupLoading\(\);[\s\S]*?finishSplash\(\);[\s\S]*?waitForReturningLoginReady[\s\S]*?hideReturningStartupLoading\(\);[\s\S]*?window\.zenitOpenReturningLogin\(\);[\s\S]*?return;/);
assert.doesNotMatch(html, /if\(localStorage\.getItem\("zenitPinChallenge"\)\)\{finishSplash\(\);return;\}/);

assert.doesNotMatch(html, /SPLASH_DURATION\s*=\s*8000/);
assert.doesNotMatch(html, /setTimeout\(releaseSplash/);
assert.match(html, /@media \(max-width:820px\)[\s\S]*?\.onboard-art \{\s*display:flex;/);

assert.equal((html.match(/function openReturningLogin\(\)/g) ?? []).length, 1);
assert.match(html, /window\.zenitOpenReturningLogin=openReturningLogin;/);
assert.match(html, /window\.zenitOpenExistingLogin=\(\)=>openReturningLogin\(\);/);
assert.match(html, /<form id="registrationForm" novalidate>/);
assert.match(html, /<button type="submit"[^>]*id="registrationSubmit"[^>]*data-action="registration-submit"/);
assert.match(html, /getElementById\("registrationForm"\)\?\.addEventListener\("submit",event=>\{\s*event\.preventDefault\(\);\s*void requestRegistration\(\);\s*\}\)/);
assert.doesNotMatch(html, /registrationWhatsappReminderShown|showRegistrationWhatsAppReminder/);
assert.match(html, /CONNECT WALLET <span>→<\/span><\/button>/);
assert.match(html, /const openWallet=window\.zenitOpenWallet;if\(typeof openWallet!=="function"\)\{toast\("Wallet is still loading"/);
const pickerFunctionPos = html.indexOf('function bindWhatsAppPicker(');
const pickerBindingPos = html.indexOf('bindWhatsAppPicker("#registrationWhatsappCountry"');
assert.ok(pickerFunctionPos >= 0 && pickerBindingPos > pickerFunctionPos, "WhatsApp picker must bind only after its country data/functions are initialized");
assert.match(html, /function countryFlagUrl\(iso\)/);
assert.match(html, /class="whatsapp-flag-image"/);
assert.doesNotMatch(html, /if\(action==="registration-submit"\)/);
assert.match(html, /function internationalWhatsAppValid\(value\)/);
assert.match(html, /function composeWhatsAppNumber\(selectId,inputId\)/);
assert.match(html, /https:\/\/flagcdn\.com\/w40\/pk\.png/);
assert.match(html, /\.modal-backdrop \{ position: fixed; z-index: 110;/);
assert.doesNotMatch(html, /event\.stopImmediatePropagation\(\);openReturningLogin\(\);return;/);

console.log('✓ onboarding login wiring regression checks passed');
const walletBridge = readFileSync(resolve(process.cwd(), 'src/wallet-bridge.ts'), 'utf8');
assert.ok(html.includes('window.__ZENIT_API_BASE__ = "%VITE_API_BASE_URL%".replace(/\\/api\\/?$/i,"").replace(/\\/+$/,"");'), "Configured API base must be normalized to the origin because request paths already include /api");
assert.ok(walletBridge.includes(".trim().replace(/\\/api\\/?$/i, '').replace(/\\/+$/, '')"), "Wallet bridge must normalize an optional /api suffix before requesting root config and /api endpoints");
assert.match(html, /id="onboardExistingLogin"[^>]*data-action="existing-wallet-login"/);
assert.match(html, /if\(action==="existing-wallet-login"\)\{localStorage\.setItem\("zenitAuthMode","existing"\);const openReturning=window\.zenitOpenReturningLogin/);
assert.match(html, /requestAnimationFrame\(\(\)=>backdrop\.classList\.add\(["']open["']\)\)/);
assert.match(walletBridge, /const modalOpenResult = kit\.open\(\)/);
assert.doesNotMatch(walletBridge, /await kit\.open\(\)/);
assert.match(walletBridge, /reconcileAppKitAccount\(address\)/);
assert.match(walletBridge, /connectorIsReady\(account\)/);
assert.match(walletBridge, /Date\.now\(\) \+ 30000/);
assert.match(walletBridge, /zenit:wallet-ready/);
assert.match(walletBridge, /let appHandoffComplete = false/);
assert.match(walletBridge, /async function tryExistingWalletLogin\(\): Promise<'authenticated' \| 'connected' \| 'disconnected'>/);

assert.match(walletBridge, /Passive AppKit account observation must never initiate signing or backend login/);
const passiveProbeBody = walletBridge.split('async function tryExistingWalletLogin')[1]?.split('\n}')[0] ?? '';
const reconcileBody = walletBridge.split('async function reconcileAppKitAccount')[1]?.split('\n}')[0] ?? '';
assert.ok(!passiveProbeBody.includes('completeWalletLogin('), 'passive wallet detection must not request a signature');
assert.ok(!reconcileBody.includes('syncCurrentAccount('), 'connector reconciliation must remain observation-only');
assert.ok(walletBridge.includes('controller.abort(), 6000'), 'wallet config request must have a finite timeout');
assert.match(walletBridge, /async function withTimeout<T>/, 'wallet authentication operations must have a reusable finite timeout');
assert.match(walletBridge, /signMessage\(adapter\.wagmiConfig, \{ message \}\), 90000/, 'wallet signature must allow mobile wallet approval time while remaining bounded');
assert.match(walletBridge, /APPROVE IN YOUR CONNECTED WALLET/);
assert.match(walletBridge, /A push notification is not guaranteed/);
assert.match(walletBridge, /Do not rely on a push notification/);
assert.match(walletBridge, /No wallet signature was received within 90 seconds/);
assert.match(walletBridge, /Wallet verification request timed out/, 'backend signature verification must have a finite timeout');
assert.match(walletBridge, /withTimeout\(syncCurrentAccount\(true\), 75000/, 'wallet-to-backend handoff must have a finite timeout');
assert.match(html, /Always release the login control after a completed\/failed attempt/);
assert.match(html, /if\(button && !localStorage\.getItem\("zenitPinChallenge"\) && \$\("#appShell"\)\?\.classList\.contains\("hidden"\)\)/, 'returning login button must recover even when its modal was hidden for wallet selection');

assert.ok(html.includes('probeTimer=window.setTimeout(()=>resolve("timeout"),14000)'), 'passive UI probe must have a finite timeout');
assert.ok(html.includes('Wallet check timed out. You can still press Connect Registered Wallet to retry.'));
assert.match(walletBridge, /let existing = await waitForConnectedAccount\(1800\)/);
assert.match(walletBridge, /if \(appHandoffComplete\) return true/);
assert.match(walletBridge, /\(window as any\)\.zenitTryExistingWalletLogin = \(\) => tryExistingWalletLogin\(\)/);
assert.match(walletBridge, /onNeedWalletSelector\?\.\(\)/);
assert.match(walletBridge, /function hasAppKitConnection\(\)/);
assert.match(walletBridge, /let account = await waitForConnectedAccount\(2200\)/);
assert.match(walletBridge, /Wallet connection is not the same as application authentication/);
assert.doesNotMatch(walletBridge, /if \(authToken \|\| lastAddress\) clearLocalSession\(\)/);
assert.doesNotMatch(walletBridge, /if \(account\?\.isConnected && account\.address\) break;/);

assert.doesNotMatch(html, /params\.delete\("wallet_handoff"\);/);
assert.doesNotMatch(html, /params\.delete\("email_verified"\);/);
assert.match(html, /localStorage\.setItem\("zenitWalletHandoffToken",data\.walletHandoffToken\)/);
assert.match(html, /localStorage\.setItem\("zenitAuthMode","onboarding"\)/);

assert.match(html, /grid-template-columns:1fr;\s*grid-template-rows:minmax\(250px,42dvh\)/);
assert.match(html, /@media \(max-width:820px\)/);
assert.match(html, /window\.__zenitAppReady=true/);
assert.match(html, /zenit:app-ready/);
assert.match(html, /maximum=4200/);
assert.match(walletBridge, /function setWalletButtonsBusy\(busy: boolean\)/);
assert.match(walletBridge, /const modalOpenResult = kit\.open\(\)/);
assert.doesNotMatch(walletBridge, /await kit\.open\(\)/);
assert.match(walletBridge, /reconcileAppKitAccount\(address\)/);
assert.match(walletBridge, /connectorIsReady\(account\)/);
assert.match(walletBridge, /Date\.now\(\) \+ 30000/);
assert.doesNotMatch(walletBridge, /await \(appKit as any\)\.open\(\{ view: ['"]Connect['"] \}\)/);

console.log('✓ cross-device onboarding, splash, and wallet-open regression checks passed');


assert.match(html, /window\.zenitOpenReturningLogin=openReturningLogin;/);
assert.match(html, /window\.zenitOpenExistingLogin=\(\)=>openReturningLogin\(\);/);
assert.match(html, /id="connectReturningWallet"/);
assert.match(html, /async function waitForWalletBridgeReady/);
assert.match(html, /async function handleSplashReady\(\)/);
assert.match(html, /window\.zenitHasRestoredWalletConnection\(\)/);
assert.match(html, /window\.zenitOpenReturningLogin\?\.\(\)/);
assert.match(html, /function restorePendingRegistration\(\)/);
assert.match(html, /zenitWalletHandoffIssuedAt/);
assert.match(walletBridge, /async function hasRestoredWalletConnection\(\): Promise<boolean>/);
assert.match(walletBridge, /zenitHasRestoredWalletConnection = \(\) => hasRestoredWalletConnection\(\)/);
assert.match(html, /class="returning-auth-panel"/);
assert.ok(html.includes('img src="/zenit-logo.png" alt="ZENIT Protocol logo"'));
assert.match(html, /POWERED BY ROYAL FINTECH/);
assert.match(html, /id="returningLoginStatus"/);
assert.match(html, /Checking whether your registered wallet is already connected/);
assert.match(html, /void checkExisting\(\)/);
assert.match(html, /VERIFY WALLET & CONTINUE TO PIN/);
assert.match(html, /id="returningWalletActiveDot"/);
assert.match(html, /id="returningWalletAddress"/);
assert.match(html, /id="loginPinSubmit"/);
assert.match(html, /id="forgotPinDuringChallenge"/);
assert.match(html, /function openPinRecoveryModal\(onCancel\)/);
assert.match(html, /data-pin-recovery-cancel/);
assert.match(html, /if\(typeof onCancel==="function"\)\{onCancel\(\);return;\}/);
assert.match(html, /openPinRecoveryModal\(\(\)=>window\.dispatchEvent\(new CustomEvent\("zenit:pin-required",\{detail\}\)\)\)/);
assert.match(html, /openPinRecoveryModal\(\(\)=>window\.zenitOpenReturningLogin\?\.\(\)\)/);
assert.ok(html.includes(String.raw`if(!/^\d{4}$/.test(pin))`), "A normal four-digit PIN must pass the returning-login front-end validation.");
assert.match(html, /VERIFY PIN & OPEN DASHBOARD/);
assert.match(html, /CREATE PIN & OPEN DASHBOARD/);
assert.match(html, /Dashboard access is released only after your PIN is accepted/);
assert.match(html, /REQUIRED SIGN-IN SECURITY/);
assert.doesNotMatch(html, /optional sign-in protection|dashboard access do not depend on it|wallet login will still open your dashboard without requiring it/i);
assert.doesNotMatch(html, /biometric|passkey|PublicKeyCredential|webauthn|zenitEnrollBiometric/i); assert.ok(!html.includes("navigator.credentials"));

assert.match(html, /data-action="profile-pin-save"/);
assert.match(html, /id="profilePinConfirm"/);
assert.match(html, /backendFetch\("\/api\/auth\/pin\/change"/);
assert.match(html, /hasPin:me\.user\.has_pin===true/);
assert.match(html, /Your four-digit PIN is saved\. You will need it after wallet verification to open your dashboard/);
assert.match(html, /window\.startApp\?\.\(\);[\s\S]*?window\.zenitSetWallet\?\.\(true,data\.user\?\.walletAddress\|\|""\);[\s\S]*?try \{ await window\.zenitLoadBackend\?\.\(data\.token\); \}/);
assert.match(html, /window\.addEventListener\("zenit:pin-required"/);
assert.match(html, /localStorage\.setItem\("zenitPinChallengeSetup",detail\.setup\?"1":"0"\)/);
assert.match(html, /const savedPinChallenge=localStorage\.getItem\("zenitPinChallenge"\)/);
assert.match(html, /if\(!document\.getElementById\("loginPin"\)\)/);
assert.match(html, /challengeId:pendingChallenge/);
assert.match(html, /localStorage\.removeItem\("zenitPinChallengeSetup"\)/);
assert.match(html, /localStorage\.removeItem\("zenitPinChallengeAddress"\)/);

assert.match(html, /localStorage\.setItem\("zenitPinChallenge",detail\.challengeId\)/);
assert.match(html, /async function completePinLogin\(challengeId,pin,setup=false\)/);

assert.match(walletBridge, /if \(\(data\.pinRequired \|\| data\.pinSetupRequired\) && data\.challengeId && !data\.token\)/);
assert.match(walletBridge, /let pinChallengePending = false/);
assert.match(walletBridge, /if \(pinChallengePending\) return false/);
assert.match(walletBridge, /async function tryExistingWalletLogin\(\): Promise<'authenticated' \| 'connected' \| 'disconnected'>/);
assert.match(walletBridge, /async function completeWalletLogin/);
assert.match(walletBridge, /if \(appHandoffComplete\) return true/);
assert.match(walletBridge, /window\.dispatchEvent\(new CustomEvent\('zenit:authenticated', \{ detail: data\.user \|\| \{\} \}\)\)/);

const authSource = readFileSync(resolve(process.cwd(), '../backend/src/routes/auth.ts'), 'utf8');
assert.ok(authSource.includes("router.use('/webauthn'"), "WebAuthn routes must be disabled at the API router");
assert.ok(authSource.includes("status(410)"), "disabled WebAuthn endpoints must return 410 Gone");
assert.match(authSource, /router\.post\('\/pin\/verify'/);
assert.match(authSource, /router\.post\('\/pin\/setup'/);
assert.match(authSource, /for update of c,u/);
assert.match(authSource, /if\(row\.pin_hash\)/);
assert.match(authSource, /if \(!user && !registration\)/);
assert.match(authSource, /No ZENIT account is linked to this wallet/);
assert.match(authSource, /if \(!registration\) \{[\s\S]*?pinRequired: !!user\.pin_hash[\s\S]*?res\.json\(/);
assert.match(authSource, /insert into pin_challenges\(id,user_id,wallet_address\)/);
assert.match(authSource, /PIN verification before any application session exists/);

assert.match(html, /data-action="test-push"/);
assert.match(html, /backendFetch\(['"]\/api\/me\/push\/test['"]/);
console.log('✓ branded PIN-only login, registration, dashboard handoff and WebAuthn freeze checks passed');

assert.doesNotMatch(html, /if\(!hasSession\) document\.getElementById\("onboarding"\)/);
assert.match(html, /const finishSplash=\(\)=>document\.getElementById\("splash"\)\?\.classList\.add\("done"\)/);
assert.match(html, /id="cancelReturningLogin"/);
const cancelHandlerStart = html.indexOf("const cancelReturningLogin=()=>{");
const cancelHandlerEnd = html.indexOf("};", cancelHandlerStart);
const cancelHandler = html.slice(cancelHandlerStart, cancelHandlerEnd);
assert.ok(cancelHandlerStart >= 0 && cancelHandlerEnd > cancelHandlerStart, "Returning login must expose a cancellation handler");
assert.ok(cancelHandler.includes('localStorage.removeItem("zenitAuthMode")'), "Cancelling must clear the route flag that would reopen returning login");
assert.ok(cancelHandler.includes('document.createElement("section")'), "Cancelling must show a visible cancellation state rather than a blank screen");
assert.ok(cancelHandler.includes('cancelled.id="zenitLoginCancelled"'), "The cancellation state must have a stable identity");
assert.ok(cancelHandler.includes('openReturningLogin()'), "The cancellation state must offer a retry route");
assert.ok(!cancelHandler.includes('onboarding?.classList.remove("hidden-screen")'), "Cancelling a returning login must not reveal first-time onboarding");
assert.ok(!cancelHandler.includes("window.location.reload()"), "Cancelling must not reload into the same returning-login route");
assert.match(html, /const returnTarget=""; \/\/ Returning members must never navigate back to first-time onboarding\./);
assert.match(html, /window\.location\.reload\(\)/, "Cancelling returning login must restart the returning route rather than reveal onboarding.");
assert.match(html, /backdrop\.classList\.add\("returning-auth-open","open"\)/);
assert.match(walletBridge, /if \(pinChallengePending \|\| localStorage\.getItem\('zenitPinChallenge'\)\) return false/);
console.log('✓ returning-wallet route, PIN handoff and modal cancel regressions passed');


// Splash startup must always have a self-contained visible recovery path.
assert.match(html, /function showStartupFallback\(error\)/);
assert.match(html, /splash\.classList\.add\("done"\)/);
assert.match(html, /onboarding\.classList\.remove\("hidden-screen"\)/);
assert.match(html, /function runSplashRouter\(\)/);
assert.match(html, /handleSplashReady\(\)\.catch\(error=>showStartupFallback\(error\)\)/);
assert.match(html, /window\.addEventListener\("zenit:splash-ready", runSplashRouter, \{ once: true \}\)/);
assert.match(html, /Dispatch routing readiness before touching optional browser storage/);
assert.match(html, /armIndependentRecovery\(20000\)/);
assert.match(html, /window\.addEventListener\("pageshow", \(\) =>/);
assert.doesNotMatch(html, /const hasSession=Boolean\(localStorage\.getItem\("zenitToken"\)\)/);
assert.match(html, /rel="icon" type="image\/png" href="\/zenit-logo\.png/);
assert.match(html, /rel="apple-touch-icon" href="\/zenit-logo\.png/);
console.log('✓ startup exception recovery and raster brand icon checks passed');


// The splash watchdog must execute independently of the monolithic app controller.
assert.match(html, /<script id="zenitIndependentStartupRecovery">/);
assert.match(html, /window\.addEventListener\("error", event =>/);
assert.match(html, /window\.addEventListener\("unhandledrejection", event =>/);
assert.match(html, /startup route did not become visible within 15 seconds/);
assert.match(html, /window\.dispatchEvent\(new CustomEvent\("zenit:startup-route-ready"\)\)/);
assert.match(html, /if \(visible\(onboarding\)\) \{/);
assert.match(html, /if \(visible\(registration\) \|\| visible\(appShell\) \|\| backdrop\?\.classList\.contains\("open"\)\)/);
console.log('✓ independent watchdog covers blank-screen startup failures');

assert.match(html, /<section class="onboarding" id="onboarding" aria-label="Zenit Protocol introduction">/);
assert.match(html, /Progressive fallback: keep the welcome screen rendered beneath the splash/);
assert.match(html, /if \(visible\(onboarding\)\) \{[\s\S]*?splash\.classList\.add\("done"\)/);


assert.match(walletBridge, /async function syncCurrentAccount\(allowAuthentication = false\)/, 'wallet resume must default to observation/session restore only');
assert.match(walletBridge, /if \(!allowAuthentication\) return/, 'passive resume must never request a wallet signature');
assert.match(walletBridge, /syncCurrentAccount\(false\)/, 'focus and pageshow resume must explicitly remain passive');
assert.match(walletBridge, /zenit:wallet-auth-progress/, 'wallet login must expose the current authentication stage');
assert.match(walletBridge, /async function waitForConnectorReady\(address: string, timeoutMs = 20000\)/, 'mobile wallet connector hydration must be allowed enough time after the wallet app returns');
assert.match(html, /onWalletAuthProgress/, 'returning login must display live wallet authentication progress');

assert.match(html, /if\(document\.getElementById\("loginPin"\) && localStorage\.getItem\("zenitPinChallenge"\)===detail\.challengeId\)\{[\s\S]*?classList\.add\("returning-auth-open","open"\)[\s\S]*?return;/, "A duplicate restored PIN challenge must reopen its existing modal instead of leaving the PIN form hidden after QR wallet return.");
console.log('✓ duplicate PIN challenge reopens hidden modal after QR wallet return');


// Returning members must not be routed to onboarding by either startup fallback.
assert.match(html, /const returningMember = \(\(\) => \{[\s\S]*?zenitAuthMode.*?existing[\s\S]*?zenitPinChallenge[\s\S]*?\}\)\(\);/);
assert.match(html, /if\(returningMember\)\{[\s\S]*?onboarding\?\.classList\.add\("hidden-screen"\)[\s\S]*?zenitOpenReturningLogin/);
assert.match(html, /id="returningWalletActiveDot"/);
assert.match(html, /id="returningWalletAddress"/);
assert.match(html, /VERIFY WALLET & CONTINUE TO PIN/);
assert.match(html, /returning-auth-wallet\.is-connected \.returning-auth-active-dot/);
assert.match(html, /window\.zenitRenderReturningWalletState\?\.\(appState\.wallet\.connected,appState\.wallet\.address,status\)/);
assert.match(html, /const returnTarget=""; \/\/ Returning members must never navigate back to first-time onboarding\./);
console.log('✓ returning users stay on login/PIN route with masked connected wallet identity and active indicator');

assert.match(walletBridge, /zenitGetConnectedWalletAddress = \(\) =>/);
assert.match(html, /const detectedAddress=result==="connected"[\s\S]*?window\.zenitSetWallet\?\.\(true,detectedAddress\)/);

assert.match(html, /id="verifiedWalletIdentity"/);
assert.match(html, /WALLET VERIFIED/);
assert.match(html, /connectedAddress\.slice\(0,8\).*connectedAddress\.slice\(-4\)/);


// A saved PIN challenge is not a successful route until its listener rendered the PIN UI.
assert.ok(html.includes('const showReturningRecovery = (reason) =>'));
assert.ok(html.includes('const pinVisible = Boolean(modalOpen && modal?.querySelector("#loginPin"))'));
assert.ok(html.includes('the PIN/login controller did not produce a visible screen'));
assert.ok(html.includes('RELOAD SECURE LOGIN'));


// Startup incident diagnostics expose the first runtime fault and PIN-event outcome.
assert.ok(html.includes('const recordStartupFault = (kind, message, file = "", line = 0, column = 0) =>'));
assert.ok(html.includes('First captured fault:'));
assert.ok(html.includes('RECEIVED BUT NOT RENDERED'));
assert.ok(html.includes('No uncaught startup error captured'));


// The single-element selector helper must never be treated as a collection during startup.
assert.ok(!/(^|[^$])\$\("\.nav-link"\)\.forEach\(/m.test(html), 'nav-link collection binding must use $$(), not the single-element $() helper');
console.log('✓ startup selector helper regression check passed');


// A saved PIN challenge must be rendered immediately after app readiness, not by the 15s watchdog.
assert.match(html, /Do not wait for the independent 15-second watchdog[\s\S]*?zenit:pin-required/);
assert.match(html, /zenitPinChallengeExpiresAt/);
assert.match(html, /Wallet verification expired/);
assert.match(html, /Your PIN was not rejected/);
assert.match(html, /const login=window\.zenitOpenWallet/);
assert.match(walletBridge, /expiresAt\?: string \| number/);
assert.match(walletBridge, /zenitPinChallengeExpiresAt/);
console.log('✓ PIN challenge expiry and immediate splash handoff regression checks passed');

assert.match(html, /showReturningStartupLoading\(\);[\s\S]*?finishSplash\(\);[\s\S]*?waitForReturningLoginReady/);
assert.ok(!html.includes('if(localStorage.getItem("zenitAuthMode")==="existing"){\n        await waitForWalletBridgeReady();'));
console.log('✓ returning-member login is not blocked by wallet bridge hydration');


// Returning members see a secure, visible loading surface during delayed controller initialization.
assert.match(html, /function showReturningStartupLoading\(\)/);
assert.match(html, /Preparing secure login/);
assert.match(html, /showReturningStartupLoading\(\);[\s\S]*?finishSplash\(\);[\s\S]*?waitForReturningLoginReady/);
assert.match(html, /hideReturningStartupLoading\(\);[\s\S]*?window\.zenitOpenReturningLogin\(\)/);
console.log('✓ returning-login startup never leaves a blank post-splash interval');


// A server-verified PIN must reveal the member shell before optional backend hydration.
assert.match(html, /function startApp\(\)\{[\s\S]*?shell\?\.classList\.remove\("hidden"\)[\s\S]*?try \{ render\(\); \}[\s\S]*?Dashboard render failed after authentication/);
assert.match(html, /server has accepted the PIN and issued a session[\s\S]*?window\.startApp\?\.\(\);[\s\S]*?try \{ await window\.zenitLoadBackend\?\.\(data\.token\); \}/);
assert.match(html, /SECURE SIGN-IN COMPLETE[\s\S]*?RELOAD DASHBOARD/);
console.log('✓ verified PIN reveals dashboard before backend hydration and render failures show recovery UI');


// A wallet connection event must update both the green connected card and the next-step CTA.
assert.match(html, /const renderWalletState=\(connected,address\)=>\{[\s\S]*?WALLET CONNECTED · SIGNATURE REQUIRED[\s\S]*?VERIFY WALLET & CONTINUE TO PIN[\s\S]*?Your PIN screen opens after server verification/);
assert.match(html, /window\.zenitSetWallet=\(connected,address,status="Connected"\)=>\{[\s\S]*?window\.zenitRenderReturningWalletState\?\.\(appState\.wallet\.connected,appState\.wallet\.address,status\)/);
assert.match(html, /button\.textContent="VERIFY WALLET & CONTINUE TO PIN →"/);
console.log('✓ connected wallet state updates the returning-login CTA and clearly explains ownership-signature then PIN flow');


// Keep mobile wallet approval guidance visible and accessible while a signature is pending.
assert.match(html, /status\.classList\.add\("wallet-approval-pending"\)/);
assert.match(html, /aria-live","assertive"/);
assert.match(html, /status\.classList\.remove\("wallet-approval-pending"\)/);
assert.match(dashboardCss, /\.wallet-approval-pending\{[^}]*white-space:normal/s);
console.log('✓ wallet approval guidance remains visible and accessible while signature approval is pending');

// Package economics must render real configured percentages in plain language.
assert.match(html, /Where does your package payment go\?/);
assert.match(html, /Sponsor referral/);
assert.match(html, /Matrix pool/);
assert.match(html, /Platform operations/);
assert.match(html, /Number\.isFinite\(Number\(appState\.economics\.directPercent\)\)/);
assert.doesNotMatch(html, /Every confirmed package payment is allocated \$\{Number\.isFinite/);
assert.match(html, /A payment is not treated as confirmed until the payment process verifies it/);
console.log('✓ package purchase guide explains configured allocation in plain language and does not expose template placeholders');

// Matrix heading and metric cards must adapt without collapsing their content columns.
assert.match(dashboardCss, /\.matrix-command\{grid-template-columns:minmax\(0,1fr\) minmax\(220px,260px\)/);
assert.match(dashboardCss, /\.matrix-metrics\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
assert.match(dashboardCss, /@media\(max-width:760px\)\{\.matrix-command\{grid-template-columns:minmax\(0,1fr\)\}/);
console.log('✓ matrix summary and metrics use responsive, non-collapsing desktop and mobile grids');

// A previously authenticated browser must return to secure login after its session expires.
assert.match(html, /localStorage\.getItem\("zenitKnownMember"\)==="1"/);
assert.match(html, /localStorage\.setItem\("zenitAuthMode","existing"\);[\s\S]*?showReturningStartupLoading\(\)/);
assert.match(walletBridge, /localStorage\.setItem\('zenitKnownMember', '1'\)/);
assert.match(html, /if\(localStorage\.getItem\("zenitKnownMember"\)==="1"\)\{appState\.pendingReferral=""/);
console.log('✓ remembered-member routing survives expired sessions without applying incoming referrals to existing members');
