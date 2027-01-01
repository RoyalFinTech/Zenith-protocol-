import { Router } from 'express';
import { pool, query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError, parseLimit } from '../utils/http.js';
import { env } from '../config.js';
import { createPublicClient, decodeFunctionData, erc20Abi, getAddress, http, parseEventLogs, parseUnits } from 'viem';
import { bsc } from 'viem/chains';
import { comparePackageTiers, isUniqueConstraintViolation, normalizeMatrixDistributionRules } from '../utils/financial.js';
import { createUserNotification, sendUserPushNotification } from '../services/notifications.js';
import { recordShadowSettlementEvidence } from '../services/settlement-evidence.js';

const router = Router();
router.use(requireAuth);

// A payment intent without a submitted transaction expires after three hours.
// Once a transaction hash is registered, the timer is paused until chain verification resolves it.
const ACTIVATION_WINDOW_HOURS = 3;

const publicClient = createPublicClient({ chain: bsc, transport: http(env.bscRpcUrl) });

function receiverAddress() {
  if (!env.paymentReceiverAddress) throw new HttpError(503, 'Package payment receiver is not configured');
  return getAddress(env.paymentReceiverAddress);
}

async function tokenMetadata() {
  const token = getAddress(env.usdtContractAddress);
  const [decimals, symbol] = await Promise.all([
    publicClient.readContract({ address: token, abi: erc20Abi, functionName: 'decimals' }),
    publicClient.readContract({ address: token, abi: erc20Abi, functionName: 'symbol' })
  ]);
  if (symbol !== env.primaryAsset) throw new HttpError(503, 'Configured USDT contract does not match the primary asset');
  return { token, decimals };
}

router.get('/catalog', async (_req, res, next) => {
  try {
    const r = await query(`
      select pp.id, pp.code, pp.name, pp.tier, pp.description, pp.price, pp.asset,
             p.code as program_code, p.name as program_name, p.levels, p.capacity,
             e.direct_percent, e.matrix_percent, e.admin_percent,
             coalesce((
               select json_agg(
                 json_build_object(
                   'level', r.level,
                   'percentOfMatrixPool', r.percent_of_matrix_pool
                 ) order by r.level
               )
               from matrix_distribution_rules r
               where r.package_id=pp.id
             ), '[]'::json) as matrix_distribution
      from program_packages pp
      join programs p on p.id=pp.program_id
      left join package_economics e on e.package_id=pp.id
      where pp.active=true and p.active=true
      order by p.sort_order, pp.sort_order
    `);
    res.json({ packages: r.rows, paymentConfigured: env.demoMode || Boolean(env.paymentReceiverAddress), simulated:env.demoMode });
  } catch (e) { next(e); }
});

// Demo-only simulated deposits. No transaction hash, RPC, signer or treasury is involved.
router.post('/deposits', async (req,res,next)=>{try{
  if(!env.demoMode) throw new HttpError(404,'Not found');
  const amount=String(req.body?.amount??'').trim();
  if(!/^(?:0|[1-9]\d*)(?:\.\d{1,8})?$/.test(amount)) throw new HttpError(400,'Deposit amount must be a positive USDT amount with up to 8 decimal places');
  const valid=(await query<{ok:boolean}>(`select $1::numeric > 0 as ok`,[amount])).rows[0]?.ok;
  if(!valid) throw new HttpError(400,'Deposit amount must be greater than zero');
  const r=await query(`insert into demo_deposit_intents(user_id,amount,status)
    values($1,$2,'pending') returning id,amount,status,created_at`,[req.auth!.userId,amount]);
  res.status(201).json({deposit:r.rows[0],simulated:true,message:'Your demo deposit has been created. Confirm it to add the amount to your simulated package-activation balance. This is a demo-only entry; no real USDT is transferred.'});
}catch(e){next(e)}});
router.post('/deposits/:depositId/confirm',async(req,res,next)=>{const client=await pool.connect();try{
  if(!env.demoMode) throw new HttpError(404,'Not found');
  const id=String(req.params.depositId);
  if(!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400,'Invalid deposit ID');
  await client.query('begin');
  const intent=(await client.query<{id:string;user_id:string;amount:string;status:string}>(`select id,user_id,amount,status from demo_deposit_intents where id=$1 and user_id=$2 for update`,[id,req.auth!.userId])).rows[0];
  if(!intent) throw new HttpError(404,'Deposit not found');
  if(intent.status==='confirmed'){
    const balance=(await client.query<{available:string}>(`select coalesce(sum(case when entry_type='deposit_credit' then amount when entry_type='activation_debit' then -amount else 0 end),0)::text as available from demo_deposit_ledger_entries where user_id=$1`,[req.auth!.userId])).rows[0]?.available??'0';
    await client.query('commit'); return res.json({deposit:{id,amount:intent.amount,status:'confirmed'},principalBalance:balance,simulated:true,idempotent:true});
  }
  if(intent.status!=='pending') throw new HttpError(409,'Deposit is not pending');
  await client.query(`insert into demo_deposit_ledger_entries(user_id,deposit_intent_id,entry_type,amount)
    values($1,$2,'deposit_credit',$3) on conflict (deposit_intent_id) where entry_type='deposit_credit' do nothing`,[req.auth!.userId,id,intent.amount]);
  await client.query(`insert into ledger_transactions(user_id,type,amount,asset,status,reference,description,metadata)
    values($1,'deposit',$2,$3,'completed',$4,$5,$6::jsonb) on conflict (reference) do nothing`,
    [req.auth!.userId,intent.amount,env.primaryAsset,`demo-deposit:${id}`,'Simulated demo deposit — no funds transferred',JSON.stringify({simulated:true,depositIntentId:id,ledger:'demo_deposit_ledger_entries'})]);
  await client.query(`update demo_deposit_intents set status='confirmed',confirmed_at=now() where id=$1`,[id]);
  const balance=(await client.query<{available:string}>(`select coalesce(sum(case when entry_type='deposit_credit' then amount when entry_type='activation_debit' then -amount else 0 end),0)::text as available from demo_deposit_ledger_entries where user_id=$1`,[req.auth!.userId])).rows[0]?.available??'0';
  await client.query('commit');
  res.json({deposit:{id,amount:intent.amount,status:'confirmed'},principalBalance:balance,simulated:true});
}catch(e){await client.query('rollback').catch(()=>{});next(e)}finally{client.release()}});

router.get('/deposits/balance',async(req,res,next)=>{try{
  if(!env.demoMode) throw new HttpError(404,'Not found');
  const [totals,deposits,uses]=await Promise.all([
    query<{available:string;totalDeposited:string;totalActivated:string}>(`select
      coalesce(sum(amount) filter(where entry_type='deposit_credit'),0)::text as "totalDeposited",
      coalesce(sum(amount) filter(where entry_type='activation_debit'),0)::text as "totalActivated",
      coalesce(sum(case when entry_type='deposit_credit' then amount when entry_type='activation_debit' then -amount end),0)::text as available
      from demo_deposit_ledger_entries where user_id=$1`,[req.auth!.userId]),
    query(`select i.id,i.amount,i.status,i.created_at,i.confirmed_at,
      case when e.id is null then 'pending' else 'confirmed' end as ledger_status
      from demo_deposit_intents i left join demo_deposit_ledger_entries e
        on e.deposit_intent_id=i.id and e.entry_type='deposit_credit'
      where i.user_id=$1 order by i.created_at desc limit 100`,[req.auth!.userId]),
    query(`select e.id,e.amount,e.created_at,e.package_purchase_id,
      pp.status as activation_status,pp.confirmed_at,ppk.code as package_code,ppk.name as package_name,
      pg.code as program_code
      from demo_deposit_ledger_entries e
      join package_purchases pp on pp.id=e.package_purchase_id
      join program_packages ppk on ppk.id=pp.package_id
      join programs pg on pg.id=ppk.program_id
      where e.user_id=$1 and e.entry_type='activation_debit'
      order by e.created_at desc limit 100`,[req.auth!.userId])
  ]);
  res.json({principalBalance:totals.rows[0]?.available??'0',totalDeposited:totals.rows[0]?.totalDeposited??'0',
    totalActivated:totals.rows[0]?.totalActivated??'0',depositHistory:deposits.rows,
    activationHistory:uses.rows,asset:env.primaryAsset,simulated:true});
}catch(e){next(e)}});

router.post('/purchases', async (req, res, next) => {
  try {
    const packageCode = String(req.body?.packageCode ?? '').trim();
    const referralCode = String(req.body?.referralCode ?? '').trim().toUpperCase() || null;
    if (!packageCode) throw new HttpError(400, 'Package code is required');

    const receiver = env.demoMode ? null : receiverAddress();
    const tokenInfo = env.demoMode ? null : await tokenMetadata();

    const packageRow = (await query<{
      id:string; code:string; name:string; tier:string; price:string|null; asset:string;
      program_id:string; program_code:string; program_name:string; levels:number; capacity:number;
    }>(`
      select pp.id,pp.code,pp.name,pp.tier,pp.price,pp.asset,
             p.id as program_id,p.code as program_code,p.name as program_name,p.levels,p.capacity
      from program_packages pp
      join programs p on p.id=pp.program_id
      where pp.code=$1 and pp.active=true and p.active=true
      limit 1
    `, [packageCode])).rows[0];

    if (!packageRow) throw new HttpError(404, 'Package not found');
    if (!['starter','growth','elite'].includes(packageRow.tier)) throw new HttpError(409, 'Unsupported package tier');
    // 2×4 must reach Elite before the member can open a 2×6 Starter position.
    if (packageRow.program_code === '2x6' && packageRow.tier === 'starter') {
      const firstProgram = (await query<{package_tier:string}>(`
        select m.package_tier
        from matrix_memberships m
        join programs p on p.id=m.program_id
        where m.user_id=$1 and p.code='2x4' and m.status in ('active','completed')
        limit 1
      `, [req.auth!.userId])).rows[0];
      if (firstProgram?.package_tier !== 'elite') {
        throw new HttpError(409, 'ZENIT 2×6 Starter unlocks after your 2×4 position reaches Elite');
      }
    }

    const currentMembership=(await query<{package_tier:string;status:string}>(`
      select package_tier,status
      from matrix_memberships
      where user_id=$1 and program_id=$2
      limit 1
    `,[req.auth!.userId,packageRow.program_id])).rows[0];

    if(currentMembership){
      if(packageRow.tier==='starter'){
        throw new HttpError(409,'A position already exists for this program');
      }
      if(currentMembership.status!=='active'){
        throw new HttpError(409,'An active membership is required before upgrading this program');
      }
      if(comparePackageTiers(currentMembership.package_tier,packageRow.tier)<=0){
        throw new HttpError(409,'This package is not a higher tier than your current membership');
      }
    } else if(packageRow.tier!=='starter'){
      throw new HttpError(409,'An existing lower-tier membership is required before this upgrade');
    }
    if (packageRow.price == null) throw new HttpError(409, 'This package is not priced for purchase yet');
    if (packageRow.asset !== env.primaryAsset) throw new HttpError(409, 'This package uses an unsupported settlement asset');

    const membership = (await query<{package_tier:string;referrer_user_id:string|null}>(`
      select package_tier,referrer_user_id from matrix_memberships m
      where m.user_id=$1 and m.program_id=$2 and m.status in ('active','completed')
      limit 1
    `, [req.auth!.userId, packageRow.program_id])).rows[0];

    if (packageRow.tier === 'starter' && membership) {
      throw new HttpError(409, 'You already have a position in this program. Use the next package tier to upgrade it.');
    }
    if (packageRow.tier === 'growth' && (!membership || membership.package_tier !== 'starter')) {
      throw new HttpError(409, 'Growth unlocks after a confirmed Starter purchase in this program');
    }
    if (packageRow.tier === 'elite' && (!membership || membership.package_tier !== 'growth')) {
      throw new HttpError(409, 'Elite unlocks after a confirmed Growth purchase in this program');
    }

    let referrerId: string | null = null;
    let resolvedReferralCode: string | null = null;
    if (packageRow.tier !== 'starter') {
      if (referralCode) throw new HttpError(400, 'Referral codes can only be supplied with the Starter purchase');
      referrerId = membership?.referrer_user_id ?? null;
    } else {
      // The wallet-authenticated referral captured for this member is canonical.
      // Never let an editable browser field replace or erase that sponsor.
      let attribution = (await query<{referrer_user_id:string;referral_code:string}>(`
        select referrer_user_id,referral_code
        from member_referrals
        where referred_user_id=$1
        limit 1
      `, [req.auth!.userId])).rows[0];

      if (attribution) {
        if (referralCode && referralCode !== attribution.referral_code) {
          throw new HttpError(409, 'Your referral sponsor is already linked to this account and cannot be changed');
        }
      } else if (referralCode) {
        const referrer = (await query<{id:string}>(`
          select id from app_users
          where referral_code=$1 and account_status='active' and id<>$2
          limit 1
        `, [referralCode, req.auth!.userId])).rows[0];
        if (!referrer) throw new HttpError(400, 'Referral code not found or unavailable');

        // Also persist a code entered manually before the first Starter purchase,
        // so every later program activation uses the same account-level sponsor.
        await query(`
          insert into member_referrals(referred_user_id,referrer_user_id,referral_code)
          values($1,$2,$3)
          on conflict (referred_user_id) do nothing
        `, [req.auth!.userId, referrer.id, referralCode]);

        attribution = (await query<{referrer_user_id:string;referral_code:string}>(`
          select referrer_user_id,referral_code
          from member_referrals
          where referred_user_id=$1
          limit 1
        `, [req.auth!.userId])).rows[0];
        if (!attribution) throw new HttpError(409, 'Unable to lock the referral sponsor to this account');
        if (attribution.referral_code !== referralCode) {
          throw new HttpError(409, 'A referral sponsor has already been linked to this account');
        }
      }

      if (attribution) {
        referrerId = attribution.referrer_user_id;
        resolvedReferralCode = attribution.referral_code;
      }
    }

    // Expire only abandoned intents with no broadcast transaction. A submitted hash
    // is never cancelled by the client countdown; the settlement verifier owns that state.
    await query(`update package_purchases
      set status='cancelled'
      where user_id=$1 and package_id=$2 and status='pending'
        and payment_tx_hash is null
        and created_at <= now() - ($3::text || ' hours')::interval`,
      [req.auth!.userId, packageRow.id, String(ACTIVATION_WINDOW_HOURS)]);

    const pending = (await query<{id:string;created_at:string;amount:string;payment_tx_hash:string|null}>(`
      select id,created_at,amount,payment_tx_hash from package_purchases
      where user_id=$1 and package_id=$2 and status='pending'
      order by created_at desc limit 1
    `, [req.auth!.userId, packageRow.id])).rows[0];
    if (pending?.payment_tx_hash) {
      throw new HttpError(409, 'A payment transaction has already been submitted for this activation. Please wait for blockchain verification; do not send another payment.');
    }

    // Never silently reuse a stale pending intent at a historical price.
    // Existing pending purchases remain unchanged; a mismatched intent requires
    // explicit operational resolution instead of being presented as a current purchase.
    if (pending && pending.amount !== packageRow.price) {
      throw new HttpError(
        409,
        `A previous pending purchase for ${packageRow.code} was created at ${pending.amount} ${packageRow.asset}; the current catalog price is ${packageRow.price} ${packageRow.asset}. Resolve the existing pending purchase before starting a new one.`
      );
    }

    if (!pending) {
      if (packageRow.tier === 'starter') {
        const capacity = (await query<{available:boolean}>(`
          select exists(
            select 1
            from matrix_nodes n
            where n.program_id=$1
              and n.status='available'
              and (
                n.position in (1,2)
                or exists (
                  select 1
                  from matrix_nodes parent
                  where parent.program_id=n.program_id
                    and parent.position=floor((n.position-1)/2)::int
                    and parent.status='active'
                )
              )
          ) as available
        `, [packageRow.program_id])).rows[0]?.available;
        if (!capacity) throw new HttpError(409, 'No eligible matrix position remains in this program');
      }
    }

    const purchase = pending ?? (await query(`
      insert into package_purchases(
        user_id,package_id,referral_code,referrer_user_id,amount,asset,status,
        package_tier,direct_percent,matrix_percent,admin_percent,matrix_distribution_rules
      )
      select $1,$2,$3,$4,pp.price,pp.asset,'pending',
             pp.tier,e.direct_percent,e.matrix_percent,e.admin_percent,
             coalesce((
               select jsonb_agg(
                 jsonb_build_object('level',r.level,'percentOfMatrixPool',r.percent_of_matrix_pool)
                 order by r.level
               )
               from matrix_distribution_rules r
               where r.package_id=pp.id
             ),'[]'::jsonb)
      from program_packages pp
      join package_economics e on e.package_id=pp.id
      where pp.id=$2
        and pp.active=true
        and pp.tier=$7
        and pp.price=$5
        and pp.asset=$6
        and e.entry_amount=$5
      returning id,created_at,amount
    `, [
      req.auth!.userId, packageRow.id, resolvedReferralCode, referrerId, packageRow.price, packageRow.asset, packageRow.tier
    ])).rows[0];
    if (!purchase && !pending) {
      throw new HttpError(409, 'Package pricing or settlement economics changed; refresh and retry');
    }
    if (!purchase) throw new HttpError(500, 'Unable to create package purchase');
    if (!pending && !env.demoMode) {
      const notifyClient = await pool.connect();
      let notificationId: string | undefined;
      try {
        await notifyClient.query('begin');
        notificationId = await createUserNotification(
          notifyClient,
          req.auth!.userId,
          'Package purchase created',
          env.demoMode ? `${packageRow.name} is ready for simulated activation. No USDT transfer is required.` : `${packageRow.name} is pending payment confirmation. Complete the USDT transfer and submit its transaction hash.`
        );
        await notifyClient.query('commit');
      } catch (notificationError) {
        await notifyClient.query('rollback').catch(()=>{});
        // The purchase itself is valid even if the informational notification cannot be written.
        console.warn('package purchase notification failed', notificationError);
      } finally {
        notifyClient.release();
      }
      if (notificationId) {
        void sendUserPushNotification(
          req.auth!.userId,
          'Package purchase created',
          `${packageRow.name} is pending payment confirmation. Complete the USDT transfer and submit its transaction hash.`,
          notificationId
        ).catch(error => console.warn('package purchase push notification failed', error));
      }
    }

    const activationExpiresAt = new Date(new Date(purchase.created_at).getTime() + ACTIVATION_WINDOW_HOURS * 60 * 60 * 1000).toISOString();
    res.status(pending ? 200 : 201).json({
      purchase: {
        id: purchase.id, packageCode: packageRow.code, packageName: packageRow.name,
        programCode: packageRow.program_code, programName: packageRow.program_name,
        amount: purchase.amount, asset: packageRow.asset, chainId: env.chainId,
        ...(env.demoMode ? { simulation: true } : { receiver, token: tokenInfo!.token, decimals: tokenInfo!.decimals }),
        activationExpiresAt
      }
    });
  } catch (e) {
    if (isUniqueConstraintViolation(e, 'uq_package_purchases_one_pending_per_user_package')) {
      return next(new HttpError(409, 'A package purchase is already pending for this package'));
    }
    if (isUniqueConstraintViolation(e, 'uq_package_purchases_payment_tx_hash') ||
        isUniqueConstraintViolation(e, 'package_purchases_payment_tx_hash_key')) {
      return next(new HttpError(409, 'This transaction hash has already been used for another package purchase'));
    }
    next(e);
  }
});

router.get('/purchases', async (req,res,next)=>{try{const limit=parseLimit(req.query.limit,20,100);const r=await query(`select pp.id,pp.amount,pp.asset,pp.status,pp.payment_tx_hash,pp.created_at,pp.confirmed_at,pp.settlement_block_number,pp.settlement_confirmations,pp.referral_code,pp.settlement_error,ppk.code as package_code,ppk.name as package_name,p.code as program_code,p.name as program_name,case when pp.status='pending' and pp.payment_tx_hash is null then pp.created_at + interval '3 hours' else null end as activation_expires_at from package_purchases pp join program_packages ppk on ppk.id=pp.package_id join programs p on p.id=ppk.program_id where pp.user_id=$1 order by pp.created_at desc limit $2`,[req.auth!.userId,limit]);res.json({purchases:r.rows,simulated:env.demoMode});}catch(e){next(e)}});

router.post('/purchases/:purchaseId/expire', async (req,res,next)=>{try{
  const id=String(req.params.purchaseId);
  if(!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400,'Invalid purchase ID');
  const expired=await query(`update package_purchases set status='cancelled'
    where id=$1 and user_id=$2 and status='pending' and payment_tx_hash is null
      and created_at <= now() - interval '3 hours'
    returning id,status`,[id,req.auth!.userId]);
  if(expired.rowCount) return res.json({purchase:expired.rows[0],status:'expired'});
  const current=(await query<{id:string;status:string;payment_tx_hash:string|null}>(
    `select id,status,payment_tx_hash from package_purchases where id=$1 and user_id=$2`,[id,req.auth!.userId]
  )).rows[0];
  if(!current) throw new HttpError(404,'Purchase not found');
  if(current.payment_tx_hash) throw new HttpError(409,'A transaction has already been submitted. Its status must be verified before another activation can begin.');
  if(current.status!=='pending') return res.json({purchase:current,status:current.status});
  throw new HttpError(409,'The three-hour activation window has not expired yet');
}catch(e){next(e)}});

router.post('/purchases/:purchaseId/submit', async (req,res,next)=>{try{
  if (env.demoMode) throw new HttpError(410,'Real blockchain payment submission is disabled in the demo environment');
  const id=String(req.params.purchaseId),txHash=String(req.body?.txHash??'').trim() as `0x${string}`;
  if(!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400,'Invalid purchase ID');
  if(!/^0x[a-fA-F0-9]{64}$/.test(txHash)) throw new HttpError(400,'Valid transaction hash required');
  const purchase=(await query<{id:string;status:string;payment_tx_hash:string|null;amount:string}>(
    `select id,status,payment_tx_hash,amount from package_purchases where id=$1 and user_id=$2`,[id,req.auth!.userId]
  )).rows[0];
  if(!purchase) throw new HttpError(404,'Purchase not found');
  if(purchase.status!=='pending') throw new HttpError(409,'Purchase is no longer pending');
  if(purchase.payment_tx_hash){
    if(purchase.payment_tx_hash.toLowerCase()===txHash.toLowerCase()) return res.json({status:'pending',paymentTxHash:purchase.payment_tx_hash});
    throw new HttpError(409,'A different transaction has already been submitted for this activation');
  }
  const receiver=receiverAddress(),{token,decimals}=await tokenMetadata();
  const tx=await publicClient.getTransaction({hash:txHash}).catch(()=>null);
  if(!tx) throw new HttpError(409,'The submitted transaction is not yet visible on BNB Smart Chain. Please retry saving this transaction hash; do not send another transfer.');
  if(tx.chainId!=null&&Number(tx.chainId)!==env.chainId) throw new HttpError(400,'Transaction is on the wrong network');
  if(!tx.from||tx.from.toLowerCase()!==req.auth!.walletAddress.toLowerCase()) throw new HttpError(403,'Transaction sender does not match the authenticated wallet');
  if(!tx.to||tx.to.toLowerCase()!==token.toLowerCase()) throw new HttpError(400,'Transaction is not a USDT token transfer');
  let decoded;
  try { decoded=decodeFunctionData({abi:erc20Abi,data:tx.input}); }
  catch { throw new HttpError(400,'Transaction calldata is not a valid USDT transfer'); }
  if(decoded.functionName!=='transfer'||!decoded.args||String(decoded.args[0]).toLowerCase()!==receiver.toLowerCase()||decoded.args[1]!==parseUnits(String(purchase.amount),decimals)){
    throw new HttpError(400,'Transaction does not match the exact USDT amount and configured payment receiver');
  }
  const saved=await query(`update package_purchases set payment_tx_hash=$3
    where id=$1 and user_id=$2 and status='pending' and payment_tx_hash is null
    returning id,payment_tx_hash`,[id,req.auth!.userId,txHash]);
  if(!saved.rowCount){
    const current=(await query<{payment_tx_hash:string|null}>(`select payment_tx_hash from package_purchases where id=$1 and user_id=$2`,[id,req.auth!.userId])).rows[0];
    if(current?.payment_tx_hash?.toLowerCase()===txHash.toLowerCase()) return res.json({status:'pending',paymentTxHash:current.payment_tx_hash});
    throw new HttpError(409,'Another transaction is already registered for this activation');
  }
  res.status(200).json({status:'pending',paymentTxHash:saved.rows[0]?.payment_tx_hash??txHash});
}catch(e){
  if(isUniqueConstraintViolation(e,'uq_package_purchases_payment_tx_hash')||isUniqueConstraintViolation(e,'package_purchases_payment_tx_hash_key')) return next(new HttpError(409,'This transaction hash has already been used for another package purchase'));
  next(e);
}});

router.post('/purchases/:purchaseId/confirm', async (req, res, next) => {
  const client = await pool.connect();
  const purchaseId = String(req.params.purchaseId);
  try {
    const txHash = (env.demoMode ? '' : String(req.body?.txHash ?? '').trim()) as `0x${string}`;
    if (!env.demoMode && !/^0x[a-fA-F0-9]{64}$/.test(txHash)) throw new HttpError(400, 'Valid transaction hash required');

    const purchase = (await query<{
      id:string; user_id:string; package_id:string; amount:string; asset:string; status:string; payment_tx_hash:string|null;
      referrer_user_id:string|null; package_code:string; program_code:string; program_id:string;
    }>(`
      select pp.id,pp.user_id,pp.package_id,pp.amount,pp.asset,pp.status,pp.payment_tx_hash,pp.referrer_user_id,
             ppk.code as package_code,p.code as program_code,p.id as program_id
      from package_purchases pp
      join program_packages ppk on ppk.id=pp.package_id
      join programs p on p.id=ppk.program_id
      where pp.id=$1 and pp.user_id=$2 limit 1
    `, [purchaseId, req.auth!.userId])).rows[0];

    if (!purchase) throw new HttpError(404, 'Purchase not found');
    if (purchase.status === 'confirmed') {
      if (env.demoMode) return res.json({ status:'confirmed', simulated:true, purchase:{ id:purchase.id, packageCode:purchase.package_code, programCode:purchase.program_code, simulationRef:purchase.id } });
      if (purchase.payment_tx_hash?.toLowerCase() === txHash.toLowerCase()) {
        return res.json({ status:'confirmed', purchase:{ id:purchase.id, packageCode:purchase.package_code, programCode:purchase.program_code, txHash } });
      }
      throw new HttpError(409, 'Purchase is already confirmed with a different transaction');
    }
    if (purchase.status !== 'pending') throw new HttpError(409, 'Purchase is not pending');
    if (!env.demoMode && purchase.payment_tx_hash && purchase.payment_tx_hash.toLowerCase() !== txHash.toLowerCase()) throw new HttpError(409, 'A different transaction is already registered for this purchase');

    let receiver: string | null = null;
    let token: string | null = null;
    let decimals = 18;
    let receipt: any = null;
    let confirmations = 0;
    let matched: any = null;
    if (!env.demoMode) {
      receiver = receiverAddress();
      const tokenInfo = await tokenMetadata();
      token = tokenInfo.token;
      decimals = tokenInfo.decimals;
      const duplicateTx = (await query(`select id from package_purchases where payment_tx_hash=$1 limit 1`, [txHash])).rows[0];
      if (duplicateTx && duplicateTx.id !== purchaseId) throw new HttpError(409, 'This transaction hash has already been used for another package purchase');
      const expectedAmount = parseUnits(String(purchase.amount), decimals);
      const tx = await publicClient.getTransaction({ hash: txHash }).catch(() => null);
      if (!tx) throw new HttpError(400, 'Transaction was not found on BNB Smart Chain');
      if (tx.chainId != null && Number(tx.chainId) !== env.chainId) throw new HttpError(400, 'Transaction is on the wrong network');
      if (!tx.from || tx.from.toLowerCase() !== req.auth!.walletAddress.toLowerCase()) throw new HttpError(403, 'Transaction sender does not match the authenticated wallet');
      if (!tx.to || tx.to.toLowerCase() !== token.toLowerCase()) throw new HttpError(400, 'Transaction is not a USDT token transfer');
      receipt = await publicClient.getTransactionReceipt({ hash: txHash });
      if (receipt.status !== 'success') throw new HttpError(400, 'The submitted transaction failed on-chain');
      const currentBlock = await publicClient.getBlockNumber();
      confirmations = Number(currentBlock - receipt.blockNumber + 1n);
      if (confirmations < env.paymentConfirmations) throw new HttpError(409, `Transaction needs ${env.paymentConfirmations} confirmations; currently ${confirmations}`);
      const transfers = parseEventLogs({ abi: erc20Abi, eventName: 'Transfer', logs: receipt.logs, strict: false });
      matched = transfers.find(log =>
        log.address.toLowerCase() === token!.toLowerCase() &&
        String(log.args.from).toLowerCase() === req.auth!.walletAddress.toLowerCase() &&
        String(log.args.to).toLowerCase() === receiver!.toLowerCase() &&
        log.args.value === expectedAmount
      );
      if (!matched) throw new HttpError(400, 'No exact USDT transfer to the configured payment receiver was found in this transaction');
      if (matched.logIndex == null) throw new HttpError(400, 'The matched USDT transfer does not include a log index');
      if (matched.args.value == null) throw new HttpError(400, 'The matched USDT transfer does not include a raw amount');
    }

    await client.query('begin');

    const fresh = (await client.query<{
      id:string;
      status:string;
      payment_tx_hash:string|null;
      package_tier:string|null;
      direct_percent:string|null;
      matrix_percent:string|null;
      admin_percent:string|null;
      matrix_distribution_rules:unknown;
    }>(`
      select pp.id,pp.status,pp.payment_tx_hash,
             pp.package_tier,
             pp.direct_percent,pp.matrix_percent,pp.admin_percent,pp.matrix_distribution_rules
      from package_purchases pp
      where pp.id=$1 and pp.user_id=$2
      for update
    `, [purchaseId, req.auth!.userId])).rows[0];
    if (!fresh) throw new HttpError(404, 'Purchase not found');
    if (fresh.status === 'confirmed') {
      await client.query('commit');
      if (env.demoMode) return res.json({ status:'confirmed', simulated:true, purchase:{id:purchaseId,packageCode:purchase.package_code,programCode:purchase.program_code,simulationRef:purchaseId} });
      if (fresh.payment_tx_hash?.toLowerCase() === txHash.toLowerCase()) {
        return res.json({ status:'confirmed', purchase:fresh });
      }
      throw new HttpError(409, 'Purchase is already confirmed with a different transaction');
    }
    if (fresh.status !== 'pending') throw new HttpError(409, 'Purchase is no longer pending');
    if (env.demoMode) {
      // Serialize all principal movements for this member and debit only once per purchase.
      await client.query(`select id from app_users where id=$1 for update`,[req.auth!.userId]);
      const existingDebit=(await client.query(`select id from demo_deposit_ledger_entries where package_purchase_id=$1 and entry_type='activation_debit' limit 1`,[purchaseId])).rows[0];
      if (!existingDebit) {
        const balance=(await client.query<{available:string;enough:boolean}>(`
          select coalesce(sum(case when entry_type='deposit_credit' then amount when entry_type='activation_debit' then -amount else 0 end),0)::text as available,
                 coalesce(sum(case when entry_type='deposit_credit' then amount when entry_type='activation_debit' then -amount else 0 end),0) >= $2::numeric as enough
          from demo_deposit_ledger_entries where user_id=$1
        `,[req.auth!.userId,purchase.amount])).rows[0];
        if (!balance?.enough) throw new HttpError(409,'Insufficient deposited principal. Make a simulated deposit before activating this package.');
        await client.query(`insert into demo_deposit_ledger_entries(user_id,package_purchase_id,entry_type,amount)
          values($1,$2,'activation_debit',$3)`,[req.auth!.userId,purchaseId,purchase.amount]);
      }
    }

    const packageInfo = {
      tier: fresh.package_tier,
      direct_percent: fresh.direct_percent,
      matrix_percent: fresh.matrix_percent,
      admin_percent: fresh.admin_percent,
      matrix_distribution_rules: fresh.matrix_distribution_rules
    };
    if (
      packageInfo.tier == null ||
      packageInfo.direct_percent == null ||
      packageInfo.matrix_percent == null ||
      packageInfo.admin_percent == null ||
      !Array.isArray(packageInfo.matrix_distribution_rules)
    ) {
      throw new HttpError(409, 'This purchase does not have a settlement economics snapshot');
    }

    let node: {id:string;position:number;level:number} | undefined;
    let membershipRow: {id:string} | undefined;
    let parentNodeId: string | null = null;

    const existingMembership = (await client.query<{id:string;node_id:string|null;package_tier:string;referrer_user_id:string|null;status:string}>(`
      select id,node_id,package_tier,referrer_user_id,status
      from matrix_memberships
      where user_id=$1 and program_id=$2
      for update
    `, [req.auth!.userId,purchase.program_id])).rows[0];

    if (existingMembership) {
      if (packageInfo.tier === 'starter') {
        throw new HttpError(409, 'A position already exists for this program');
      }
      if (existingMembership.status !== 'active') {
        throw new HttpError(409, 'An active membership is required before this upgrade');
      }
      if (comparePackageTiers(existingMembership.package_tier,packageInfo.tier) <= 0) {
        throw new HttpError(409, 'Package tier cannot be repeated or downgraded');
      }
    } else if (packageInfo.tier !== 'starter') {
      throw new HttpError(409, 'An existing lower-tier membership is required before this upgrade');
    }

    if (packageInfo.tier === 'starter') {
      if (existingMembership) throw new HttpError(409, 'A position already exists for this program');
      // Virtual YOU root: positions 1 and 2 are both level-one siblings; position n>=3 has parent floor((n-1)/2).
      if (purchase.referrer_user_id) {
        const sponsor = (await client.query<{node_id:string|null}>(`
          select node_id from matrix_memberships where user_id=$1 and program_id=$2 and status='active' limit 1
        `, [purchase.referrer_user_id,purchase.program_id])).rows[0];
        if (sponsor?.node_id) {
          const candidate = (await client.query<{id:string;position:number;level:number}>(`
            with recursive subtree as (
              select n.id,n.position,n.level
              from matrix_nodes n
              where n.id=$2 and n.program_id=$1 and n.status='active'
              union all
              select c.id,c.position,c.level
              from matrix_nodes c
              join subtree p on c.program_id=$1 and c.position in (p.position*2+1,p.position*2+2)
              where c.status in ('active','available')
            )
            select n.id,n.position,n.level
            from matrix_nodes n
            join subtree s on s.id=n.id
            where n.status='available'
              and n.id<>$2
              and exists (
                select 1
                from matrix_nodes parent
                where parent.program_id=n.program_id
                  and parent.position=floor((n.position-1)/2)::int
                  and parent.status='active'
              )
            order by n.level,n.position
            for update skip locked
            limit 1
          `, [purchase.program_id,sponsor.node_id])).rows[0];
          if (candidate) {
            node=candidate;
            parentNodeId=(await client.query<{id:string}>(`
              select id from matrix_nodes
              where program_id=$1 and position=floor(($2::numeric-1)/2)::int and status='active'
              limit 1
            `,[purchase.program_id,candidate.position])).rows[0]?.id ?? null;
            if (!parentNodeId) { node=undefined; }
          }
        }
      }
      if (!node) {
        node=(await client.query<{id:string;position:number;level:number}>(`
          select n.id,n.position,n.level
          from matrix_nodes n
          where n.program_id=$1
            and n.status='available'
            and (
              n.position in (1,2)
              or exists (
                select 1 from matrix_nodes parent
                where parent.program_id=n.program_id
                  and parent.position=floor((n.position-1)/2)::int
                  and parent.status='active'
              )
            )
          order by n.position asc
          for update skip locked limit 1
        `, [purchase.program_id])).rows[0];
      }
      if (!node) throw new HttpError(409, 'No available matrix position remains in this program');
      if (!parentNodeId && node.position > 2) {
        parentNodeId=(await client.query<{id:string}>(`select id from matrix_nodes where program_id=$1 and position=floor(($2::numeric-1)/2)::int and status='active' limit 1`,[purchase.program_id,node.position])).rows[0]?.id ?? null;
        if (node.position > 2 && !parentNodeId) throw new HttpError(409, 'Matrix parent position is not active');
      }
      await client.query(`update matrix_nodes set status='active',user_id=$1,referrer_user_id=$2,activated_at=now() where id=$3`, [req.auth!.userId,purchase.referrer_user_id,node.id]);
      membershipRow=(await client.query<{id:string}>(`
        insert into matrix_memberships(user_id,program_id,node_id,referrer_user_id,level,position,status,package_id,package_tier,parent_node_id)
        values($1,$2,$3,$4,$5,$6,'active',$7,$8,$9) returning id
      `, [req.auth!.userId,purchase.program_id,node.id,purchase.referrer_user_id,node.level,node.position,purchase.package_id,packageInfo.tier,parentNodeId])).rows[0];
    } else {
      if (!existingMembership || existingMembership.status === 'completed') throw new HttpError(409, `A ${packageInfo.tier === 'growth' ? 'Starter' : 'Growth'} membership is required before this upgrade`);
      const updated=(await client.query<{id:string;node_id:string|null;position:number;level:number}>(`
        update matrix_memberships set package_id=$2,package_tier=$3,updated_at=now()
        where id=$1
        returning id,node_id,position,level
      `, [existingMembership.id,purchase.package_id,packageInfo.tier])).rows[0];
      if (!updated) throw new HttpError(409, 'Unable to upgrade matrix membership');
      membershipRow={id:updated.id};
      if (updated.node_id) node={id:updated.node_id,position:updated.position,level:updated.level};
    }

    await client.query(`
      update package_purchases set status='confirmed',payment_tx_hash=$2,settlement_error=null,confirmed_at=now(),
      settlement_block_number=$3,settlement_confirmations=$4 where id=$1
    `, [purchaseId,env.demoMode ? null : txHash,env.demoMode ? null : receipt.blockNumber,confirmations]);

    await client.query(`
      insert into ledger_transactions(user_id,type,program_code,amount,asset,status,reference,tx_hash,description,metadata)
      values($1,$2,$3,$4,$5,'completed',$6,$7,$8,$9::jsonb) on conflict (reference) do nothing
    `, [
      req.auth!.userId,env.demoMode ? 'adjustment' : 'deposit',purchase.program_code,purchase.amount,purchase.asset,
      `package:${purchaseId}:payment`,env.demoMode ? null : txHash,env.demoMode ? 'Simulated package activation funded from deposited principal' : 'Package payment verified on-chain',
      JSON.stringify({purchaseId,packageCode:purchase.package_code,receiver,token,confirmations,simulated:env.demoMode,ledgerMovement:env.demoMode?'principal_activation':'verified_package_payment'})
    ]);

    const economics = packageInfo;
    const directAmount = (await client.query<{amount:string}>(`select ($1::numeric * $2::numeric / 100)::text as amount`, [purchase.amount, economics.direct_percent])).rows[0]?.amount;
    const matrixAmount = (await client.query<{amount:string}>(`select ($1::numeric * $2::numeric / 100)::text as amount`, [purchase.amount, economics.matrix_percent])).rows[0]?.amount;
    const adminAmount = (await client.query<{amount:string}>(`select ($1::numeric * $2::numeric / 100)::text as amount`, [purchase.amount, economics.admin_percent])).rows[0]?.amount;
      if (directAmount == null || matrixAmount == null || adminAmount == null) throw new HttpError(500, 'Unable to calculate package allocation');

      await client.query(`update package_purchases set direct_amount=$2,matrix_amount=$3,admin_amount=$4 where id=$1`, [purchaseId,directAmount,matrixAmount,adminAmount]);

      if (purchase.referrer_user_id) {
        await client.query(`
          insert into ledger_transactions(user_id,type,program_code,amount,asset,status,reference,description,metadata)
          values($1,'earned',$2,$3,$4,'completed',$5,$6,$7::jsonb) on conflict (reference) do nothing
        `, [
          purchase.referrer_user_id,purchase.program_code,directAmount,purchase.asset,
          `package:${purchaseId}:direct:${purchase.referrer_user_id}`,
          env.demoMode ? 'Simulated direct referral earning — demo data only' : 'Direct referral earning from confirmed package purchase',
          JSON.stringify({purchaseId,sourceUserId:req.auth!.userId,percent:economics.direct_percent,tier:packageInfo.tier,simulated:env.demoMode})
        ]);
      } else {
        await client.query(`update package_purchases set unallocated_direct_amount=$2 where id=$1`,[purchaseId,directAmount]);
        await client.query(`
          insert into platform_revenue_ledger(package_purchase_id,kind,amount,asset,metadata)
          values($1,'unallocated_direct',$2,$3,$4::jsonb) on conflict (package_purchase_id,kind) do nothing
        `,[purchaseId,directAmount,purchase.asset,JSON.stringify({reason:'No sponsor on confirmed purchase',purchaseAmount:purchase.amount,simulated:env.demoMode})]);
      }

      let rules: ReturnType<typeof normalizeMatrixDistributionRules>;
      try {
        rules = normalizeMatrixDistributionRules(economics.matrix_distribution_rules);
      } catch {
        throw new HttpError(409, 'This purchase has an invalid matrix distribution snapshot and requires review');
      }

      let currentNodeId = parentNodeId;
      let allocatedMatrix = '0';
      for (const rule of rules) {
        if (!currentNodeId) break;
        const ancestor = (await client.query<{user_id:string;parent_node_id:string|null}>(`
          select m.user_id,m.parent_node_id
          from matrix_memberships m
          where m.node_id=$1 and m.status='active'
          limit 1
        `, [currentNodeId])).rows[0];
        if (!ancestor) break;
        const matrixLevelAmount = (await client.query<{amount:string}>(`select ($1::numeric * $2::numeric / 100)::text as amount`, [matrixAmount, rule.percent_of_matrix_pool])).rows[0]?.amount;
        if (matrixLevelAmount == null) throw new HttpError(500, 'Unable to calculate matrix earning');
        await client.query(`
          insert into matrix_earnings(purchase_id,recipient_user_id,source_user_id,level,amount,asset,status)
          values($1,$2,$3,$4,$5,$6,'credited') on conflict (purchase_id,recipient_user_id,level) do nothing
        `, [purchaseId,ancestor.user_id,req.auth!.userId,rule.level,matrixLevelAmount,purchase.asset]);
        await client.query(`
          insert into ledger_transactions(user_id,type,program_code,amount,asset,status,reference,description,metadata)
          values($1,'earned',$2,$3,$4,'completed',$5,$6,$7::jsonb) on conflict (reference) do nothing
        `, [
          ancestor.user_id,purchase.program_code,matrixLevelAmount,purchase.asset,
          `package:${purchaseId}:matrix:${rule.level}:${ancestor.user_id}`,
          env.demoMode ? `Simulated matrix level ${rule.level} earning — demo data only` : `Matrix level ${rule.level} earning from confirmed package purchase`,
          JSON.stringify({purchaseId,sourceUserId:req.auth!.userId,level:rule.level,percentOfMatrixPool:rule.percent_of_matrix_pool,tier:packageInfo.tier,simulated:env.demoMode})
        ]);
        allocatedMatrix=(await client.query<{amount:string}>(`select ($1::numeric + $2::numeric)::text as amount`,[allocatedMatrix,matrixLevelAmount])).rows[0]!.amount;
        currentNodeId=ancestor.parent_node_id;
      }

      const unallocatedMatrix=(await client.query<{amount:string;positive:boolean}>(`
        select greatest($1::numeric-$2::numeric,0)::text as amount,
               greatest($1::numeric-$2::numeric,0) > 0 as positive
      `,[matrixAmount,allocatedMatrix])).rows[0]!;
      if (unallocatedMatrix.positive) {
        await client.query(`update package_purchases set unallocated_matrix_amount=$2 where id=$1`,[purchaseId,unallocatedMatrix.amount]);
        await client.query(`
          insert into platform_revenue_ledger(package_purchase_id,kind,amount,asset,metadata)
          values($1,'unallocated_matrix',$2,$3,$4::jsonb) on conflict (package_purchase_id,kind) do nothing
        `,[purchaseId,unallocatedMatrix.amount,purchase.asset,JSON.stringify({reason:'No eligible matrix ancestor at one or more levels',purchaseAmount:purchase.amount,matrixPool:matrixAmount,allocatedMatrix,simulated:env.demoMode})]);
      }

      await client.query(`
        insert into platform_revenue_ledger(package_purchase_id,kind,amount,asset,metadata)
        values($1,'admin_revenue',$2,$3,$4::jsonb) on conflict (package_purchase_id,kind) do nothing
      `,[purchaseId,adminAmount,purchase.asset,JSON.stringify({percent:economics.admin_percent,packageCode:purchase.package_code,tier:packageInfo.tier,simulated:env.demoMode})]);

    if (!node) throw new HttpError(500, 'Matrix position was not resolved during settlement');

    await client.query(`
      insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
      values($1,'package_purchase_confirmed','package_purchase',$2,$3::jsonb)
    `, [req.auth!.userId,purchaseId,JSON.stringify({
      txHash:env.demoMode ? null : txHash,packageCode:purchase.package_code,programCode:purchase.program_code,
      position:node.position,level:node.level,membershipId:membershipRow?.id,simulated:env.demoMode
    })]);

    const notificationId = await createUserNotification(
      client,
      req.auth!.userId,
      'Package activated',
      env.demoMode ? `Your ${purchase.package_code} package is now active at matrix position #${node.position}. We used ${purchase.amount} ${purchase.asset} from your demo deposited balance. This is a simulation; no real USDT was sent on the blockchain.` : `Your ${purchase.package_code} payment has been verified, and your matrix position is now active at position #${node.position}.`
    );
    await client.query('commit');

    // Shadow-only observation: the established settlement has committed already.
    // A failed evidence write must never change the payment result or accounting.
    if (!env.demoMode && receipt && matched && receiver && token) await recordShadowSettlementEvidence(client, {
      purchaseId,
      chainId: env.chainId,
      transactionHash: txHash,
      blockNumber: receipt.blockNumber,
      blockHash: receipt.blockHash,
      transactionIndex: receipt.transactionIndex,
      logIndex: matched.logIndex,
      tokenContract: token,
      senderAddress: req.auth!.walletAddress,
      receiverAddress: receiver,
      rawAmount: matched.args.value,
      tokenDecimals: decimals,
      observedConfirmations: confirmations
    });

    if (notificationId) {
      void sendUserPushNotification(
        req.auth!.userId,
        'Package activated',
        env.demoMode ? `Your ${purchase.package_code} package is now active at matrix position #${node.position}. We used ${purchase.amount} ${purchase.asset} from your demo deposited balance. This is a simulation; no real USDT was sent on the blockchain.` : `Your ${purchase.package_code} payment has been verified, and your matrix position is now active at position #${node.position}.`,
        notificationId
      ).catch(error => console.warn('package activation push notification failed', error));
    }
    res.json({ status:'confirmed', simulated:env.demoMode, purchase:{id:purchaseId,packageCode:purchase.package_code,programCode:purchase.program_code,position:node.position,level:node.level,...(env.demoMode ? {simulationRef:purchaseId} : {txHash,confirmations}),simulated:env.demoMode} });
  } catch (e) {
    await client.query('rollback').catch(()=>{});
    const pgCode = typeof e === 'object' && e !== null && 'code' in e ? String((e as { code?: unknown }).code ?? '') : '';
    const isPaymentTxConflict = pgCode === '23505' && String(e).includes('uq_package_purchases_payment_tx_hash');
    const status = e instanceof HttpError ? e.status : (isPaymentTxConflict ? 409 : 500);
    const message = status >= 400 && status < 500
      ? (e instanceof HttpError ? e.message : 'This transaction has already been used for another package purchase')
      : 'Settlement could not be completed due to an internal processing error. Please retry; no package activation or earnings were committed.';
    console.error('Package purchase settlement failed', { purchaseId, userId: req.auth!.userId, status, error: e });
    await query(`update package_purchases set settlement_error=$2 where id=$1 and user_id=$3 and status='pending'`, [purchaseId, message, req.auth!.userId]).catch(()=>{});
    if (isPaymentTxConflict) {
      return next(new HttpError(409, message));
    }
    next(e);
  } finally {
    client.release();
  }
});

export default router;
