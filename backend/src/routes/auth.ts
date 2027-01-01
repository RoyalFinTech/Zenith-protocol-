import { Router } from 'express';
import { getAddress, verifyMessage, type Hex } from 'viem';
import { query, pool } from '../db.js';
import { env } from '../config.js';
import { randomNonce, randomReferralCode } from '../utils/crypto.js';
import { issueSession } from '../services/jwt.js';
import { HttpError } from '../utils/http.js';
import { enqueueTelegramForUser, sendTelegramPinRecoveryCode } from '../services/telegram.js';
import { v4 as uuid } from 'uuid';
import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual, createPublicKey, verify as verifySignature } from 'node:crypto';
import { sendWelcomeEmail } from '../services/email.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const PRODUCTION_DEMO_REDEEM_URL = 'https://zenith-protocol-qvfe.onrender.com/api/auth/demo-launch/redeem';

router.post('/demo-launch', async (req,res,next) => {
  const ticket = String(req.body?.ticket ?? '');
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(ticket)) return next(new HttpError(400,'A valid one-time demo launch ticket is required'));
  let member:any;
  try {
    const response = await fetch(PRODUCTION_DEMO_REDEEM_URL,{
      method:'POST',
      headers:{'content-type':'application/json',accept:'application/json'},
      body:JSON.stringify({ticket}),
      signal:AbortSignal.timeout(20000)
    });
    const payload:any = await response.json().catch(()=>({}));
    if (!response.ok) throw new HttpError(response.status===401?401:response.status===403?403:503,payload.error||'The live member session could not be verified');
    member = payload.member;
  } catch (error) {
    if (error instanceof HttpError) return next(error);
    return next(new HttpError(503,'The live platform could not verify this demo launch. Return to your live account and try again.'));
  }
  const walletAddress = String(member?.walletAddress ?? '');
  if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) return next(new HttpError(502,'The live platform returned an invalid member identity'));
  const displayName = String(member?.displayName ?? 'Zenit Member').trim().slice(0,80) || 'Zenit Member';
  const sponsor = member?.sponsor && /^0x[a-fA-F0-9]{40}$/.test(String(member.sponsor.walletAddress ?? '')) &&
    /^[A-F0-9]{12}$/.test(String(member.sponsor.referralCode ?? '').toUpperCase()) ? {
      walletAddress:String(member.sponsor.walletAddress),
      displayName:String(member.sponsor.displayName ?? 'Zenit Upline').trim().slice(0,80) || 'Zenit Upline',
      referralCode:String(member.sponsor.referralCode).toUpperCase()
    } : null;
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock(hashtextextended(lower($1),0))',[walletAddress]);
    let user = (await client.query<{id:string;role:string;username:string|null;email:string|null;display_name:string;account_status:string}>(`
      select id,role,username,email,display_name,account_status from app_users
      where lower(wallet_address)=lower($1) limit 1 for update
    `,[walletAddress])).rows[0];
    if (!user) {
      user = (await client.query<{id:string;role:string;username:string|null;email:string|null;display_name:string;account_status:string}>(`
        insert into app_users(wallet_address,username,email,display_name,role,referral_code)
        values($1,null,null,$2,'Member',$3)
        returning id,role,username,email,display_name,account_status
      `,[walletAddress,displayName,randomReferralCode()])).rows[0]!;
    }
    if (user.account_status !== 'active' || user.role !== 'Member') throw new HttpError(403,'This member is not eligible for a demo session');

    if (sponsor && sponsor.walletAddress.toLowerCase() !== walletAddress.toLowerCase()) {
      let sponsorUser = (await client.query<{id:string}>(`select id from app_users where lower(wallet_address)=lower($1) limit 1 for update`,[sponsor.walletAddress])).rows[0];
      if (!sponsorUser) {
        sponsorUser = (await client.query<{id:string}>(`
          insert into app_users(wallet_address,username,email,display_name,role,referral_code)
          values($1,null,null,$2,'Member',$3) returning id
        `,[sponsor.walletAddress,sponsor.displayName,randomReferralCode()])).rows[0]!;
      }
      const existingReferral = (await client.query<{referrer_user_id:string}>(`
        select referrer_user_id from member_referrals where referred_user_id=$1 for update
      `,[user.id])).rows[0];
      if (!existingReferral) {
        await client.query(`
          insert into member_referrals(referred_user_id,referrer_user_id,referral_code)
          values($1,$2,$3) on conflict(referred_user_id) do nothing
        `,[user.id,sponsorUser.id,sponsor.referralCode]);
      } else if (existingReferral.referrer_user_id !== sponsorUser.id) {
        const priorActivity = (await client.query<{has_activity:boolean}>(`
          select exists(select 1 from package_purchases where user_id=$1)
              or exists(select 1 from ledger_transactions where user_id=$1) as has_activity
        `,[user.id])).rows[0]?.has_activity;
        if (priorActivity) throw new HttpError(409,'This demo account already has simulated activity under a different sponsor. Its existing attribution was preserved.');
        await client.query(`
          update member_referrals set referrer_user_id=$2,referral_code=$3 where referred_user_id=$1
        `,[user.id,sponsorUser.id,sponsor.referralCode]);
      }

      // Create a demo-only sponsor position where capacity permits. This gives the
      // imported sponsor the first matrix-level credit without touching production.
      for (const programCode of ['2x4','2x6']) {
        const program = (await client.query<{id:string}>(`select id from programs where code=$1 limit 1`,[programCode])).rows[0];
        if (!program) continue;
        const membership = (await client.query(`select id from matrix_memberships where user_id=$1 and program_id=$2 and status='active' limit 1`,[sponsorUser.id,program.id])).rows[0];
        if (membership) continue;
        const starter = (await client.query<{id:string}>(`
          select pp.id from program_packages pp
          where pp.program_id=$1 and pp.tier='starter' and pp.active=true limit 1
        `,[program.id])).rows[0];
        if (!starter) continue;
        const node = (await client.query<{id:string;position:number;level:number}>(`
          select n.id,n.position,n.level from matrix_nodes n
          where n.program_id=$1 and n.status='available'
            and (n.position=1 or exists(
              select 1 from matrix_nodes parent
              where parent.program_id=n.program_id
                and parent.position=floor(n.position/2)::int
                and parent.status='active'
            ))
          order by n.position for update skip locked limit 1
        `,[program.id])).rows[0];
        if (!node) continue;
        const parentNodeId = node.position===1 ? null : (await client.query<{id:string}>(`
          select id from matrix_nodes where program_id=$1
            and position=floor($2::numeric/2)::int and status='active' limit 1
        `,[program.id,node.position])).rows[0]?.id ?? null;
        if (node.position>1 && !parentNodeId) continue;
        await client.query(`
          update matrix_nodes set status='active',user_id=$1,referrer_user_id=null,activated_at=now() where id=$2
        `,[sponsorUser.id,node.id]);
        await client.query(`
          insert into matrix_memberships(user_id,program_id,node_id,referrer_user_id,level,position,status,package_id,package_tier,parent_node_id)
          values($1,$2,$3,null,$4,$5,'active',$6,'starter',$7)
          on conflict(program_id,user_id) do nothing
        `,[sponsorUser.id,program.id,node.id,node.level,node.position,starter.id,parentNodeId]);
      }
    }

    const sessionId = uuid();
    await client.query(`
      insert into user_sessions(id,user_id,wallet_address,expires_at,ip_address,user_agent)
      values($1,$2,$3,now()+make_interval(mins => $4),$5,$6)
    `,[sessionId,user.id,walletAddress,env.sessionTtlMinutes,req.ip,req.get('user-agent')??null]);
    await client.query('commit');
    const token = await issueSession({userId:user.id,walletAddress,role:'Member',sessionId});
    res.setHeader('Cache-Control','no-store');
    res.json({token,user:{id:user.id,role:'Member',username:user.username,email:user.email,displayName:user.display_name,walletAddress}});
  } catch (error) {
    await client.query('rollback').catch(()=>{});
    next(error);
  } finally { client.release(); }
});

// WebAuthn is intentionally frozen. Wallet signature is the sole member sign-in factor; PIN is reserved for protected transactions.
// Keep the routes and stored credentials intact so passkeys can be re-enabled deliberately later.
router.use('/webauthn', (_req, res) => {
  res.status(410).json({ error: 'Passkey and biometric sign-in are temporarily disabled. Connect and sign your wallet to access your account.' });
});
const PIN_PATTERN = /^\d{4}$/;
async function derivePin(pin:string,salt:string){ return await new Promise<Buffer>((resolve,reject)=>scryptCb(pin,salt,64,(error,key)=>error?reject(error):resolve(key as Buffer))); }
async function hashPin(pin:string){ const salt=randomBytes(16).toString('hex'); const derived=await derivePin(pin,salt); return 'scrypt$'+salt+'$'+derived.toString('hex'); }
function decodeCbor(input:Buffer):any{
  let o=0;
  const read=(n:number)=>{const b=input.subarray(o,o+n);o+=n;return b;};
  const len=(ai:number):number=>{if(ai<24)return ai;if(ai===24)return read(1)[0] ?? 0;if(ai===25)return read(2).readUInt16BE(0);if(ai===26)return read(4).readUInt32BE(0);throw new Error('Unsupported CBOR length');};
  const parse=():any=>{const h=read(1)[0] ?? 0,major=h>>5,ai=h&31,n=len(ai);
    if(major===0)return n;if(major===1)return -1-n;if(major===2)return read(n);if(major===3)return read(n).toString('utf8');
    if(major===4){const a=[];for(let i=0;i<n;i++)a.push(parse());return a;}
    if(major===5){const m:any={};for(let i=0;i<n;i++){const k=parse();m[String(typeof k==='number'?k:k.toString())]=parse();}return m;}
    throw new Error('Unsupported CBOR type');
  };
  return parse();
}
function b64url(input:Buffer|string){ return Buffer.from(input).toString('base64').replaceAll('+','-').replaceAll('/','_').replace(/=+$/,''); }
function fromB64url(value:string){ return Buffer.from(value.replace(/-/g,'+').replace(/_/g,'/') + '='.repeat((4-value.length%4)%4),'base64'); }
function webauthnOriginOk(origin:unknown){ return origin===env.appOrigin; }
function buildMessage(address: string, nonce: string, issuedAt: Date, expiresAt: Date) {
  const domain = new URL(env.appOrigin).host;
  return `${domain} wants you to sign in with your Ethereum account:\n${address}\n\nSign in to Zenit Protocol.\n\nURI: ${env.appOrigin}\nVersion: 1\nChain ID: ${env.chainId}\nNonce: ${nonce}\nIssued At: ${issuedAt.toISOString()}\nExpiration Time: ${expiresAt.toISOString()}`;
}
function buildReviewMessage(address: string, nonce: string, issuedAt: Date, expiresAt: Date) {
  const domain = new URL(env.appOrigin).host;
  return domain + ' wants you to request an account review with your Ethereum account:\n' + address + '\n\nRequest an account review for Zenith Protocol. This signature does not sign you in or authorize any transaction.\n\nURI: ' + env.appOrigin + '\nVersion: 1\nChain ID: ' + env.chainId + '\nNonce: ' + nonce + '\nIssued At: ' + issuedAt.toISOString() + '\nExpiration Time: ' + expiresAt.toISOString();
}


router.get('/register/check', async (req, res, next) => {
  try {
    const username = String(req.query?.username ?? '').trim().toLowerCase();
    const email = String(req.query?.email ?? '').trim().toLowerCase();
    const displayName = String(req.query?.displayName ?? '').trim().toLowerCase();
    const result = await query<{username_taken:boolean; email_taken:boolean; display_name_taken:boolean}>(
      `select
        exists(select 1 from app_users where lower(username)=nullif($1,'')) as username_taken,
        exists(select 1 from app_users where lower(email)=nullif($2,'')) as email_taken,
        exists(select 1 from app_users where lower(display_name)=nullif($3,'')) as display_name_taken`,
      [username,email,displayName]
    );
    const row=result.rows[0] ?? { username_taken: false, email_taken: false, display_name_taken: false };
    res.json({
      username: username ? {available: !row.username_taken} : {available:false},
      email: email ? {available: !row.email_taken} : {available:false},
      displayName: displayName ? {available: !row.display_name_taken} : {available:false}
    });
  } catch (e) { console.error('ZENIT registration availability failed', e instanceof Error ? e.message : String(e)); next(e); }
});

router.post('/register/request', (_req,res) => {
  res.status(410).json({ error: 'Registration forms are retired. Connect and sign your wallet to create or access your member account.' });
});

router.post('/nonce', async (req, res, next) => {
  try {
    const raw = String(req.body?.address ?? '');
    if (!/^0x[a-fA-F0-9]{40}$/.test(raw)) throw new HttpError(400, 'Valid EVM wallet address required');
    const address = getAddress(raw);
    const nonce = randomNonce();
    const issuedAt = new Date();
    const expiresAt = new Date(issuedAt.getTime() + env.nonceTtlMinutes * 60_000);
    await query(`insert into auth_nonces (nonce,address,issued_at,expires_at,message) values ($1,$2,$3,$4,$5)`, [nonce,address,issuedAt,expiresAt,buildMessage(address,nonce,issuedAt,expiresAt)]);
    res.json({ nonce, address, message: buildMessage(address, nonce, issuedAt, expiresAt), expiresAt });
  } catch (e) { next(e); }
});

// Suspended members can prove wallet ownership to submit an account review
// without receiving a member session or bypassing the suspension.
router.post('/review-nonce', async (req,res,next)=>{
  try{
    const raw=String(req.body?.address??'');
    if(!/^0x[a-fA-F0-9]{40}$/.test(raw)) throw new HttpError(400,'Valid EVM wallet address required');
    const address=getAddress(raw),nonce=randomNonce(),issuedAt=new Date(),expiresAt=new Date(issuedAt.getTime()+env.nonceTtlMinutes*60_000);
    const message=buildReviewMessage(address,nonce,issuedAt,expiresAt);
    await query("insert into auth_nonces(nonce,address,issued_at,expires_at,message) values($1,$2,$3,$4,$5)",[nonce,address,issuedAt,expiresAt,message]);
    res.json({nonce,address,message,expiresAt});
  }catch(e){next(e)}
});

router.post('/suspension-review', async (req,res,next)=>{
  const client=await pool.connect();
  try{
    const raw=String(req.body?.address??''),signature=String(req.body?.signature??''),nonce=String(req.body?.nonce??'');
    const reasonCode=String(req.body?.reasonCode??'').trim(),details=String(req.body?.details??'').trim();
    const reasonLabels:Record<string,string>={
      mistaken_suspension:'I believe my account was suspended by mistake',
      system_check:'I believe an automated system check may have caused the suspension',
      possible_rule_violation:'I want to clarify a possible platform rule violation',
      admin_decision:'I am requesting a review of an administrator suspension decision',
      other:'Other / clarification requested'
    };
    if(!/^0x[a-fA-F0-9]{40}$/.test(raw)||!/^0x[0-9a-fA-F]+$/.test(signature)||!nonce) throw new HttpError(400,'Wallet address, review challenge and signature are required');
    if(!reasonLabels[reasonCode]) throw new HttpError(400,'Choose a valid account review reason');
    if(details.length<20||details.length>3000) throw new HttpError(400,'Please provide an explanation between 20 and 3,000 characters');
    const address=getAddress(raw);
    await client.query('begin');
    const challenge=(await client.query<{id:string;message:string;expires_at:Date;used_at:Date|null}>("select id,message,expires_at,used_at from auth_nonces where nonce=$1 and address=$2 for update",[nonce,address])).rows[0];
    if(!challenge) throw new HttpError(400,'Account review challenge not found');
    if(challenge.used_at) throw new HttpError(409,'Account review challenge has already been used');
    if(new Date(challenge.expires_at).getTime()<Date.now()) throw new HttpError(400,'Account review challenge expired');
    if(!challenge.message.includes('Request an account review for Zenith Protocol.')) throw new HttpError(400,'This wallet challenge is not valid for an account review');
    const valid=await verifyMessage({address,message:challenge.message,signature:signature as Hex});
    if(!valid) throw new HttpError(401,'Wallet signature verification failed');
    const member=(await client.query<{id:string;username:string|null;account_status:string;suspension_reason:string|null}>("select u.id,u.username,u.account_status,u.suspension_reason from app_users u where lower(u.wallet_address)=lower($1) or exists (select 1 from wallet_accounts wa where wa.user_id=u.id and lower(wa.address)=lower($1) and wa.chain_id=$2) limit 1 for update of u",[address,env.chainId])).rows[0];
    if(!member) throw new HttpError(404,'No Zenith Protocol account is linked to this wallet');
    if(member.account_status!=='suspended') throw new HttpError(409,'This account is not currently suspended; sign in normally to contact support');
    const message='Account suspension review request\nSelected reason: '+reasonLabels[reasonCode]+'\n\nMember explanation:\n'+details+'\n\nSuspension reason recorded by Zenith Protocol: '+(member.suspension_reason||'Not provided');
    const created=await client.query<{id:string;category:string;subject:string;status:string;created_at:Date}>("insert into member_support_messages(user_id,category,subject,message) values($1,'account','Account suspension review',$2) returning id,category,subject,status,created_at",[member.id,message]);
    await client.query("update auth_nonces set used_at=now() where id=$1",[challenge.id]);
    await client.query('commit');
    res.status(201).json({message:created.rows[0],status:'received'});
  }catch(e){await client.query('rollback').catch(()=>{});next(e)}finally{client.release()}
});
router.post('/verify', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const raw = String(req.body?.address ?? '');
    const signature = String(req.body?.signature ?? '');
    const nonce = String(req.body?.nonce ?? '');
    const walletHandoffToken = String(req.body?.walletHandoffToken ?? '');
    if (!/^0x[a-fA-F0-9]{40}$/.test(raw) || !/^0x[0-9a-fA-F]+$/.test(signature) || !nonce) throw new HttpError(400, 'address, signature and nonce are required');
    if (walletHandoffToken && walletHandoffToken.length > 256) throw new HttpError(400, 'Invalid registration handoff');
    const address = getAddress(raw);
    await client.query('begin');
    const nonceResult = await client.query<{ id: string; message: string; expires_at: Date; used_at: Date | null }>(`select id,message,expires_at,used_at from auth_nonces where nonce=$1 and address=$2 for update`, [nonce,address]);
    const record = nonceResult.rows[0];
    if (!record) throw new HttpError(400, 'Nonce not found');
    if (record.used_at) throw new HttpError(409, 'Nonce already used');
    if (new Date(record.expires_at).getTime() < Date.now()) throw new HttpError(400, 'Nonce expired');
    if (!record.message.includes('Sign in to Zenit Protocol.')) throw new HttpError(400, 'This wallet challenge is not valid for sign-in');
    const valid = await verifyMessage({ address, message: record.message, signature: signature as `0x${string}` });
    if (!valid) throw new HttpError(401, 'Wallet signature verification failed');

    // Serialize concurrent first sign-ins for the same wallet so a double tap
    // cannot race two account inserts against the unique wallet identity.
    await client.query('select pg_advisory_xact_lock(hashtextextended(lower($1),0))', [address]);

    let user = (await client.query<{ id:string; role:string; username:string|null; email:string|null; display_name:string|null; pin_hash:string|null; account_status:string; suspension_reason?:string|null }>(`select u.id,u.role,u.username,u.email,u.display_name,u.pin_hash,u.account_status,u.suspension_reason from app_users u where u.wallet_address=$1 or exists (select 1 from wallet_accounts wa where wa.user_id=u.id and lower(wa.address)=lower($1) and wa.chain_id=$2) limit 1`, [address, env.chainId])).rows[0];
    if (user && user.account_status !== 'active') throw new HttpError(403, 'Your Zenith Protocol account is suspended. You can request an account review from this screen.', { code:'ACCOUNT_SUSPENDED', accountStatus:user.account_status, reason:user.suspension_reason });
    let registration: { id:string; username:string; email:string; display_name:string; whatsapp_number:string|null; whatsapp_updates_enabled:boolean; pin_hash:string|null } | undefined;
    if (walletHandoffToken) {
      const handoffHash = createHash('sha256').update(walletHandoffToken).digest('hex');
      registration = (await client.query<{ id:string; username:string; email:string; display_name:string; whatsapp_number:string|null; whatsapp_updates_enabled:boolean; pin_hash:string|null }>(`
        select id,username,email,display_name,whatsapp_number,whatsapp_updates_enabled,pin_hash
        from pending_registrations
        where wallet_handoff_token_hash=$1
          and wallet_handoff_expires_at > now()
          and expires_at > now()
          and consumed_at is null
        for update
      `, [handoffHash])).rows[0];
      if (!registration) throw new HttpError(400, 'Registration handoff is invalid or expired');
    }
    const referralCode = String(req.body?.referralCode ?? '').trim().toUpperCase();
    const validReferralCode = /^[A-F0-9]{12}$/.test(referralCode) ? referralCode : '';
    if (!user) {
      const username = registration?.username ?? null;
      const email = registration?.email ?? null;
      const displayName = registration?.display_name ?? null;
      user = (await client.query<{ id:string; role:string; username:string|null; email:string|null; display_name:string|null; pin_hash:string|null; account_status:string }>(`insert into app_users (wallet_address,username,email,display_name,whatsapp_number,whatsapp_updates_enabled,pin_hash,role,referral_code) values ($1,$2,$3,$4,$5,$6,$7,'Member',$8) returning id,role,username,email,display_name,pin_hash,account_status`, [address,username,email,displayName,registration?.whatsapp_number ?? null,registration?.whatsapp_updates_enabled ?? false,registration?.pin_hash ?? null,randomReferralCode()])).rows[0]!;
      if (validReferralCode) {
        const referrer = (await client.query<{id:string}>(`select id from app_users where referral_code=$1 and account_status='active' and id<>$2 limit 1`, [validReferralCode,user.id])).rows[0];
        if (referrer) {
          const referralCreated=await client.query(`insert into member_referrals(referred_user_id,referrer_user_id,referral_code) values($1,$2,$3) on conflict(referred_user_id) do nothing returning referred_user_id`, [user.id,referrer.id,validReferralCode]);
          if (referralCreated.rowCount) await enqueueTelegramForUser(client,referrer.id,'referral','New referral activity','A new member has joined through your referral link. Open your Zenith Protocol dashboard to review your network.');
        }
      }
    } else if (registration) {
      try {
        user = (await client.query<{ id:string; role:string; username:string|null; email:string|null; display_name:string|null; pin_hash:string|null; account_status:string }>(`update app_users set username=$1,email=$2,display_name=$3,whatsapp_number=$4,whatsapp_updates_enabled=$5,updated_at=now() where id=$6 returning id,role,username,email,display_name,pin_hash,account_status`, [registration.username,registration.email,registration.display_name,registration.whatsapp_number,registration.whatsapp_updates_enabled,user.id])).rows[0]!;
      } catch (error:any) {
        if (error?.code === '23505') throw new HttpError(409, 'That username, email address, or WhatsApp number is already in use');
        throw error;
      }
    }
    if (!user) throw new HttpError(500,'Unable to resolve wallet account');
    if (registration) {
      await client.query(`update pending_registrations set consumed_at=now(),updated_at=now() where id=$1`, [registration.id]);
    }
    // Wallet ownership is the member sign-in factor. PIN is retained only for
    // protected actions such as withdrawals; it is never required to open a session.
    if (!registration) {
      await client.query('update pin_challenges set used_at=now() where user_id=$1 and used_at is null',[user.id]);
    }

    const sessionId = uuid();
    await client.query(`update auth_nonces set used_at=now() where id=$1`, [record.id]);
    await client.query(`insert into user_sessions (id,user_id,wallet_address,expires_at,ip_address,user_agent) values ($1,$2,$3,now()+make_interval(mins => $4),$5,$6)`, [sessionId,user.id,address,env.sessionTtlMinutes,req.ip,req.get('user-agent') ?? null]);
    await client.query('commit');
    if (registration?.email) void sendWelcomeEmail({to: registration.email, username: registration.username, appOrigin: env.appOrigin}).catch(error => console.error('ZENIT welcome email failed', error));
    const token = await issueSession({userId:user.id,walletAddress:address,role:user.role,sessionId});
    res.json({
      token,
      user: { id:user.id, role:user.role, username:user.username, email:user.email, displayName:user.display_name, walletAddress:address }
    });
  } catch (e) { await client.query('rollback').catch(()=>{}); next(e); } finally { client.release(); }
});

router.post('/pin/verify', (_req,res) => {
  res.status(410).json({ error: 'PIN sign-in is disabled. Connect and sign your wallet to access your dashboard.' });
});

router.post('/pin/setup', (_req,res) => {
  res.status(410).json({ error: 'PIN setup is available only after wallet sign-in, when you request your first withdrawal.' });
});

router.post('/pin/change', requireAuth, async (req,res,next)=>{
  try{
    const pin=String(req.body?.pin??'');
    const confirmation=String(req.body?.confirmation??'');
    if(!PIN_PATTERN.test(pin)) throw new HttpError(400,'Choose a 4-digit PIN');
    if(pin!==confirmation) throw new HttpError(400,'PIN entries do not match');
    const updated=(await query(
      `update app_users set pin_hash=$1,pin_failed_attempts=0,pin_locked_until=null,updated_at=now() where id=$2 returning id`,
      [await hashPin(pin),req.auth!.userId]
    )).rows[0];
    if(!updated) throw new HttpError(404,'User not found');
    res.json({updated:true});
  }catch(e){next(e);}
});

router.post('/pin/reset/request', requireAuth, async (req,res,next)=>{
  try{
    const userId=req.auth!.userId;
    const linked=(await query<{telegram_chat_id:string}>(
      `select telegram_chat_id::text from telegram_member_links where user_id=$1 limit 1`,[userId]
    )).rows[0];
    if(!linked) throw new HttpError(409,'Link your Telegram account first in Notifications → Telegram before requesting PIN recovery');
    const recent=(await query<{count:string}>(
      `select count(*)::text as count from pin_reset_challenges where user_id=$1 and created_at>now()-interval '30 minutes'`,[userId]
    )).rows[0];
    if(Number(recent?.count??0)>=3) throw new HttpError(429,'Too many recovery codes requested. Try again in 30 minutes.');
    await query(`update pin_reset_challenges set consumed_at=now() where user_id=$1 and consumed_at is null`,[userId]);
    const challengeId=uuid();
    const code=String(randomInt(0,1000000)).padStart(6,'0');
    const otpHash=createHash('sha256').update(code).digest('hex');
    await query(
      `insert into pin_reset_challenges(id,user_id,whatsapp_number,telegram_chat_id,otp_hash,expires_at)
       values($1,$2,null,$3,$4,now()+interval '10 minutes')`,
      [challengeId,userId,linked.telegram_chat_id,otpHash]
    );
    try{await sendTelegramPinRecoveryCode(linked.telegram_chat_id,code);}
    catch(error){
      await query(`delete from pin_reset_challenges where id=$1`,[challengeId]);
      console.error('ZENIT Telegram PIN recovery delivery failed',error instanceof Error?error.message:'unknown error');
      throw new HttpError(502,'Unable to deliver a recovery code to your linked Telegram account. Check that you have started the official bot and try again.');
    }
    res.status(202).json({accepted:true,challengeId,expiresInSeconds:600,delivery:'telegram'});
  }catch(e){next(e);}
});

router.post('/pin/reset/verify', requireAuth, async (req,res,next)=>{
  const client=await pool.connect();
  try{
    const challengeId=String(req.body?.challengeId??'');
    const code=String(req.body?.code??'').trim();
    const newPin=String(req.body?.newPin??'').trim();
    const confirmation=String(req.body?.confirmation??'').trim();
    if(!/^[0-9a-fA-F-]{36}$/.test(challengeId)||!/^[0-9]{6}$/.test(code)||!PIN_PATTERN.test(newPin)||newPin!==confirmation)
      throw new HttpError(400,'Enter the 6-digit Telegram code and matching new 4-digit PIN entries');
    await client.query('begin');
    const row=(await client.query<{id:string;user_id:string;otp_hash:string;attempts:number;expires_at:Date;consumed_at:Date|null;telegram_chat_id:string}>(
      `select id,user_id,otp_hash,attempts,expires_at,consumed_at,telegram_chat_id::text from pin_reset_challenges c where c.id=$1 and c.user_id=$2 and exists(select 1 from telegram_member_links l where l.user_id=c.user_id and l.telegram_chat_id=c.telegram_chat_id) for update`,
      [challengeId,req.auth!.userId]
    )).rows[0];
    if(!row||row.consumed_at) throw new HttpError(400,'This recovery code is invalid or has already been used');
    if(new Date(row.expires_at).getTime()<Date.now()) throw new HttpError(400,'This recovery code has expired. Request a new code.');
    if(row.attempts>=5) throw new HttpError(429,'Too many incorrect recovery attempts. Request a new code.');
    const supplied=createHash('sha256').update(code).digest();
    const expected=Buffer.from(row.otp_hash,'hex');
    const valid=expected.length===supplied.length&&timingSafeEqual(expected,supplied);
    if(!valid){
      const attempts=row.attempts+1;
      await client.query(`update pin_reset_challenges set attempts=$1,consumed_at=case when $1>=5 then now() else consumed_at end where id=$2`,[attempts,row.id]);
      await client.query('commit');
      throw new HttpError(401,'Incorrect recovery code');
    }
    const pinHash=await hashPin(newPin);
    await client.query(`update app_users set pin_hash=$1,pin_failed_attempts=0,pin_locked_until=null,updated_at=now() where id=$2`,[pinHash,req.auth!.userId]);
    await client.query(`update pin_reset_challenges set consumed_at=now() where id=$1 and consumed_at is null`,[row.id]);
    await client.query(`insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata) values($1,'pin_reset','app_user',$1,$2)`,[req.auth!.userId,JSON.stringify({channel:'telegram',purpose:'withdrawal_pin_only'})]);
    await client.query('commit');
    res.json({updated:true,purpose:'withdrawal_pin',delivery:'telegram'});
  }catch(e){await client.query('rollback').catch(()=>{});next(e);}
  finally{client.release();}
});

router.post('/webauthn/register/options', requireAuth, async (req,res,next)=>{
  try{
    const user=(await query<{id:string;username:string;display_name:string}>(`select id,username,display_name from app_users where id=$1`,[req.auth!.userId])).rows[0];
    if(!user) throw new HttpError(404,'User not found');
    const challenge=b64url(randomBytes(32));
    await query(`delete from webauthn_challenges where (user_id=$1 or user_id is null) and used_at is null`,[user.id]);
    await query(`insert into webauthn_challenges(user_id,challenge,kind) values($1,$2,'registration')`,[user.id,challenge]);
    res.json({challenge,userId:b64url(Buffer.from(user.id)),username:user.username,displayName:user.display_name,rpId:new URL(env.appOrigin).hostname,rpName:'ZENIT Protocol'});
  }catch(e){next(e);}
});

router.post('/webauthn/register/verify', requireAuth, async (req,res,next)=>{
  const client=await pool.connect();
  try{
    const credential=req.body?.credential;
    if(!credential?.id||!credential?.response?.clientDataJSON||!credential?.response?.attestationObject) throw new HttpError(400,'Invalid biometric credential');
    const clientData=JSON.parse(fromB64url(credential.response.clientDataJSON).toString('utf8'));
    await client.query('begin');
    const challenge=(await client.query<{challenge:string;id:string}>(`select id,challenge from webauthn_challenges where user_id=$1 and kind='registration' and used_at is null and expires_at>now() order by created_at desc limit 1 for update`,[req.auth!.userId])).rows[0];
    if(!challenge||clientData.type!=='webauthn.create'||clientData.challenge!==challenge.challenge||!webauthnOriginOk(clientData.origin)) throw new HttpError(400,'Biometric registration challenge failed');
    const response=credential.response;
    const attestation=fromB64url(response.attestationObject);
    const decoded=decodeCbor(attestation);
    const authData=Buffer.from(decoded.authData||[]);
    if(authData.length<55) throw new HttpError(400,'Invalid biometric authenticator data');
    const rpHash=createHash('sha256').update(new URL(env.appOrigin).hostname).digest();
    if(!timingSafeEqual(authData.subarray(0,32),rpHash)) throw new HttpError(400,'Invalid biometric relying party');
    const flags=authData[32] ?? 0; if((flags&1)===0||(flags&4)===0) throw new HttpError(400,'Biometric user verification is required');
    const aaguidStart=37, credLen=authData.readUInt16BE(aaguidStart+16), credStart=aaguidStart+18, coseStart=credStart+credLen;
    const credentialId=authData.subarray(credStart,coseStart);
    const cose=decodeCbor(authData.subarray(coseStart));
    if(Number(cose[1])!==2||Number(cose[-1])!==1||Number(cose[3])!==-7) throw new HttpError(400,'Only ES256 biometric credentials are supported');
    const x=Buffer.from(cose[-2]), y=Buffer.from(cose[-3]);
    if(x.length!==32||y.length!==32) throw new HttpError(400,'Invalid biometric public key');
    const publicKeyDer=Buffer.concat([Buffer.from([0x30,0x59,0x30,0x13,0x06,0x07,0x2a,0x86,0x48,0xce,0x3d,0x02,0x01,0x06,0x08,0x2a,0x86,0x48,0xce,0x3d,0x03,0x01,0x07,0x03,0x42,0x00,0x04]),x,y]);
    const credId=b64url(credentialId);
    const userHandle=b64url(Buffer.from(req.auth!.userId));
    const claimed=(await client.query(`update webauthn_challenges set used_at=now() where id=$1 and used_at is null returning id`,[challenge.id])).rows[0];
    if(!claimed) throw new HttpError(409,'Biometric registration challenge has already been used');
    const created=(await client.query(`insert into webauthn_credentials(user_id,credential_id,user_handle,public_key_der,sign_count) values($1,$2,$3,$4,$5) on conflict(credential_id) do nothing returning id`,[req.auth!.userId,credId,userHandle,b64url(publicKeyDer),0])).rows[0];
    if(!created) throw new HttpError(409,'This biometric credential is already registered');
    await client.query('commit');
    res.status(201).json({registered:true});
  }catch(e){await client.query('rollback').catch(()=>{});next(e);}
  finally{client.release();}
});

router.post('/webauthn/login/options', async (_req,res,next)=>{
  try{
    const challenge=b64url(randomBytes(32));
    await query(`delete from webauthn_challenges where kind='login' and used_at is null`);
    await query(`insert into webauthn_challenges(challenge,kind) values($1,'login')`,[challenge]);
    res.json({challenge,rpId:new URL(env.appOrigin).hostname,userVerification:'required'});
  }catch(e){next(e);}
});

router.post('/webauthn/login/verify', async (req,res,next)=>{
  const client=await pool.connect();
  try{
    const credential=req.body?.credential;
    if(!credential?.id||!credential?.response?.clientDataJSON||!credential?.response?.authenticatorData||!credential?.response?.signature) throw new HttpError(400,'Invalid biometric response');
    const clientData=JSON.parse(fromB64url(credential.response.clientDataJSON).toString('utf8'));
    await client.query('begin');
    const challenge=(await client.query<{id:string;challenge:string}>(`select id,challenge from webauthn_challenges where kind='login' and used_at is null and expires_at>now() and challenge=$1 limit 1 for update`,[clientData.challenge])).rows[0];
    if(!challenge||clientData.type!=='webauthn.get'||!webauthnOriginOk(clientData.origin)) throw new HttpError(401,'Biometric challenge failed');
    const cred=(await client.query<{id:string;user_id:string;wallet_address:string;public_key_der:string;sign_count:string;user_handle:string}>(`select c.id,c.user_id,c.public_key_der,c.sign_count,c.user_handle,u.wallet_address from webauthn_credentials c join app_users u on u.id=c.user_id where c.credential_id=$1 limit 1 for update`,[String(credential.rawId||credential.id)])).rows[0];
    if(!cred) throw new HttpError(401,'Biometric credential not recognized');
    const authData=fromB64url(credential.response.authenticatorData);
    if(authData.length<37) throw new HttpError(401,'Invalid authenticator data');
    const rpHash=createHash('sha256').update(new URL(env.appOrigin).hostname).digest();
    if(!timingSafeEqual(authData.subarray(0,32),rpHash)) throw new HttpError(401,'Invalid relying party');
    const flags=authData[32] ?? 0; if((flags&1)===0||(flags&4)===0) throw new HttpError(401,'Biometric user verification required');
    const counter=authData.readUInt32BE(33);
    const clientHash=createHash('sha256').update(fromB64url(credential.response.clientDataJSON)).digest();
    const signedData=Buffer.concat([authData,clientHash]);
    const publicKey=createPublicKey({key:fromB64url(cred.public_key_der),format:'der',type:'spki'});
    const valid=verifySignature('sha256',signedData,publicKey,fromB64url(credential.response.signature));
    if(!valid) throw new HttpError(401,'Biometric signature invalid');
    const previous=Number(cred.sign_count)||0;
    if(counter!==0&&previous!==0&&counter<=previous) throw new HttpError(401,'Biometric credential replay detected');
    const claimed=(await client.query(`update webauthn_challenges set used_at=now() where id=$1 and used_at is null returning id`,[challenge.id])).rows[0];
    if(!claimed) throw new HttpError(409,'Biometric challenge has already been used');
    const updatedCredential=(await client.query(`update webauthn_credentials set sign_count=$1,last_used_at=now() where id=$2 and (sign_count=0 or $1>sign_count) returning id`,[counter,cred.id])).rows[0];
    if(!updatedCredential) throw new HttpError(401,'Biometric credential counter replay detected');
    const user=(await client.query<{role:string;username:string;email:string|null;display_name:string}>(`select role,username,email,display_name from app_users where id=$1`,[cred.user_id])).rows[0];
    if(!user) throw new HttpError(404,'User not found');
    const sessionId=uuid();
    await client.query(`insert into user_sessions(id,user_id,wallet_address,expires_at,ip_address,user_agent) values($1,$2,$3,now()+make_interval(mins => $4),$5,$6)`,[sessionId,cred.user_id,cred.wallet_address,env.sessionTtlMinutes,req.ip,req.get('user-agent')??null]);
    const token=await issueSession({userId:cred.user_id,walletAddress:cred.wallet_address,role:user.role,sessionId});
    await client.query('commit');
    res.json({token,user:{id:cred.user_id,role:user.role,username:user.username,email:user.email,displayName:user.display_name,walletAddress:cred.wallet_address}});
  }catch(e){await client.query('rollback').catch(()=>{});next(e);}
  finally{client.release();}
});

router.post('/logout', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth;
    if (auth) await query(`update user_sessions set revoked_at=now() where id=$1`, [auth.sessionId]);
    res.status(204).end();
  } catch (e) { next(e); }
});

export default router;
