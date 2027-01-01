import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router=Router(); router.use(requireAuth);
router.get('/summary', async(req,res,next)=>{
  try{
    const [programs,earnings,txs,activity,notifications,depositBalance] = await Promise.all([
      query(`select id,code,name,levels,capacity,description,active,
        coalesce((select json_agg(json_build_object(
          'id',pp.id,
          'code',pp.code,
          'name',pp.name,
          'tier',pp.tier,
          'description',pp.description,
          'price',pp.price,
          'asset',pp.asset,
          'active',pp.active,
          'sortOrder',pp.sort_order
        ) order by pp.sort_order) from program_packages pp where pp.program_id=p.id and pp.active=true),'[]'::json) as packages
        from programs p where p.active=true order by p.sort_order`),
      query(`select coalesce(sum(case when type='earned' and status='completed' then amount else 0 end),0) total,coalesce(sum(case when type='earned' and status='completed' and reference like '%:direct:%' then amount else 0 end),0) direct_earned,coalesce(sum(case when type='earned' and status='completed' and reference like '%:matrix:%' then amount else 0 end),0) level_earned,coalesce(sum(case when type='earned' and status='pending' then amount else 0 end),0) pending,coalesce(sum(case when type='withdrawal' and status='completed' then amount else 0 end),0) withdrawn,coalesce(sum(case when type='withdrawal' and status in ('pending','approved','processing','completed') then amount else 0 end),0) reserved from ledger_transactions where user_id=$1`,[req.auth!.userId]),
      query(`select occurred_at,type,program_code,amount,asset,status,reference from ledger_transactions where user_id=$1 order by occurred_at desc limit 50`,[req.auth!.userId]),
      query(`select icon,title,description,occurred_at,status from activity_events where user_id=$1 order by occurred_at desc limit 10`,[req.auth!.userId]),
      query(`select id,title,message,created_at,read_at from notifications where user_id=$1 order by created_at desc limit 20`,[req.auth!.userId]),
      query(`select
        coalesce(sum(amount) filter(where entry_type='verified_deposit'),0)::text deposited,
        coalesce(sum(amount) filter(where entry_type='package_activation'),0)::text activation_spent,
        coalesce(sum(amount) filter(where entry_type='activation_refund'),0)::text activation_refunded,
        coalesce(sum(case when direction='credit' then amount else -amount end),0)::text available
        from deposit_ledger_entries where user_id=$1 and asset='USDT'`,[req.auth!.userId])
    ]);
    res.json({programs:programs.rows, earnings:earnings.rows[0], depositBalance:depositBalance.rows[0], transactions:txs.rows, activity:activity.rows, notifications:notifications.rows});
  }catch(e){next(e)}
});
router.get('/team', async(req,res,next)=>{ try {
  const r=await query(`
    select u.id,coalesce(u.display_name,u.full_name,u.username,'Member') as display_name,
      u.wallet_address,m.program_code,m.level,m.position,coalesce(m.status,'referred') as status
    from member_referrals mr
    join app_users u on u.id=mr.referred_user_id
    left join lateral (
      select p.code as program_code,m.level,m.position,m.status
      from matrix_memberships m
      join programs p on p.id=m.program_id
      where m.user_id=mr.referred_user_id
      order by m.created_at desc
      limit 1
    ) m on true
    where mr.referrer_user_id=$1
    order by mr.created_at desc
  `,[req.auth!.userId]);
  res.json({team:r.rows});
}catch(e){next(e)} });
router.get('/matrix/:programCode', async(req,res,next)=>{ try {
  const availability=(await query<{active:boolean}>(`select active from programs where code=$1 limit 1`,[req.params.programCode])).rows[0];
  if(!availability)return res.status(404).json({error:'Program not found'});
  if(req.params.programCode==='2x6'||!availability.active)return res.status(423).json({error:'The 2×6 Matrix is coming soon. Only the 2×4 Matrix is currently available.',code:'PROGRAM_COMING_SOON',programCode:req.params.programCode});
  const r=await query(`
    select
      n.id,
      p.code as program_code,
      n.level,
      n.position,
      n.status,
      (n.user_id = $2) as is_current_user,
      m.package_tier,
      m.parent_node_id
    from matrix_nodes n
    left join matrix_memberships m on m.node_id=n.id and m.status in ('active','completed')
    join programs p on p.id=n.program_id
    where p.code=$1
    order by n.level,n.position
  `,[req.params.programCode,req.auth!.userId]);
  res.json({nodes:r.rows});
}catch(e){next(e)} });
router.get('/leaderboard', async(req,res,next)=>{ try {
  const r=await query(`
    select u.id,u.username,u.display_name,
      coalesce((select count(distinct referred_id) from (
        select m.user_id as referred_id from matrix_memberships m where m.referrer_user_id=u.id
        union
        select mr.referred_user_id as referred_id from member_referrals mr where mr.referrer_user_id=u.id
      ) referrals),0)::int as direct_members,
      coalesce((select count(*) from matrix_memberships m where m.user_id=u.id and m.status='active'),0)::int as active_positions
    from app_users u
    where u.role <> 'Admin'
    order by direct_members desc, active_positions desc, u.created_at asc
    limit 10
  `);
  res.json({leaderboard:r.rows});
} catch(e){next(e)} });

router.get('/referrals', async(req,res,next)=>{ try {
  const r=await query(`select id,display_name,referral_code from app_users where id=$1`,[req.auth!.userId]);
  const members=await query(`
    select u.id,coalesce(u.display_name,u.full_name,u.username,'Member') as display_name,
      u.wallet_address,mr.created_at,'referred'::text as status
    from member_referrals mr
    join app_users u on u.id=mr.referred_user_id
    where mr.referrer_user_id=$1
    union all
    select u.id,coalesce(u.display_name,u.full_name,u.username,'Member') as display_name,
      u.wallet_address,m.created_at,m.status
    from matrix_memberships m
    join app_users u on u.id=m.user_id
    where m.referrer_user_id=$1
      and not exists(select 1 from member_referrals mr where mr.referred_user_id=m.user_id)
    order by created_at desc
  `,[req.auth!.userId]);
  res.json({referral:r.rows[0],members:members.rows});
}catch(e){next(e)} });
export default router;
