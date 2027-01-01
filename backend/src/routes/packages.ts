import { Router } from 'express';
import { pool, query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError, parseLimit } from '../utils/http.js';
import { env } from '../config.js';
import { createPublicClient, decodeFunctionData, erc20Abi, getAddress, http, parseEventLogs, parseUnits } from 'viem';
import { bsc } from 'viem/chains';
import { comparePackageTiers, isUniqueConstraintViolation, referralCodeForPackage } from '../utils/financial.js';
import { createUserNotification, sendUserPushNotification } from '../services/notifications.js';
import { recordShadowSettlementEvidence } from '../services/settlement-evidence.js';
import { settlePackagePurchase } from '../services/package-settlement.js';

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
    res.json({ packages: r.rows, paymentConfigured: Boolean(env.paymentReceiverAddress) });
  } catch (e) { next(e); }
});

router.post('/purchases', async (req, res, next) => {
  try {
    const packageCode = String(req.body?.packageCode ?? '').trim();
    const requestedReferralCode = String(req.body?.referralCode ?? '').trim().toUpperCase() || null;
    const fundingSource = req.body?.fundingSource === 'deposit_balance' ? 'deposit_balance' : 'wallet_direct';
    if (!packageCode) throw new HttpError(400, 'Package code is required');

    const receiver = fundingSource === 'wallet_direct' ? receiverAddress() : null;
    const tokenInfo = fundingSource === 'wallet_direct' ? await tokenMetadata() : null;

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
    // Referral attribution is established at Starter. Ignore stale UI referral values on upgrades.
    const referralCode = referralCodeForPackage(packageRow.tier, requestedReferralCode);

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
      // Upgrades inherit the sponsor already attached to the member's matrix position.
      // Never accept a new or stale browser-supplied code for Growth/Elite.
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

    if (pending) {
      await query(`update package_purchases set funding_source=$3
        where id=$1 and user_id=$2 and status='pending' and payment_tx_hash is null`,
        [pending.id,req.auth!.userId,fundingSource]);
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
                n.position=1
                or exists (
                  select 1
                  from matrix_nodes parent
                  where parent.program_id=n.program_id
                    and parent.position=floor(n.position/2)::int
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
        package_tier,direct_percent,matrix_percent,admin_percent,matrix_distribution_rules,funding_source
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
             ),'[]'::jsonb),$8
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
      req.auth!.userId, packageRow.id, resolvedReferralCode, referrerId, packageRow.price, packageRow.asset, packageRow.tier, fundingSource
    ])).rows[0];
    if (!purchase && !pending) {
      throw new HttpError(409, 'Package pricing or settlement economics changed; refresh and retry');
    }
    if (!purchase) throw new HttpError(500, 'Unable to create package purchase');
    if (!pending) {
      const notifyClient = await pool.connect();
      let notificationId: string | undefined;
      try {
        await notifyClient.query('begin');
        notificationId = await createUserNotification(
          notifyClient,
          req.auth!.userId,
          'Package purchase created',
          fundingSource === 'deposit_balance'
            ? `${packageRow.name} is ready to activate using your available deposited USDT balance.`
            : `Your ${packageRow.name} package purchase is awaiting payment confirmation. Send the required USDT amount to the payment address shown, then submit the transaction hash. Your package will activate after the payment is verified.`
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
          fundingSource === 'deposit_balance'
            ? `${packageRow.name} is ready to activate using your available deposited USDT balance.`
            : `Your ${packageRow.name} package purchase is awaiting payment confirmation. Send the required USDT amount to the payment address shown, then submit the transaction hash. Your package will activate after the payment is verified.`,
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
        fundingSource,
        ...(fundingSource === 'wallet_direct' && receiver && tokenInfo ? {receiver,token:tokenInfo.token,decimals:tokenInfo.decimals} : {}),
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

router.get('/purchases', async (req,res,next)=>{try{const limit=parseLimit(req.query.limit,20,100);const r=await query(`select pp.id,pp.amount,pp.asset,pp.status,pp.payment_tx_hash,pp.created_at,pp.confirmed_at,pp.settlement_block_number,pp.settlement_confirmations,pp.referral_code,pp.settlement_error,ppk.code as package_code,ppk.name as package_name,p.code as program_code,p.name as program_name,case when pp.status='pending' and pp.payment_tx_hash is null then pp.created_at + interval '3 hours' else null end as activation_expires_at from package_purchases pp join program_packages ppk on ppk.id=pp.package_id join programs p on p.id=ppk.program_id where pp.user_id=$1 order by pp.created_at desc limit $2`,[req.auth!.userId,limit]);res.json({purchases:r.rows});}catch(e){next(e)}});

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
  const client=await pool.connect();
  let saved: {rows:Array<{id:string;payment_tx_hash:string}>;rowCount:number|null};
  try{
    await client.query('begin');
    const current=(await client.query<{status:string;payment_tx_hash:string|null}>(`select status,payment_tx_hash
      from package_purchases where id=$1 and user_id=$2 for update`,[id,req.auth!.userId])).rows[0];
    if(!current)throw new HttpError(404,'Purchase not found');
    if(current.status!=='pending')throw new HttpError(409,'Purchase is no longer pending');
    if(current.payment_tx_hash){
      if(current.payment_tx_hash.toLowerCase()===txHash.toLowerCase()){
        await client.query('commit');
        return res.json({status:'pending',paymentTxHash:current.payment_tx_hash});
      }
      throw new HttpError(409,'Another transaction is already registered for this activation');
    }
    const claim=await client.query(`insert into chain_transaction_claims(chain_id,tx_hash,claim_type,claim_id,user_id)
      values($1,$2,'package_purchase',$3,$4) on conflict do nothing returning id`,[env.chainId,txHash,id,req.auth!.userId]);
    if(!claim.rowCount)throw new HttpError(409,'This blockchain transaction has already been claimed by another deposit or package payment');
    saved=await client.query(`update package_purchases set payment_tx_hash=$3
      where id=$1 and user_id=$2 and status='pending' and payment_tx_hash is null
      returning id,payment_tx_hash`,[id,req.auth!.userId,txHash]);
    if(!saved.rowCount)throw new HttpError(409,'Another transaction is already registered for this activation');
    await client.query(`insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
      values($1,'package_payment_submitted','package_purchase',$2,$3::jsonb)`,
      [req.auth!.userId,id,JSON.stringify({txHash,chainId:env.chainId})]);
    await client.query('commit');
  }catch(error){await client.query('rollback').catch(()=>{});throw error;}
  finally{client.release();}
  res.status(200).json({status:'pending',paymentTxHash:saved.rows[0]?.payment_tx_hash??txHash});
}catch(e){
  if(isUniqueConstraintViolation(e,'uq_package_purchases_payment_tx_hash')||isUniqueConstraintViolation(e,'package_purchases_payment_tx_hash_key')) return next(new HttpError(409,'This transaction hash has already been used for another package purchase'));
  next(e);
}});

router.post('/purchases/:purchaseId/confirm', async (req, res, next) => {
  const client = await pool.connect();
  const purchaseId = String(req.params.purchaseId);
  try {
    const txHash = String(req.body?.txHash ?? '').trim() as `0x${string}`;
    if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) throw new HttpError(400, 'Valid transaction hash required');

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
      if (purchase.payment_tx_hash?.toLowerCase() === txHash.toLowerCase()) {
        return res.json({ status:'confirmed', purchase:{ id:purchase.id, packageCode:purchase.package_code, programCode:purchase.program_code, txHash } });
      }
      throw new HttpError(409, 'Purchase is already confirmed with a different transaction');
    }
    if (purchase.status !== 'pending') throw new HttpError(409, 'Purchase is not pending');
    if (purchase.payment_tx_hash && purchase.payment_tx_hash.toLowerCase() !== txHash.toLowerCase()) throw new HttpError(409, 'A different transaction is already registered for this purchase');

    const receiver = receiverAddress();
    const { token, decimals } = await tokenMetadata();
    const duplicateTx = (await query(`select id from package_purchases where payment_tx_hash=$1 limit 1`, [txHash])).rows[0];
    if (duplicateTx && duplicateTx.id !== purchaseId) throw new HttpError(409, 'This transaction hash has already been used for another package purchase');
    const expectedAmount = parseUnits(String(purchase.amount), decimals);

    const tx = await publicClient.getTransaction({ hash: txHash }).catch(() => null);
    if (!tx) throw new HttpError(400, 'Transaction was not found on BNB Smart Chain');
    if (tx.value !== 0n) throw new HttpError(400, 'USDT package payment transactions must not include native BNB value');
    if (tx.chainId != null && Number(tx.chainId) !== env.chainId) throw new HttpError(400, 'Transaction is on the wrong network');
    if (!tx.from || tx.from.toLowerCase() !== req.auth!.walletAddress.toLowerCase()) throw new HttpError(403, 'Transaction sender does not match the authenticated wallet');
    if (!tx.to || tx.to.toLowerCase() !== token.toLowerCase()) throw new HttpError(400, 'Transaction is not a USDT token transfer');

    const receipt = await publicClient.getTransactionReceipt({ hash: txHash });
    if (receipt.status !== 'success') throw new HttpError(400, 'The submitted transaction failed on-chain');

    const currentBlock = await publicClient.getBlockNumber();
    const confirmations = Number(currentBlock - receipt.blockNumber + 1n);
    if (confirmations < env.paymentConfirmations) throw new HttpError(409, `Transaction needs ${env.paymentConfirmations} confirmations; currently ${confirmations}`);

    const transfers = parseEventLogs({ abi: erc20Abi, eventName: 'Transfer', logs: receipt.logs, strict: false });
    const matchingTransfers = transfers.filter(log =>
      log.address.toLowerCase() === token.toLowerCase() &&
      String(log.args.from).toLowerCase() === req.auth!.walletAddress.toLowerCase() &&
      String(log.args.to).toLowerCase() === receiver.toLowerCase() &&
      log.args.value === expectedAmount
    );
    if (matchingTransfers.length !== 1) {
      throw new HttpError(400, 'Exactly one matching USDT transfer to the configured payment receiver is required');
    }
    const matched = matchingTransfers[0]!;
    if (matched.logIndex == null) throw new HttpError(400, 'The matched USDT transfer does not include a log index');
    if (matched.args.value == null) throw new HttpError(400, 'The matched USDT transfer does not include a raw amount');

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
      if (fresh.payment_tx_hash?.toLowerCase() === txHash.toLowerCase()) {
        return res.json({ status:'confirmed', purchase:fresh });
      }
      throw new HttpError(409, 'Purchase is already confirmed with a different transaction');
    }
    if (fresh.status !== 'pending') throw new HttpError(409, 'Purchase is no longer pending');
    if (fresh.payment_tx_hash && fresh.payment_tx_hash.toLowerCase() !== txHash.toLowerCase()) {
      throw new HttpError(409, 'A different transaction was registered for this purchase while confirmation was in progress');
    }

    // Confirmation is also a public entry point; callers may skip /submit. Claim the
    // transaction inside this settlement transaction so a hash cannot fund both a
    // direct package purchase and a deposit intent.
    await client.query(`insert into chain_transaction_claims(chain_id,tx_hash,claim_type,claim_id,user_id)
      values($1,$2,'package_purchase',$3,$4) on conflict do nothing`,[env.chainId,txHash,purchaseId,req.auth!.userId]);
    const ownedClaim=(await client.query<{id:string}>(`select id from chain_transaction_claims
      where chain_id=$1 and lower(tx_hash)=lower($2) and claim_type='package_purchase'
        and claim_id=$3 and user_id=$4`,[env.chainId,txHash,purchaseId,req.auth!.userId])).rows[0];
    if(!ownedClaim)throw new HttpError(409,'This blockchain transaction has already been claimed by another deposit or package payment');

    const settled=await settlePackagePurchase(client,purchase,fresh,req.auth!.userId,{
      kind:'wallet_direct',txHash,blockNumber:receipt.blockNumber,confirmations,receiver,token,decimals,
      logIndex:matched.logIndex,rawAmount:matched.args.value
    });

    // Shadow-only observation: the established settlement has committed already.
    // A failed evidence write must never change the payment result or accounting.
    await recordShadowSettlementEvidence(client, {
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

    if (settled.notificationId) {
      void sendUserPushNotification(
        req.auth!.userId,
        'Package activated',
        `Your ${purchase.package_code} payment has been verified on BNB Smart Chain. Your matrix position is now active at position #${settled.node.position}.`,
        settled.notificationId
      ).catch(error => console.warn('package activation push notification failed', error));
    }
    res.json({ status:'confirmed', purchase:{id:purchaseId,packageCode:purchase.package_code,programCode:purchase.program_code,position:settled.node.position,level:settled.node.level,txHash,confirmations} });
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

router.post('/purchases/:purchaseId/activate-from-deposit',async(req,res,next)=>{
  const client=await pool.connect();
  const purchaseId=String(req.params.purchaseId);
  try{
    if(!/^[0-9a-f-]{36}$/i.test(purchaseId))throw new HttpError(400,'Invalid purchase ID');
    await client.query('begin');
    const purchase=(await client.query<{
      id:string;user_id:string;package_id:string;amount:string;asset:string;status:string;payment_tx_hash:string|null;
      referrer_user_id:string|null;package_code:string;program_code:string;program_id:string;funding_source:string;
    }>(`select pp.id,pp.user_id,pp.package_id,pp.amount,pp.asset,pp.status,pp.payment_tx_hash,pp.referrer_user_id,
        ppk.code as package_code,p.code as program_code,p.id as program_id,pp.funding_source
      from package_purchases pp join program_packages ppk on ppk.id=pp.package_id
      join programs p on p.id=ppk.program_id
      where pp.id=$1 and pp.user_id=$2 for update of pp`,[purchaseId,req.auth!.userId])).rows[0];
    if(!purchase)throw new HttpError(404,'Purchase not found');
    if(purchase.status==='confirmed'){
      await client.query('commit');
      if(purchase.funding_source==='deposit_balance')return res.json({status:'confirmed',fundingSource:'deposit_balance',purchaseId});
      throw new HttpError(409,'This package activation was already paid through the connected wallet');
    }
    if(purchase.status!=='pending')throw new HttpError(409,'Purchase is no longer pending');
    if(purchase.funding_source!=='deposit_balance')throw new HttpError(409,'Choose deposited-balance funding when creating this package purchase');
    if(purchase.payment_tx_hash)throw new HttpError(409,'A wallet transaction has already been submitted for this purchase');
    const fresh=(await client.query<{
      id:string;status:string;payment_tx_hash:string|null;package_tier:string|null;direct_percent:string|null;
      matrix_percent:string|null;admin_percent:string|null;matrix_distribution_rules:unknown;
    }>(`select id,status,payment_tx_hash,package_tier,direct_percent,matrix_percent,admin_percent,matrix_distribution_rules
      from package_purchases where id=$1 and user_id=$2 for update`,[purchaseId,req.auth!.userId])).rows[0];
    if(!fresh)throw new HttpError(404,'Purchase not found');
    const settled=await settlePackagePurchase(client,purchase,fresh,req.auth!.userId,{kind:'deposit_balance'});
    if(settled.notificationId){
      void sendUserPushNotification(req.auth!.userId,'Package activated',
        `${purchase.package_code} was activated using your deposited USDT balance at matrix position #${settled.node.position}.`,
        settled.notificationId).catch(error=>console.warn('package activation push notification failed',error));
    }
    res.json({status:'confirmed',fundingSource:'deposit_balance',purchase:{id:purchaseId,packageCode:purchase.package_code,
      programCode:purchase.program_code,position:settled.node.position,level:settled.node.level}});
  }catch(e){
    await client.query('rollback').catch(()=>{});
    next(e);
  }finally{client.release();}
});

export default router;
