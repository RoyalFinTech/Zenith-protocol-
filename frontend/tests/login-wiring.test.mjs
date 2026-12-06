import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const html=readFileSync(resolve(process.cwd(),'index.html'),'utf8');
const walletBridge=readFileSync(resolve(process.cwd(),'src/wallet-bridge.ts'),'utf8');
const dashboardCss=readFileSync(resolve(process.cwd(),'src/dashboard-experience.css'),'utf8');

assert.ok(html.includes('<div class="splash-logo"><img src="/zenit-logo.png'));
assert.match(html,/id="onboarding"/);
assert.match(html,/id="registrationScreen"/);
assert.match(html,/WELCOME TO ZENIT PROTOCOL/);
assert.match(html,/Connect your BNB Smart Chain wallet to create your secure ZENIT account/);
assert.match(html,/id="onboardNext">CONNECT WALLET/);
assert.match(html,/id="onboardPager"[^>]*style="display:none"/);
assert.match(html,/id="registrationScreen"/);
assert.match(html,/async function handleSplashReady/);
assert.match(html,/Wallet-first entry: registration handoffs and login PIN challenges are retired/);
assert.match(html,/localStorage\.removeItem\(key\)/);
const walletAuthFlow=walletBridge.split('async function authenticate')[1]?.split('async function reconcileAppKitAccount')[0]??'';
assert.doesNotMatch(walletAuthFlow,/zenit:pin-required/);
assert.match(html,/id="appShell"/);
assert.match(walletBridge,/referralCode: localStorage\.getItem\('zenitPendingReferral'\)/);
assert.ok(html.includes('const incomingReferral=new URLSearchParams(window.location.search).get("ref")'));
assert.ok(html.includes('/^[A-F0-9]{12}$/'));
assert.match(walletBridge,/signMessage\(adapter\.wagmiConfig, \{ message \}\)/);
assert.match(walletBridge,/Wallet connection is not the same as application authentication/);
assert.match(dashboardCss,/\.dashboard/);
console.log('✓ wallet-first welcome, referral, and dashboard access regression checks passed');
