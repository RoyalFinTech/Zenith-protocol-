import {Router} from 'express';
import type {PoolClient} from 'pg';
import {HttpError,parseLimit,getBearer} from '../utils/http.js';
import {adminLogin,changeAdminCredentials,revokeAdminSession,requireAdminSession} from '../services/admin-auth.js';
import {requireAdminPortal,hasAdminPermission} from '../middleware/admin-auth.js';
import {pool,query} from '../db.js';
import { transitionAdminWithdrawal, completeAdminWithdrawal, submitAdminWithdrawalPayout } from '../services/admin-withdrawals.js';
import { createPublicClient, encodeFunctionData, erc20Abi, formatUnits, getAddress, http, parseUnits } from 'viem';
import { bsc } from 'viem/chains';
import { env } from '../config.js';
import { isSameTreasuryWallet } from '../utils/financial.js';
import { upsertAdminAlert, resolveAdminAlert, recordAdminLoginFailure } from '../services/admin-alerts.js';
import { sendUserPushNotification } from '../services/notifications.js';
import { enqueueTelegramAnnouncement, enqueueTelegramForUser, publishTelegramChannelAnnouncement, getTelegramChannelStatus } from '../services/telegram.js';
const router=Router();
router.post('/login',async(req,res,next)=>{try{
  const email=String(req.body?.email??'').trim().toLowerCase(),password=String(req.body?.password??'');
  if(!email||!password) throw new HttpError(400,'Email and password are required');
  const result=await adminLogin(email,password,req.ip??null,req.get('user-agent')??null);
  res.json(result);
}catch(e){
  if(e instanceof HttpError && e.status===401) void recordAdminLoginFailure(req.ip??null).catch(()=>{});
  next(e)
}});
router.use(requireAdminPortal);
router.get('/me',async(req,res,next)=>{try{res.json({admin:req.admin})}catch(e){next(e)}});
router.post('/logout',async(req,res,next)=>{try{const token=getBearer(req);if(!token)throw new HttpError(401,'Admin authentication required');const claims=await (await import('../services/admin-jwt.js')).verifyAdminSession(token);await revokeAdminSession(claims.sessionId,req.admin!.id);res.status(204).end()}catch(e){next(e)}});
router.patch('/credentials',async(req,res,next)=>{try{
  const currentPassword=String(req.body?.currentPassword??''),newEmail=String(req.body?.newEmail??'').trim().toLowerCase(),newPassword=String(req.body?.newPassword??'');
  await changeAdminCredentials(req.admin!.id,currentPassword,newEmail,newPassword);
  res.status(204).end();
}catch(e){next(e)}});


router.get('/staff',async(_req,res,next)=>{try{
  const r=await query(`select id,email,role,is_active,last_login_at,created_at,updated_at
    from admin_users order by created_at asc`);
  res.json({staff:r.rows});
}catch(e){next(e)}});


router.get('/staff/audit',async(req,res,next)=>{try{
  const limit=parseLimit(req.query.limit,200,500);
  const r=await query(`select l.id,l.action,l.metadata,l.created_at,
      actor.email as actor_email,target.email as target_email,member.username as target_member_username
    from admin_audit_logs l
    left join admin_users actor on actor.id=l.actor_admin_user_id
    left join admin_users target on target.id=l.target_admin_user_id
    left join app_users member on member.id::text=l.metadata->>'member_id'
    order by l.created_at desc limit $1`,[limit]);
  res.json({logs:r.rows});
}catch(e){next(e)}});

router.patch('/staff/:adminId',async(req,res,next)=>{const client=await pool.connect();try{
  const targetId=String(req.params.adminId);
  const role=req.body?.role==null?null:String(req.body.role);
  const isActive=req.body?.isActive==null?null:req.body.isActive;
  const allowedRoles=['admin','finance','support','compliance','operations'];
  if(role!==null&&!allowedRoles.includes(role)) throw new HttpError(400,'Choose a valid non-root staff role');
  if(isActive!==null&&typeof isActive!=='boolean') throw new HttpError(400,'isActive must be a boolean');
  if(role===null&&isActive===null) throw new HttpError(400,'A role or active-status change is required');
  await client.query('begin');
  // Serialize staff lifecycle changes so concurrent requests cannot demote/suspend the final active Super Admin.
  await client.query('select pg_advisory_xact_lock(73421, 1)');
  const target=(await client.query<{id:string;email:string;role:string;is_active:boolean}>(
    `select id,email,role,is_active from admin_users where id=$1 for update`,[targetId])).rows[0];
  if(!target) throw new HttpError(404,'Staff account not found');
  if(target.id===req.admin!.id&&isActive===false) throw new HttpError(409,'You cannot suspend your own active session');
  const nextRole=role??target.role;
  const nextActive=isActive??target.is_active;
  if(target.role==='super_admin'&&(nextRole!=='super_admin'||!nextActive)){
    const roots=(await client.query<{count:number}>(`select count(*)::int as count from admin_users where role='super_admin' and is_active=true`)).rows[0]?.count??0;
    if(roots<=1) throw new HttpError(409,'The last active Super Admin cannot be demoted or suspended');
  }
  await client.query(`update admin_users set role=$2,is_active=$3,updated_at=now() where id=$1`,[targetId,nextRole,nextActive]);
  const changed=nextRole!==target.role||nextActive!==target.is_active;
  if(changed) await client.query(`update admin_sessions set revoked_at=now() where admin_user_id=$1 and revoked_at is null`,[targetId]);
  await client.query(`insert into admin_audit_logs(actor_admin_user_id,target_admin_user_id,action,metadata)
    values($1,$2,'staff.account_updated',$3::jsonb)`,[req.admin!.id,targetId,JSON.stringify({
      previous:{role:target.role,is_active:target.is_active},
      next:{role:nextRole,is_active:nextActive},
      sessions_revoked:changed
    })]);
  await client.query('commit');
  res.json({staff:{id:target.id,email:target.email,role:nextRole,is_active:nextActive},sessionsRevoked:changed});
}catch(e){await client.query('rollback').catch(()=>{});next(e)}finally{client.release()}});

router.get('/overview',async(req,res,next)=>{try{
  const role=req.admin!.role;
  const canMembers=hasAdminPermission(role,'members.read'),canRevenue=hasAdminPermission(role,'revenue.read');
  const canWithdrawals=hasAdminPermission(role,'withdrawals.read'),canMatrix=hasAdminPermission(role,'matrix.read');
  const canAudit=hasAdminPermission(role,'audit.read');
  const [users,purchases,revenue,liabilities,withdrawals,programs,activity]=await Promise.all([
    canMembers?query(`select count(*)::int as total,count(*) filter(where role='Member')::int as members,count(*) filter(where created_at>=now()-interval '30 days')::int as new_30d from app_users`):Promise.resolve(null),
    query(`select count(*)::int as total,count(*) filter(where status='confirmed')::int as confirmed,coalesce(sum(amount) filter(where status='confirmed'),0)::text as gross from package_purchases`),
    canRevenue?query(`select coalesce((select sum(amount) from platform_revenue_ledger where kind='admin_revenue' and status='accrued'),0)::text as admin_revenue,coalesce((select sum(amount) from platform_revenue_ledger where kind='unallocated_matrix' and status='accrued'),0)::text as unallocated_matrix,coalesce((select sum(amount) from platform_revenue_ledger where kind='unallocated_direct' and status='accrued'),0)::text as unallocated_direct,coalesce((select sum(amount) from platform_withdrawal_ledger where kind='service_fee'),0)::text as withdrawal_service_fees,coalesce((select sum(amount) from platform_withdrawal_ledger where kind='network_gas'),0)::text as withdrawal_network_gas_bnb`):Promise.resolve(null),
    canRevenue?query(`select coalesce(sum(amount) filter(where type='earned' and status='completed'),0)::text as earned,coalesce(sum(amount) filter(where type='withdrawal' and status in ('pending','approved','processing','completed')),0)::text as withdrawals from ledger_transactions`):Promise.resolve(null),
    canWithdrawals?query(`select count(*) filter(where status in ('pending','approved','processing'))::int as pending,count(*) filter(where status='completed')::int as completed,coalesce(sum(amount) filter(where status in ('pending','approved','processing')),0)::text as pending_amount from withdrawal_requests`):Promise.resolve(null),
    canMatrix?query(`select p.code,p.name,p.levels,p.capacity,p.active as program_enabled,count(n.id) filter(where n.status='active')::int as active,count(n.id) filter(where n.status='available')::int as available from programs p left join matrix_nodes n on n.program_id=p.id group by p.id order by p.sort_order`):Promise.resolve(null),
    canAudit?query(`select id,action,entity_type,created_at,metadata from audit_logs order by created_at desc limit 25`):Promise.resolve(null)
  ]);
  res.json({
    ...(users?{users:users.rows[0]}:{}),purchases:purchases.rows[0],
    ...(revenue?{revenue:revenue.rows[0]}:{}),...(liabilities?{liabilities:liabilities.rows[0]}:{}),
    ...(withdrawals?{withdrawals:withdrawals.rows[0]}:{}),...(programs?{programs:programs.rows}:{}),
    ...(activity?{activity:activity.rows}:{})
  });
}catch(e){next(e)}});
 
router.get('/charts',async(req,res,next)=>{try{
  const requestedDays=Number(req.query.days??30),days=[7,30,90,365].includes(requestedDays)?requestedDays:NaN;
  const granularity=String(req.query.granularity??'day');
  if(!Number.isInteger(days)) throw new HttpError(400,'Chart range must be 7, 30, 90, or 365 days');
  if(!['day','week','month','year'].includes(granularity)) throw new HttpError(400,'Chart granularity must be day, week, month, or year');
  const role=req.admin!.role,canMembers=hasAdminPermission(role,'members.read'),canPurchases=hasAdminPermission(role,'purchases.read');
  const canRevenue=hasAdminPermission(role,'revenue.read'),canWithdrawals=hasAdminPermission(role,'withdrawals.read');
  const [daily,dailyRevenue,tiers,ledger,withdrawals,memberGrowth,dailyDeposits,dailySettlements]=await Promise.all([
    canPurchases?query(`select date_trunc('day',created_at)::date as day,coalesce(sum(amount) filter(where status='confirmed'),0)::text as gross from package_purchases where created_at>=now()-($1::int * interval '1 day') group by 1 order by 1`,[days]):Promise.resolve(null),
    canRevenue?query(`select date_trunc('day',created_at)::date as day,coalesce(sum(amount) filter(where kind='admin_revenue' and status='accrued'),0)::text as admin_revenue,coalesce(sum(amount) filter(where kind='unallocated_matrix' and status='accrued'),0)::text as unallocated_matrix,coalesce(sum(amount) filter(where kind='unallocated_direct' and status='accrued'),0)::text as unallocated_direct from platform_revenue_ledger where created_at>=now()-($1::int * interval '1 day') group by 1 order by 1`,[days]):Promise.resolve(null),
    canPurchases?query(`select p.code,p.tier,count(*)::int as purchases,coalesce(sum(pp.amount),0)::text as volume from package_purchases pp join program_packages p on p.id=pp.package_id where pp.status='confirmed' and pp.created_at>=now()-($1::int * interval '1 day') group by p.code,p.tier order by p.code,p.tier`,[days]):Promise.resolve(null),
    canRevenue?query(`select type,coalesce(sum(amount) filter(where status='completed'),0)::text as amount,count(*)::int as count from ledger_transactions group by type order by type`):Promise.resolve(null),
    canWithdrawals?query(`select status,count(*)::int as count,coalesce(sum(amount),0)::text as amount from withdrawal_requests where created_at>=now()-($1::int * interval '1 day') group by status order by status`,[days]):Promise.resolve(null),
    canMembers?query(`select date_trunc($2,created_at)::date as period,count(*)::int as new_members from app_users where role='Member' and created_at>=now()-($1::int*interval '1 day') group by 1 order by 1`,[days,granularity]):Promise.resolve(null),
    canRevenue?query(`select date_trunc('day',occurred_at)::date as day,coalesce(sum(amount) filter(where status='completed'),0)::text as amount,count(*) filter(where status='completed')::int as count from ledger_transactions where type='deposit' and occurred_at>=now()-($1::int*interval '1 day') group by 1 order by 1`,[days]):Promise.resolve(null),
    canRevenue?query(`select date_trunc('day',observed_at)::date as day,count(*)::int as observed,count(*) filter(where receipt_status='success')::int as successful_receipts,count(*) filter(where canonicality_status='canonical')::int as canonical from chain_settlement_evidence where observed_at>=now()-($1::int*interval '1 day') group by 1 order by 1`,[days]):Promise.resolve(null)
  ]);
  res.json({periodDays:days,granularity,...(daily?{daily:daily.rows}:{}),...(dailyRevenue?{dailyRevenue:dailyRevenue.rows}:{}),...(tiers?{tiers:tiers.rows}:{}),...(ledger?{ledger:ledger.rows}:{}),...(withdrawals?{withdrawals:withdrawals.rows}:{}),...(memberGrowth?{memberGrowth:memberGrowth.rows}:{}),...(dailyDeposits?{dailyDeposits:dailyDeposits.rows}:{}),...(dailySettlements?{dailySettlements:dailySettlements.rows}:{})});
}catch(e){next(e)}});
 
router.get('/users',async(req,res,next)=>{try{
 const limit=parseLimit(req.query.limit,100,500);
 const r=await query(`select u.id,u.username,u.display_name,u.email,u.role,u.wallet_address,u.account_status,u.suspended_at,u.suspension_reason,u.created_at,count(distinct m.id)::int as memberships from app_users u left join matrix_memberships m on m.user_id=u.id group by u.id order by u.created_at desc limit $1`,[limit]);
 res.json({users:r.rows});
}catch(e){next(e)}});

router.get('/users/:userId',async(req,res,next)=>{try{
 const userId=String(req.params.userId);
 if(!/^[0-9a-f-]{36}$/i.test(userId)) throw new HttpError(400,'Invalid member ID');
 const canFinancial=hasAdminPermission(req.admin!.role,'members.financial.read');
 const canPurchases=hasAdminPermission(req.admin!.role,'purchases.read');
 const canMatrix=hasAdminPermission(req.admin!.role,'matrix.read');
 const member=(await query(`select id,username,display_name,email,wallet_address,account_status,suspended_at,suspension_reason,created_at
   from app_users where id=$1`,[userId])).rows[0];
 if(!member) throw new HttpError(404,'Member account not found');
 const [summary,ledger,purchases,matrix,activity,withdrawals,principalSummary,principalHistory]=await Promise.all([
  canFinancial?query(`select
    coalesce(sum(amount) filter(where type='earned' and status='completed'),0)::text as earned_completed,
    coalesce(sum(amount) filter(where type='withdrawal' and status='completed'),0)::text as withdrawals_completed,
    coalesce(sum(amount) filter(where type='deposit' and status='completed'),0)::text as deposits_completed,
    (select coalesce(sum(amount),0)::text from withdrawal_requests where user_id=$1 and status in ('pending','approved','processing')) as pending_withdrawal_amount,
    (select count(*)::int from matrix_memberships where user_id=$1) as membership_count,
    (select count(*)::int from package_purchases where user_id=$1) as purchase_count
    from ledger_transactions where user_id=$1`,[userId]):Promise.resolve(null),
  canFinancial?query(`select id,occurred_at,type,amount,asset,status,reference,tx_hash,description
    from ledger_transactions where user_id=$1 order by occurred_at desc limit 25`,[userId]):Promise.resolve(null),
  canPurchases?query(`select pp.id,pp.created_at,pp.confirmed_at,pp.amount,pp.asset,pp.status,pp.payment_tx_hash,
    pg.code as program_code,p.name as package_name,p.tier
    from package_purchases pp join program_packages p on p.id=pp.package_id
    join programs pg on pg.id=p.program_id where pp.user_id=$1
    order by pp.created_at desc limit 20`,[userId]):Promise.resolve(null),
  canMatrix?query(`select pg.code as program_code,pg.name as program_name,mm.level,mm.position,mm.status,mm.created_at
    from matrix_memberships mm join programs pg on pg.id=mm.program_id
    where mm.user_id=$1 order by mm.created_at desc limit 20`,[userId]):Promise.resolve(null),
  canFinancial?query(`select icon,title,description,status,occurred_at from activity_events
    where user_id=$1 order by occurred_at desc limit 25`,[userId]):query(`select icon,title,status,occurred_at from activity_events
    where user_id=$1 order by occurred_at desc limit 25`,[userId]),
  canFinancial?query(`select id,created_at,amount,service_fee,payout_amount,asset,status,destination_address,tx_hash,rejection_reason
    from withdrawal_requests where user_id=$1 order by created_at desc limit 20`,[userId]):Promise.resolve(null),
  canFinancial?query(`select
    coalesce(sum(amount) filter(where entry_type='verified_deposit' and direction='credit'),0)::text as total_deposited,
    coalesce(sum(amount) filter(where entry_type='package_activation' and direction='debit'),0)::text as principal_used,
    coalesce(sum(amount) filter(where entry_type='activation_refund' and direction='credit'),0)::text as activation_refunds,
    coalesce(sum(case when direction='credit' then amount else -amount end),0)::text as principal_available
    from deposit_ledger_entries where user_id=$1`,[userId]):Promise.resolve(null),
  canFinancial?query(`select e.id,e.entry_type,e.direction,e.amount,e.asset,e.reference,e.created_at,e.metadata,
    di.status as deposit_status,di.tx_hash,di.verified_at,
    pp.status as activation_status,p.name as package_name,pg.code as program_code
    from deposit_ledger_entries e
    left join deposit_intents di on di.id=e.deposit_intent_id
    left join package_purchases pp on pp.id=e.package_purchase_id
    left join program_packages p on p.id=pp.package_id
    left join programs pg on pg.id=p.program_id
    where e.user_id=$1 order by e.created_at desc limit 100`,[userId]):Promise.resolve(null)
 ]);
 res.json({member,...(summary?{summary:summary.rows[0]}:{}),...(ledger?{ledger:ledger.rows}:{}),
   ...(purchases?{purchases:purchases.rows}:{}),...(matrix?{matrix:matrix.rows}:{}),
   activity:activity.rows,...(withdrawals?{withdrawals:withdrawals.rows}:{}),
   ...(principalSummary?{principal:principalSummary.rows[0]}:{}),
   ...(principalHistory?{principalHistory:principalHistory.rows}:{})});
}catch(e){next(e)}});

router.patch('/users/:userId/access',async(req,res,next)=>{const client=await pool.connect();let suspensionNotificationId:string|undefined;let suspensionNotificationMessage='';try{
 const userId=String(req.params.userId);
 const action=String(req.body?.action??'').trim().toLowerCase();
 const reason=String(req.body?.reason??'').trim();
 if(!['suspend','reactivate'].includes(action)) throw new HttpError(400,'Choose suspend or reactivate');
 if(action==='suspend'&&!reason) throw new HttpError(400,'A reason is required when suspending a member');
 if(reason.length>500) throw new HttpError(400,'Reason must be 500 characters or fewer');
 await client.query('begin');
 const member=(await client.query<{id:string;username:string;account_status:string}>(
  `select id,username,account_status from app_users where id=$1 for update`,[userId])).rows[0];
 if(!member) throw new HttpError(404,'Member account not found');
 const nextStatus=action==='suspend'?'suspended':'active';
 if(member.account_status===nextStatus) throw new HttpError(409,`Member is already ${nextStatus}`);
 if(nextStatus==='suspended'){
  await client.query(`update app_users set account_status='suspended',suspended_at=now(),suspension_reason=$2,updated_at=now() where id=$1`,[userId,reason]);
  const revoked=await client.query(`update user_sessions set revoked_at=now() where user_id=$1 and revoked_at is null`,[userId]);
  await client.query(`insert into admin_audit_logs(actor_admin_user_id,action,metadata)
   values($1,'member.suspended',$2::jsonb)`,[req.admin!.id,JSON.stringify({member_id:userId,username:member.username,reason,sessions_revoked:revoked.rowCount??0})]);
  suspensionNotificationMessage='Your Zenith Protocol account has been suspended. Reason: '+reason+'. If you believe this is a mistake, reconnect your wallet and request an account review.';
  const notice=await client.query<{id:string}>(`insert into notifications(user_id,title,message) values($1,'Account suspended',$2) returning id`,[userId,suspensionNotificationMessage]);
  suspensionNotificationId=notice.rows[0]?.id;
 }else{
  await client.query(`update app_users set account_status='active',suspended_at=null,suspension_reason=null,updated_at=now() where id=$1`,[userId]);
  await client.query(`insert into admin_audit_logs(actor_admin_user_id,action,metadata)
   values($1,'member.reactivated',$2::jsonb)`,[req.admin!.id,JSON.stringify({member_id:userId,username:member.username,previous_status:member.account_status})]);
 }
 await client.query('commit');
 if(suspensionNotificationId) void sendUserPushNotification(userId,'Account suspended',suspensionNotificationMessage,suspensionNotificationId).catch(()=>{});
 res.json({member:{id:member.id,username:member.username,account_status:nextStatus},sessionsRevoked:nextStatus==='suspended',notificationCreated:Boolean(suspensionNotificationId)});
}catch(e){await client.query('rollback').catch(()=>{});next(e)}finally{client.release()}});

router.get('/transactions',async(req,res,next)=>{try{
 const limit=parseLimit(req.query.limit,100,500);
 const r=await query(`with platform_transactions as (
   select lt.id::text as id,lt.occurred_at,lt.type as source_type,lt.amount::text as amount,lt.asset,lt.status,lt.reference,lt.tx_hash,lt.description,u.username,u.wallet_address
   from ledger_transactions lt join app_users u on u.id=lt.user_id
   union all
   select pp.id::text,coalesce(pp.confirmed_at,pp.created_at),'package_purchase',pp.amount::text,pp.asset,pp.status,('purchase:'||pp.id)::text,pp.payment_tx_hash,'Package purchase payment'::text,u.username,u.wallet_address
   from package_purchases pp join app_users u on u.id=pp.user_id
   union all
   select w.id::text,coalesce(w.updated_at,w.created_at),'withdrawal_payout',w.amount::text,w.asset,w.status,('withdrawal:'||w.id)::text,w.tx_hash,'Withdrawal payout transaction'::text,u.username,u.wallet_address
   from withdrawal_requests w join app_users u on u.id=w.user_id
 ) select id,occurred_at,source_type,amount,asset,status,reference,tx_hash,description,username,wallet_address
   from platform_transactions order by occurred_at desc limit $1`,[limit]);
 res.json({transactions:r.rows,mode:'platform-records'});
}catch(e){next(e)}});
router.get('/purchases',async(req,res,next)=>{try{
 const limit=parseLimit(req.query.limit,100,500);
 const r=await query(`select pp.id,pp.created_at,pp.confirmed_at,pp.amount,pp.asset,pp.status,pp.payment_tx_hash,pp.direct_amount,pp.matrix_amount,pp.admin_amount,pp.unallocated_matrix_amount,u.username,u.email,pg.code as program_code,pg.name as program_name,p.tier,p.name as package_name from package_purchases pp join app_users u on u.id=pp.user_id join program_packages p on p.id=pp.package_id join programs pg on pg.id=p.program_id order by pp.created_at desc limit $1`,[limit]);
 res.json({purchases:r.rows});
}catch(e){next(e)}});


router.get('/treasury',async(req,res,next)=>{try{
  if(!hasAdminPermission(req.admin!.role,'revenue.read')||!hasAdminPermission(req.admin!.role,'withdrawals.read'))throw new HttpError(403,'Treasury access requires revenue and withdrawal permissions');
  const [liabilities,ledger,duplicates,recent,principalAccounting]=await Promise.all([
    query(`select
      coalesce(sum(payout_amount) filter(where status in ('pending','approved','processing')),0)::text pending_liabilities,
      coalesce(sum(payout_amount) filter(where status in ('approved','processing','completed')),0)::text approved_or_completed_payouts,
      coalesce(sum(payout_amount) filter(where status='completed'),0)::text completed_payouts,
      count(*) filter(where status='failed')::int failed_payout_count,
      count(*) filter(where status='rejected')::int rejected_payout_count
      from withdrawal_requests`),
    query(`select
      coalesce(sum(amount) filter(where kind='service_fee' and asset='USDT'),0)::text service_fees_collected,
      coalesce(sum(amount) filter(where kind='network_gas' and asset='BNB'),0)::text network_gas_costs_bnb
      from platform_withdrawal_ledger`),
    query(`select count(*)::int duplicate_payout_hash_groups from (
      select lower(tx_hash) from withdrawal_requests where tx_hash is not null
      group by lower(tx_hash) having count(*)>1
    ) duplicates`),
    query(`select wr.id,wr.created_at,u.username,wr.amount::text gross_amount,
      wr.service_fee::text service_fee,wr.payout_amount::text net_payout,
      wr.destination_address,wr.status,wr.tx_hash
      from withdrawal_requests wr join app_users u on u.id=wr.user_id
      order by wr.created_at desc limit 25`),
    query(`select
      coalesce(sum(amount) filter(where entry_type='verified_deposit' and direction='credit'),0)::text as total_deposited,
      coalesce(sum(amount) filter(where entry_type='package_activation' and direction='debit'),0)::text as principal_used,
      coalesce(sum(amount) filter(where entry_type='activation_refund' and direction='credit'),0)::text as activation_refunds,
      coalesce(sum(case when direction='credit' then amount else -amount end),0)::text as principal_available
      from deposit_ledger_entries`)
  ]);
  const treasuryAddress=env.paymentReceiverAddress?getAddress(env.paymentReceiverAddress):null;
  let chain:{status:string;chainId:number;usdtBalance:string|null;bnbBalance:string|null;tokenAddress:string|null;tokenSymbol:string|null}={status:'not_configured',chainId:env.chainId,usdtBalance:null,bnbBalance:null,tokenAddress:env.usdtContractAddress||null,tokenSymbol:env.primaryAsset};
  let rpcError:string|null=null;
  if(treasuryAddress&&env.usdtContractAddress){
    try{
      const publicClient=createPublicClient({chain:bsc,transport:http(env.bscRpcUrl)});
      const [observedChainId,nativeBalance,decimals,symbol,tokenBalance]=await Promise.all([
        publicClient.getChainId(),
        publicClient.getBalance({address:treasuryAddress}),
        publicClient.readContract({address:getAddress(env.usdtContractAddress),abi:erc20Abi,functionName:'decimals'}),
        publicClient.readContract({address:getAddress(env.usdtContractAddress),abi:erc20Abi,functionName:'symbol'}),
        publicClient.readContract({address:getAddress(env.usdtContractAddress),abi:erc20Abi,functionName:'balanceOf',args:[treasuryAddress]})
      ]);
      chain={status:observedChainId===env.chainId?'available':'chain_mismatch',chainId:observedChainId,
        usdtBalance:formatUnits(tokenBalance,decimals),bnbBalance:formatUnits(nativeBalance,18),
        tokenAddress:getAddress(env.usdtContractAddress),tokenSymbol:symbol};
    }catch(error){chain={...chain,status:'unavailable'};rpcError=error instanceof Error?error.message:'Unable to read treasury wallet balances';}
  }
  res.json({
    treasuryAddress,payoutWalletAddress:treasuryAddress,
    signerConfigured:false,walletConfirmationRequired:true,sendEnabled:Boolean(isSameTreasuryWallet(env.paymentReceiverAddress,env.payoutSenderAddress)&&Number(env.treasuryMaxPayoutUsdt)>0&&Number(env.treasuryDailyPayoutLimitUsdt)>0&&env.treasuryDailyPayoutCountLimit>0),
    payoutLimits:{maxPerPayoutUsdt:env.treasuryMaxPayoutUsdt,dailyPayoutLimitUsdt:env.treasuryDailyPayoutLimitUsdt,dailyPayoutCountLimit:env.treasuryDailyPayoutCountLimit},
    chain, rpcError,
    pendingLiabilitiesUsdt:liabilities.rows[0]?.pending_liabilities??'0',
    approvedOrCompletedPayoutsUsdt:liabilities.rows[0]?.approved_or_completed_payouts??'0',
    completedPayoutsUsdt:liabilities.rows[0]?.completed_payouts??'0',
    failedPayoutCount:liabilities.rows[0]?.failed_payout_count??0,
    rejectedPayoutCount:liabilities.rows[0]?.rejected_payout_count??0,
    duplicatePayoutHashGroups:duplicates.rows[0]?.duplicate_payout_hash_groups??0,
    serviceFeesCollectedUsdt:ledger.rows[0]?.service_fees_collected??'0',
    networkGasCostsBnb:ledger.rows[0]?.network_gas_costs_bnb??'0',
    principalAccounting:principalAccounting.rows[0],
    recentWithdrawals:recent.rows
  });
}catch(e){next(e)}});

router.get('/revenue',async(req,res,next)=>{try{
 const limit=parseLimit(req.query.limit,100,500);
 const r=await query(`select id,created_at,kind,amount,asset,status,package_purchase_id,purchase_amount,username,program_code,package_tier from (select r.id,r.created_at,r.kind,r.amount,r.asset,r.status,r.package_purchase_id,pp.amount as purchase_amount,u.username,p.code as program_code,p.tier as package_tier from platform_revenue_ledger r join package_purchases pp on pp.id=r.package_purchase_id join app_users u on u.id=pp.user_id join program_packages p on p.id=pp.package_id union all select w.id,w.created_at,w.kind,w.amount,w.asset,'accrued'::text as status,null::uuid as package_purchase_id,null::numeric as purchase_amount,u.username,null::text as program_code,null::text as package_tier from platform_withdrawal_ledger w join withdrawal_requests wr on wr.id=w.withdrawal_request_id join app_users u on u.id=wr.user_id) revenue_rows order by created_at desc limit $1`,[limit]);
 res.json({revenue:r.rows});
}catch(e){next(e)}});

router.patch('/withdrawals/:withdrawalId/status',async(req,res,next)=>{try{
  const status=String(req.body?.status??'').trim().toLowerCase();
  const reason=req.body?.reason==null?null:String(req.body.reason).trim()||null;
  const withdrawal=await transitionAdminWithdrawal(String(req.params.withdrawalId),req.admin!.id,status,reason);
  res.json({withdrawal});
}catch(e){next(e)}});

router.post('/withdrawals/:withdrawalId/submit-payout',async(req,res,next)=>{try{
  if(!['super_admin','finance'].includes(req.admin!.role))throw new HttpError(403,'Only an authorized finance administrator can submit treasury payouts');
  const result=await submitAdminWithdrawalPayout(String(req.params.withdrawalId),req.admin!.id,String(req.body?.txHash??''));
  res.json(result);
}catch(e){next(e)}});

router.post('/withdrawals/:withdrawalId/complete',async(req,res,next)=>{try{
  const txHash=String(req.body?.txHash??'').trim();
  const result=await completeAdminWithdrawal(String(req.params.withdrawalId),req.admin!.id,txHash);
  res.json(result);
}catch(e){next(e)}});

router.post('/withdrawals/:withdrawalId/prepare-payout',async(req,res,next)=>{let client: PoolClient | undefined;try{
  if(!['super_admin','finance'].includes(req.admin!.role))throw new HttpError(403,'Only an authorized finance administrator can prepare treasury payouts');
  const withdrawalId=String(req.params.withdrawalId);
  if(!/^[0-9a-f-]{36}$/i.test(withdrawalId))throw new HttpError(400,'Invalid withdrawal request ID');
  if(!env.paymentReceiverAddress||!env.payoutSenderAddress)throw new HttpError(503,'Treasury wallet is not configured');
  if(!isSameTreasuryWallet(env.paymentReceiverAddress,env.payoutSenderAddress))throw new HttpError(503,'Payout signer must match the selected shared treasury wallet');
  if(!env.usdtContractAddress)throw new HttpError(503,'USDT contract is not configured');
  const maxPerPayout=String(env.treasuryMaxPayoutUsdt||'0'),dailyLimit=String(env.treasuryDailyPayoutLimitUsdt||'0');
  if(!/^\d+(?:\.\d{1,8})?$/.test(maxPerPayout)||Number(maxPerPayout)<=0||
     !/^\d+(?:\.\d{1,8})?$/.test(dailyLimit)||Number(dailyLimit)<=0||
     !Number.isInteger(env.treasuryDailyPayoutCountLimit)||env.treasuryDailyPayoutCountLimit<=0)
    throw new HttpError(503,'Treasury payout limits are not configured; real sending remains disabled');
  const treasury=getAddress(env.payoutSenderAddress),token=getAddress(env.usdtContractAddress);
  client=await pool.connect();await client.query('begin');
  await client.query('select pg_advisory_xact_lock(56,20261230)');
  const withdrawal=(await client.query<{id:string;amount:string;service_fee:string;payout_amount:string;destination_address:string;status:string;tx_hash:string|null}>(
    `select id,amount::text,service_fee::text,payout_amount::text,destination_address,status,tx_hash
     from withdrawal_requests where id=$1 for update`,[withdrawalId])).rows[0];
  if(!withdrawal)throw new HttpError(404,'Withdrawal request not found');
  if(withdrawal.status==='completed')throw new HttpError(409,'This withdrawal is already completed');
  if(withdrawal.tx_hash)throw new HttpError(409,'A transaction hash is already recorded for this withdrawal; verify it instead of preparing another payout');
  if(!['approved','processing'].includes(withdrawal.status))throw new HttpError(409,'Approve the withdrawal before preparing its payout');
  const existing=(await client.query<{id:string;status:string;tx_hash:string|null;sender_address:string;recipient_address:string;token_address:string;token_decimals:number;amount:string;amount_raw:string;calldata:string;gas_estimate:string;gas_price_wei:string;nonce:string}>(
    `select id,status,tx_hash,sender_address,recipient_address,token_address,token_decimals,amount::text,amount_raw::text,calldata,gas_estimate::text,gas_price_wei::text,nonce::text
     from withdrawal_payout_intents where withdrawal_request_id=$1 and status in ('prepared','submitted','verified')
     order by created_at desc limit 1 for update`,[withdrawalId])).rows[0];
  if(existing){
    await client.query('commit');
    return res.json({intent:existing,grossAmount:withdrawal.amount,serviceFee:withdrawal.service_fee,netPayout:withdrawal.payout_amount,
      transaction:existing.status==='prepared'?{from:existing.sender_address,to:existing.token_address,data:existing.calldata,value:'0x0',chainId:56,nonce:'0x'+BigInt(existing.nonce).toString(16),gas:'0x'+(BigInt(existing.gas_estimate)*120n/100n).toString(16)}:null,
      expectedGasCostBnb:formatUnits(BigInt(existing.gas_estimate)*BigInt(existing.gas_price_wei)*120n/100n,18)});
  }
  if(withdrawal.status==='approved')await client.query(`update withdrawal_requests set status='processing',updated_at=now() where id=$1`,[withdrawalId]);
  const publicClient=createPublicClient({chain:bsc,transport:http(env.bscRpcUrl)});
  const [chainId,decimals,symbol]=await Promise.all([
    publicClient.getChainId(),
    publicClient.readContract({address:token,abi:erc20Abi,functionName:'decimals'}),
    publicClient.readContract({address:token,abi:erc20Abi,functionName:'symbol'})
  ]);
  if(chainId!==env.chainId||chainId!==56)throw new HttpError(503,'Configured RPC is not connected to BNB Smart Chain');
  if(symbol!==env.primaryAsset||decimals<8)throw new HttpError(503,'Configured token contract is not the expected USDT asset');
  const amountRaw=parseUnits(withdrawal.payout_amount,decimals);
  const maxRaw=parseUnits(maxPerPayout,decimals),dailyRaw=parseUnits(dailyLimit,decimals);
  if(amountRaw<=0n||amountRaw>maxRaw)throw new HttpError(409,'Net payout exceeds the configured per-transaction treasury limit');
  const daily=(await client.query<{amount:string;count:string}>(
    `select coalesce(sum(payout_amount),0)::text amount,count(*)::text count
      from withdrawal_requests where status in ('approved','processing','completed')
      and updated_at>=date_trunc('day',now()) and id<>$1`,[withdrawalId])).rows[0]!;
  const dailyRawUsed=parseUnits(daily.amount,decimals);
  if(dailyRawUsed+amountRaw>dailyRaw)throw new HttpError(409,'This payout would exceed the configured daily treasury amount limit');
  if(Number(daily.count)+1>env.treasuryDailyPayoutCountLimit)throw new HttpError(409,'This payout would exceed the configured daily treasury transaction-count limit');
  const recipient=getAddress(withdrawal.destination_address);
  const calldata=encodeFunctionData({abi:erc20Abi,functionName:'transfer',args:[recipient,amountRaw]});
  const [usdtBalance,bnbBalance,gasPrice,chainNonce]=await Promise.all([
    publicClient.readContract({address:token,abi:erc20Abi,functionName:'balanceOf',args:[treasury]}),
    publicClient.getBalance({address:treasury}),
    publicClient.getGasPrice(),
    publicClient.getTransactionCount({address:treasury,blockTag:'pending'})
  ]);
  // Chain pending nonce excludes application intents that are prepared but not broadcast.
  // Reserve above every active intent so concurrent payouts cannot receive the same nonce.
  const reserved=(await client.query<{next_nonce:string}>(
    `select coalesce(max(nonce)+1,$1::bigint)::text as next_nonce
       from withdrawal_payout_intents where sender_address=$2
       and status in ('prepared','submitted')`,
    [chainNonce,treasury]
  )).rows[0]?.next_nonce;
  const nonce=BigInt(reserved??String(chainNonce));
  if(usdtBalance<amountRaw)throw new HttpError(409,'Treasury USDT balance is insufficient for this net payout');
  const gasEstimate=await publicClient.estimateGas({account:treasury,to:token,data:calldata,value:0n});
  const gasReserve=gasEstimate*gasPrice*120n/100n;
  if(bnbBalance<gasReserve)throw new HttpError(409,'Treasury BNB balance is insufficient for the estimated network gas plus safety margin');
  const intent=(await client.query<{id:string;status:string;sender_address:string;recipient_address:string;token_address:string;token_decimals:number;amount:string;amount_raw:string;calldata:string;gas_estimate:string;gas_price_wei:string;nonce:string}>(
    `insert into withdrawal_payout_intents(withdrawal_request_id,admin_user_id,sender_address,recipient_address,chain_id,
      token_address,token_decimals,amount,amount_raw,calldata,gas_estimate,gas_price_wei,nonce,status)
     values($1,$2,$3,$4,56,$5,$6,$7,$8,$9,$10,$11,$12,'prepared')
     returning id,status,sender_address,recipient_address,token_address,token_decimals,amount::text,amount_raw::text,calldata,gas_estimate::text,gas_price_wei::text,nonce::text`,
    [withdrawalId,req.admin!.id,treasury,recipient,token,decimals,withdrawal.payout_amount,amountRaw.toString(),calldata,gasEstimate.toString(),gasPrice.toString(),nonce])).rows[0];
  if(!intent)throw new HttpError(500,'Unable to create the payout authorization intent');
  await client.query(
    `insert into admin_audit_logs(actor_admin_user_id,action,metadata)
     values($1,'withdrawal.payout_prepared',$2::jsonb)`,
    [req.admin!.id,JSON.stringify({withdrawal_id:withdrawalId,payout_intent_id:intent.id,
      sender_address:treasury,recipient_address:recipient,net_amount:withdrawal.payout_amount,
      token_address:token,nonce:intent.nonce,chain_id:56})]
  );
  await client.query('commit');
  res.status(201).json({intent,grossAmount:withdrawal.amount,serviceFee:withdrawal.service_fee,netPayout:withdrawal.payout_amount,
    transaction:{from:treasury,to:token,data:calldata,value:'0x0',chainId:56,
    nonce:'0x'+nonce.toString(16),gas:'0x'+(gasEstimate*120n/100n).toString(16)},expectedGasCostBnb:formatUnits(gasReserve,18)});
}catch(e){if(client)await client.query('rollback').catch(()=>{});next(e)}finally{client?.release()}});

router.get('/withdrawals',async(req,res,next)=>{try{
 const limit=parseLimit(req.query.limit,100,500);
 const r=await query(`select w.id,w.created_at,w.updated_at,w.amount,w.service_fee,w.payout_amount,w.asset,w.status,w.destination_address,w.tx_hash,w.rejection_reason,u.username,u.email,
   pi.status as payout_intent_status,pi.tx_hash as payout_tx_hash
   from withdrawal_requests w join app_users u on u.id=w.user_id
   left join lateral (select status,tx_hash from withdrawal_payout_intents where withdrawal_request_id=w.id order by created_at desc limit 1) pi on true
   order by w.created_at desc limit $1`,[limit]);
 res.json({withdrawals:r.rows});
}catch(e){next(e)}});


router.get('/chain-transaction/:hash',async(req,res,next)=>{try{
 const hash=String(req.params.hash??'').trim();
 if(!/^0x[a-fA-F0-9]{64}$/.test(hash)) throw new HttpError(400,'Enter a valid 32-byte transaction hash');
 const client=createPublicClient({transport:http(env.bscRpcUrl,{timeout:8000,retryCount:0})});
 const chainId=await client.getChainId();
 if(chainId!==env.chainId) throw new HttpError(503,'The configured RPC is connected to an unexpected blockchain network');
 const isNotFound=(error:unknown)=>error instanceof Error&&/not.?found/i.test(error.name+' '+error.message);
 let transaction;
 try{transaction=await client.getTransaction({hash:hash as `0x${string}`})}catch(error){if(isNotFound(error))throw new HttpError(404,'Transaction was not found on the configured BNB Smart Chain RPC');throw new HttpError(502,'The BNB Smart Chain RPC could not retrieve the transaction')}
 let receipt;
 try{receipt=await client.getTransactionReceipt({hash:hash as `0x${string}`})}catch(error){if(!isNotFound(error))throw new HttpError(502,'The BNB Smart Chain RPC could not retrieve the transaction receipt');receipt=null}
 let block=null;
 if(transaction.blockHash){try{block=await client.getBlock({blockHash:transaction.blockHash})}catch(error){if(!isNotFound(error))throw new HttpError(502,'The BNB Smart Chain RPC could not retrieve the transaction block')}}
 res.json({mode:'read-only',chainId,transaction:{hash:transaction.hash,from:transaction.from,to:transaction.to,nonce:transaction.nonce,valueWei:transaction.value.toString(),gas:transaction.gas.toString(),gasPriceWei:transaction.gasPrice?.toString()??null,input:transaction.input,blockNumber:transaction.blockNumber?.toString()??null,blockHash:transaction.blockHash,transactionIndex:transaction.transactionIndex,blockTimestamp:block?Number(block.timestamp):null},receipt:receipt?{status:receipt.status,gasUsed:receipt.gasUsed.toString(),effectiveGasPrice:receipt.effectiveGasPrice.toString(),transactionIndex:receipt.transactionIndex,logsCount:receipt.logs.length}:null,explorerUrl:'https://bscscan.com/tx/'+transaction.hash});
}catch(e){next(e)}});
router.get('/chain-address/:address/history',async(req,res,next)=>{try{
 const address=String(req.params.address??'').trim();
 if(!/^0x[a-fA-F0-9]{40}$/.test(address)) throw new HttpError(400,'Enter a valid 20-byte BNB Smart Chain wallet address');
 if(!env.bscScanApiKey) throw new HttpError(503,'Address history is not configured yet. Add BSC_SCAN_API_KEY to the backend environment; transaction-hash lookup remains available.');
 const page=Number(req.query.page??1),limit=parseLimit(req.query.limit,25,100);
 if(!Number.isInteger(page)||page<1||page>10000) throw new HttpError(400,'Page must be a whole number between 1 and 10,000');
 const fetchAccountHistory=async(action:string)=>{
   const url=new URL('https://api.etherscan.io/v2/api');
   for(const [key,value] of Object.entries({chainid:'56',module:'account',action,address,startblock:'0',endblock:'999999999',page:String(page),offset:String(limit),sort:'desc',apikey:env.bscScanApiKey})) url.searchParams.set(key,value);
   let response:Response;
   try{response=await fetch(url,{headers:{accept:'application/json'},signal:AbortSignal.timeout(12000)})}catch{throw new HttpError(502,'The BNB indexed explorer could not be reached');}
   if(!response.ok) throw new HttpError(response.status===429?429:502,'The BNB indexed explorer request failed');
   const payload=await response.json() as {status?:string;message?:string;result?:unknown};
   if(payload.status==='0'){
     const message=String(payload.message??'')+' '+String(payload.result??'');
     if(/no transactions found/i.test(message)) return [];
     if(/rate limit|too many requests/i.test(message)) throw new HttpError(429,'The BNB indexed explorer rate limit was reached. Wait briefly and try again.');
     throw new HttpError(502,'The BNB indexed explorer rejected the history request');
   }
   if(!Array.isArray(payload.result)) throw new HttpError(502,'The BNB indexed explorer returned an unexpected response');
   return payload.result;
 };
 const [normal,internal,tokenTransfers]=await Promise.all([fetchAccountHistory('txlist'),fetchAccountHistory('txlistinternal'),fetchAccountHistory('tokentx')]);
 res.json({mode:'read-only-indexed-address-history',source:'Etherscan API V2 / BscScan',chainId:56,address,page,limit,maxIndexedRecordsPerCategory:10000,normal,internal,tokenTransfers,explorerUrl:'https://bscscan.com/address/'+address});
}catch(e){next(e)}});
router.get('/chain-health',async(_req,res)=>{
 const checkedAt=new Date().toISOString(),started=Date.now();
 try{
  const client=createPublicClient({transport:http(env.bscRpcUrl,{timeout:5000,retryCount:0})});
  const [chainId,blockNumber,gasPrice]=await Promise.all([client.getChainId(),client.getBlockNumber(),client.getGasPrice()]);
  await query(`insert into chain_monitor_samples(provider_id,chain_id,block_number,latency_ms,status) values('configured_primary_bsc_rpc',$1,$2,$3,$4)`,[chainId,blockNumber.toString(),Date.now()-started,chainId===env.chainId?'healthy':'chain_mismatch']).catch(()=>{});
  if(chainId!==env.chainId){
   await upsertAdminAlert({dedupeKey:'blockchain:primary-rpc-chain-mismatch',category:'blockchain',severity:'critical',
    title:'Blockchain RPC chain mismatch',message:'The configured RPC responded with a chain ID different from the production BNB Smart Chain setting. Verify provider configuration before relying on chain observations.',
    source:'chain-health-probe',metadata:{expectedChainId:env.chainId,observedChainId:chainId}});
  }else { await resolveAdminAlert('blockchain:primary-rpc-unavailable').catch(()=>{}); await resolveAdminAlert('blockchain:primary-rpc-chain-mismatch').catch(()=>{}); }
  res.json({status:chainId===env.chainId?'healthy':'chain_mismatch',expectedChainId:env.chainId,observedChainId:chainId,blockNumber:blockNumber.toString(),gasPriceWei:gasPrice.toString(),latencyMs:Date.now()-started,checkedAt,providerId:'configured_primary_bsc_rpc',mode:'read-only'});
 }catch{
  await query(`insert into chain_monitor_samples(provider_id,chain_id,block_number,latency_ms,status) values('configured_primary_bsc_rpc',null,null,$1,'unavailable')`,[Date.now()-started]).catch(()=>{});
  await upsertAdminAlert({dedupeKey:'blockchain:primary-rpc-unavailable',category:'blockchain',severity:'critical',
   title:'Primary blockchain RPC unavailable',message:'The configured BNB Smart Chain RPC did not respond to the read-only health probe. Check provider availability and API configuration.',
   source:'chain-health-probe',metadata:{expectedChainId:env.chainId}}).catch(()=>{});
  res.json({status:'unavailable',expectedChainId:env.chainId,latencyMs:Date.now()-started,checkedAt,providerId:'configured_primary_bsc_rpc',mode:'read-only',message:'The configured blockchain RPC did not respond successfully.'});
 }
});


router.get('/alert-assignees',async(_req,res,next)=>{try{
 const r=await query(`select id,email,role,is_active from admin_users order by case role when 'super_admin' then 0 when 'admin' then 1 else 2 end,email`);
 res.json({assignees:r.rows});
}catch(e){next(e)}});
 
router.get('/alerts',async(req,res,next)=>{try{
 const limit=parseLimit(req.query.limit,100,300);
 const r=await query(`select a.id,a.category,a.severity,a.status,a.title,a.message,a.source,a.metadata,
   a.occurrence_count,a.first_seen_at,a.last_seen_at,a.acknowledged_at,a.resolved_at,a.resolution_note,
   case when $2::text in ('super_admin','admin','compliance','operations') then a.assigned_to else null end as assigned_to,
   a.assigned_at,
   case when $2::text in ('super_admin','admin','compliance','operations') then assignee.email
     when a.assigned_to is not null then 'Assigned staff member' else null end as assigned_to_email,
   actor.email as acknowledged_by_email,resolver.email as resolved_by_email
   from admin_alerts a left join admin_users actor on actor.id=a.acknowledged_by
   left join admin_users resolver on resolver.id=a.resolved_by
   left join admin_users assignee on assignee.id=a.assigned_to
   order by case a.status when 'open' then 0 when 'acknowledged' then 1 else 2 end,
     case a.severity when 'critical' then 0 when 'warning' then 1 else 2 end,a.last_seen_at desc limit $1`,[limit,req.admin!.role]);
 const counts=(await query(`select count(*) filter(where status='open')::int as open,
   count(*) filter(where status='acknowledged')::int as acknowledged,
   count(*) filter(where status='resolved')::int as resolved,
   count(*) filter(where status<>'resolved' and severity='critical')::int as critical
   from admin_alerts`)).rows[0];
 res.json({alerts:r.rows,counts});
}catch(e){next(e)}});

router.patch('/alerts/:alertId',async(req,res,next)=>{const client=await pool.connect();try{
 const id=String(req.params.alertId),action=String(req.body?.action??'').trim().toLowerCase();
 const note=String(req.body?.note??'').trim();
 const assignedAdminId=req.body?.assignedAdminId==null?'':String(req.body.assignedAdminId).trim();
 if(!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400,'Invalid alert ID');
 if(!['acknowledge','resolve','assign','unassign'].includes(action)) throw new HttpError(400,'Choose acknowledge, assign, unassign or resolve');
 if(action==='assign'&&!/^[0-9a-f-]{36}$/i.test(assignedAdminId)) throw new HttpError(400,'Choose a valid staff account');
 if(note.length>500) throw new HttpError(400,'Resolution note must be 500 characters or fewer');
 await client.query('begin');
 const alert=(await client.query<{id:string;status:string;title:string;assigned_to:string|null}>(`select id,status,title,assigned_to from admin_alerts where id=$1 for update`,[id])).rows[0];
 if(!alert) throw new HttpError(404,'Alert not found');
 if(action==='acknowledge'&&alert.status==='resolved') throw new HttpError(409,'Resolved alerts cannot be acknowledged');
 if(action==='resolve'&&alert.status==='resolved') throw new HttpError(409,'Alert is already resolved');
 if((action==='assign'||action==='unassign')&&alert.status==='resolved') throw new HttpError(409,'Resolved alerts cannot be reassigned');
 if(action==='assign'){
  const assignee=(await client.query<{id:string}>(`select id from admin_users where id=$1 and is_active=true for update`,[assignedAdminId])).rows[0];
  if(!assignee) throw new HttpError(409,'Choose an active staff account');
  await client.query(`update admin_alerts set assigned_to=$2,assigned_at=now(),updated_at=now() where id=$1`,[id,assignedAdminId]);
 }else if(action==='unassign'){
  await client.query(`update admin_alerts set assigned_to=null,assigned_at=null,updated_at=now() where id=$1`,[id]);
 }else if(action==='acknowledge'){
  await client.query(`update admin_alerts set status='acknowledged',acknowledged_by=$2,acknowledged_at=now(),updated_at=now() where id=$1`,[id,req.admin!.id]);
 }else{
  await client.query(`update admin_alerts set status='resolved',resolved_by=$2,resolved_at=now(),resolution_note=$3,updated_at=now() where id=$1`,[id,req.admin!.id,note||'Resolved by admin']);
 }
 const auditAction=action==='assign'?'alert.assigned':action==='unassign'?'alert.unassigned':'alert.'+action;
 await client.query(`insert into admin_audit_logs(actor_admin_user_id,action,metadata) values($1,$2,$3::jsonb)`,
  [req.admin!.id,auditAction,JSON.stringify({alert_id:id,title:alert.title,note:note||null,assigned_admin_id:action==='assign'?assignedAdminId:null,previous_assigned_admin_id:alert.assigned_to})]);
 await client.query('commit');
 res.json({id,status:action==='resolve'?'resolved':action==='acknowledge'?'acknowledged':alert.status,assignedTo:action==='assign'?assignedAdminId:action==='unassign'?null:undefined});
}catch(e){await client.query('rollback').catch(()=>{});next(e)}finally{client.release()}});
 
 
router.get('/chain-monitor/history',async(req,res,next)=>{try{
 const requestedDays=Number(req.query.days??1),days=[1,7,30].includes(requestedDays)?requestedDays:NaN;
 if(!Number.isInteger(days)) throw new HttpError(400,'Monitor history range must be 1, 7, or 30 days');
 const [samples,summary]=await Promise.all([
  query(`select id,provider_id,chain_id,block_number::text as block_number,latency_ms,status,checked_at
    from chain_monitor_samples where checked_at>=now()-($1::int*interval '1 day')
    order by checked_at desc limit 500`,[days]),
  query(`select count(*)::int as checks,
    count(*) filter(where status='healthy')::int as healthy,
    count(*) filter(where status='chain_mismatch')::int as mismatches,
    count(*) filter(where status='unavailable')::int as unavailable,
    coalesce(round(avg(latency_ms))::int,0) as average_latency_ms,
    max(checked_at) as last_checked_at
    from chain_monitor_samples where checked_at>=now()-($1::int*interval '1 day')`,[days])
 ]);
 res.json({periodDays:days,samples:samples.rows,summary:summary.rows[0]});
}catch(e){next(e)}});
 
router.get('/chain-evidence',async(req,res,next)=>{try{
 const limit=parseLimit(req.query.limit,100,500);
 const r=await query(`select e.id,e.purchase_id,e.chain_id,e.transaction_hash,e.block_number,e.block_hash,e.transaction_index,e.log_index,e.token_contract,e.sender_address,e.receiver_address,e.raw_amount,e.token_decimals,e.receipt_status,e.observed_confirmations,e.provider_id,e.canonicality_status,e.observed_at,e.verified_at,e.last_checked_at
 from chain_settlement_evidence e
 order by e.observed_at desc
 limit $1`,[limit]);
 res.json({evidence:r.rows,mode:'read-only'});
}catch(e){next(e)}});

router.get('/matrix',async(req,res,next)=>{try{
 const r=await query(`select p.code as program_code,p.name as program_name,n.level,n.position,n.status,n.user_id,n.referrer_user_id,n.activated_at,u.username from matrix_nodes n join programs p on p.id=n.program_id left join app_users u on u.id=n.user_id order by p.sort_order,n.position`);
 res.json({nodes:r.rows});
}catch(e){next(e)}});

router.get('/audit',async(req,res,next)=>{try{
 const limit=parseLimit(req.query.limit,200,500);
 const r=await query(`select * from (
   select a.id,a.action,'admin'::text as entity_type,a.metadata->>'member_id' as entity_id,a.metadata,a.created_at,staff.email as actor
   from admin_audit_logs a left join admin_users staff on staff.id=a.actor_admin_user_id
   union all
   select a.id,a.action,a.entity_type,a.entity_id::text as entity_id,a.metadata,a.created_at,u.username as actor
   from audit_logs a left join app_users u on u.id=a.actor_user_id
 ) events order by created_at desc limit $1`,[limit]);
 res.json({logs:r.rows});
}catch(e){next(e)}});

router.get('/notifications',async(req,res,next)=>{try{
  const canReadPersonal=['super_admin','admin','support'].includes(req.admin!.role);
  const [announcements,personal,counts]=await Promise.all([
    query(`select id,title,body,status,created_at,updated_at,published_at from public_announcements order by created_at desc limit 100`),
    canReadPersonal?query(`select n.id,n.title,n.message,n.created_at,n.read_at,u.id as user_id,u.username,u.wallet_address from notifications n join app_users u on u.id=n.user_id order by n.created_at desc limit 100`):Promise.resolve({rows:[]}),
    query(`select (select count(*)::int from notifications where read_at is null) as unread_personal,
      (select count(*)::int from public_announcements where status='published') as published_announcements,
      (select count(*)::int from member_support_messages where status in ('open','in_progress')) as open_messages,
      (select count(*)::int from admin_alerts where status<>'resolved') as open_admin_alerts,
      (select count(*)::int from telegram_member_links) as telegram_linked_members,
      (select count(*)::int from telegram_outbox where status='pending') as telegram_pending,
      (select count(*)::int from telegram_outbox where status='failed') as telegram_failed`)
  ]);
  res.json({announcements:announcements.rows,personal:personal.rows,counts:counts.rows[0],telegram:{enabled:env.telegramEnabled,botUsername:env.telegramBotUsername||null,channel:getTelegramChannelStatus()}});
}catch(e){next(e)}});

router.post('/notifications',async(req,res,next)=>{const client=await pool.connect();try{
  const mode=String(req.body?.mode??'').trim().toLowerCase();
  const title=String(req.body?.title??'').trim(),body=String(req.body?.body??'').trim();
  if(!['general','personal'].includes(mode)) throw new HttpError(400,'Choose general or personal notification');
  if(mode==='general'&&!['super_admin','admin'].includes(req.admin!.role)) throw new HttpError(403,'Only Super Admin or Admin can publish general announcements');
  if(title.length<3||title.length>120) throw new HttpError(400,'Title must be 3 to 120 characters');
  if(body.length<5||body.length>3000) throw new HttpError(400,'Message must be 5 to 3,000 characters');
  await client.query('begin');
  if(mode==='general'){
    const r=await client.query(`insert into public_announcements(title,body,status,created_by,published_at)
      values($1,$2,'published',$3,now()) returning id,title,body,status,created_at`,[title,body,req.admin!.id]);
    await client.query(`insert into admin_audit_logs(actor_admin_user_id,action,metadata)
      values($1,'announcement.published',$2::jsonb)`,[req.admin!.id,JSON.stringify({announcement_id:r.rows[0].id,title})]);
    await enqueueTelegramAnnouncement(client,title,body);
    await client.query('commit');
    try {
      const sent=await publishTelegramChannelAnnouncement(title,body);
      if(!sent) console.log('Telegram channel announcement skipped: TELEGRAM_CHANNEL_ID is not configured.');
    } catch(error) {
      console.error('Telegram channel announcement failed:',error instanceof Error?error.message:'unknown error');
    }
    res.status(201).json({mode,announcement:r.rows[0]});
    return;
  }
  if(!['super_admin','admin','support'].includes(req.admin!.role)) throw new HttpError(403,'This staff role cannot send personal notifications');
  const userId=String(req.body?.userId??'').trim();
  if(!/^[0-9a-f-]{36}$/i.test(userId)) throw new HttpError(400,'Choose a valid member account');
  const member=(await client.query(`select id from app_users where id=$1 and account_status='active'`,[userId])).rows[0];
  if(!member) throw new HttpError(404,'Active member account not found');
  const r=await client.query(`insert into notifications(user_id,title,message) values($1,$2,$3) returning id,title,message,created_at,read_at`,[userId,title,body]);
  await client.query(`insert into admin_audit_logs(actor_admin_user_id,action,metadata)
    values($1,'notification.personal_sent',$2::jsonb)`,[req.admin!.id,JSON.stringify({notification_id:r.rows[0].id,user_id:userId,title})]);
  await enqueueTelegramForUser(client,userId,'personal',title,body);
  await client.query('commit');
  void sendUserPushNotification(userId,title,body,r.rows[0].id).catch(()=>{});
  res.status(201).json({mode,notification:r.rows[0]});
}catch(e){await client.query('rollback').catch(()=>{});next(e)}finally{client.release()}});

router.get('/support-messages',async(req,res,next)=>{try{
  if(!['super_admin','admin','support'].includes(req.admin!.role)) throw new HttpError(403,'Support inbox access denied');
  const limit=parseLimit(req.query.limit,100,300);
  const r=await query(`select m.id,m.category,m.subject,m.message,m.status,m.created_at,m.updated_at,
    m.admin_note,m.responded_at,u.id as user_id,u.username,u.display_name,u.wallet_address,
    coalesce((select json_agg(json_build_object('id',a.id,'file_name',a.file_name,'mime_type',a.mime_type,'byte_size',a.byte_size,'created_at',a.created_at) order by a.created_at) from member_support_attachments a where a.support_message_id=m.id),'[]'::json) as attachments
    from member_support_messages m join app_users u on u.id=m.user_id
    order by case m.status when 'open' then 0 when 'in_progress' then 1 else 2 end,m.created_at desc limit $1`,[limit]);
  res.json({messages:r.rows});
}catch(e){next(e)}});

router.get('/support-messages/:messageId/attachments/:attachmentId',async(req,res,next)=>{try{
  if(!['super_admin','admin','support'].includes(req.admin!.role)) throw new HttpError(403,'Support attachment access denied');
  const messageId=String(req.params.messageId),attachmentId=String(req.params.attachmentId);
  if(!/^[0-9a-f-]{36}$/i.test(messageId)||!/^[0-9a-f-]{36}$/i.test(attachmentId)) throw new HttpError(400,'Invalid attachment reference');
  const r=await query(`select a.file_name,a.mime_type,a.content from member_support_attachments a where a.id=$1 and a.support_message_id=$2`,[attachmentId,messageId]);
  const attachment=r.rows[0];
  if(!attachment) throw new HttpError(404,'Support attachment not found');
  res.setHeader('Content-Type',attachment.mime_type);res.setHeader('Content-Disposition','inline; filename="'+String(attachment.file_name).replace(/["\\\\]/g,'_')+'"');res.setHeader('Cache-Control','private, no-store');res.send(attachment.content);
}catch(e){next(e)}});

router.patch('/support-messages/:messageId',async(req,res,next)=>{const client=await pool.connect();try{
  const id=String(req.params.messageId),status=String(req.body?.status??'').trim().toLowerCase();
  const note=String(req.body?.adminNote??'').trim();
  if(!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400,'Invalid message ID');
  if(!['open','in_progress','resolved','closed'].includes(status)) throw new HttpError(400,'Choose a valid message status');
  if(note.length>2000) throw new HttpError(400,'Admin note must be 2,000 characters or fewer');
  await client.query('begin');
  const r=await client.query(`update member_support_messages set status=$2,admin_note=$3,
    responded_at=case when $2 in ('resolved','closed') then coalesce(responded_at,now()) else responded_at end,
    updated_at=now() where id=$1 returning id,status,admin_note,updated_at,responded_at`,[id,status,note||null]);
  if(!r.rowCount) throw new HttpError(404,'Member message not found');
  await client.query(`insert into admin_audit_logs(actor_admin_user_id,action,metadata)
    values($1,'member_message.updated',$2::jsonb)`,[req.admin!.id,JSON.stringify({message_id:id,status})]);
  await client.query('commit');
  res.json({message:r.rows[0]});
}catch(e){await client.query('rollback').catch(()=>{});next(e)}finally{client.release()}});

router.post('/support-messages/:messageId/reply',async(req,res,next)=>{const client=await pool.connect();try{
  const id=String(req.params.messageId),message=String(req.body?.message??'').trim();
  if(!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400,'Invalid message ID');
  if(message.length<3||message.length>3000) throw new HttpError(400,'Reply must be 3 to 3,000 characters');
  await client.query('begin');
  const support=(await client.query(`select id,user_id,subject from member_support_messages where id=$1 for update`,[id])).rows[0];
  if(!support) throw new HttpError(404,'Member message not found');
  const title='Reply from Zenith Protocol support';
  const r=await client.query(`insert into notifications(user_id,title,message) values($1,$2,$3) returning id,title,message,created_at`,[support.user_id,title,message]);
  await client.query(`update member_support_messages set status='in_progress',responded_at=now(),updated_at=now() where id=$1`,[id]);
  await client.query(`insert into admin_audit_logs(actor_admin_user_id,action,metadata) values($1,'member_message.replied',$2::jsonb)`,[req.admin!.id,JSON.stringify({message_id:id,notification_id:r.rows[0].id,user_id:support.user_id})]);
  await enqueueTelegramForUser(client,support.user_id,'support',title,message);
  await client.query('commit');
  void sendUserPushNotification(support.user_id,title,message,r.rows[0].id).catch(()=>{});
  res.status(201).json({notification:r.rows[0]});
}catch(e){await client.query('rollback').catch(()=>{});next(e)}finally{client.release()}});



export default router;
