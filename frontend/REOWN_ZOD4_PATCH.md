# Reown AppKit Wallet Zod 4 compatibility patch

Zenith currently consumes `@reown/appkit-wallet@1.8.24`. Its published tarball was retrieved in CI and its SHA-512 integrity was verified against the committed frontend lockfile before this patch was authored.

## Why this patch exists

The published package pins `zod@3.22.4`, which is affected by GHSA-mrhx-c7xc-m3w5. The frontend already uses patched `zod@4.6.7`. This branch resolves the wallet package to that version and applies the Zod 4 compatibility changes required by the compiled wallet schema.

## Guarded postinstall patch

`scripts/patch-reown-appkit-wallet.mjs` modifies only the published `dist/esm/src/W3mFrameSchema.js` file. It:

1. Changes the Zod import to a namespace import.
2. Replaces the 48-alternative chained RPC schema with a single `z.union([...])`, preserving the alternatives and their order.
3. Makes the `FRAME_RPC_REQUEST_SUCCESS` payload optional, preserving the prior protocol behaviour where a success event may omit the payload key.

The script checks the expected source markers and alternative count and fails closed if the installed package layout differs. It does not edit wallet connection, provider, signing, authentication, chain, or transaction code.

## Verification

The frontend contract test verifies Zod 4.6.7 resolution, absence of the nested Zod 3 copy, frame RPC success events with and without payload, a BSC `personal_sign` request, and rejection of unknown RPC methods.

Before merge, require exact-lockfile installation, TypeScript/Vite production build, all frontend tests, full and production npm audit reports, and backend CI. Desktop and mobile wallet E2E remain a separate acceptance requirement; schema tests do not substitute for those flows.

No production deployment is part of this remediation PR.
