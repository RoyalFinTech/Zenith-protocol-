import { createAppKit } from '@reown/appkit';
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi';
import { bsc } from '@reown/appkit/networks';
import { getAccount, signMessage, writeContract, waitForTransactionReceipt, switchChain } from '@wagmi/core';
import { erc20Abi, parseUnits } from 'viem';

const API = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/api\/?$/i, '').replace(/\/+$/, '');
const PROJECT_ID = import.meta.env.VITE_REOWN_PROJECT_ID || '';
const BSC_CHAIN_ID = 56;

let appKit: ReturnType<typeof createAppKit> | null = null;
let adapter: WagmiAdapter | null = null;
let appKitConnectedAddress = '';
let authToken = localStorage.getItem('zenitToken') || '';
let initPromise: Promise<void> | null = null;
let lastAddress = '';
let authInFlightAddress = '';
let purchaseInFlight = false;
let depositInFlight = false;
let packageSettlementRecoveryTimer: ReturnType<typeof setInterval> | null = null;
let packageSettlementRecoveryInFlight = false;
let depositRecoveryTimer: ReturnType<typeof setInterval> | null = null;
let depositRecoveryInFlight = false;
let syncInFlight: Promise<void> | null = null;
let authRetryAt = 0;
// True only after this tab has completed a valid session restore/authentication
// and dispatched the event that reveals the authenticated dashboard.
let appHandoffComplete = false;
let pinChallengePending = false;

async function withTimeout<T>(operation: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function loadPublicConfig() {
  const base = API || window.location.origin;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(`${base}/config/public`, {
      headers: { accept: 'application/json' },
      signal: controller.signal
    });
    if (!response.ok) throw new Error('Unable to load wallet configuration');
    return await response.json() as {
      chainId: number;
      walletConnectProjectId: string;
      metadata: { name: string; description: string; url: string; icons: string[] };
    };
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Wallet configuration request timed out. Check the connection and retry.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function init() {
  if (appKit && adapter) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    // The public config is only a fallback when no Reown project ID is baked into this build.
    // Avoid a network round-trip before opening the wallet selector when it is already configured.
    const cfg = PROJECT_ID ? null : await loadPublicConfig().catch(() => null);
    const projectId = PROJECT_ID || cfg?.walletConnectProjectId || '';
    if (!projectId) throw new Error('Reown project ID is not configured');

    const metadata = cfg?.metadata || {
      name: 'Zenit Protocol',
      description: 'Decentralized Wealth Network',
      url: window.location.origin,
      icons: []
    };

    // Keep the AppKit configuration aligned with the last known-good production
    // wallet build. Do not disable injected/EIP-6963 on mobile: wallet browsers
    // (MetaMask, Trust Wallet, etc.) rely on those providers for direct connection.
    adapter = new WagmiAdapter({ projectId, networks: [bsc], enableReconnect: true } as any);
    appKit = createAppKit({
      adapters: [adapter],
      projectId,
      networks: [bsc],
      defaultNetwork: bsc,
      themeMode: 'dark',
      enableWalletGuide: false,
      metadata,
      features: { analytics: false, email: false, socials: false, connectMethodsOrder: ['wallet'] }
    } as any);

    // AppKit is the authoritative source for wallet connection state.
    // This is important on mobile because WalletConnect can finish the
    // connection after the browser returns from the wallet app.
    (window as any).zenitWalletBridgeReady = true;
    window.dispatchEvent(new CustomEvent('zenit:wallet-ready'));
    appKit.subscribeAccount((state: any) => {
      const address = state?.address as string | undefined;
      const chainId = state?.chainId == null ? undefined : Number(state.chainId);

      if (!state?.isConnected || !address) {
        appKitConnectedAddress = '';
        // A provider may briefly publish a disconnected state while restoring
        // its session on reload/mobile return. Keep the server-authenticated
        // session; the explicit Disconnect action performs local logout.
        (window as any).zenitSetWallet?.(false, '', 'Not connected');
        return;
      }

      // Track AppKit's own connection event as well as Wagmi's account state.
      // On some mobile returns AppKit updates first while the signing connector
      // takes longer to become available.
      appKitConnectedAddress = address;

      if (chainId && chainId !== BSC_CHAIN_ID) {
        (window as any).zenitSetWallet?.(false, address || '', 'Wrong network');
        (window as any).zenitToast?.(
          'Wrong network',
          'Please switch your wallet to BNB Smart Chain (BSC) before authenticating.',
          'warning'
        );
        return;
      }

      // The provider connection is real even while backend authentication is
      // completing. Reflect it immediately so the UI never falls back to
      // "Connect wallet" merely because the API is slow or temporarily busy.
      (window as any).zenitSetWallet?.(true, address);
      // WalletConnect mobile/QR sessions can publish AppKit account state before
      // Wagmi has hydrated the matching signing connector. Reconcile until the
      // exact account and connector are ready instead of making a one-shot sync.
      void reconcileAppKitAccount(address)
        .then(() => syncCurrentAccount(false))
        .catch(() => undefined);
    });

    // AppKit may already have restored a mobile/injected wallet before the
    // subscription callback's first state notification. Reconcile that initial
    // state immediately; this is read-only unless a valid server session exists.
    void syncCurrentAccount(false).catch(() => undefined);

    window.addEventListener('zenit:wallet-select', () => {
      openWallet().catch(error =>
        (window as any).zenitToast?.(
          'Wallet unavailable',
          error instanceof Error ? error.message : String(error),
          'error'
        )
      );
    });
  })();

  try {
    await initPromise;
  } catch (error) {
    initPromise = null;
    throw error;
  }
}

function connectorIsReady(account: ReturnType<typeof getAccount>) {
  const connector = (account as any)?.connector;
  return Boolean(account?.isConnected && account?.address && connector && typeof connector.getChainId === 'function');
}

// Mobile wallet browsers and WalletConnect deep-link returns can hydrate the Wagmi
// signing connector noticeably later than AppKit publishes the connected address.
// Keep the UI in a connected-but-not-yet-verified state while that provider settles.
async function waitForConnectorReady(address: string, timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (!adapter) return false;
    const account = getAccount(adapter.wagmiConfig);
    if (
      account.isConnected &&
      account.address &&
      account.address.toLowerCase() === address.toLowerCase() &&
      connectorIsReady(account)
    ) {
      return true;
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  return false;
}

function clearLocalSession() {
  const previousToken = authToken || localStorage.getItem('zenitToken') || '';
  if (previousToken) {
    void (window as any).zenitForgetPushSubscription?.(previousToken);
  }
  authToken = '';
  lastAddress = '';
  localStorage.removeItem('zenitToken');
  localStorage.removeItem('zenitPinChallenge');
  localStorage.removeItem('zenitPinChallengeSetup');
  localStorage.removeItem('zenitPinChallengeAddress');
  localStorage.removeItem('zenitPinChallengeExpiresAt');
  appHandoffComplete = false;
  pinChallengePending = false;
}

window.addEventListener('zenit:authenticated', (event: Event) => {
  const token = localStorage.getItem('zenitToken');
  if (!token) return;
  authToken = token;
  const detail = (event as CustomEvent<{walletAddress?: string}>).detail;
  const address = detail?.walletAddress || currentWalletAccount()?.address;
  if (address) lastAddress = address as `0x${string}`;
  pinChallengePending = false;
  appHandoffComplete = true;
  startPackageSettlementRecovery();
  startDepositRecovery();
});

async function restoreSession(address: `0x${string}`) {
  if (!authToken) return false;

  const base = API || window.location.origin;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${base}/api/me`, {
      headers: { Authorization: `Bearer ${authToken}`, accept: 'application/json' },
      signal: controller.signal
    });
    if (!response.ok) {
      // Only a definitive authentication rejection proves that the saved
      // session is invalid. Transient API/database failures (5xx/429) must
      // never erase a member's local session or force an unexpected logout.
      if (response.status === 401 || response.status === 403) {
        clearLocalSession();
      } else {
        throw new Error(`Session check temporarily unavailable (HTTP ${response.status})`);
      }
      return false;
    }

    const data = await withTimeout(response.json() as Promise<{ user?: { wallet_address?: string } }>, 5000, 'Your saved session check timed out. Starting a fresh wallet sign-in.');
    if (data.user?.wallet_address?.toLowerCase() !== address.toLowerCase()) {
      clearLocalSession();
      return false;
    }

    lastAddress = address;
    (window as any).zenitSetWallet?.(true, address);
    // Profile, matrix and notification requests are dashboard hydration, not authentication.
    // Do not hold a verified session behind these optional requests.
    void Promise.resolve().then(() => (window as any).zenitLoadBackend?.(authToken)).catch(error => console.warn('Dashboard hydration failed after session restore', error));
    // Restoring an existing authenticated session must also reveal the dashboard;
    // do not rely on the original splash-startup event having already run.
    appHandoffComplete = true;
    window.dispatchEvent(new CustomEvent('zenit:authenticated', { detail: data.user || {} }));
    return true;
  } catch {
    // A stale or unreachable saved session must never block a fresh explicit
    // wallet signature flow. Abort the pending request and fall back to nonce auth.
    controller.abort();
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function authenticate(address: `0x${string}`) {
  const base = API || window.location.origin;
  window.dispatchEvent(new CustomEvent('zenit:wallet-auth-progress', { detail: { message: 'Requesting a secure wallet challenge…' } }));
  const nonceR = await withTimeout(fetch(`${base}/api/auth/nonce`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ address })
  }), 12000, 'Wallet challenge request timed out. Check your connection and retry.');
  if (!nonceR.ok) throw new Error('Unable to create wallet challenge');

  const { nonce, message } = await withTimeout(nonceR.json() as Promise<{ nonce: string; message: string }>, 8000, 'Wallet challenge response timed out. Please retry sign-in.');
  if (!adapter) throw new Error('Wallet adapter unavailable');
  const connectorReady = await waitForConnectorReady(address);
  if (!connectorReady) throw new Error('Wallet provider is still initializing; please try again');

  window.dispatchEvent(new CustomEvent('zenit:wallet-auth-progress', { detail: { message: 'Approve the ZENIT ownership request in the wallet you connected…' } }));
  window.dispatchEvent(new CustomEvent('zenit:wallet-auth-progress', { detail: { message: 'Signature request sent. APPROVE IN YOUR CONNECTED WALLET. If you connected this desktop by scanning a QR code, open the wallet app you scanned with on your phone (for example, MetaMask, Trust Wallet, or another supported wallet) and approve the ZENIT ownership request there. If you are using this site on your phone, switch to the wallet app or wallet browser you connected with and approve the request. A push notification is not guaranteed, so open the wallet manually. Keep this page open; approval can take up to 90 seconds.' } }));
  const signature = await withTimeout(signMessage(adapter.wagmiConfig, { message }), 90000, 'No wallet signature was received within 90 seconds. Open the wallet you connected with (for example, MetaMask, Trust Wallet, or another supported wallet) and check for the pending ZENIT request. For desktop QR connections, check the phone wallet app; for phone-browser connections, switch to the connected wallet app or wallet browser. Do not rely on a push notification. If no request appears, cancel any pending wallet request, return to the ZENIT welcome page and press CONNECT WALLET to retry.');
  window.dispatchEvent(new CustomEvent('zenit:wallet-auth-progress', { detail: { message: 'Wallet signature received. Verifying ownership with ZENIT…' } }));
  const verifyR = await withTimeout(fetch(`${base}/api/auth/verify`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ address, nonce, signature, referralCode: localStorage.getItem('zenitPendingReferral') || undefined })
  }), 15000, 'Wallet verification request timed out. Please retry sign-in.');
  const data = await withTimeout(verifyR.json().catch(() => ({})) as Promise<{ token?: string; user?: unknown; error?: string; details?: { code?: string; accountStatus?: string; reason?: string | null } }>, 8000, 'Wallet verification response timed out. Please retry sign-in.');
  if (!verifyR.ok || !data.token) {
    if (verifyR.status === 403 && data.details?.code === 'ACCOUNT_SUSPENDED') {
      window.dispatchEvent(new CustomEvent('zenit:account-suspended', { detail: data.details }));
    }
    throw new Error(data.error || 'Wallet authentication failed');
  }

  authToken = data.token;
  localStorage.setItem('zenitToken', authToken);
  localStorage.removeItem('zenitPendingReferral');

  const bindR = await withTimeout(fetch(`${base}/api/wallets/bind`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      Authorization: `Bearer ${authToken}`
    },
    body: JSON.stringify({ address })
  }), 12000, 'Saving the connected wallet timed out. Please retry.');
  if (!bindR.ok) {
    const bindData = await bindR.json().catch(() => ({})) as { error?: string };
    clearLocalSession();
    throw new Error(bindData.error || 'Unable to save connected wallet');
  }

  lastAddress = address;
  (window as any).zenitSetWallet?.(true, address);
  // A valid wallet signature plus successful server-side wallet binding is sufficient
  // to open the member dashboard. Profile/matrix hydration must never gate this handoff.
  // Transaction PINs are requested only by the withdrawal endpoint.
  appHandoffComplete = true;
  // Complete the authenticated UI transition directly as well as broadcasting
  // the event. This makes the wallet-to-dashboard handoff resilient if the
  // page-level event listener was delayed or missed during startup recovery.
  window.dispatchEvent(new CustomEvent('zenit:authenticated', { detail: data.user }));
  (window as any).startApp?.();
  // Load optional dashboard data after the authenticated shell is already visible.
  void Promise.resolve().then(() => (window as any).zenitLoadBackend?.(authToken)).catch(error => console.warn('Dashboard hydration failed after wallet authentication', error));

}

let appKitReconcileInFlight: Promise<void> | null = null;

async function reconcileAppKitAccount(address: string, timeoutMs = 20000) {
  if (appKitReconcileInFlight) return appKitReconcileInFlight;

  appKitReconcileInFlight = (async () => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (!adapter || appKitConnectedAddress.toLowerCase() !== address.toLowerCase()) return;
      const account = getAccount(adapter.wagmiConfig);
      if (
        account.isConnected &&
        account.address?.toLowerCase() === address.toLowerCase() &&
        connectorIsReady(account)
      ) {
        // Connector hydration is observation only. Do not sign or authenticate
        // until the member explicitly presses Connect Registered Wallet.
        (window as any).zenitSetWallet?.(true, address);
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 250));
    }

    // Keep the real connection visible, but never pretend authentication succeeded.
    if (appKitConnectedAddress.toLowerCase() === address.toLowerCase()) {
      (window as any).zenitSetWallet?.(true, address);
      (window as any).zenitToast?.(
        'Wallet connected; sign-in provider still syncing',
        'Your phone approved the connection, but the browser signing provider has not finished initializing. Keep this page open and retry sign-in; your dashboard remains protected until ZENIT verifies the wallet ownership signature.',
        'warning'
      );
    }
  })().finally(() => { appKitReconcileInFlight = null; });

  return appKitReconcileInFlight;
}

async function syncCurrentAccount(allowAuthentication = false) {
  if (!adapter) return;
  authToken = localStorage.getItem('zenitToken') || authToken;
  // Wallet signature authentication is the only account-entry mechanism.
  if (syncInFlight) {
    await syncInFlight;
    // A passive focus/pageshow sync must not swallow an explicit sign-in tap.
    if (allowAuthentication && !appHandoffComplete) return syncCurrentAccount(true);
    return;
  }

  syncInFlight = (async () => {
    const account = getAccount(adapter!.wagmiConfig);

    if (!account.isConnected || !account.address) {
      // Wallet connectivity can settle after auth session restoration. A missing
      // provider account does not invalidate the backend session by itself.
      (window as any).zenitSetWallet?.(false, 'Not connected');
      return;
    }

    if (account.chainId && Number(account.chainId) !== BSC_CHAIN_ID) {
      (window as any).zenitSetWallet?.(false, 'Wrong network');
      return;
    }

    // AppKit may report the address a moment before Wagmi has a usable
    // connector object, especially when returning from MetaMask mobile.
    // Never call signMessage/writeContract during that gap: Wagmi will throw
    // "connector.getChainId is not a function".
    (window as any).zenitSetWallet?.(true, account.address);
    // Passive focus/pageshow/account-subscription sync must never hold the shared
    // sync lock while waiting for a mobile signing connector. An explicit tap can
    // then start authentication immediately instead of sitting on CHECKING WALLET.
    const ready = allowAuthentication
      ? await waitForConnectorReady(account.address, 8000)
      : connectorIsReady(account);
    if (!ready) {
      (window as any).zenitToast?.(
        'Wallet connection is syncing',
        'The wallet is connected, but its provider is still initializing. Please wait a moment.',
        'info'
      );
      return;
    }

    const readyAccount = getAccount(adapter!.wagmiConfig);
    if (!readyAccount.isConnected || !readyAccount.address) {
      (window as any).zenitSetWallet?.(false, 'Not connected');
      return;
    }
    if (readyAccount.chainId && Number(readyAccount.chainId) !== BSC_CHAIN_ID) {
      (window as any).zenitSetWallet?.(false, 'Wrong network');
      return;
    }

    (window as any).zenitSetWallet?.(true, readyAccount.address);

    if (pinChallengePending) return;

    // A stale challenge key is not itself proof of authentication; a new explicit login can replace it.
    // a returning wallet from authenticating on its next explicit connection.
    if (readyAccount.address.toLowerCase() === lastAddress.toLowerCase() && authToken) {
      // Do not use in-memory address/token equality as proof that this page
      // has actually completed its dashboard handoff. Recover the profile when
      // a previous attempt left the UI on the login screen.
      if (appHandoffComplete) return;
      if (await restoreSession(readyAccount.address)) {
        authRetryAt = 0;
        return;
      }
    }
    if (Date.now() < authRetryAt) return;

    if (await restoreSession(readyAccount.address)) {
      authRetryAt = 0;
      return;
    }

    // Focus/pageshow/visibility events may observe or restore a session, but
    // must never initiate a wallet signature. Only the explicit login action
    // passes allowAuthentication=true.
    if (!allowAuthentication) return;

    try {
      await authenticate(readyAccount.address);
      authRetryAt = 0;
    } catch (error) {
      // Do not turn a real provider connection into a fake "disconnected"
      // state when backend authentication is temporarily unavailable.
      const now = Date.now();
      authRetryAt = Math.min(
        Math.max(authRetryAt || now, now) + 15000,
        now + 60000
      );
      (window as any).zenitToast?.(
        'Wallet authentication pending',
        error instanceof Error ? error.message : String(error),
        'warning'
      );
      (window as any).zenitSetWallet?.(true, readyAccount.address);
    }
  })().finally(() => { syncInFlight = null; });

  return syncInFlight;
}

// Passive AppKit account observation must never initiate signing or backend login.
// Authentication starts only from the explicit returning-member button action.

let walletOpenInFlight = false;

function setWalletButtonsBusy(busy: boolean, busyLabel = 'CHECKING WALLET…') {
  document.querySelectorAll<HTMLElement>('[data-action="wallet"], #onboardNext').forEach(button => {
    const el = button as HTMLButtonElement;
    if (busy) {
      if (!el.dataset.walletLabel) el.dataset.walletLabel = el.textContent || 'Connect wallet';
      el.disabled = true;
      el.setAttribute('aria-busy', 'true');
      el.textContent = busyLabel;
    } else {
      el.disabled = false;
      el.removeAttribute('aria-busy');
      if (el.dataset.walletLabel) el.textContent = el.dataset.walletLabel;
    }
  });
}

function currentWalletAccount() {
  return adapter ? getAccount(adapter.wagmiConfig) : null;
}

async function waitForConnectedAccount(timeoutMs = 1800) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const account = currentWalletAccount();
    if (account?.isConnected && account.address) return account;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  const account = currentWalletAccount();
  return account?.isConnected && account.address ? account : null;
}

function hasAppKitConnection() {
  return Boolean(appKitConnectedAddress);
}

async function ensureBscNetwork() {
  if (!adapter) return false;
  const account = getAccount(adapter.wagmiConfig);
  if (!account.isConnected || !account.address) return false;
  if (Number(account.chainId) === BSC_CHAIN_ID) return true;

  try {
    // Called only from the member's explicit Connect Wallet/sign-in action.
    // The wallet must approve the network change; never relabel another chain as BSC.
    await switchChain(adapter.wagmiConfig, { chainId: BSC_CHAIN_ID });
  } catch (error) {
    (window as any).zenitToast?.(
      'Switch to BNB Smart Chain',
      error instanceof Error ? error.message : 'Your wallet did not approve the BNB Smart Chain network switch. Select BNB Smart Chain in your wallet and retry.',
      'warning'
    );
    return false;
  }

  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const current = getAccount(adapter.wagmiConfig);
    if (current.isConnected && current.address?.toLowerCase() === account.address.toLowerCase() && Number(current.chainId) === BSC_CHAIN_ID) {
      return true;
    }
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  (window as any).zenitToast?.(
    'BNB network switch not confirmed',
    'Your wallet did not confirm BNB Smart Chain (chain ID 56). Please select BNB Smart Chain in the wallet and retry.',
    'warning'
  );
  return false;
}

async function completeWalletLogin(timeoutMs = 12000) {
  authRetryAt = 0;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const account = currentWalletAccount();
    if (!account?.isConnected || !account.address) return false;
    if (Number(account.chainId) !== BSC_CHAIN_ID && !(await ensureBscNetwork())) return false;

    // Allow the complete 90-second wallet signature window plus provider hydration.
    await withTimeout(syncCurrentAccount(true), 105000, 'Wallet sign-in is still pending. Return to your connected wallet and approve the ZENIT ownership request, then come back to this page.');
    if (appHandoffComplete) return true;
    if (pinChallengePending) return false;

    // A cancelled signature or backend failure gets a clear retry affordance;
    // do not reopen the already-connected wallet selector.
    if (Date.now() < authRetryAt) return false;
    await new Promise(resolve => setTimeout(resolve, 300));
  }

  (window as any).zenitToast?.(
    'Finish wallet sign-in',
    'Your wallet is connected, but authentication has not completed. Approve the wallet signature request or retry sign-in.',
    'warning'
  );
  return appHandoffComplete;
}

async function tryExistingWalletLogin(): Promise<'authenticated' | 'connected' | 'disconnected'> {
  await init();

  // Passive detection is read-only: it must not sign a message or create a PIN
  // challenge until the member explicitly presses the login button.
  // Providers can restore their session shortly after AppKit initialization.
  // Give that state time to settle before deciding that the selector is needed.
  let account = await waitForConnectedAccount(2200);
  if ((!account?.isConnected || !account.address) && hasAppKitConnection()) {
    // AppKit can confirm the wallet is already connected before Wagmi exposes
    // its connector. Wait for connector hydration instead of opening a second
    // wallet selector that only repeats "already connected".
    account = await waitForConnectedAccount(5000);
    if (!account?.isConnected || !account.address) {
      (window as any).zenitToast?.(
        'Wallet connection is syncing',
        'This wallet is already connected. Wait a moment for the secure signing provider, then retry sign-in.',
        'info'
      );
      return 'connected';
    }
  }
  if (!account?.isConnected || !account.address) return 'disconnected';

  if (account.chainId && Number(account.chainId) !== BSC_CHAIN_ID) {
    (window as any).zenitToast?.(
      'Switch network',
      'Your wallet is connected. Switch to BNB Smart Chain before signing in.',
      'warning'
    );
    return 'connected';
  }

  if (authToken || localStorage.getItem('zenitToken')) {
    const restored = await restoreSession(account.address as `0x${string}`);
    if (restored) return 'authenticated';
  }
  return 'connected';
}

async function hasRestoredWalletConnection(): Promise<boolean> {
  await init();
  let account = await waitForConnectedAccount(2200);
  if ((!account?.isConnected || !account.address) && hasAppKitConnection()) {
    account = await waitForConnectedAccount(5000);
  }
  return Boolean(account?.isConnected && account.address);
}

async function openWallet(onNeedWalletSelector?: () => void) {
  if (walletOpenInFlight) return appHandoffComplete;
  walletOpenInFlight = true;
  setWalletButtonsBusy(true);
  try {
    // The selector is prewarmed before the button becomes interactive. Never
    // await provider/config initialization from a mobile tap: doing so loses
    // transient user activation and can prevent the external wallet app opening.
    if (!appKit || !adapter) {
      // A previous config/network failure must be recoverable from the same
      // Connect Wallet control. Re-run initialization rather than leaving the
      // selector permanently unavailable until a full page reload.
      setWalletButtonsBusy(true, 'PREPARING WALLET…');
      try {
        await init();
      } finally {
        setWalletButtonsBusy(false);
      }
      if (!appKit || !adapter) throw new Error('Wallet selector is not ready yet. Check your connection and tap Connect Wallet again.');
    }

    // Read the already-hydrated Wagmi state synchronously. Never wait 1.8–6.8s
    // before opening the selector: those polling delays both feel frozen and can
    // expire the browser user gesture needed to launch a mobile wallet app.
    const existing = currentWalletAccount();
    const existingConnectorReady = Boolean(existing?.isConnected && existing.address && connectorIsReady(existing));
    // AppKit can retain an address while Wagmi has lost or not yet hydrated the
    // signing connector (common after mobile wallet handoffs or stale restores).
    // Treat that as a selector-recovery case, not as a ready account: otherwise
    // we wait inside completeWalletLogin and never show the wallet picker.
    const reopenConnectView = hasAppKitConnection() || Boolean(existing?.isConnected && !existingConnectorReady);
    if (existing?.isConnected && existing.address && existingConnectorReady) {
      // The wallet is already connected; we are now waiting for ownership
      // approval, not checking whether a wallet exists. Release the welcome
      // button so it never remains stuck on CHECKING WALLET during signing.
      setWalletButtonsBusy(false);
      const authenticated = await completeWalletLogin();
      if (authenticated) return true;
      return false;
    }

    if (!appKit) throw new Error('Wallet connection interface is unavailable');
    const kit = appKit as any;
    if (typeof kit.open !== 'function') throw new Error('Wallet connection interface is unavailable');

    onNeedWalletSelector?.();
    (window as any).zenitToast?.(
      'Connect your wallet',
      'Choose your wallet to continue to your existing ZENIT account.',
      'info'
    );
    // Open AppKit synchronously from the user's click, but do not await its
    // modal lifecycle promise. Some mobile/QR handoffs keep that promise pending
    // while the browser regains focus; wallet state is observed independently.
    const modalOpenResult = kit.open(reopenConnectView ? { view: 'Connect' } : undefined);
    if (modalOpenResult && typeof modalOpenResult.then === 'function') {
      Promise.resolve(modalOpenResult).catch(error => {
        (window as any).zenitToast?.(
          'Wallet selector closed unexpectedly',
          error instanceof Error ? error.message : String(error),
          'warning'
        );
      });
    }
    // The selector is now open. Do not leave the page button disabled or
    // displaying CHECKING WALLET for the full connection/signature window.
    // walletOpenInFlight still prevents duplicate selector launches.
    setWalletButtonsBusy(false);

    // Wallet connection is not the same as application authentication. Continue
    // polling until the backend session/profile has been loaded and the app
    // has received its authenticated handoff—not merely until an address appears.
    // Keep observing mobile wallet handoffs through the complete signature window.
    // The old 30-second selector deadline could expire while a valid wallet prompt was open.
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      const account = currentWalletAccount();
      if (account?.isConnected && account.address) {
        if (Number(account.chainId) !== BSC_CHAIN_ID && !(await ensureBscNetwork())) return false;
        const authenticated = await completeWalletLogin(Math.max(1000, deadline - Date.now()));
        if (authenticated) return true;
        // Keep the compatibility guard for an older in-flight tab, but the current
        // wallet-first authentication flow completes with the verified signature.
        if (pinChallengePending) return false;
        if (Date.now() < authRetryAt) return false;
      }
      await new Promise(resolve => setTimeout(resolve, 300));
    }

    const appKitAddress = appKitConnectedAddress;
    const wagmiAccount = currentWalletAccount();
    (window as any).zenitToast?.(
      'Sign-in not completed',
      appKitAddress && (!wagmiAccount?.isConnected || !wagmiAccount.address)
        ? 'Your wallet app approved the connection, but this browser has not received the signing account yet. Keep the page open, then retry sign-in. Your dashboard is still protected.'
        : 'The wallet connection was detected, but ownership verification did not finish. Retry and approve the ZENIT signature request in your wallet.',
      'warning'
    );
    return false;
  } finally {
    walletOpenInFlight = false;
    setWalletButtonsBusy(false);
  }
}

async function disconnect() {
  const base = API || window.location.origin;
  const token = authToken;

  // Reset ZENIT immediately. A mobile wallet/relay disconnect call can hang
  // when there is no active WalletConnect session. The UI must never wait for it.
  clearLocalSession();
  authInFlightAddress = '';
  authRetryAt = 0;
  (window as any).zenitSetWallet?.(false, 'Not connected');
  (window as any).zenitLoadBackend?.('').catch?.(() => undefined);

  // Best-effort backend logout; never block the wallet UI on the API.
  if (token) {
    void fetch(`${base}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    }).catch(() => undefined);
  }

  // Best-effort AppKit disconnect. If there is no WalletConnect session,
  // AppKit has nothing to terminate; ZENIT is already safely disconnected.
  if (appKit && typeof (appKit as any).disconnect === 'function') {
    const disconnectPromise = Promise.resolve()
      .then(() => (appKit as any).disconnect())
      .catch(() => undefined);

    await Promise.race([
      disconnectPromise,
      new Promise(resolve => setTimeout(resolve, 2500))
    ]);
  }

  try {
    (appKit as any)?.close?.();
  } catch {
    // Modal cleanup must not affect the disconnected application state.
  }

  (window as any).zenitToast?.(
    'Wallet disconnected',
    'ZENIT wallet state has been cleared.',
    'info'
  );
}



/**
 * Recover submitted on-chain package payments after a tab reload, wallet-app
 * handoff, or transient API failure. The server remains authoritative: this
 * only resubmits the saved transaction hash to the existing verifier, which
 * rechecks the BSC receipt, exact transfer, sender, receiver and amount before
 * it can activate a position or credit any referral/matrix earnings.
 */
async function reconcileSubmittedPackagePurchases() {
  if (!authToken || packageSettlementRecoveryInFlight) return;
  packageSettlementRecoveryInFlight = true;
  try {
    const base = API || window.location.origin;
    const response = await fetch(`${base}/api/packages/purchases?limit=20`, {
      headers: { Authorization: `Bearer ${authToken}`, accept: 'application/json' },
      cache: 'no-store'
    });
    if (!response.ok) return;
    const data = await response.json() as {
      purchases?: Array<{ id:string; status:string; payment_tx_hash:string|null }>;
    };
    const pending = (data.purchases || []).filter(p =>
      p.status === 'pending' &&
      typeof p.payment_tx_hash === 'string' &&
      /^0x[a-fA-F0-9]{64}$/.test(p.payment_tx_hash)
    );
    if (pending.length === 0) {
      if (packageSettlementRecoveryTimer) clearInterval(packageSettlementRecoveryTimer);
      packageSettlementRecoveryTimer = null;
      return;
    }

    let activated = 0;
    for (const purchase of pending) {
      const confirm = await fetch(`${base}/api/packages/purchases/${encodeURIComponent(purchase.id)}/confirm`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ txHash: purchase.payment_tx_hash })
      });
      const result = await confirm.json().catch(() => ({})) as { status?:string; error?:string };
      if (confirm.ok && result.status === 'confirmed') activated++;
      // A not-yet-final receipt or temporary RPC/API error is retried on the
      // next pass. The backend's idempotency checks prevent duplicate credits.
    }

    if (activated > 0) {
      await (window as any).zenitLoadBackend?.(authToken);
      (window as any).zenitToast?.(
        'Package activation recovered',
        activated === 1
          ? 'A previously submitted payment was verified and your package position is now active.'
          : `${activated} previously submitted payments were verified and their package positions are now active.`,
        'success'
      );
    }
  } catch (error) {
    console.warn('Submitted package settlement recovery will retry', error);
  } finally {
    packageSettlementRecoveryInFlight = false;
  }
}


async function reconcileSubmittedDeposits() {
  if(depositRecoveryInFlight||!authToken)return;
  depositRecoveryInFlight=true;
  try{
    const base=API||window.location.origin;
    const response=await fetch(`${base}/api/deposits/intents?limit=50`,{headers:{Authorization:`Bearer ${authToken}`,accept:'application/json'},cache:'no-store'});
    if(!response.ok)return;
    const data=await response.json().catch(()=>({})) as {deposits?:Array<{id:string;status:string;tx_hash?:string|null;amount:string}>};
    let changed=false;
    for(const deposit of data.deposits||[]){
      if(deposit.status!=='pending'||!deposit.tx_hash)continue;
      const confirm=await fetch(`${base}/api/deposits/intents/${deposit.id}/confirm`,{
        method:'POST',headers:{'content-type':'application/json',accept:'application/json',Authorization:`Bearer ${authToken}`},
        body:JSON.stringify({txHash:deposit.tx_hash})
      });
      if(confirm.ok){
        const result=await confirm.json().catch(()=>({})) as {status?:string};
        if(result.status==='confirmed'){
          changed=true;
          (window as any).zenitToast?.('Deposit verified',`${deposit.amount} USDT deposit was confirmed on BNB Smart Chain.`,'success');
        }
      }
    }
    if(changed)await (window as any).zenitLoadBackend?.(authToken);
  }catch(error){console.warn('Deposit settlement recovery check failed',error);}
  finally{depositRecoveryInFlight=false;}
}
function startDepositRecovery(){
  if(depositRecoveryTimer)return;
  void reconcileSubmittedDeposits();
  depositRecoveryTimer=setInterval(()=>{void reconcileSubmittedDeposits();},15000);
}

function startPackageSettlementRecovery() {
  if (packageSettlementRecoveryTimer) return;
  void reconcileSubmittedPackagePurchases();
  packageSettlementRecoveryTimer = setInterval(() => {
    void reconcileSubmittedPackagePurchases();
  }, 15000);
}

async function buyPackage(packageCode: string, referralCode = '') {
  if (purchaseInFlight) throw new Error('A package payment is already in progress');
  purchaseInFlight = true;
  try {
    await init();
    if (!adapter) throw new Error('Wallet adapter unavailable');

    let account = getAccount(adapter.wagmiConfig);
    if (!account.isConnected || !account.address) {
      await openWallet();
      account = getAccount(adapter.wagmiConfig);
    }
    if (!account.isConnected || !account.address) throw new Error('Connect your wallet before purchasing a package');
    if (!account.chainId || Number(account.chainId) !== BSC_CHAIN_ID) throw new Error('Switch your wallet to BNB Smart Chain');
    if (!(await waitForConnectorReady(account.address))) throw new Error('Wallet provider is still initializing; please try again');

    if (!authToken) await authenticate(account.address);
    if (!authToken) throw new Error('Wallet authentication is required');

    const base = API || window.location.origin;
    const quoteR = await fetch(`${base}/api/packages/purchases`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ packageCode, referralCode: referralCode || undefined })
    });
    const quoteData = await quoteR.json().catch(() => ({})) as {
      purchase?: { id:string; amount:string; token:`0x${string}`; receiver:`0x${string}`; decimals:number };
      error?: string;
    };
    if (!quoteR.ok || !quoteData.purchase) throw new Error(quoteData.error || 'Unable to prepare package payment');

    const purchase = quoteData.purchase;
    (window as any).zenitToast?.('Payment ready', `Confirm ${purchase.amount} USDT in your wallet.`, 'info');

    const hash = await writeContract(adapter.wagmiConfig, {
      account: account.address,
      address: purchase.token,
      abi: erc20Abi,
      functionName: 'transfer',
      args: [purchase.receiver, parseUnits(purchase.amount, purchase.decimals)],
      chainId: BSC_CHAIN_ID
    });

    // Persist the broadcast transaction hash immediately. The activation countdown
    // must stop once a real transfer has been submitted, even if confirmation takes time.
    let submitError: Error | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const submitted = await fetch(`${base}/api/packages/purchases/${purchase.id}/submit`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ txHash: hash })
        });
        const submittedData = await submitted.json().catch(() => ({})) as { error?: string };
        if (!submitted.ok) throw new Error(submittedData.error || 'Unable to register the submitted transaction');
        submitError = null;
        break;
      } catch (error) {
        submitError = error instanceof Error ? error : new Error(String(error));
        if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 700 * (attempt + 1)));
      }
    }
    if (submitError) {
      throw new Error(`Your wallet broadcast transaction ${hash}, but the site could not save its reference. Do not send another payment. Keep this transaction hash and contact Zenith Protocol support: ${submitError.message}`);
    }

    // Keep a recovery pass active while this submitted payment awaits settlement.
    // If this tab closes, the next authenticated session resumes the same saved hash.
    startPackageSettlementRecovery();
    (window as any).zenitRefreshPackageStatus?.();
    (window as any).zenitToast?.('Payment submitted', 'Your transaction reference is saved. Waiting for BNB Smart Chain confirmation.', 'info');
    await waitForTransactionReceipt(adapter.wagmiConfig, { hash, chainId: BSC_CHAIN_ID, confirmations: 2 });

    const confirmR = await fetch(`${base}/api/packages/purchases/${purchase.id}/confirm`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ txHash: hash })
    });
    const confirmData = await confirmR.json().catch(() => ({})) as { status?:string; purchase?:unknown; error?:string };
    if (!confirmR.ok) throw new Error(confirmData.error || 'Payment was not accepted by the settlement verifier');

    await (window as any).zenitLoadBackend?.(authToken);
    (window as any).zenitToast?.('Package activated', 'Payment verified and your matrix position is now active.', 'success');
    return confirmData;
  } finally {
    purchaseInFlight = false;
  }
}


async function depositUSDT(amountInput: string) {
  if (depositInFlight) throw new Error('A deposit is already in progress');
  const amount=String(amountInput||'').trim();
  if(!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,8})?$/.test(amount)||Number(amount)<=0) {
    throw new Error('Enter a positive USDT deposit amount with up to 8 decimal places');
  }
  depositInFlight=true;
  try {
    await init();
    if(!adapter) throw new Error('Wallet adapter unavailable');
    let account=getAccount(adapter.wagmiConfig);
    if(!account.isConnected||!account.address) {
      await openWallet();
      account=getAccount(adapter.wagmiConfig);
    }
    if(!account.isConnected||!account.address) throw new Error('Connect your wallet before making a deposit');
    if(!account.chainId||Number(account.chainId)!==BSC_CHAIN_ID) throw new Error('Switch your wallet to BNB Smart Chain');
    if(!(await waitForConnectorReady(account.address))) throw new Error('Wallet provider is still initializing; please try again');
    if(!authToken||!lastAddress||lastAddress.toLowerCase()!==account.address.toLowerCase()){
      const restored=authToken?await restoreSession(account.address):false;
      if(!restored)await authenticate(account.address);
    }
    if(!authToken||lastAddress.toLowerCase()!==account.address.toLowerCase())throw new Error('The connected wallet does not match the authenticated member session');

    const base=API||window.location.origin;
    const intentR=await fetch(`${base}/api/deposits/intents`,{
      method:'POST',headers:{'content-type':'application/json',accept:'application/json',Authorization:`Bearer ${authToken}`},
      body:JSON.stringify({amount})
    });
    const intentData=await intentR.json().catch(()=>({})) as {deposit?:{id:string;token_address:`0x${string}`;receiver_address:`0x${string}`;decimals:number;requiredConfirmations:number};error?:string};
    if(!intentR.ok||!intentData.deposit)throw new Error(intentData.error||'Unable to prepare your USDT deposit');
    const intent=intentData.deposit;
    (window as any).zenitToast?.('Deposit ready',`Confirm ${amount} USDT to the Zenith deposit wallet.`,'info');
    const hash=await writeContract(adapter.wagmiConfig,{
      account:account.address,address:intent.token_address,abi:erc20Abi,functionName:'transfer',
      args:[intent.receiver_address,parseUnits(amount,intent.decimals)],chainId:BSC_CHAIN_ID
    });

    let submitError:Error|null=null;
    for(let attempt=0;attempt<3;attempt++){
      try{
        const submitted=await fetch(`${base}/api/deposits/intents/${intent.id}/submit`,{
          method:'POST',headers:{'content-type':'application/json',accept:'application/json',Authorization:`Bearer ${authToken}`},
          body:JSON.stringify({txHash:hash})
        });
        const data=await submitted.json().catch(()=>({})) as {error?:string};
        if(!submitted.ok)throw new Error(data.error||'Unable to register the deposit transaction');
        submitError=null;break;
      }catch(error){
        submitError=error instanceof Error?error:new Error(String(error));
        if(attempt<2)await new Promise(resolve=>setTimeout(resolve,700*(attempt+1)));
      }
    }
    if(submitError)throw new Error(`Your wallet broadcast deposit transaction ${hash}, but the site could not save its reference. Do not send another payment. Keep this hash and contact Zenith Protocol support: ${submitError.message}`);

    startDepositRecovery();
    (window as any).zenitToast?.('Deposit submitted','Your transaction reference is saved. Waiting for BNB Smart Chain confirmations.','info');
    try{
      await waitForTransactionReceipt(adapter.wagmiConfig,{hash,chainId:BSC_CHAIN_ID,confirmations:intent.requiredConfirmations});
    }catch(error){console.warn('Wallet-side deposit receipt wait ended before confirmation; server recovery will continue',error);}
    const confirmR=await fetch(`${base}/api/deposits/intents/${intent.id}/confirm`,{
      method:'POST',headers:{'content-type':'application/json',accept:'application/json',Authorization:`Bearer ${authToken}`},
      body:JSON.stringify({txHash:hash})
    });
    const confirmed=await confirmR.json().catch(()=>({})) as {status?:string;error?:string};
    if(!confirmR.ok){
      if(confirmR.status===400)throw new Error(confirmed.error||'The deposit transaction failed on-chain verification');
      (window as any).zenitToast?.('Deposit submitted','Your transaction hash is saved. Confirmation is still pending; do not send the deposit again. Zenith will retry verification automatically.','info');
      return {status:'pending',depositId:intent.id,txHash:hash};
    }
    if(confirmed.status!=='confirmed')throw new Error(confirmed.error||'The deposit has not yet passed the on-chain verification checks');
    await (window as any).zenitLoadBackend?.(authToken);
    (window as any).zenitToast?.('Deposit verified',`${amount} USDT was added to your activation-only deposit balance.`,'success');
    return confirmed;
  } finally {
    depositInFlight=false;
  }
}

async function submitSuspensionReview(reasonCode: string, details: string) {
  await init();
  if (!adapter) throw new Error('Wallet adapter unavailable');
  const account = getAccount(adapter.wagmiConfig);
  if (!account.isConnected || !account.address) throw new Error('Connect the wallet belonging to the suspended account first');
  const address = account.address as `0x${string}`;
  const base = API || window.location.origin;
  const nonceR = await withTimeout(fetch(`${base}/api/auth/review-nonce`, {
    method:'POST', headers:{'content-type':'application/json',accept:'application/json'}, body:JSON.stringify({address})
  }),12000,'Account review challenge timed out. Please retry.');
  const nonceData = await nonceR.json().catch(()=>({})) as {nonce?:string;message?:string;error?:string};
  if(!nonceR.ok||!nonceData.nonce||!nonceData.message) throw new Error(nonceData.error||'Unable to prepare the account review challenge');
  if(!(await waitForConnectorReady(address))) throw new Error('Wallet provider is still initializing; please try again');
  const signature = await withTimeout(signMessage(adapter.wagmiConfig,{message:nonceData.message}),90000,'No wallet signature was received. Please approve the account review request in your connected wallet.');
  const response = await withTimeout(fetch(`${base}/api/auth/suspension-review`,{
    method:'POST',headers:{'content-type':'application/json',accept:'application/json'},
    body:JSON.stringify({address,nonce:nonceData.nonce,signature,reasonCode,details})
  }),15000,'Account review submission timed out. Please check your connection and try again.');
  const data = await response.json().catch(()=>({})) as {message?:{id?:string};error?:string};
  if(!response.ok||!data.message?.id) throw new Error(data.error||'Unable to submit the account review');
  return data.message;
}


(window as any).zenitBuyPackage = (packageCode: string, referralCode = '') => buyPackage(packageCode, referralCode);
(window as any).zenitDepositUSDT = (amount: string) => depositUSDT(amount);
(window as any).zenitSubmitSuspensionReview = (reasonCode: string, details: string) => submitSuspensionReview(reasonCode, details);

(window as any).zenitOpenWallet = (onNeedWalletSelector?: () => void) => openWallet(onNeedWalletSelector);
(window as any).zenitHasRestoredWalletConnection = () => hasRestoredWalletConnection();
(window as any).zenitTryExistingWalletLogin = () => tryExistingWalletLogin();
(window as any).zenitGetConnectedWalletAddress = () => {
  const account = currentWalletAccount();
  return account?.isConnected && account.address ? account.address : appKitConnectedAddress;
};
(window as any).zenitResetPinChallenge = () => { pinChallengePending = false; authRetryAt = 0; localStorage.removeItem('zenitPinChallenge'); localStorage.removeItem('zenitPinChallengeSetup'); localStorage.removeItem('zenitPinChallengeAddress'); };
(window as any).zenitDisconnectWallet = () => disconnect();

(window as any).zenitAuthFetch = (input: string, init: RequestInit = {}) =>
  fetch(input, {
    ...init,
    headers: {
      ...(init.headers || {}),
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
    }
  });

window.addEventListener('focus', () => {
  if (adapter) syncCurrentAccount(false).catch(() => undefined);
});
window.addEventListener('pageshow', () => {
  if (adapter) syncCurrentAccount(false).catch(() => undefined);
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && adapter) syncCurrentAccount(false).catch(() => undefined);
});

// Begin AppKit setup as soon as this module is evaluated. The connect controls
// remain visibly in a preparation state until the modal is ready, ensuring that
// a tap always opens the selector synchronously inside the user's gesture.
setWalletButtonsBusy(true, 'PREPARING WALLET…');
void init()
  .then(() => {
    setWalletButtonsBusy(false);
    (window as any).__zenitWalletInitError = '';
  })
  .catch((error) => {
    setWalletButtonsBusy(false);
    (window as any).__zenitWalletInitError = error instanceof Error ? error.message : String(error);
    (window as any).zenitToast?.('Wallet setup unavailable', (window as any).__zenitWalletInitError, 'error');
  });
document.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;

    if (target.closest('[data-action="wallet"]')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      openWallet().catch((error) =>
        (window as any).zenitToast?.(
          'Wallet unavailable',
          error instanceof Error ? error.message : String(error),
          'error'
        )
      );
    }

    if (target.closest('[data-action="disconnect"]')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      disconnect().catch((error) => console.error(error));
    }
}, true);
