import { Router } from 'express';
import { pool, query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError, parseLimit } from '../utils/http.js';
import { env } from '../config.js';
import { createUserNotification, sendUserPushNotification } from '../services/notifications.js';
import { scryptSync, timingSafeEqual } from 'node:crypto';
import { calculateWithdrawalAmounts } from '../utils/financial.js';

const router=Router();
router.use(requireAuth);

function verifyTransactionPin(pin:string,encoded:string){
  const parts=encoded.split('$');
  if(parts.length!==3||parts[0]!=='scrypt'||!parts[1]||!parts[2])return false;
  const expected=Buffer.from(parts[2],'hex');
  const actual=scryptSync(pin,parts[1],64);
  return expected.length===actual.length&&timingSafeEqual(expected,actual);
}

router.get('/',async(req,res,next)=>{try{const limit=parseLimit(req.query.limit,50,200); const r=await query(`select id,occurred_at,type,program_code,amount,asset,status,reference,tx_hash,description from ledger_transactions where user_id=$1 order by occurred_at desc limit $2`,[req.auth!.userId,limit]);res.json({transactions:r.rows,simulated:env.demoMode});}catch(e){next(e)}});
router.get('/statement',async(req,res,next)=>{try{
  const limit=parseLimit(req.query.limit,500,500);
  const rawOffset=Number(req.query.offset??0);
  if(!Number.isSafeInteger(rawOffset)||rawOffset<0||rawOffset>500000)throw new HttpError(400,'Invalid transaction statement page offset');
  const r=await query(`select occurred_at,type,program_code,amount,asset,status,reference,tx_hash,description from ledger_transactions where user_id=$1 order by occurred_at desc,id desc limit $2 offset $3`,[req.auth!.userId,limit,rawOffset]);
  res.json({transactions:r.rows,offset:rawOffset,limit,hasMore:r.rows.length===limit,nextOffset:rawOffset+r.rows.length});
 }catch(e){next(e)}});
router.get('/withdrawals',async(req,res,next)=>{try{const limit=parseLimit(req.query.limit,20,100);const r=await query(`select id,amount,service_fee,payout_amount,asset,destination_address,status,tx_hash,rejection_reason,created_at,updated_at from withdrawal_requests where user_id=$1 order by created_at desc limit $2`,[req.auth!.userId,limit]);res.json({withdrawals:r.rows,simulated:env.demoMode});}catch(e){next(e)}});
router.get('/withdrawals/:id',async(req,res,next)=>{try{const r=await query(`select id,amount,service_fee,payout_amount,asset,destination_address,status,tx_hash,rejection_reason,created_at,updated_at from withdrawal_requests where id=$1 and user_id=$2`,[req.params.id,req.auth!.userId]);if(!r.rowCount)throw new HttpError(404,'Withdrawal not found');res.json({withdrawal:r.rows[0],simulated:env.demoMode});}catch(e){next(e)}});

router.post('/withdrawals',async(req,res,next)=>{
  const client=await pool.connect();
  try{
    const amount=String(req.body?.amount??'').trim();
    const address=String(req.body?.address??'').trim();
    const pin=String(req.body?.pin??'');
    let amounts:{gross:string;serviceFee:string;payoutAmount:string};
    try{amounts=calculateWithdrawalAmounts(amount);}catch(error){throw new HttpError(400,error instanceof Error?error.message:'Invalid withdrawal amount');}
    if(!/^0x[a-fA-F0-9]{40}$/.test(address))throw new HttpError(400,'Valid EVM destination address required');
    await client.query('begin');
    const account=(await client.query<{pin_hash:string|null;pin_failed_attempts:number;pin_locked_until:Date|null;account_status:string}>(`select pin_hash,pin_failed_attempts,pin_locked_until,account_status from app_users where id=$1 for update`,[req.auth!.userId])).rows[0];
    if(!account)throw new HttpError(404,'Member account not found');
    if(account.account_status!=='active')throw new HttpError(403,'This account is suspended. Contact Zenith Protocol support.');
    const activeMembership=await client.query(`select 1 from matrix_memberships where user_id=$1 and status='active' limit 1`,[req.auth!.userId]);
    if(!activeMembership.rowCount)throw new HttpError(409,'An active matrix membership is required before requesting a withdrawal');
    const asset=env.primaryAsset;
    const balance=await client.query<{available:string}>(`select (coalesce(sum(case when type='earned' and status='completed' then amount else 0 end),0)-coalesce(sum(case when type='withdrawal' and status in ('pending','approved','processing','completed') then amount else 0 end),0))::text as available from ledger_transactions where user_id=$1 and asset=$2`,[req.auth!.userId,asset]);
    const available=balance.rows[0]?.available??'0';
    const sufficient=(await client.query<{ok:boolean}>(`select $1::numeric >= $2::numeric as ok`,[available,amounts.gross])).rows[0]?.ok;
    if(!sufficient)throw new HttpError(409,'Insufficient available balance');
    if(!account.pin_hash){
      await client.query('rollback');
      res.status(428).json({code:'PIN_SETUP_REQUIRED',error:'Create and confirm a withdrawal PIN to protect your first withdrawal.'});
      return;
    }
    if(!/^\d{4}$/.test(pin)){
      await client.query('rollback');
      res.status(428).json({code:'PIN_REQUIRED',error:'Enter your 4-digit withdrawal PIN to continue.'});
      return;
    }
    if(account.pin_locked_until&&new Date(account.pin_locked_until).getTime()>Date.now())throw new HttpError(429,'Withdrawal PIN is temporarily locked. Try again later.');
    if(!verifyTransactionPin(pin,account.pin_hash)){
      await client.query(`update app_users set pin_failed_attempts=pin_failed_attempts+1,pin_locked_until=case when pin_failed_attempts+1>=5 then now()+interval '10 minutes' else pin_locked_until end where id=$1`,[req.auth!.userId]);
      await client.query('commit');
      res.status(401).json({code:'INVALID_PIN',error:'Incorrect withdrawal PIN.'});
      return;
    }
    await client.query(`update app_users set pin_failed_attempts=0,pin_locked_until=null where id=$1`,[req.auth!.userId]);
    const r=await client.query(`insert into withdrawal_requests(user_id,amount,service_fee,payout_amount,asset,destination_address,status) values($1,$2,$3,$4,$5,$6,'pending') returning id,amount,service_fee,payout_amount,asset,destination_address,status,created_at,updated_at`,[req.auth!.userId,amounts.gross,amounts.serviceFee,amounts.payoutAmount,asset,address]);
    await client.query(`insert into ledger_transactions(user_id,type,amount,asset,status,reference,description,metadata) values($1,'withdrawal',$2,$3,'pending',$4,$5,$6::jsonb)`,[req.auth!.userId,amounts.gross,asset,`withdrawal:${r.rows[0].id}`,env.demoMode ? 'Simulated gross withdrawal amount reserved — demo data only' : 'Gross withdrawal amount reserved pending payout',JSON.stringify({withdrawalId:r.rows[0].id,grossAmount:amounts.gross,destinationAddress:address,serviceFee:amounts.serviceFee,payoutAmount:amounts.payoutAmount,simulated:env.demoMode})]);
    await client.query(`insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata) values($1,'withdrawal_requested','withdrawal_request',$2,$3)`,[req.auth!.userId,r.rows[0].id,JSON.stringify({grossAmount:amounts.gross,serviceFee:amounts.serviceFee,payoutAmount:amounts.payoutAmount,asset,simulated:env.demoMode})]);
    const notificationTitle=env.demoMode?'Demo withdrawal submitted':'Withdrawal submitted';
    const notificationMessage=env.demoMode?`Your demo withdrawal request for ${amounts.gross} USDT has been recorded. The 1 USDT service fee leaves a simulated payout of ${amounts.payoutAmount} USDT. This is a test only; no real USDT will be sent.`:`Your ${amounts.gross} USDT withdrawal request was submitted for review. The 1 USDT service fee leaves ${amounts.payoutAmount} USDT net.`;
    const notificationId=await createUserNotification(client,req.auth!.userId,notificationTitle,notificationMessage);
    await client.query('commit');
    if(notificationId){void sendUserPushNotification(req.auth!.userId,notificationTitle,notificationMessage,notificationId).catch(error=>console.warn('withdrawal push notification failed',error));}
    res.status(201).json({withdrawal:r.rows[0],simulated:env.demoMode});
  }catch(e){await client.query('rollback').catch(()=>{});next(e);}
  finally{client.release();}
});

export default router;
