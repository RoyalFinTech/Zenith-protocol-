import fs from 'node:fs';
import path from 'node:path';

const schemaPath = path.resolve('node_modules/@reown/appkit-wallet/dist/esm/src/W3mFrameSchema.js');
if (!fs.existsSync(schemaPath)) {
  throw new Error('Expected published Reown wallet schema was not found; refusing an unverified install');
}
let source = fs.readFileSync(schemaPath, 'utf8');

const hasNamespaceImport = source.includes("import * as z from 'zod';");
const hasUnion = source.includes('payload: z.union([');
const hasOptionalRpcSuccess = source.includes("type: zType('FRAME_RPC_REQUEST_SUCCESS'), payload: RpcResponse.optional()");
if (hasNamespaceImport && hasUnion && hasOptionalRpcSuccess) {
  process.stdout.write('Reown wallet Zod 4 compatibility patch already applied.\n');
  process.exit(0);
}

if (!source.includes("import { z } from 'zod';")) {
  throw new Error('Unexpected Reown Zod import; refusing to patch an unknown package build');
}
source = source.replace("import { z } from 'zod';", "import * as z from 'zod';");

const startMarker = 'payload: RpcPersonalSignRequest.or(WalletGetAssetsRequest)';
const endMarker = '.or(WalletRevokePermissionsRequest)';
const start = source.indexOf(startMarker);
const end = start < 0 ? -1 : source.indexOf(endMarker, start);
if (start < 0 || end < 0) {
  throw new Error('Expected Reown RPC validation chain was not found; refusing a partial patch');
}
const chain = source.slice(start, end + endMarker.length);
const first = chain.match(/^payload:\s*(\w+)/)?.[1];
const alternatives = [...chain.matchAll(/\.or\((\w+)\)/g)].map(match => match[1]);
if (!first || alternatives.length !== 48 || alternatives.at(-1) !== 'WalletRevokePermissionsRequest') {
  throw new Error(`Unexpected RPC schema alternatives (found ${alternatives.length}); refusing to patch`);
}
const union = `payload: z.union([\n            ${[first, ...alternatives].join(',\n            ')}\n          ])`;
source = source.slice(0, start) + union + source.slice(end + endMarker.length);

const successOld = "type: zType('FRAME_RPC_REQUEST_SUCCESS'), payload: RpcResponse";
const successNew = "type: zType('FRAME_RPC_REQUEST_SUCCESS'), payload: RpcResponse.optional()";
if (!source.includes(successOld)) {
  throw new Error('Expected FRAME_RPC_REQUEST_SUCCESS schema was not found');
}
source = source.replace(successOld, successNew);

if (!source.includes("import * as z from 'zod';") ||
    !source.includes('payload: z.union([') ||
    !source.includes(successNew)) {
  throw new Error('Post-patch verification failed');
}
fs.writeFileSync(schemaPath, source);
process.stdout.write('Applied verified Reown AppKit Wallet Zod 4 compatibility patch.\n');
