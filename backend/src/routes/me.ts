import { Router } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { pool, query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../utils/http.js';
import { sendWelcomeEmail } from '../services/email.js';
import { env } from '../config.js';
import { validatePushSubscriptionInput } from '../services/web-push.js';
import { sendUserPushTestNotification } from '../services/notifications.js';
import { normalizeWhatsAppNumber } from '../utils/phone.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req,res,next)=>{
  try {
    const user = (await query(`select id,wallet_address,username,email,full_name,display_name,whatsapp_number,whatsapp_updates_enabled,role,referral_code,avatar_url,created_at,(pin_hash is not null) as has_pin from app_users where id=$1`, [req.auth!.userId])).rows[0];
    if (!user) throw new HttpError(404,'User not found');
    const preference = (await query(`select theme,compact_density,activity_notifications,reduced_motion from user_preferences where user_id=$1`, [req.auth!.userId])).rows[0];
    res.json({ user, preference });
  } catch(e){ next(e); }
});

router.patch('/profile', async (req,res,next)=>{
  try {
    const displayName = String(req.body?.displayName ?? '').trim();
    const fullName = String(req.body?.fullName ?? '').trim();
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const whatsappNumberRaw = req.body?.whatsappNumber == null ? '' : String(req.body.whatsappNumber).trim();
    let whatsappNumber: string | null = null;
    if (whatsappNumberRaw) {
      try { whatsappNumber = normalizeWhatsAppNumber(whatsappNumberRaw); }
      catch (error) { throw new HttpError(400, error instanceof Error ? error.message : 'Valid WhatsApp number required'); }
    }
    const whatsappUpdatesEnabled = Boolean(whatsappNumber) && req.body?.whatsappUpdatesEnabled !== false;
    if (username && !/^[a-z0-9_]{3,24}$/.test(username)) throw new HttpError(400,'Username must be 3–24 characters using lowercase letters, numbers or underscores');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400,'Valid email address required');
    const avatarUrl = req.body?.avatarUrl == null ? null : String(req.body.avatarUrl);
    if (avatarUrl !== null && (avatarUrl.length > 1024 * 1024 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(avatarUrl))) throw new HttpError(400,'Profile photo must be a valid JPG, PNG or WebP image no larger than 1 MB after processing');
    if (displayName && (displayName.length < 2 || displayName.length > 80)) throw new HttpError(400,'Display name must be 2–80 characters');
    if (fullName.length > 120) throw new HttpError(400,'Full name must be 120 characters or fewer');
    const existing = (await query<{email:string|null}>(`select email from app_users where id=$1`, [req.auth!.userId])).rows[0];
    let user;
    try {
      user = (await query(`update app_users set username=coalesce(nullif($1,''),username),email=coalesce(nullif($2,''),email),full_name=coalesce(nullif($3,''),full_name),display_name=coalesce(nullif($4,''),display_name),whatsapp_number=coalesce($5,whatsapp_number),whatsapp_updates_enabled=case when $5::text is null then whatsapp_updates_enabled else $6 end,avatar_url=coalesce($7,avatar_url),updated_at=now() where id=$8 returning id,wallet_address,username,email,full_name,display_name,whatsapp_number,whatsapp_updates_enabled,role,referral_code,avatar_url,created_at`, [username,email,fullName,displayName,whatsappNumber,whatsappUpdatesEnabled,avatarUrl,req.auth!.userId])).rows[0];
    } catch (error:any) {
      if (error?.code === '23505') throw new HttpError(409,'That username, email address, or WhatsApp number is already in use');
      throw error;
    }
    if (email && email !== (existing?.email ?? null)) {
      void sendWelcomeEmail({ to: email, username, appOrigin: new URL(req.protocol + '://' + req.get('host')).origin }).catch(error => {
        console.error('ZENIT welcome email failed', error);
      });
    }
    res.json({user});
  } catch(e){ next(e); }
});

router.put('/profile/avatar', async (req,res,next)=>{
  try {
    const dataUrl=String(req.body?.avatarDataUrl??'');
    const match=dataUrl.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/);
    if(!match) throw new HttpError(400,'Profile photo must be a prepared JPEG image');
    const encoded=match[1]??'',bytes=Buffer.from(encoded,'base64');
    if(!bytes.length||bytes.length>750*1024||bytes.toString('base64')!==encoded) throw new HttpError(400,'Profile photo must be no larger than 750 KB after processing');
    if(bytes.length<3||bytes[0]!==0xff||bytes[1]!==0xd8||bytes[2]!==0xff) throw new HttpError(400,'The uploaded file is not a valid JPEG image');
    const result=await query(`update app_users set avatar_url=$1,updated_at=now() where id=$2 returning id,wallet_address,username,email,full_name,display_name,role,referral_code,avatar_url,created_at`,[dataUrl,req.auth!.userId]);
    if(!result.rowCount) throw new HttpError(404,'Member account not found');
    res.json({user:result.rows[0],saved:true});
  } catch(e){next(e);}
});

router.get('/notifications', async (req,res,next)=>{
  try{
    const limit = Math.min(Math.max(Number(req.query.limit ?? 20), 1), 100);
    const r = await query(
      `select id,title,message,created_at,read_at
       from notifications
       where user_id=$1
       order by created_at desc
       limit $2`,
      [req.auth!.userId, limit]
    );
    res.json({notifications:r.rows});
  } catch(e){ next(e); }
});

router.post('/support-messages',async(req,res,next)=>{const client=await pool.connect();try{
 const category=String(req.body?.category??'general').trim().toLowerCase(),subject=String(req.body?.subject??'').trim(),message=String(req.body?.message??'').trim();
 const attachments=Array.isArray(req.body?.attachments)?req.body.attachments:[];
 if(!['general','technical','account','payment','referral','feedback'].includes(category)) throw new HttpError(400,'Choose a valid message category');
 if(subject.length<3||subject.length>120) throw new HttpError(400,'Subject must be 3 to 120 characters');
 if(message.length<10||message.length>5000) throw new HttpError(400,'Message must be 10 to 5,000 characters');
 if(attachments.length>3) throw new HttpError(400,'You can attach up to 3 screenshots');
 const prepared=attachments.map((file:any)=>{
   const mime=String(file?.mimeType??''),name=String(file?.fileName??'').replace(/[\\/\\\\]/g,'_').slice(0,180),encoded=String(file?.dataBase64??'').replace(/^data:[^;]+;base64,/,'');
   if(!['image/jpeg','image/png','image/webp'].includes(mime)) throw new HttpError(400,'Screenshots must be JPG, PNG or WebP images');
   if(!name||!encoded||!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) throw new HttpError(400,'One of the uploaded images is invalid');
   const bytes=Buffer.from(encoded,'base64');
   if(!bytes.length||bytes.length>4*1024*1024) throw new HttpError(400,'Each screenshot must be 4 MB or smaller');
   const validSignature=mime==='image/jpeg'?bytes.length>3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff:mime==='image/png'?bytes.length>8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):bytes.length>12&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
   if(!validSignature) throw new HttpError(400,'The uploaded file does not match its image format');
   return {name,mime,bytes};
 });
 const totalAttachmentBytes=prepared.reduce((total: number,file: {bytes: Buffer})=>total+file.bytes.length,0);
 if(totalAttachmentBytes>12*1024*1024) throw new HttpError(400,'The combined size of all screenshots must be 12 MB or smaller. Please attach fewer or smaller images.');
 await client.query('begin');
 const r=await client.query(`insert into member_support_messages(user_id,category,subject,message) values($1,$2,$3,$4) returning id,category,subject,message,status,created_at`,[req.auth!.userId,category,subject,message]);
 for(const file of prepared) await client.query(`insert into member_support_attachments(support_message_id,file_name,mime_type,byte_size,content) values($1,$2,$3,$4,$5)`,[r.rows[0].id,file.name,file.mime,file.bytes.length,file.bytes]);
 await client.query('commit');
 res.status(201).json({message:r.rows[0],attachments:prepared.length});
}catch(e){await client.query('rollback').catch(()=>{});next(e)}finally{client.release()}});

router.patch('/notifications/:id/read', async (req,res,next)=>{
  try{
    const r = await query(
      `update notifications
       set read_at=coalesce(read_at,now())
       where id=$1 and user_id=$2
       returning id,title,message,created_at,read_at`,
      [req.params.id, req.auth!.userId]
    );
    if(!r.rowCount) throw new HttpError(404,'Notification not found');
    res.json({notification:r.rows[0]});
  } catch(e){ next(e); }
});

router.patch('/notifications/read-all', async (req,res,next)=>{
  try{
    const r = await query(
      `update notifications
       set read_at=now()
       where user_id=$1 and read_at is null`,
      [req.auth!.userId]
    );
    res.json({updated:r.rowCount ?? 0});
  } catch(e){ next(e); }
});

router.get('/push/config', async (_req,res)=>{
  res.json({enabled:env.pushEnabled,publicKey:env.pushEnabled?env.vapidPublicKey:null});
});

router.post('/push/subscriptions', async (req,res,next)=>{
  try{
    if(!env.pushEnabled) throw new HttpError(503,'Device push notifications are not configured');
    let subscription;
    try { subscription=validatePushSubscriptionInput(req.body?.subscription); }
    catch(e){ throw new HttpError(400,e instanceof Error?e.message:'Invalid push subscription'); }
    const expirationTime=req.body?.subscription?.expirationTime == null ? null : Number(req.body.subscription.expirationTime);
    if(expirationTime!==null && (!Number.isSafeInteger(expirationTime) || expirationTime<0)) throw new HttpError(400,'Invalid push subscription expiration time');
    const userAgent=String(req.get('user-agent')||'').slice(0,500)||null;
    const r=await query(
      `insert into push_subscriptions(user_id,endpoint,p256dh,auth,expiration_time,user_agent,updated_at)
       values($1,$2,$3,$4,$5,$6,now())
       on conflict(endpoint) do update set
         user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,
         expiration_time=excluded.expiration_time,user_agent=excluded.user_agent,
         updated_at=now(),last_failure_at=null,failure_count=0
       returning id,created_at,updated_at`,
      [req.auth!.userId,subscription.endpoint,subscription.p256dh,subscription.auth,expirationTime,userAgent]
    );
    res.status(201).json({subscription:r.rows[0]});
  }catch(e){ next(e); }
});

router.post('/push/test', async (req,res,next)=>{
  try{
    if(!env.pushEnabled) throw new HttpError(503,'Device push notifications are not configured');
    const result = await sendUserPushTestNotification(req.auth!.userId);
    if(!result.subscriptions) throw new HttpError(409,'Enable phone notifications on this device first');
    if(!result.delivered) throw new HttpError(502,'The push test could not be delivered to any active device subscription');
    res.json({ok:true,delivered:result.delivered,failed:result.failed,staleRemoved:result.staleRemoved});
  }catch(e){ next(e); }
});

router.delete('/push/subscriptions', async (req,res,next)=>{
  try{
    const endpoint=typeof req.body?.endpoint==='string'?req.body.endpoint.trim():'';
    const r=endpoint
      ? await query(`delete from push_subscriptions where user_id=$1 and endpoint=$2`,[req.auth!.userId,endpoint])
      : await query(`delete from push_subscriptions where user_id=$1`,[req.auth!.userId]);
    res.json({removed:r.rowCount??0});
  }catch(e){next(e);}
});

router.patch('/preferences', async (req,res,next)=>{
  try {
    const theme = req.body?.theme;
    if (!['dark','light','system'].includes(theme)) throw new HttpError(400,'Theme must be dark, light or system');
    const compact = Boolean(req.body?.compactDensity);
    const activity = Boolean(req.body?.activityNotifications);
    const reduced = Boolean(req.body?.reducedMotion);
    const row=(await query(`insert into user_preferences(user_id,theme,compact_density,activity_notifications,reduced_motion) values($1,$2,$3,$4,$5) on conflict(user_id) do update set theme=excluded.theme,compact_density=excluded.compact_density,activity_notifications=excluded.activity_notifications,reduced_motion=excluded.reduced_motion,updated_at=now() returning theme,compact_density,activity_notifications,reduced_motion`, [req.auth!.userId,theme,compact,activity,reduced])).rows[0];
    res.json({preference:row});
  } catch(e){ next(e); }
});

router.get('/telegram/status', async (req,res,next)=>{
  try{
    if(!env.telegramEnabled){res.json({enabled:false,linked:false,botUsername:null,demoMode:env.demoMode});return;}
    const link=(await query(`select telegram_username,announcements_enabled,personal_notifications_enabled,referral_updates_enabled,linked_at from telegram_member_links where user_id=$1`,[req.auth!.userId])).rows[0];
    res.json({enabled:true,demoMode:env.demoMode,botUsername:env.telegramBotUsername,linked:Boolean(link),preferences:link?{announcements:link.announcements_enabled,personal:link.personal_notifications_enabled,referrals:link.referral_updates_enabled}:null,linkedAt:link?.linked_at??null});
  }catch(e){next(e)}
});

router.post('/telegram/link', async (req,res,next)=>{
  try{
    if(!env.telegramEnabled) throw new HttpError(503,'Telegram companion is not active yet');
    const token=randomBytes(32).toString('base64url'),tokenHash=createHash('sha256').update(token).digest('hex');
    await query(`delete from telegram_link_tokens where expires_at<=now() or (user_id=$1 and consumed_at is null)`,[req.auth!.userId]);
    const row=(await query(`insert into telegram_link_tokens(token_hash,user_id,expires_at) values($1,$2,now()+interval '10 minutes') returning expires_at`,[tokenHash,req.auth!.userId])).rows[0];
    if(!row) throw new HttpError(500,'Unable to create Telegram pairing link');
    res.status(201).json({deepLink:`https://t.me/${env.telegramBotUsername}?start=${token}`,expiresAt:row.expires_at});
  }catch(e){next(e)}
});

router.delete('/telegram/link', async (req,res,next)=>{
  try{
    await query(`delete from telegram_member_links where user_id=$1`,[req.auth!.userId]);
    await query(`delete from telegram_link_tokens where user_id=$1`,[req.auth!.userId]);
    await query(`delete from telegram_outbox where user_id=$1 and status in ('pending','sending')`,[req.auth!.userId]);
    res.json({unlinked:true});
  }catch(e){next(e)}
});

router.patch('/telegram/preferences', async (req,res,next)=>{
  try{
    const announcements=req.body?.announcements,personal=req.body?.personal,referrals=req.body?.referrals;
    if(typeof announcements!=='boolean'||typeof personal!=='boolean'||typeof referrals!=='boolean') throw new HttpError(400,'All Telegram notification preferences must be true or false');
    const r=await query(`update telegram_member_links set announcements_enabled=$2,personal_notifications_enabled=$3,referral_updates_enabled=$4,updated_at=now() where user_id=$1 returning announcements_enabled,personal_notifications_enabled,referral_updates_enabled`,[req.auth!.userId,announcements,personal,referrals]);
    const saved=r.rows[0];
    if(!saved) throw new HttpError(404,'Telegram is not linked to this member account');
    await query(`delete from telegram_outbox where user_id=$1 and status='pending' and ((message_type='announcement' and $2=false) or (message_type in ('personal','support') and $3=false) or (message_type='referral' and $4=false))`,[req.auth!.userId,announcements,personal,referrals]);
    res.json({preferences:{announcements:saved.announcements_enabled,personal:saved.personal_notifications_enabled,referrals:saved.referral_updates_enabled}});
  }catch(e){next(e)}
});
export default router;
