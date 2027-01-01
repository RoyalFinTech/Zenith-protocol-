import { pool } from '../db.js';
import { HttpError } from '../utils/http.js';
import { env } from '../config.js';
import { canTransitionWithdrawal, calculateWithdrawalAmounts } from '../utils/financial.js';
import { createUserNotification, sendUserPushNotification } from './notifications.js';

export async function transitionAdminWithdrawal(withdrawalId:string, actorAdminId:string, nextStatus:string, reason:string|null, actorUserId:string|null=null){
  if(!['approved','processing','rejected','failed'].includes(nextStatus)){
    throw new HttpError(400,'Allowed status changes: approved, processing, rejected, failed');
  }
  const client=await pool.connect();
  try{
    await client.query('begin');
    const current=(await client.query<{id:string;user_id:string;status:string}>(
      'select id,user_id,status from withdrawal_requests where id=$1 for update',[withdrawalId]
    )).rows[0];
    if(!current) throw new HttpError(404,'Withdrawal not found');
    if(!canTransitionWithdrawal(current.status,nextStatus)){
      throw new HttpError(409,`Invalid withdrawal transition ${current.status} -> ${nextStatus}`);
    }
    if(['rejected','failed'].includes(nextStatus) && !reason){
      throw new HttpError(400,'A rejection/failure reason is required');
    }
    if(['approved','processing'].includes(nextStatus)){
      const reservation=await client.query(
        "select id from ledger_transactions where reference=$1 and type='withdrawal' and status='pending' for update",
        [`withdrawal:${withdrawalId}`]
      );
      if(reservation.rowCount!==1){
        throw new HttpError(409,'Withdrawal reservation ledger entry is missing or already finalized');
      }
    }
    const updated=(await client.query(
      `update withdrawal_requests
       set status=$1,rejection_reason=$2,updated_at=now()
       where id=$3
       returning id,amount,asset,destination_address,status,tx_hash,rejection_reason,created_at,updated_at`,
      [nextStatus,reason,withdrawalId]
    )).rows[0];
    if(['rejected','failed'].includes(nextStatus)){
      await client.query(
        "update ledger_transactions set status=$1,description=$2 where reference=$3 and type='withdrawal' and status='pending'",
        [nextStatus==='rejected'?'cancelled':'failed',
         nextStatus==='rejected'?'Withdrawal reservation released after rejection':'Withdrawal reservation released after payout failure',
         `withdrawal:${withdrawalId}`]
      );
    }
    await client.query(
      `insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
       values($4,$1,'withdrawal_request',$2,$3::jsonb)`,
      [`admin_${nextStatus}`,withdrawalId,JSON.stringify({adminId:actorAdminId,previousStatus:current.status,nextStatus,reason,simulated:env.demoMode}),actorUserId]
    );
    const statusCopy:Record<string,string>={
      approved:'Your withdrawal request was approved.',
      processing:'Your withdrawal payout is now being processed.',
      rejected:'Your withdrawal request was rejected and the reserved balance was released.',
      failed:'Your withdrawal payout failed and the reserved balance was released.'
    };
    const statusTitle=env.demoMode?'Demo withdrawal status updated':'Withdrawal status updated';
    const statusMessage=env.demoMode?`Your simulated withdrawal status changed to ${nextStatus}. No funds were transferred.`:statusCopy[nextStatus]||`Your withdrawal status changed to ${nextStatus}.`;
    const notificationId=await createUserNotification(client,current.user_id,statusTitle,statusMessage);
    await client.query('commit');
    if(notificationId){void sendUserPushNotification(current.user_id,statusTitle,statusMessage,notificationId).catch(error=>console.warn('withdrawal status push notification failed',error));}
    return {...updated,simulated:env.demoMode};
  }catch(e){ await client.query('rollback').catch(()=>{}); throw e; }
  finally{ client.release(); }
}

export async function completeAdminWithdrawal(withdrawalId:string, actorAdminId:string, txHash:string, actorUserId:string|null=null){
  // This branch is demo-only. Never broadcast or verify a real payout here.
  if(!env.demoMode) throw new HttpError(503,'Real USDT payouts are disabled in the demo environment');
  if(txHash.trim()) throw new HttpError(400,'A simulated demo payout must not include a real transaction hash');
  const client=await pool.connect();
  try{
    await client.query('begin');
    const row=(await client.query<{
      id:string;user_id:string;amount:string;service_fee:string;payout_amount:string;
      asset:string;destination_address:string;status:string;tx_hash:string|null
    }>(`select id,user_id,amount,service_fee,payout_amount,asset,destination_address,status,tx_hash
       from withdrawal_requests where id=$1 for update`,[withdrawalId])).rows[0];
    if(!row) throw new HttpError(404,'Withdrawal not found');
    if(row.status==='completed'){
      const fee=(await client.query<{id:string}>(`
        select id from demo_platform_withdrawal_ledger
        where withdrawal_request_id=$1 and kind='service_fee' and simulated=true
      `,[withdrawalId])).rows[0];
      if(!fee) throw new HttpError(409,'Completed demo withdrawal is missing its simulated service-fee ledger entry; manual reconciliation is required');
      await client.query('commit');
      return {withdrawal:row,confirmations:0,simulated:true,alreadyCompleted:true};
    }
    if(row.status!=='processing') throw new HttpError(409,'Only processing withdrawals can be completed');
    if(row.asset!==env.primaryAsset) throw new HttpError(409,'Withdrawal asset is not supported');
    const calculated=calculateWithdrawalAmounts(row.amount);
    const amountsValid=(await client.query<{valid:boolean}>(`
      select $1::numeric=$2::numeric and $3::numeric=$4::numeric as valid
    `,[row.service_fee,calculated.serviceFee,row.payout_amount,calculated.payoutAmount])).rows[0]?.valid;
    if(!amountsValid) throw new HttpError(409,'Stored gross, service fee and net payout do not reconcile');
    const reservation=await client.query(`
      update ledger_transactions
      set status='completed',
          description='Simulated gross withdrawal reservation completed — no funds transferred',
          metadata=metadata||jsonb_build_object('simulated',true,'serviceFee',$2::text,'netPayout',$3::text)
      where reference=$1 and type='withdrawal' and status='pending'
      returning id
    `,[`withdrawal:${withdrawalId}`,row.service_fee,row.payout_amount]);
    if(reservation.rowCount!==1) throw new HttpError(409,'Withdrawal reservation ledger entry is missing or already finalized');
    const updated=(await client.query(`
      update withdrawal_requests
      set status='completed',tx_hash=null,rejection_reason=null,updated_at=now()
      where id=$1 and status='processing'
      returning id,amount,service_fee,payout_amount,asset,destination_address,status,tx_hash,rejection_reason,created_at,updated_at
    `,[withdrawalId])).rows[0];
    if(!updated) throw new HttpError(409,'Withdrawal is no longer processing');
    await client.query(`
      insert into demo_platform_withdrawal_ledger(withdrawal_request_id,kind,amount,asset,simulated,metadata)
      values($1,'service_fee',$2,'USDT',true,$3::jsonb)
      on conflict (withdrawal_request_id,kind) do nothing
    `,[withdrawalId,row.service_fee,JSON.stringify({
      grossAmount:row.amount,serviceFee:row.service_fee,netPayout:row.payout_amount,
      asset:row.asset,destinationAddress:row.destination_address,simulated:true,
      note:'Simulated payout completion; no USDT or BNB was transferred'
    })]);
    await client.query(`
      insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
      values($3,'withdrawal_completed','withdrawal_request',$1,$2::jsonb)
    `,[withdrawalId,JSON.stringify({
      adminId:actorAdminId,grossAmount:row.amount,serviceFee:row.service_fee,
      netPayout:row.payout_amount,simulated:true,chainTransaction:null
    }),actorUserId]);
    const notificationMessage=`Your simulated withdrawal has been completed. Gross amount: ${row.amount} USDT; service fee: ${row.service_fee} USDT; simulated net payout: ${row.payout_amount} USDT. No real funds were transferred.`;
    const notificationId=await createUserNotification(client,row.user_id,'Demo withdrawal completed',notificationMessage);
    await client.query('commit');
    if(notificationId){void sendUserPushNotification(row.user_id,'Demo withdrawal completed',notificationMessage,notificationId).catch(error=>console.warn('withdrawal completion push notification failed',error));}
    return {withdrawal:updated,confirmations:0,simulated:true,serviceFee:row.service_fee,payoutAmount:row.payout_amount};
  }catch(e){await client.query('rollback').catch(()=>{});throw e;}
  finally{client.release();}
}
