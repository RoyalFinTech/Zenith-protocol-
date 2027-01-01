import assert from 'node:assert/strict';
import fs from 'node:fs';
import { W3mFrameConstants } from '../node_modules/@reown/appkit-wallet/dist/esm/src/W3mFrameConstants.js';
import { W3mFrameSchema } from '../node_modules/@reown/appkit-wallet/dist/esm/src/W3mFrameSchema.js';

const zodVersion = JSON.parse(fs.readFileSync('node_modules/zod/package.json', 'utf8')).version;
assert.equal(zodVersion, '4.6.7', 'the patched wallet must resolve Zod 4.6.7');
assert.equal(fs.existsSync('node_modules/@reown/appkit-wallet/node_modules/zod'), false,
  'the vulnerable nested Zod copy must not exist');

const rpcSuccessWithoutPayload = W3mFrameSchema.frameEvent.safeParse({
  type: W3mFrameConstants.FRAME_RPC_REQUEST_SUCCESS
});
assert.equal(rpcSuccessWithoutPayload.success, true,
  'frame RPC success without payload must remain valid');

const rpcSuccessWithPayload = W3mFrameSchema.frameEvent.safeParse({
  type: W3mFrameConstants.FRAME_RPC_REQUEST_SUCCESS,
  payload: '0x1'
});
assert.equal(rpcSuccessWithPayload.success, true,
  'frame RPC success with payload must remain valid');

const rpcRequest = W3mFrameSchema.appEvent.safeParse({
  type: W3mFrameConstants.APP_RPC_REQUEST,
  payload: {
    method: 'personal_sign',
    params: ['0xdeadbeef', '0x0000000000000000000000000000000000000001'],
    chainId: 56,
    chainNamespace: 'eip155',
    rpcUrl: 'https://bsc-dataseed.binance.org/'
  }
});
assert.equal(rpcRequest.success, true, 'BSC personal_sign RPC event must remain valid');

const invalidRpcRequest = W3mFrameSchema.appEvent.safeParse({
  type: W3mFrameConstants.APP_RPC_REQUEST,
  payload: { method: 'eth_method_that_does_not_exist', params: [] }
});
assert.equal(invalidRpcRequest.success, false, 'unknown RPC methods must remain rejected');

console.log('Reown wallet Zod 4 compatibility contract tests passed.');
