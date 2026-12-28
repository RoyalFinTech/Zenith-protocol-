import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { env } from '../config.js';
import { pool, query } from '../db.js';

type TelegramMessageType = 'announcement' | 'personal' | 'referral' | 'support';
type TelegramUpdate = {
  update_id?: number;
  message?: {
    text?: string;
    chat?: { id?: number | string; type?: string };
    from?: { id?: number | string; username?: string };
  };
};

const apiUrl = (method: string) => `https://api.telegram.org/bot${env.telegramBotToken}/${method}`;

type TelegramApiResult<T> = { ok?: boolean; description?: string; result?: T };
let telegramChannelVerified = false;
let telegramChannelCheckError: string | null = null;

async function telegramApi<T>(method: string, payload: Record<string, unknown>): Promise<T> {
  const response = await fetch(apiUrl(method), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000)
  });
  const result = await response.json().catch(() => null) as TelegramApiResult<T> | null;
  if (!response.ok || !result?.ok || result.result === undefined) {
    throw new Error(String(result?.description ?? `Telegram ${method} request failed`).slice(0, 240));
  }
  return result.result;
}

export async function isTelegramChannelMember(telegramUserId: string): Promise<boolean> {
  if (!env.telegramEnabled || !env.telegramChannelId || !telegramChannelVerified) return false;
  const member = await telegramApi<{ status?: string; is_member?: boolean }>('getChatMember', {
    chat_id: env.telegramChannelId,
    user_id: telegramUserId
  });
  return member.status === 'creator' || member.status === 'administrator' ||
    member.status === 'member' || (member.status === 'restricted' && member.is_member === true);
}

async function verifyTelegramChannelAdmin(): Promise<void> {
  telegramChannelVerified = false;
  telegramChannelCheckError = null;
  if (!env.telegramChannelId) {
    telegramChannelCheckError = 'TELEGRAM_CHANNEL_ID is not configured';
    console.error('Telegram channel is not configured; membership gate and channel announcements are unavailable.');
    return;
  }
  try {
    const bot = await telegramApi<{ id: number }>('getMe', {});
    const member = await telegramApi<{ status?: string; can_post_messages?: boolean }>('getChatMember', {
      chat_id: env.telegramChannelId,
      user_id: bot.id
    });
    if (member.status !== 'creator' && member.status !== 'administrator') {
      throw new Error('Bot is not an administrator of the configured Telegram channel');
    }
    if (member.status !== 'creator' && member.can_post_messages !== true) {
      throw new Error('Bot is an administrator but does not have channel posting permission');
    }
    telegramChannelVerified = true;
    console.log('Telegram channel access verified: bot is an administrator with posting permission; membership checks are available.');
  } catch (error) {
    telegramChannelCheckError = error instanceof Error ? error.message : 'Telegram channel permission check failed';
    console.error('Telegram channel permission check failed:', telegramChannelCheckError);
  }
}

export function getTelegramChannelStatus(): { configured: boolean; verified: boolean; error: string | null; username: string | null } {
  return {
    configured: Boolean(env.telegramChannelId),
    verified: telegramChannelVerified,
    error: telegramChannelCheckError,
    username: env.telegramChannelId.startsWith('@') ? env.telegramChannelId.slice(1) : null
  };
}

async function sendTelegramMessage(chatId: string, text: string, replyMarkup?: Record<string, unknown>): Promise<number | null> {
  if (!env.telegramEnabled) throw new Error('Telegram companion is not configured');
  const response = await fetch(apiUrl('sendMessage'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4096), disable_web_page_preview: true, ...(replyMarkup ? { reply_markup: replyMarkup } : {}) }),
    signal: AbortSignal.timeout(12000)
  });
  const payload = await response.json().catch(() => null) as { ok?: boolean; description?: string; result?: { message_id?: number } } | null;
  if (!response.ok || !payload?.ok) {
    const message = String(payload?.description ?? 'Telegram message delivery failed');
    throw new Error(message.slice(0, 240));
  }
  return payload.result?.message_id ?? null;
}

const formatMessage = (title: string, body: string) => `${title.trim()}\n\n${body.trim()}`.slice(0, 4096);

export async function sendTelegramPinRecoveryCode(chatId:string,code:string):Promise<void>{
  await sendTelegramMessage(chatId,'🔐 Zenith Protocol withdrawal PIN recovery\n\nYour one-time recovery code is: '+code+'\n\nThis code expires in 10 minutes and can be used once. It only resets your withdrawal PIN; it cannot sign in, access your wallet or recover your wallet. If you did not request this, ignore this message. Never share this code with anyone.');
}

export async function publishTelegramChannelAnnouncement(title:string,body:string):Promise<boolean>{
  if(!env.telegramEnabled||!env.telegramChannelId||!telegramChannelVerified) return false;
  await sendTelegramMessage(env.telegramChannelId,'📢 '+title+'\n\n'+body+'\n\nOfficial Zenith Protocol website: '+env.appOrigin);
  return true;
}

export async function enqueueTelegramForUser(
  client: PoolClient,
  userId: string,
  type: TelegramMessageType,
  title: string,
  body: string
): Promise<void> {
  if (!env.telegramEnabled) return;
  const preference = type === 'announcement'
    ? 'announcements_enabled'
    : type === 'referral'
      ? 'referral_updates_enabled'
      : 'personal_notifications_enabled';
  await client.query(
    `insert into telegram_outbox(user_id,telegram_chat_id,message_type,message_text)
     select user_id,telegram_chat_id,$2,$3 from telegram_member_links
     where user_id=$1 and ${preference}=true`,
    [userId, type, formatMessage(title, body)]
  );
}

export async function enqueueTelegramAnnouncement(
  client: PoolClient,
  title: string,
  body: string
): Promise<void> {
  if (!env.telegramEnabled) return;
  await client.query(
    `insert into telegram_outbox(user_id,telegram_chat_id,message_type,message_text)
     select user_id,telegram_chat_id,'announcement',$1
     from telegram_member_links where announcements_enabled=true`,
    [formatMessage(title, body)]
  );
}

async function deliverOutboxBatch(): Promise<void> {
  if (!env.telegramEnabled) return;
  const client = await pool.connect();
  let rows: Array<{ id: string; telegram_chat_id: string; message_text: string; attempts: number }> = [];
  try {
    await client.query('begin');
    await client.query(`update telegram_outbox set status='pending',updated_at=now()
      where status='sending' and updated_at < now()-interval '2 minutes'`);
    await client.query(`delete from telegram_webhook_updates where processed_at < now()-interval '30 days'`);
    const selected = await client.query(
      `select o.id,o.telegram_chat_id::text,o.message_text,o.attempts
       from telegram_outbox o
       where o.status='pending' and o.next_attempt_at<=now()
         and not exists (
           select 1 from telegram_outbox older
           where older.telegram_chat_id=o.telegram_chat_id
             and older.status in ('pending','sending')
             and (older.created_at,older.id)<(o.created_at,o.id)
         )
       order by o.created_at,o.id
       for update skip locked limit 10`
    );
    rows = selected.rows;
    if (rows.length) {
      await client.query(
        `update telegram_outbox set status='sending',attempts=attempts+1,updated_at=now()
         where id=any($1::uuid[])`,
        [rows.map(row => row.id)]
      );
    }
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  for (const row of rows) {
    const attempt = Number(row.attempts) + 1;
    try {
      const messageId = await sendTelegramMessage(String(row.telegram_chat_id), row.message_text);
      await query(
        `update telegram_outbox set status='sent',telegram_message_id=$2,sent_at=now(),
         last_error=null,updated_at=now() where id=$1`,
        [row.id, messageId]
      );
    } catch {
      const delaySeconds = Math.min(600, 10 * (2 ** Math.max(0, attempt - 1)));
      await query(
        `update telegram_outbox set status=$2,
         next_attempt_at=now()+($3::int * interval '1 second'),
         last_error='Telegram delivery failed',updated_at=now() where id=$1`,
        [row.id, attempt >= 5 ? 'failed' : 'pending', delaySeconds]
      );
    }
  }
}

let workerStarted = false;
export function startTelegramOutboxWorker(): void {
  if (workerStarted || !env.telegramEnabled) return;
  workerStarted = true;
  const timer = setInterval(() => { void deliverOutboxBatch().catch(() => undefined); }, 3000);
  timer.unref?.();
  void deliverOutboxBatch().catch(() => undefined);
}

async function configureTelegramCommands(): Promise<void> {
  const commands=[
    {command:'start',description:'Start or link your Zenith Protocol account'},
    {command:'help',description:'See companion bot commands'},
    {command:'faq',description:'Get answers to common wallet and platform questions'},
    {command:'app',description:'Open the ZENIT Mini App'},
    {command:'withdraw',description:'Open the secure withdrawal request screen'},
    {command:'status',description:'Check your linked account status'},
    {command:'referral',description:'Get your referral link'},
    {command:'notifications',description:'Read your private updates'},
    {command:'announcements',description:'View platform announcements'},
    {command:'support',description:'Contact Zenith Protocol support'},
    {command:'settings',description:'Manage Telegram preferences'}
  ];
  const response=await fetch(apiUrl('setMyCommands'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({commands}),signal:AbortSignal.timeout(12000)});
  const payload=await response.json().catch(()=>null) as {ok?:boolean;description?:string}|null;
  if(!response.ok||!payload?.ok) throw new Error(String(payload?.description??'Telegram command menu setup failed'));
  console.log('Telegram bot command menu configured.');
}

async function configureTelegramMenuButton(): Promise<void> {
  const response=await fetch(apiUrl('setChatMenuButton'),{
    method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({menu_button:{type:'web_app',text:'Open ZENIT',web_app:{url:`${env.appOrigin}/telegram-app.html`}}}),
    signal:AbortSignal.timeout(12000)
  });
  const payload=await response.json().catch(()=>null) as {ok?:boolean;description?:string}|null;
  if(!response.ok||!payload?.ok) throw new Error(String(payload?.description??'Telegram Mini App menu setup failed'));
  console.log('Telegram Mini App menu button configured.');
}

export async function configureTelegramWebhook(): Promise<void> {
  if (!env.telegramEnabled) return;
  const webhookUrl = new URL('/api/telegram/webhook', env.apiPublicUrl).toString();
  const response = await fetch(apiUrl('setWebhook'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      url: webhookUrl,
      secret_token: env.telegramWebhookSecret,
      allowed_updates: ['message'],
      max_connections: 5,
      drop_pending_updates: false
    }),
    signal: AbortSignal.timeout(12000)
  });
  const payload = await response.json().catch(() => null) as { ok?: boolean; description?: string } | null;
  if (!response.ok || !payload?.ok) throw new Error(String(payload?.description ?? 'Telegram webhook setup failed'));
  console.log('Telegram webhook configured.');
}

export async function completeTelegramLink(token: string, chatId: string, telegramUserId: string, username: string | null): Promise<{ linked: boolean; reassigned: boolean }> {
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const client = await pool.connect();
  try {
    await client.query('begin');
    const pair = await client.query(
      `select user_id from telegram_link_tokens
       where token_hash=$1 and consumed_at is null and expires_at>now()
       for update`,
      [tokenHash]
    );
    if (!pair.rowCount) {
      await client.query('rollback');
      return { linked: false, reassigned: false };
    }
    const targetUserId = pair.rows[0].user_id as string;
    await client.query(`delete from telegram_outbox where user_id=$1 and status in ('pending','sending')`, [targetUserId]);

    // A valid pairing token is issued only inside a wallet-authenticated session.
    // Possession of the Telegram private chat proves control of the notification
    // destination, so a fresh pairing can move this optional connection from an
    // older member account without transferring or recovering either wallet.
    const previousLinks = await client.query<{ user_id: string }>(
      `delete from telegram_member_links
       where (telegram_chat_id=$2 or telegram_user_id=$3) and user_id<>$1
       returning user_id`,
      [targetUserId, chatId, telegramUserId]
    );
    for (const previous of previousLinks.rows) {
      await client.query(
        `delete from telegram_outbox where user_id=$1 and status in ('pending','sending')`,
        [previous.user_id]
      );
      await client.query(
        `insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
         values($1,'telegram_link_reassigned','telegram_member_link',$1,$2)`,
        [targetUserId, JSON.stringify({ previousUserId: previous.user_id, channel: 'telegram', reason: 'wallet_authenticated_relink' })]
      );
    }

    await client.query(
      `insert into telegram_member_links(user_id,telegram_chat_id,telegram_user_id,telegram_username)
       values($1,$2,$3,$4)
       on conflict(user_id) do update set telegram_chat_id=excluded.telegram_chat_id,
         telegram_user_id=excluded.telegram_user_id,telegram_username=excluded.telegram_username,
         linked_at=now(),updated_at=now()`,
      [targetUserId, chatId, telegramUserId, username]
    );
    await client.query('update telegram_link_tokens set consumed_at=now() where token_hash=$1', [tokenHash]);
    await client.query('commit');
    return { linked: true, reassigned: Boolean(previousLinks.rowCount) };
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    if ((error as { code?: string })?.code === '23505') return { linked: false, reassigned: false };
    throw error;
  } finally {
    client.release();
  }
}


function answerKnownFaq(question:string):string|null{
  const q=question.toLowerCase();
  if(/seed phrase|recovery phrase|secret phrase|private key|lost.*wallet|wallet.*lost|recover.*wallet|account recovery/.test(q))
    return 'Wallet security: ZENITH PROTOCOL IS NOT RESPONSIBLE FOR WALLET RECOVERY and cannot restore a lost wallet, private key or recovery phrase. Zenith Protocol will NEVER ask you for your secret phrase, secret key, private key, wallet password or withdrawal PIN. Keep your recovery phrase stored securely offline. A new wallet is a new identity and does not restore your old account. Never send wallet secrets to anyone, including this bot.';
  if(/otp|one.time password|verification code/.test(q))
    return 'Zenith Protocol uses wallet-signature authentication. We do not use OTP for wallet sign-in or wallet recovery. A one-time Telegram code is available only for withdrawal PIN reset, and the member must still authenticate with their registered wallet. Connect your existing wallet and approve the ownership signature. Never share a code or secret with anyone claiming to be support.';
  if(/withdraw|withdrawal|payout/.test(q))
    return 'Withdrawals must be requested inside the official wallet-authenticated workspace. Connect and sign with your wallet, then enter your withdrawal PIN when prompted. The bot cannot approve or send payouts. Use /app to open the secure workspace.';
  if(/deposit|package|activation|payment/.test(q))
    return 'To activate a package, open your wallet-authenticated dashboard and review the package details and payment instructions. A pending activation may show a time window, but a submitted transaction must be verified on-chain. Do not send funds to addresses supplied in an unofficial chat.';
  if(/referral|invite/.test(q))
    return 'Your referral link is available after your Telegram account is linked to your ZENIT member account. Use /referral to retrieve it.';
  if(/connect.*wallet|wallet.*connect|login|sign.?in|register|new account/.test(q))
    return 'Your wallet address is your Zenith Protocol member identity. Connect the wallet you previously registered and approve the ownership signature to access your account. New wallets create a separate identity; they do not automatically access an existing wallet account.';
  if(/support|contact|admin/.test(q))
    return 'For help, open official Zenith Protocol support: '+env.appOrigin+'/contact-admin.html. Never send your recovery phrase, private key, wallet password or withdrawal PIN to support.';
  return null;
}

async function handlePrivateMessage(update: TelegramUpdate): Promise<void> {
  const message = update.message;
  const chatId = message?.chat?.id == null ? '' : String(message.chat.id);
  const telegramUserId = message?.from?.id == null ? '' : String(message.from.id);
  const text = String(message?.text ?? '').trim();
  if (!chatId || !telegramUserId || !text || message?.chat?.type !== 'private') return;

  const start = text.match(/^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]{20,64}))?/);
  if (start) {
    const pairingToken = start[1];
    if (pairingToken) {
      if (!env.telegramChannelId) {
        await sendTelegramMessage(chatId, 'Telegram channel membership is temporarily unavailable. Please try again later or contact official Zenith Protocol support: '+env.appOrigin+'/contact-admin.html.');
        return;
      }
      if (!telegramChannelVerified) await verifyTelegramChannelAdmin();
      if (!telegramChannelVerified) {
        await sendTelegramMessage(chatId, 'The official channel connection is not ready yet. Please try again later.');
        return;
      }
      let isMember = false;
      try { isMember = await isTelegramChannelMember(telegramUserId); }
      catch (error) {
        console.error('Telegram channel membership check failed:', error instanceof Error ? error.message : 'unknown error');
        await sendTelegramMessage(chatId, 'We could not verify your membership in the official Zenith Protocol channel. Please try again shortly.');
        return;
      }
      if (!isMember) {
        await sendTelegramMessage(chatId, 'To link Telegram to Zenith Protocol, first join our official channel @zenithprotocoldomain. After joining, reopen the newest Telegram linking link and press Start again. Your one-time link remains valid for 10 minutes.', {
          inline_keyboard: [[{ text: 'Join official Zenith Protocol channel', url: 'https://t.me/zenithprotocoldomain' }]]
        });
        return;
      }
      const result = await completeTelegramLink(pairingToken, chatId, telegramUserId, message?.from?.username ?? null);
      await sendTelegramMessage(chatId, result.linked
        ? (result.reassigned
          ? 'Your Telegram account has been moved and linked to this Zenith Protocol member account. The previous member account is no longer connected to this Telegram chat. This changes notifications and withdrawal-PIN code delivery only; it does not move wallet ownership or sign you in. Wallet signatures remain required. Use /help for commands.'
          : 'Your Telegram account is now linked to Zenith Protocol. You will receive only the updates you choose. Use /help to see available commands. Telegram is not used for wallet login or wallet recovery. It can deliver a one-time code only to reset your withdrawal PIN after wallet authentication.')
        : 'This link is no longer active. It may have expired, already been used, or been replaced by a newer link. Return to the wallet-authenticated Zenith Protocol account you want to link, generate a fresh Telegram link, and open that newest link within 10 minutes.');
      return;
    }
    await sendTelegramMessage(chatId,
      'Welcome to the optional Zenith Protocol companion. To link notifications, first connect your wallet on the official website, open Notifications, and choose Link Telegram. IMPORTANT: Zenith Protocol is NOT responsible for wallet recovery and cannot restore a lost wallet or recovery phrase. We will NEVER ask for your secret phrase, secret key, private key, wallet password or withdrawal PIN. Never share these with anyone, including this bot. Telegram codes are only for withdrawal-PIN reset after wallet authentication; they cannot sign in or recover a wallet.\n\nUse /help for commands.');
    return;
  }

  if (!env.telegramChannelId) {
    await sendTelegramMessage(chatId, 'The official Zenith Protocol channel is not configured yet. Please try again later.');
    return;
  }
  if (!telegramChannelVerified) await verifyTelegramChannelAdmin();
  if (!telegramChannelVerified) {
    await sendTelegramMessage(chatId, 'The official channel connection is temporarily unavailable. Please try again later.');
    return;
  }
  let channelMember = false;
  try { channelMember = await isTelegramChannelMember(telegramUserId); }
  catch (error) {
    console.error('Telegram channel membership check failed:', error instanceof Error ? error.message : 'unknown error');
    await sendTelegramMessage(chatId, 'We could not verify your membership in the official Zenith Protocol channel. Please try again shortly.');
    return;
  }
  if (!channelMember) {
    await sendTelegramMessage(chatId, 'Please join the official Zenith Protocol channel before using the companion bot.', {
      inline_keyboard: [[{ text: 'Join official channel', url: 'https://t.me/zenithprotocoldomain' }]]
    });
    return;
  }

  if (/^\/faq(?:@\w+)?$/.test(text)) {
    await sendTelegramMessage(chatId,'Zenith Protocol quick answers:\n• Wallet access: connect your registered wallet and sign the ownership request.\n• Wallet recovery: Zenith Protocol is NOT responsible for wallet recovery and cannot restore a lost wallet or recovery phrase. A new wallet is a new identity.\n• Secret protection: we will NEVER ask for your secret phrase, secret key, private key, wallet password or withdrawal PIN. Never share them with anyone, including this bot.\n• PIN recovery: a one-time code is available only for withdrawal-PIN reset in your linked private Telegram chat, after wallet authentication. It cannot sign in or recover a wallet.\n• Withdrawals: use the official Mini App, wallet signature and withdrawal PIN.\n• Deposits: follow payment instructions shown inside the authenticated website and wait for on-chain verification.\n• Referrals: link your Telegram account and use /referral.\n\nAsk a short question, or use /support for the team.');
    return;
  }
  const faqReply=answerKnownFaq(text);
  if(faqReply){await sendTelegramMessage(chatId,faqReply);return;}

  if (/^\/help(?:@\w+)?$/.test(text)) {
    await sendTelegramMessage(chatId,
      'Zenith Protocol companion commands:\n/faq — common wallet and platform questions\n/app — open the ZENIT Mini App\n/withdraw — open the secure withdrawal request screen\n/status — check your linked account status\n/referral — get your referral link\n/notifications — recent private updates\n/announcements — latest public announcements\n/support — open the official support page\n/settings — manage Telegram preferences on the website\n\nWallet signatures remain the only sign-in method. Withdrawals still require wallet authentication and your withdrawal PIN. This bot never asks for private keys, recovery phrases, or OTP codes.');
    return;
  }

  const linked = (await query<{ user_id: string; referral_code: string | null; account_status:string; suspension_reason:string|null; wallet_address:string|null }>(
    `select u.id as user_id,u.referral_code,u.account_status,u.suspension_reason,u.wallet_address from telegram_member_links l
     join app_users u on u.id=l.user_id where l.telegram_chat_id=$1 limit 1`,
    [chatId]
  )).rows[0];

  if (/^\/support(?:@\w+)?$/.test(text)) {
    await sendTelegramMessage(chatId, `Open Zenith Protocol support: ${env.appOrigin}/contact-admin.html`);
    return;
  }
  if (/^\/settings(?:@\w+)?$/.test(text)) {
    await sendTelegramMessage(chatId, `Manage your Telegram connection and notification choices here: ${env.appOrigin}/notifications.html#telegram`);
    return;
  }
  if (/^\/app(?:@\w+)?$/.test(text)) {
    await sendTelegramMessage(chatId,'Open your secure Zenith Protocol Mini App. You will still sign in with your connected wallet.',{
      inline_keyboard:[[{text:'Open ZENIT Mini App',web_app:{url:`${env.appOrigin}/telegram-app.html`}}]]
    });
    return;
  }
  if (/^\/withdraw(?:@\w+)?$/.test(text)) {
    await sendTelegramMessage(chatId,'For your security, withdrawals are completed inside the wallet-authenticated ZENIT Mini App. You must connect your wallet and enter your withdrawal PIN; the bot cannot approve or send a payout for you.',{
      inline_keyboard:[[{text:'Request a withdrawal',web_app:{url:`${env.appOrigin}/telegram-app.html?flow=withdraw`}}]]
    });
    return;
  }
  if (!linked) {
    await sendTelegramMessage(chatId, 'This Telegram chat is not linked to a Zenith Protocol member account. Connect your wallet on the official website and use Notifications → Link Telegram first.');
    return;
  }
  if (/^\/status(?:@\w+)?$/.test(text)) {
    const wallet=linked.wallet_address||'';
    const masked=wallet.length>12?wallet.slice(0,6)+'…'+wallet.slice(-4):'Not available';
    const status=linked.account_status==='active'?'Active':'Suspended';
    const reason=linked.account_status==='active'||!linked.suspension_reason?'':'\nRecorded reason: '+linked.suspension_reason;
    await sendTelegramMessage(chatId,`Zenith Protocol account status: ${status}\nWallet: ${masked}${reason}${linked.account_status==='active'?'':'\nReconnect your wallet on the official website to request an account review.'}`);
    return;
  }
  if (/^\/referral(?:@\w+)?$/.test(text)) {
    if (!linked.referral_code) {
      await sendTelegramMessage(chatId, 'Your referral link is not available yet. Open your Zenith Protocol dashboard and try again.');
      return;
    }
    await sendTelegramMessage(chatId, `Your Zenith Protocol referral link:\n${env.appOrigin}/r/${linked.referral_code}`);
    return;
  }
  if (/^\/notifications(?:@\w+)?$/.test(text)) {
    const [items, unread] = await Promise.all([
      query<{ title: string; message: string; created_at: string }>(
        `select title,message,created_at from notifications where user_id=$1 order by created_at desc limit 5`,
        [linked.user_id]
      ),
      query<{ count: string }>(`select count(*)::text as count from notifications where user_id=$1 and read_at is null`, [linked.user_id])
    ]);
    const summary = items.rows.map(item => `• ${item.title}: ${item.message}`).join('\n\n');
    await sendTelegramMessage(chatId, `You have ${unread.rows[0]?.count ?? '0'} unread private update(s).\n\n${summary || 'No private updates yet.'}`);
    return;
  }
  if (/^\/announcements(?:@\w+)?$/.test(text)) {
    const items = await query<{ title: string; body: string }>(
      `select title,body from public_announcements where status='published' order by published_at desc nulls last limit 3`
    );
    const summary = items.rows.map(item => `• ${item.title}: ${item.body}`).join('\n\n');
    await sendTelegramMessage(chatId, summary || 'There are no recent public announcements.');
    return;
  }
  await sendTelegramMessage(chatId, 'I could not confidently match that question to an approved answer. Use /faq for common topics or contact the Zenith Protocol team here: '+env.appOrigin+'/contact-admin.html. I will not guess about account balances, deposits, withdrawals or transaction status. Never share your recovery phrase or private key.');
}

export async function handleTelegramUpdate(update: TelegramUpdate): Promise<void> {
  const updateId = update.update_id;
  if (Number.isSafeInteger(updateId)) {
    const seen = await query(`select update_id from telegram_webhook_updates where update_id=$1 limit 1`, [updateId]);
    if (seen.rowCount) return;
  }
  await handlePrivateMessage(update);
  if (Number.isSafeInteger(updateId)) {
    await query(`insert into telegram_webhook_updates(update_id) values($1) on conflict do nothing`, [updateId]);
  }
}

export function startTelegramIntegration(): void {
  if (!env.telegramEnabled) return;
  startTelegramOutboxWorker();
  void verifyTelegramChannelAdmin();
  void configureTelegramWebhook().catch(() => {
    console.error('Telegram webhook setup failed; check the configured bot credentials and webhook URL.');
  });
  void configureTelegramCommands().catch(() => console.error('Telegram command menu setup failed; the webhook remains active.'));
  void configureTelegramMenuButton().catch(() => console.error('Telegram Mini App menu button setup failed; bot commands remain available.'));
}
