import { pool } from '../db.js';
import { HttpError } from '../utils/http.js';
import { env } from '../config.js';
import { canTransitionWithdrawal, isSameTreasuryWallet, isUniqueConstraintViolation } from '../utils/financial.js';
import { createPublicClient, decodeFunctionData, erc20Abi, formatEther, getAddress, http, parseEventLogs, parseUnits } from 'viem';
import { bsc } from 'viem/chains';
import { createUserNotification, sendUserPushNotification } from './notifications.js';

const publicClient = createPublicClient({ chain: bsc, transport: http(env.bscRpcUrl) });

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
    if(['rejected','failed'].includes(nextStatus)){
      // A prepared transaction may already have been broadcast by the treasury
      // wallet even if its hash has not yet been saved. Never release the member
      // reservation while a prepared/submitted payout could still settle.
      const activePayout=await client.query(
        `select id from withdrawal_payout_intents
         where withdrawal_request_id=$1 and status in ('prepared','submitted')
         order by created_at desc for update`,
        [withdrawalId]
      );
      if(activePayout.rowCount){
        throw new HttpError(409,'A payout intent is prepared or submitted. Reconcile its on-chain status before rejecting or failing this withdrawal; the member reservation remains held.');
      }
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
        `update withdrawal_payout_intents set status=$1,failure_reason=$2,updated_at=now()
         where withdrawal_request_id=$3 and status in ('prepared','submitted')`,
        [nextStatus==='rejected'?'cancelled':'failed',reason,withdrawalId]
      );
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
      [`admin_${nextStatus}`,withdrawalId,JSON.stringify({adminId:actorAdminId,previousStatus:current.status,nextStatus,reason}),actorUserId]
    );
    const statusCopy:Record<string,string>={
      approved:'Your withdrawal request was approved.',
      processing:'Your withdrawal payout is now being processed.',
      rejected:'Your withdrawal request was rejected and the reserved balance was released.',
      failed:'Your withdrawal payout failed and the reserved balance was released.'
    };
    const notificationId=await createUserNotification(client,current.user_id,'Withdrawal status updated',statusCopy[nextStatus]||`Your withdrawal status changed to ${nextStatus}.`);
    await client.query('commit');
    if(notificationId){void sendUserPushNotification(current.user_id,'Withdrawal status updated',statusCopy[nextStatus]||`Your withdrawal status changed to ${nextStatus}.`,notificationId).catch(error=>console.warn('withdrawal status push notification failed',error));}
    return updated;
  }catch(e){ await client.query('rollback').catch(()=>{}); throw e; }
  finally{ client.release(); }
}


export async function submitAdminWithdrawalPayout(withdrawalId:string, actorAdminId:string, txHash:string){
  if(!/^0x[a-fA-F0-9]{64}$/.test(txHash))throw new HttpError(400,'Valid payout transaction hash required');
  const normalized=txHash as `0x${string}`;
  if(!env.paymentReceiverAddress||!env.payoutSenderAddress||
     !isSameTreasuryWallet(env.paymentReceiverAddress,env.payoutSenderAddress))
    throw new HttpError(503,'Payouts require the configured payment receiver wallet to be the same treasury sender wallet');
  if(!env.usdtContractAddress)throw new HttpError(503,'USDT token contract is not configured');
  const sender=getAddress(env.paymentReceiverAddress),token=getAddress(env.usdtContractAddress);
  const row=(await pool.query<{status:string;destination_address:string;payout_amount:string;asset:string}>(
    `select status,destination_address,payout_amount::text,asset from withdrawal_requests where id=$1`,[withdrawalId])).rows[0];
  if(!row)throw new HttpError(404,'Withdrawal not found');
  if(row.status!=='processing')throw new HttpError(409,'Only processing withdrawals can submit a payout transaction');
  if(row.asset!==env.primaryAsset)throw new HttpError(409,'Withdrawal asset is not supported');
  const intent=(await pool.query<{id:string;status:string;tx_hash:string|null;sender_address:string;recipient_address:string;token_address:string;amount_raw:string;token_decimals:number;nonce:string}>(
    `select id,status,tx_hash,sender_address,recipient_address,token_address,amount_raw::text,token_decimals,nonce::text
      from withdrawal_payout_intents where withdrawal_request_id=$1 and status in ('prepared','submitted')`,[withdrawalId])).rows[0];
  if(!intent)throw new HttpError(409,'Prepare the treasury payout before submitting its transaction');
  if(intent.status==='submitted'){
    if(intent.tx_hash?.toLowerCase()===normalized.toLowerCase())return {status:'submitted',txHash:intent.tx_hash};
    throw new HttpError(409,'A different payout transaction hash is already saved for this withdrawal');
  }
  if(intent.sender_address.toLowerCase()!==sender.toLowerCase()||
     intent.recipient_address.toLowerCase()!==row.destination_address.toLowerCase()||
     intent.token_address.toLowerCase()!==token.toLowerCase()||
     parseUnits(row.payout_amount,intent.token_decimals)!==BigInt(intent.amount_raw))
    throw new HttpError(409,'The prepared payout intent no longer matches the withdrawal request or treasury configuration');
  const tx=await publicClient.getTransaction({hash:normalized}).catch(()=>null);
  if(!tx)throw new HttpError(409,'The wallet transaction is not visible on BNB Smart Chain yet; retry saving this same hash');
  if(tx.value!==0n)throw new HttpError(400,'USDT payout transactions must not include native BNB value');
  if(tx.chainId!=null&&Number(tx.chainId)!==env.chainId)throw new HttpError(400,'Payout transaction is on the wrong network');
  if(!tx.from||tx.from.toLowerCase()!==sender.toLowerCase())throw new HttpError(403,'Payout sender does not match the treasury wallet');
  if(tx.nonce!==Number(intent.nonce))throw new HttpError(409,'Payout transaction nonce does not match the reserved treasury nonce');
  if(!tx.to||tx.to.toLowerCase()!==token.toLowerCase())throw new HttpError(400,'Payout transaction does not call the configured USDT contract');
  let decoded;
  try{decoded=decodeFunctionData({abi:erc20Abi,data:tx.input});}catch{throw new HttpError(400,'Payout transaction calldata is not a valid USDT transfer');}
  if(decoded.functionName!=='transfer'||!decoded.args||
    String(decoded.args[0]).toLowerCase()!==row.destination_address.toLowerCase()||
    decoded.args[1]!==BigInt(intent.amount_raw))
    throw new HttpError(400,'Payout transaction does not match the approved recipient and exact net amount');
  const client=await pool.connect();
  try{
    await client.query('begin');
    const lockedWithdrawal=(await client.query<{status:string;destination_address:string;payout_amount:string;asset:string}>(
      `select status,destination_address,payout_amount::text,asset from withdrawal_requests where id=$1 for update`,[withdrawalId])).rows[0];
    if(!lockedWithdrawal||lockedWithdrawal.status!=='processing'||lockedWithdrawal.asset!==env.primaryAsset||
       lockedWithdrawal.destination_address.toLowerCase()!==row.destination_address.toLowerCase()||
       lockedWithdrawal.payout_amount!==row.payout_amount){
      throw new HttpError(409,'Withdrawal changed while the payout transaction was being verified');
    }
    const current=(await client.query<{status:string;tx_hash:string|null}>(
      `select status,tx_hash from withdrawal_payout_intents where id=$1 and withdrawal_request_id=$2 for update`,[intent.id,withdrawalId])).rows[0];
    if(current?.status==='submitted'&&current.tx_hash?.toLowerCase()===normalized.toLowerCase()){
      await client.query('commit');
      return {status:'submitted',txHash:current.tx_hash};
    }
    if(current?.status!=='prepared'||current.tx_hash){
      throw new HttpError(409,'Payout intent changed while saving the transaction hash');
    }
    const saved=await client.query(
      `update withdrawal_payout_intents set status='submitted',tx_hash=$2,submitted_by_admin_id=$3,updated_at=now()
        where id=$1 and status='prepared' and tx_hash is null returning id`,[intent.id,normalized,actorAdminId]);
    if(saved.rowCount!==1)throw new HttpError(409,'Payout intent changed while saving the transaction hash');
    await client.query(
      `insert into admin_audit_logs(actor_admin_user_id,action,metadata)
       values($1,'withdrawal.payout_submitted',$2::jsonb)`,
      [actorAdminId,JSON.stringify({withdrawal_id:withdrawalId,payout_intent_id:intent.id,
        tx_hash:normalized,sender_address:sender,recipient_address:row.destination_address,
        net_amount:row.payout_amount})]
    );
    await client.query('commit');
    return {status:'submitted',txHash:normalized};
  }catch(error){
    await client.query('rollback').catch(()=>{});
    if(isUniqueConstraintViolation(error,'uq_withdrawal_payout_intents_tx_hash'))throw new HttpError(409,'This payout transaction hash has already been used for another withdrawal');
    throw error;
  }finally{client.release();}
}

export async function completeAdminWithdrawal(withdrawalId:string, actorAdminId:string, txHash:string, actorUserId:string|null=null){
  if(!/^0x[a-fA-F0-9]{64}$/.test(txHash)) throw new HttpError(400,'Valid payout transaction hash required');
  const normalizedTxHash = txHash as `0x${string}`;
  if(!env.paymentReceiverAddress||!env.payoutSenderAddress||
     !isSameTreasuryWallet(env.paymentReceiverAddress,env.payoutSenderAddress))
    throw new HttpError(503,'Payouts require the configured payment receiver wallet to be the same treasury sender wallet');
  const payoutSender=getAddress(env.paymentReceiverAddress);
  const token=getAddress(env.usdtContractAddress);
  const tokenDecimals=await publicClient.readContract({address:token,abi:erc20Abi,functionName:'decimals'});
  const client=await pool.connect();
  try{
    await client.query('begin');
    const row=(await client.query<{id:string;user_id:string;amount:string;service_fee:string;payout_amount:string;asset:string;destination_address:string;status:string;tx_hash:string|null}>(
      'select id,user_id,amount,service_fee,payout_amount,asset,destination_address,status,tx_hash from withdrawal_requests where id=$1 for update',[withdrawalId]
    )).rows[0];
    if(!row) throw new HttpError(404,'Withdrawal not found');
    if(row.status==='completed'){
      await client.query('commit');
      if(row.tx_hash?.toLowerCase()===normalizedTxHash.toLowerCase())return {status:'completed',txHash:row.tx_hash};
      throw new HttpError(409,'Withdrawal is already completed with another transaction hash');
    }
    if(row.status!=='processing') throw new HttpError(409,'Only processing withdrawals can be completed');
    if(row.asset!==env.primaryAsset) throw new HttpError(409,'Withdrawal asset is not supported for on-chain verification');
    const payoutIntent=(await client.query<{id:string;status:string;tx_hash:string|null;sender_address:string;recipient_address:string;token_address:string;amount_raw:string;token_decimals:number;nonce:string}>(
      `select id,status,tx_hash,sender_address,recipient_address,token_address,amount_raw::text,token_decimals,nonce::text
       from withdrawal_payout_intents where withdrawal_request_id=$1 for update`,[withdrawalId])).rows[0];
    if(!payoutIntent) throw new HttpError(409,'Prepare and submit the matching wallet-broadcast transaction before verifying this payout');
    if(payoutIntent.status!=='submitted'||payoutIntent.tx_hash?.toLowerCase()!==normalizedTxHash.toLowerCase())
      throw new HttpError(409,'Submit the matching wallet-broadcast transaction hash before verifying this payout');
    const tx=await publicClient.getTransaction({hash:normalizedTxHash}).catch(()=>null);
    if(!tx) throw new HttpError(400,'Payout transaction was not found on BNB Smart Chain');
    if(tx.value!==0n) throw new HttpError(400,'USDT payout transactions must not include native BNB value');
    if(tx.chainId!=null&&Number(tx.chainId)!==env.chainId) throw new HttpError(400,'Payout transaction is on the wrong network');
    if(!tx.from||tx.from.toLowerCase()!==payoutSender.toLowerCase()) throw new HttpError(403,'Payout sender does not match the configured treasury address');
    if(!tx.to||tx.to.toLowerCase()!==token.toLowerCase()) throw new HttpError(400,'Payout transaction is not a USDT token transfer');
    if(payoutIntent.sender_address.toLowerCase()!==payoutSender.toLowerCase()||
       payoutIntent.recipient_address.toLowerCase()!==row.destination_address.toLowerCase()||
       payoutIntent.token_address.toLowerCase()!==token.toLowerCase()||
       BigInt(payoutIntent.amount_raw)!==parseUnits(String(row.payout_amount),payoutIntent.token_decimals))
      throw new HttpError(409,'Saved payout intent no longer matches the approved withdrawal');
    if(tx.nonce!==Number(payoutIntent.nonce)) throw new HttpError(409,'Payout transaction nonce does not match the reserved treasury nonce');
    const receipt=await publicClient.getTransactionReceipt({hash:normalizedTxHash});
    if(receipt.status!=='success'){
      const actualGasCostWei=receipt.gasUsed*receipt.effectiveGasPrice;
      const gasCostBnb=formatEther(actualGasCostWei);
      const failedIntent=await client.query(
        `update withdrawal_payout_intents
         set status='failed',failure_reason='On-chain transaction reverted',gas_used=$2,
             effective_gas_price_wei=$3,actual_gas_cost_wei=$4,updated_at=now()
         where id=$1 and status='submitted' returning id`,
        [payoutIntent.id,receipt.gasUsed.toString(),receipt.effectiveGasPrice.toString(),actualGasCostWei.toString()]
      );
      if(failedIntent.rowCount!==1)throw new HttpError(409,'Payout intent was already finalized or changed');
      await client.query(
        `insert into platform_withdrawal_ledger(withdrawal_request_id,kind,amount,asset,tx_hash,metadata)
         values($1,'network_gas',$2,'BNB',$3,$4::jsonb)`,
        [withdrawalId,gasCostBnb,txHash,JSON.stringify({gasUsed:receipt.gasUsed.toString(),effectiveGasPrice:receipt.effectiveGasPrice.toString(),outcome:'reverted'})]
      );
      await client.query(`update withdrawal_requests set status='failed',updated_at=now() where id=$1 and status='processing'`,[withdrawalId]);
      await client.query(`update ledger_transactions set status='failed',description='Withdrawal payout transaction reverted on-chain'
        where reference=$1 and type='withdrawal' and status='pending'`,[`withdrawal:${withdrawalId}`]);
      await client.query(
        `insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
         values($1,'withdrawal_payout_reverted','withdrawal_request',$2,$3::jsonb)`,
        [actorUserId,withdrawalId,JSON.stringify({adminId:actorAdminId,txHash,payoutSender,gasCostBnb})]
      );
      const failedNotification=await createUserNotification(client,row.user_id,'Withdrawal failed',
        'Your payout transaction reverted on-chain. The reserved withdrawal amount has been released. The platform recorded the BNB network gas cost separately.');
      await client.query('commit');
      if(failedNotification){void sendUserPushNotification(row.user_id,'Withdrawal failed',
        'Your payout transaction reverted on-chain. The reserved withdrawal amount has been released.',failedNotification)
        .catch(error=>console.warn('withdrawal failure push notification failed',error));}
      throw new HttpError(400,'Payout transaction reverted on-chain. The withdrawal reservation has been released; actual BNB gas was recorded separately.');
    }
    const currentBlock=await publicClient.getBlockNumber();
    const confirmations=Number(currentBlock-receipt.blockNumber+1n);
    if(confirmations<env.paymentConfirmations) throw new HttpError(409,`Payout needs ${env.paymentConfirmations} confirmations; currently ${confirmations}`);
    const transfers=parseEventLogs({abi:erc20Abi,eventName:'Transfer',logs:receipt.logs,strict:false});
    const matched=transfers.filter(log=>
      log.address.toLowerCase()===token.toLowerCase() &&
      String(log.args.from).toLowerCase()===payoutSender.toLowerCase() &&
      String(log.args.to).toLowerCase()===String(row.destination_address).toLowerCase() &&
      log.args.value===parseUnits(String(row.payout_amount),tokenDecimals)
    );
    if(matched.length!==1) throw new HttpError(400,'Payout transaction must contain exactly one matching USDT transfer for the recorded net amount');
    const reservation=await client.query(
      `update ledger_transactions
       set status='completed',tx_hash=$2,description=$3,metadata=metadata||$4::jsonb
       where reference=$1 and type='withdrawal' and status='pending'
       returning id`,
      [`withdrawal:${withdrawalId}`,txHash,'Withdrawal payout confirmed on-chain',JSON.stringify({txHash,confirmations,payoutSender})]
    );
    if(reservation.rowCount!==1) throw new HttpError(409,'Withdrawal reservation ledger entry is missing or already finalized');
    const actualGasCostWei=receipt.gasUsed*receipt.effectiveGasPrice;
    const gasCostBnb = formatEther(actualGasCostWei);
    const payoutIntentUpdated=await client.query(
      `update withdrawal_payout_intents set status='verified',gas_used=$2,effective_gas_price_wei=$3,
        actual_gas_cost_wei=$4,updated_at=now()
       where id=$1 and status='submitted' and tx_hash=$5 returning id`,
      [payoutIntent.id,receipt.gasUsed.toString(),receipt.effectiveGasPrice.toString(),actualGasCostWei.toString(),normalizedTxHash]
    );
    if(payoutIntentUpdated.rowCount!==1)throw new HttpError(409,'Payout intent was already finalized or changed');
    if (parseUnits(String(row.service_fee), tokenDecimals) > 0n) {
      await client.query(
        `insert into platform_withdrawal_ledger(withdrawal_request_id,kind,amount,asset,tx_hash,metadata)
         values($1,'service_fee',$2,'USDT',$3,$4::jsonb)`,
        [withdrawalId,row.service_fee,txHash,JSON.stringify({grossAmount:row.amount,payoutAmount:row.payout_amount,confirmations})]
      );
    }
    await client.query(
      `insert into platform_withdrawal_ledger(withdrawal_request_id,kind,amount,asset,tx_hash,metadata)
       values($1,'network_gas',$2,'BNB',$3,$4::jsonb)`,
      [withdrawalId,gasCostBnb,txHash,JSON.stringify({gasUsed:receipt.gasUsed.toString(),effectiveGasPrice:receipt.effectiveGasPrice.toString(),confirmations})]
    );
    const updated=(await client.query(
      `update withdrawal_requests
       set status='completed',tx_hash=$2,rejection_reason=null,updated_at=now()
       where id=$1 and status='processing'
       returning id,amount,asset,destination_address,status,tx_hash,rejection_reason,created_at,updated_at`,
      [withdrawalId,txHash]
    )).rows[0];
    if(!updated) throw new HttpError(409,'Withdrawal is no longer processing');
    await client.query(
      `insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
       values($3,'withdrawal_completed','withdrawal_request',$1,$2::jsonb)`,
      [withdrawalId,JSON.stringify({adminId:actorAdminId,txHash,confirmations,payoutSender}),actorUserId]
    );
    const notificationId=await createUserNotification(client,row.user_id,'Withdrawal completed','Your USDT withdrawal payout was verified on-chain and marked completed.');
    await client.query('commit');
    if(notificationId){void sendUserPushNotification(row.user_id,'Withdrawal completed','Your USDT withdrawal payout was verified on-chain and marked completed.',notificationId).catch(error=>console.warn('withdrawal completion push notification failed',error));}
    return {withdrawal:updated,confirmations};
  }catch(e){
    await client.query('rollback').catch(()=>{});
    if(isUniqueConstraintViolation(e,'uq_withdrawal_requests_tx_hash')){
      throw new HttpError(409,'This payout transaction has already been recorded for another withdrawal');
    }
    throw e;
  }finally{ client.release(); }
}
