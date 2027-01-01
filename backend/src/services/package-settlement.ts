import type { PoolClient } from 'pg';
import { HttpError } from '../utils/http.js';
import { comparePackageTiers, normalizeMatrixDistributionRules } from '../utils/financial.js';
import { createUserNotification } from './notifications.js';

export type PackageSettlementPayment =
 | {kind:'wallet_direct';txHash:string;blockNumber:bigint;confirmations:number;receiver:string;token:string;decimals:number;logIndex:number;rawAmount:bigint}
 | {kind:'deposit_balance'}
 | {kind:'demo_deposit_balance'};

export async function settlePackagePurchase(
 client:PoolClient,
 purchase:{id:string;user_id:string;package_id:string;amount:string;asset:string;referrer_user_id:string|null;package_code:string;program_code:string;program_id:string},
 fresh:{id:string;status:string;payment_tx_hash:string|null;package_tier:string|null;direct_percent:string|null;matrix_percent:string|null;admin_percent:string|null;matrix_distribution_rules:unknown},
 userId:string,
 payment:PackageSettlementPayment
):Promise<{node:{id:string;position:number;level:number};notificationId:string|undefined}>{
 const purchaseId=purchase.id;
 const txHash=payment.kind==='wallet_direct'?payment.txHash:'';
 const receipt={blockNumber:payment.kind==='wallet_direct'?payment.blockNumber:0n};
 const confirmations=payment.kind==='wallet_direct'?payment.confirmations:0;
 const receiver=payment.kind==='wallet_direct'?payment.receiver:'';
 const token=payment.kind==='wallet_direct'?payment.token:'';
 const decimals=payment.kind==='wallet_direct'?payment.decimals:0;
 const matched={logIndex:payment.kind==='wallet_direct'?payment.logIndex:0,args:{value:payment.kind==='wallet_direct'?payment.rawAmount:0n}};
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

    if (payment.kind === 'deposit_balance') {
      await client.query('select id from app_users where id=$1 for update',[userId]);
      const available=(await client.query<{available:string}>(`
        select coalesce(sum(case when direction='credit' then amount else -amount end),0)::text as available
        from deposit_ledger_entries where user_id=$1 and asset='USDT'
      `,[userId])).rows[0]?.available ?? '0';
      const enough=(await client.query<{enough:boolean}>(`select $1::numeric >= $2::numeric as enough`,[available,purchase.amount])).rows[0]?.enough;
      if(!enough) throw new HttpError(409,'Your available deposit balance is insufficient for this package activation');
    }
    else if (payment.kind === 'demo_deposit_balance') {
      // Simulated principal uses its own isolated ledger; serialize all movements per member.
      await client.query('select id from app_users where id=$1 for update',[userId]);
      const existingDebit=(await client.query<{id:string}>(`
        select id from demo_deposit_ledger_entries
        where package_purchase_id=$1 and entry_type='activation_debit'
        limit 1 for update
      `,[purchaseId])).rows[0];
      if(!existingDebit){
        const balance=(await client.query<{available:string;enough:boolean}>(`
          select
            coalesce(sum(case when entry_type='deposit_credit' then amount when entry_type='activation_debit' then -amount else 0 end),0)::text as available,
            coalesce(sum(case when entry_type='deposit_credit' then amount when entry_type='activation_debit' then -amount else 0 end),0) >= $2::numeric as enough
          from demo_deposit_ledger_entries where user_id=$1
        `,[userId,purchase.amount])).rows[0];
        if(!balance?.enough) throw new HttpError(409,'Insufficient deposited principal. Make a simulated deposit before activating this package.');
        const debit=await client.query(`
          insert into demo_deposit_ledger_entries(user_id,package_purchase_id,entry_type,amount)
          values($1,$2,'activation_debit',$3)
          on conflict (package_purchase_id) where entry_type='activation_debit' do nothing
          returning id
        `,[userId,purchaseId,purchase.amount]);
        if(!debit.rowCount) throw new HttpError(409,'This demo package activation has already consumed its deposited principal');
      }
    }

    let node: {id:string;position:number;level:number} | undefined;
    let membershipRow: {id:string} | undefined;
    let parentNodeId: string | null = null;

    const existingMembership = (await client.query<{id:string;node_id:string|null;package_tier:string;referrer_user_id:string|null;status:string}>(`
      select id,node_id,package_tier,referrer_user_id,status
      from matrix_memberships
      where user_id=$1 and program_id=$2
      for update
    `, [userId,purchase.program_id])).rows[0];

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
      await client.query(`update matrix_nodes set status='active',user_id=$1,referrer_user_id=$2,activated_at=now() where id=$3`, [userId,purchase.referrer_user_id,node.id]);
      membershipRow=(await client.query<{id:string}>(`
        insert into matrix_memberships(user_id,program_id,node_id,referrer_user_id,level,position,status,package_id,package_tier,parent_node_id)
        values($1,$2,$3,$4,$5,$6,'active',$7,$8,$9) returning id
      `, [userId,purchase.program_id,node.id,purchase.referrer_user_id,node.level,node.position,purchase.package_id,packageInfo.tier,parentNodeId])).rows[0];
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

    if (payment.kind === 'wallet_direct') {
      await client.query(`
        update package_purchases set status='confirmed',payment_tx_hash=$2,settlement_error=null,confirmed_at=now(),
        settlement_block_number=$3,settlement_confirmations=$4,funding_source='wallet_direct' where id=$1
      `, [purchaseId,txHash,receipt.blockNumber,confirmations]);
      await client.query(`
        insert into ledger_transactions(user_id,type,program_code,amount,asset,status,reference,tx_hash,description,metadata)
        values($1,'deposit',$2,$3,$4,'completed',$5,$6,$7,$8::jsonb) on conflict (reference) do nothing
      `, [
        userId,purchase.program_code,purchase.amount,purchase.asset,
        `package:${purchaseId}:payment`,txHash,'Package payment verified on-chain',
        JSON.stringify({purchaseId,packageCode:purchase.package_code,receiver,token,confirmations})
      ]);
    } else if (payment.kind === 'deposit_balance') {
      await client.query(`
        update package_purchases set status='confirmed',settlement_error=null,confirmed_at=now(),
        funding_source='deposit_balance' where id=$1
      `,[purchaseId]);
      const debit=(await client.query<{id:string}>(`
        insert into deposit_ledger_entries(user_id,package_purchase_id,entry_type,direction,amount,asset,reference,metadata)
        values($1,$2,'package_activation','debit',$3,'USDT',$4,$5::jsonb) returning id
      `,[userId,purchaseId,purchase.amount,`package-activation:${purchaseId}:debit`,JSON.stringify({fundingSource:'deposit_balance'})])).rows[0];
      if(!debit) throw new HttpError(500,'Unable to record the package activation deposit debit');
      await client.query(`update package_purchases set deposit_balance_debit_entry_id=$2 where id=$1`,[purchaseId,debit.id]);
    } else {
      // The demo schema deliberately has no production funding_source column.
      await client.query(`
        update package_purchases set status='confirmed',payment_tx_hash=null,settlement_error=null,
        confirmed_at=now(),settlement_block_number=null,settlement_confirmations=0 where id=$1
      `,[purchaseId]);
      await client.query(`
        insert into ledger_transactions(user_id,type,program_code,amount,asset,status,reference,description,metadata)
        values($1,'adjustment',$2,$3,$4,'completed',$5,$6,$7::jsonb) on conflict (reference) do nothing
      `,[userId,purchase.program_code,purchase.amount,purchase.asset,`package:${purchaseId}:payment`,
        'Simulated package activation funded from deposited principal',
        JSON.stringify({purchaseId,packageCode:purchase.package_code,simulated:true,ledgerMovement:'principal_activation'})]);
    }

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
          'Direct referral earning from confirmed package purchase',
          JSON.stringify({purchaseId,sourceUserId:userId,percent:economics.direct_percent,tier:packageInfo.tier})
        ]);
      } else {
        await client.query(`update package_purchases set unallocated_direct_amount=$2 where id=$1`,[purchaseId,directAmount]);
        await client.query(`
          insert into platform_revenue_ledger(package_purchase_id,kind,amount,asset,metadata)
          values($1,'unallocated_direct',$2,$3,$4::jsonb) on conflict (package_purchase_id,kind) do nothing
        `,[purchaseId,directAmount,purchase.asset,JSON.stringify({reason:'No sponsor on confirmed purchase',purchaseAmount:purchase.amount})]);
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
        `, [purchaseId,ancestor.user_id,userId,rule.level,matrixLevelAmount,purchase.asset]);
        await client.query(`
          insert into ledger_transactions(user_id,type,program_code,amount,asset,status,reference,description,metadata)
          values($1,'earned',$2,$3,$4,'completed',$5,$6,$7::jsonb) on conflict (reference) do nothing
        `, [
          ancestor.user_id,purchase.program_code,matrixLevelAmount,purchase.asset,
          `package:${purchaseId}:matrix:${rule.level}:${ancestor.user_id}`,
          `Matrix level ${rule.level} earning from confirmed package purchase`,
          JSON.stringify({purchaseId,sourceUserId:userId,level:rule.level,percentOfMatrixPool:rule.percent_of_matrix_pool,tier:packageInfo.tier})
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
        `,[purchaseId,unallocatedMatrix.amount,purchase.asset,JSON.stringify({reason:'No eligible matrix ancestor at one or more levels',purchaseAmount:purchase.amount,matrixPool:matrixAmount,allocatedMatrix})]);
      }

      await client.query(`
        insert into platform_revenue_ledger(package_purchase_id,kind,amount,asset,metadata)
        values($1,'admin_revenue',$2,$3,$4::jsonb) on conflict (package_purchase_id,kind) do nothing
      `,[purchaseId,adminAmount,purchase.asset,JSON.stringify({percent:economics.admin_percent,packageCode:purchase.package_code,tier:packageInfo.tier})]);

    if (!node) throw new HttpError(500, 'Matrix position was not resolved during settlement');

    await client.query(`
      insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
      values($1,'package_purchase_confirmed','package_purchase',$2,$3::jsonb)
    `, [userId,purchaseId,JSON.stringify({
      fundingSource:payment.kind,txHash:payment.kind==='wallet_direct'?txHash:null,
      packageCode:purchase.package_code,programCode:purchase.program_code,
      position:node.position,level:node.level,membershipId:membershipRow?.id
    })]);

    const notificationId = await createUserNotification(
      client,
      userId,
      'Package activated',
      payment.kind === 'demo_deposit_balance'
        ? `Your ${purchase.package_code} package is now active at matrix position #${node.position}. We used ${purchase.amount} ${purchase.asset} from your demo deposited balance. This is a simulation; no real USDT was sent on the blockchain.`
        : `Your ${purchase.package_code} payment has been verified on BNB Smart Chain. Your matrix position is now active at position #${node.position}.`
    );
    await client.query('commit');
 return {node:node!,notificationId};
}
