import 'dotenv/config';

const required = (name: string, fallback?: string) => {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
};

const nodeEnv = process.env.NODE_ENV ?? 'development';
const demoModeSetting = (process.env.DEMO_MODE ?? 'false').trim().toLowerCase();
if (!['true','false'].includes(demoModeSetting)) throw new Error('DEMO_MODE must be exactly true or false');
const demoMode = demoModeSetting === 'true';
const databaseUrl = required('DATABASE_URL');
const demoProjectRef = (process.env.DEMO_PROJECT_REF ?? '').trim();
let databaseIdentity = '';
try {
  const parsedDatabaseUrl = new URL(databaseUrl);
  databaseIdentity = `${parsedDatabaseUrl.hostname} ${decodeURIComponent(parsedDatabaseUrl.username)}`.toLowerCase();
} catch {
  throw new Error('DATABASE_URL must be a valid PostgreSQL connection string');
}
if (demoMode) {
  if (!/^[a-z0-9]{20}$/.test(demoProjectRef) || !databaseIdentity.includes(demoProjectRef)) throw new Error('DEMO_MODE requires DATABASE_URL host or username to identify the explicitly configured DEMO_PROJECT_REF');
  if (process.env.JWT_SECRET?.trim()) throw new Error('Demo mode must use DEMO_JWT_SECRET and must not receive the production JWT_SECRET');
  if (process.env.PAYMENT_RECEIVER_ADDRESS?.trim() || process.env.PAYOUT_SENDER_ADDRESS?.trim()) throw new Error('Demo mode must not be configured with payment receiver or payout sender addresses');
  if (process.env.TELEGRAM_BOT_TOKEN?.trim() || process.env.RESEND_API_KEY?.trim() || process.env.MAILERSEND_API_KEY?.trim() || process.env.MAILERSEND_SMTP_PASSWORD?.trim() || process.env.MAILERSEND_SMTP_USER?.trim() || process.env.VAPID_PRIVATE_KEY?.trim()) throw new Error('Demo mode must not be configured with external messaging or push credentials');
}
const port = Number(process.env.PORT ?? 8787);
const chainId = Number(process.env.CHAIN_ID ?? 56);
const paymentConfirmations = Number(process.env.PAYMENT_CONFIRMATIONS ?? 2);
const sessionTtlMinutes = Number(process.env.SESSION_TTL_MINUTES ?? 10080);
const nonceTtlMinutes = Number(process.env.NONCE_TTL_MINUTES ?? 10);
const vapidSubject = process.env.VAPID_SUBJECT ?? '';
const vapidPublicKey = process.env.VAPID_PUBLIC_KEY ?? '';
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY ?? '';
const corsOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(',').map(v => v.trim()).filter(Boolean);
const appOrigin = required('APP_ORIGIN', 'http://localhost:5173');
const apiPublicUrl = required('API_PUBLIC_URL', appOrigin);
const jwtSecret = demoMode ? required('DEMO_JWT_SECRET') : required('JWT_SECRET');
const emailProvider = (process.env.EMAIL_PROVIDER ?? 'resend').trim().toLowerCase();
const telegramBotToken = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? '';
const telegramBotUsername = (process.env.TELEGRAM_BOT_USERNAME ?? '').trim().replace(/^@/, '');
const telegramWebhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ?? '';
const telegramChannelId = (process.env.TELEGRAM_CHANNEL_ID ?? '').trim();
if (telegramChannelId && !(/^@[A-Za-z0-9_]{5,32}$/.test(telegramChannelId) || /^-100\d{5,}$/.test(telegramChannelId))) throw new Error('TELEGRAM_CHANNEL_ID must be a public @channel username or a private channel id beginning -100');
if (telegramBotUsername && !/^[A-Za-z0-9_]{5,32}$/.test(telegramBotUsername)) throw new Error('TELEGRAM_BOT_USERNAME must be a valid Telegram bot username without @');
if (telegramWebhookSecret && !/^[A-Za-z0-9_-]{32,256}$/.test(telegramWebhookSecret)) throw new Error('TELEGRAM_WEBHOOK_SECRET must be 32–256 URL-safe characters');

if (emailProvider !== 'resend' && emailProvider !== 'mailersend') {
  throw new Error('EMAIL_PROVIDER must be either resend or mailersend');
}

const mailersendTransport = (process.env.MAILERSEND_TRANSPORT ?? 'api').trim().toLowerCase();
if (mailersendTransport !== 'api' && mailersendTransport !== 'smtp') {
  throw new Error('MAILERSEND_TRANSPORT must be either api or smtp');
}
const mailersendSmtpPort = Number(process.env.MAILERSEND_SMTP_PORT ?? 587);
const mailersendWhatsAppFrom = process.env.MAILERSEND_WHATSAPP_FROM ?? '';
const mailersendWhatsAppPinResetTemplateId = process.env.MAILERSEND_WHATSAPP_PIN_RESET_TEMPLATE_ID ?? '';
const mailersendWhatsAppUpdateTemplateId = process.env.MAILERSEND_WHATSAPP_UPDATE_TEMPLATE_ID ?? '';
if (!Number.isInteger(mailersendSmtpPort) || mailersendSmtpPort < 1 || mailersendSmtpPort > 65535) {
  throw new Error('MAILERSEND_SMTP_PORT must be a valid TCP port');
}

if (nodeEnv === 'production') {
  if (jwtSecret.length < 32) throw new Error('The configured JWT signing secret must be at least 32 characters in production');
  if (!/^https:\/\//i.test(appOrigin)) throw new Error('APP_ORIGIN must use HTTPS in production');
  if (!/^https:\/\//i.test(apiPublicUrl)) throw new Error('API_PUBLIC_URL must use HTTPS in production');
  if (corsOrigins.length === 0 || corsOrigins.some(origin => !/^https:\/\//i.test(origin))) {
    throw new Error('CORS_ORIGINS must contain only HTTPS origins in production');
  }
  if (chainId !== 56) throw new Error('CHAIN_ID must be 56 for production BNB Smart Chain');
  if (!Number.isInteger(paymentConfirmations) || paymentConfirmations < 1) {
    throw new Error('PAYMENT_CONFIRMATIONS must be a positive integer');
  }
  if (!Number.isInteger(sessionTtlMinutes) || sessionTtlMinutes < 5) {
    throw new Error('SESSION_TTL_MINUTES must be at least 5 minutes');
  }
  if (!Number.isInteger(nonceTtlMinutes) || nonceTtlMinutes < 1) {
    throw new Error('NONCE_TTL_MINUTES must be at least 1 minute');
  }
  // Email delivery is optional and must never block production startup or member registration.
  // WhatsApp PIN recovery is independently enabled only when its sender/template credentials are configured.
}
export const env = {
  nodeEnv,
  port,
  databaseUrl,
  demoMode,
  demoProjectRef: demoMode ? demoProjectRef : '',
  jwtSecret,
  appOrigin,
  apiPublicUrl,
  chainId,
  chainName: process.env.CHAIN_NAME ?? 'BNB Smart Chain',
  nativeCurrency: process.env.NATIVE_CURRENCY ?? 'BNB',
  primaryAsset: process.env.PRIMARY_ASSET ?? 'USDT',
  walletConnectProjectId: process.env.WALLETCONNECT_PROJECT_ID ?? '',
  walletConnectMetadataName: process.env.WALLETCONNECT_METADATA_NAME ?? 'Zenit Protocol',
  walletConnectMetadataDescription: process.env.WALLETCONNECT_METADATA_DESCRIPTION ?? 'A connected decentralized digital wealth ecosystem built on BNB Smart Chain, with wallet connectivity, blockchain-powered transactions, member programs and on-chain participation.',
  walletConnectMetadataUrl: process.env.WALLETCONNECT_METADATA_URL ?? appOrigin,
  walletConnectMetadataIcon: process.env.WALLETCONNECT_METADATA_ICON ?? '',
  bscRpcUrl: process.env.BSC_RPC_URL ?? 'https://bsc-dataseed.bnbchain.org',
  bscScanApiKey: process.env.BSC_SCAN_API_KEY?.trim() ?? '',
  usdtContractAddress: process.env.USDT_CONTRACT_ADDRESS ?? '0x55d398326f99059ff775485246999027b3197955',
  paymentReceiverAddress: process.env.PAYMENT_RECEIVER_ADDRESS ?? '',
  payoutSenderAddress: process.env.PAYOUT_SENDER_ADDRESS ?? '',
  paymentConfirmations,
  sessionTtlMinutes,
  nonceTtlMinutes,
  corsOrigins,
  vapidSubject,
  vapidPublicKey,
  vapidPrivateKey,
  pushEnabled: !demoMode && Boolean(vapidSubject && vapidPublicKey && vapidPrivateKey),
  telegramBotToken,
  telegramBotUsername,
  telegramWebhookSecret,
  telegramChannelId,
  telegramEnabled: !demoMode && Boolean(telegramBotToken && telegramBotUsername && telegramWebhookSecret),
  emailProvider: emailProvider as 'resend' | 'mailersend',
  mailersendTransport: mailersendTransport as 'api' | 'smtp',
  resendApiKey: process.env.RESEND_API_KEY ?? '',
  resendFrom: process.env.RESEND_FROM ?? '',
  mailersendApiKey: process.env.MAILERSEND_API_KEY ?? '',
  mailersendFrom: process.env.MAILERSEND_FROM ?? '',
  mailersendFromName: process.env.MAILERSEND_FROM_NAME ?? 'ZENIT Protocol',
  mailersendSmtpHost: process.env.MAILERSEND_SMTP_HOST ?? 'smtp.mailersend.net',
  mailersendSmtpPort,
  mailersendSmtpUser: process.env.MAILERSEND_SMTP_USER ?? '',
  mailersendSmtpPassword: process.env.MAILERSEND_SMTP_PASSWORD ?? '',
  mailersendWhatsAppFrom,
  mailersendWhatsAppPinResetTemplateId,
  mailersendWhatsAppUpdateTemplateId,
  whatsappEnabled: !demoMode && Boolean((process.env.MAILERSEND_API_KEY ?? '') && mailersendWhatsAppFrom && mailersendWhatsAppPinResetTemplateId)
};
