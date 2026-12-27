import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const home = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const notifications = readFileSync(new URL('../notifications.html', import.meta.url), 'utf8');
const vite = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8');
const miniApp = readFileSync(new URL('../telegram-app.html', import.meta.url), 'utf8');
const telegramService = readFileSync(new URL('../../backend/src/services/telegram.ts', import.meta.url), 'utf8');
const server = readFileSync(new URL('../../backend/src/server.ts', import.meta.url), 'utf8');

assert.match(vite, /notifications:\s*resolve\(__dirname, 'notifications\.html'\)/, 'Vite must emit notifications.html as a standalone production page');
assert.match(vite, /contactAdmin:\s*resolve\(__dirname, 'contact-admin\.html'\)/, 'Vite must emit contact-admin.html as a standalone production page');
assert.match(home, /class="telegram-menu-link" href="\/notifications\.html#telegram"/, 'Public hamburger menu must open Telegram settings directly');
assert.match(home, /class="nav-link telegram-sidebar-link" href="\/notifications\.html#telegram"/, 'Authenticated workspace navigation must expose Telegram settings');
assert.match(home, /viewBox="0 0 24 24"[^>]*width="18"[^>]*height="18"/, 'Telegram navigation must include its recognizable brand mark');
assert.match(notifications, /id="telegram"/, 'Telegram settings section must have a stable deep-link target');
assert.match(notifications, /id="telegramLink"[^>]*>Link Telegram<\/button>/, 'Telegram pairing action must be clearly labelled');
assert.match(notifications, /id="telegramWalletAccess"[^>]*href="\/">Connect wallet first/, 'Unauthenticated visitors must be directed to wallet sign-in');
assert.match(notifications, /location\.hash==='#telegram'/, 'Telegram deep links must scroll the section into view');


assert.match(vite, /telegramApp:\\s*resolve\\(__dirname, 'telegram-app\\.html'\\)/, 'Vite must emit the Telegram Mini App as a standalone production page');
assert.match(miniApp, /Telegram\\.WebApp/, 'Mini App must initialize the Telegram WebApp SDK');
assert.match(miniApp, /flow.*withdraw|withdraw.*flow/, 'Mini App must expose the withdrawal launch path');
assert.match(home, /telegramFlow==="withdraw"/, 'Withdrawal deep links must open the wallet-authenticated withdrawal modal after sign-in');
assert.match(telegramService, /setMyCommands/, 'Telegram bot must publish its command menu');
assert.match(telegramService, /setChatMenuButton/, 'Telegram bot must configure its Mini App menu button');
assert.match(telegramService, /web_app/, 'Telegram app and withdrawal commands must use secure Web App buttons');
assert.match(telegramService, /\/withdraw/, 'Telegram bot must expose a withdrawal convenience command');
assert.match(server, /https:\\/\\/telegram\\.org/, 'CSP must allow the official Telegram WebApp SDK');

console.log('Telegram navigation, Mini App and convenience command checks passed.');
