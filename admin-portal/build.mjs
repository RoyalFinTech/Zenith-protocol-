import { cp, mkdir, rm, writeFile } from 'node:fs/promises';

const apiOrigin = String(process.env.ZENIT_API_URL || '').trim();
if (!apiOrigin) throw new Error('ZENIT_API_URL is required to build the isolated demo admin portal');
const parsed = new URL(apiOrigin);
if (parsed.protocol !== 'https:') throw new Error('ZENIT_API_URL must use HTTPS');

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await cp('index.html', 'dist/index.html');
await cp('demo-banner.js', 'dist/demo-banner.js');
await writeFile('dist/demo-config.js', 'window.ZENIT_API_URL = ' + JSON.stringify(parsed.origin) + ';' + String.fromCharCode(10), 'utf8');
console.log('Built isolated ZENIT demo admin portal for', parsed.origin);
