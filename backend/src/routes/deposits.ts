import { Router } from 'express';
import { pool, query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../utils/http.js';
import { env } from '../config.js';
import { createPublicClient, decodeFunctionData, erc20Abi, getAddress, http, parseUnits } from 'viem';
import { verifyDepositReceipt } from '../services/verify-deposit-receipt.js';
import { bsc } from 'viem/chains';

const router=Router();
router.use(requireAuth);
const defaultChainClient=createPublicClient({chain:bsc,transport:http(env.bscRpcUrl)});
let chainClient=defaultChainClient;

/** Inject a deterministic chain client only from the isolated test environment. */
export function setDepositChainClientForTests(client?: typeof defaultChainClient) {
  if(process.env.NODE_ENV!=='test') throw new Error('Deposit chain-client injection is test-only');
  chainClient=client??defaultChainClient;
}

function idParam(value:string){if(!/^[0-9a-f-]{36}$/i.test(value))throw new HttpError(400,'Invalid deposit intent ID');return value;}
function amountParam(value:unknown){
  const amount=String(value??'').trim();
  if(!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,8})?$/.test(amount)||Number(amount)<=0||Number(amount)>999999999999)throw new HttpError(400,'Enter a valid USDT amount greater than zero with up to 8 decimal places');
  return amount;
}
function receiver(){if(!env.paymentReceiverAddress)throw new HttpError(503,'Deposit receiver is not configured');return getAddress(env.paymentReceiverAddress);}
async function tokenInfo(){
  const token=getAddress(env.usdtContractAddress);
  const [decimals,symbol]=await Promise.all([
    chainClient.readContract({address:token,abi:erc20Abi,functionName:'decimals'}),
    chainClient.readContract({address:token,abi:erc20Abi,functionName:'symbol'})
  ]);
  if(symbol!==env.primaryAsset||decimals<8)throw new HttpError(503,'Configured USDT token metadata is invalid');
  return {token,decimals};
}

router.get('/balance',async(req,res,next)=>{try{
  const r=await query(`select
    coalesce(sum(amount) filter(where entry_type='verified_deposit'),0)::text deposited,
    coalesce(sum(amount) filter(where entry_type='package_activation'),0)::text spent,
    coalesce(sum(amount) filter(where entry_type='activation_refund'),0)::text refunded,
    coalesce(sum(case when direction='credit' then amount else -amount end),0)::text available
    from deposit_ledger_entries where user_id=$1 and asset='USDT'`,[req.auth!.userId]);
  res.json({balance:r.rows[0]});
}catch(e){next(e)}});

router.get('/ledger',async(req,res,next)=>{try{
  const r=await query(`select dle.id,dle.created_at as occurred_at,dle.entry_type as type,
      coalesce(p.code,'') as program_code,
      case when dle.direction='debit' then -dle.amount else dle.amount end as amount,
      dle.asset,'completed'::text as status,dle.reference,dle.metadata->>'txHash' as tx_hash,
      case dle.entry_type
        when 'verified_deposit' then 'USDT deposit verified on BNB Smart Chain'
        when 'package_activation' then 'Deposited USDT used for package activation'
        else 'Package activation deposit refund'
      end as description
    from deposit_ledger_entries dle
    left join package_purchases pp on pp.id=dle.package_purchase_id
    left join program_packages ppk on ppk.id=pp.package_id
    left join programs p on p.id=ppk.program_id
    where dle.user_id=$1 order by dle.created_at desc limit 100`,[req.auth!.userId]);
  res.json({entries:r.rows});
}catch(e){next(e)}});
router.get('/intents',async(req,res,next)=>{try{
  const r=await query(`select id,amount,asset,chain_id,status,tx_hash,transfer_log_index,block_number,confirmations,verified_at,expires_at,created_at
    from deposit_intents where user_id=$1 order by created_at desc limit 50`,[req.auth!.userId]);
  res.json({deposits:r.rows});
}catch(e){next(e)}});

router.post('/intents',async(req,res,next)=>{try{
  const amount=amountParam(req.body?.amount),to=receiver(),{token,decimals}=await tokenInfo();
  const r=await query(`insert into deposit_intents(user_id,amount,asset,chain_id,token_address,sender_wallet_address,receiver_address)
    values($1,$2,'USDT',$3,$4,$5,$6)
    returning id,amount,asset,chain_id,token_address,sender_wallet_address,receiver_address,status,expires_at,created_at`,
    [req.auth!.userId,amount,env.chainId,token,getAddress(req.auth!.walletAddress),to]);
  const intent=r.rows[0];
  if(!intent)throw new HttpError(500,'Unable to create deposit intent');
  await query(`insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
    values($1,'deposit_intent_created','deposit_intent',$2,$3::jsonb)`,
    [req.auth!.userId,intent.id,JSON.stringify({amount,asset:'USDT',chainId:env.chainId})]);
  res.status(201).json({deposit:{...intent,decimals,requiredConfirmations:env.paymentConfirmations}});
}catch(e){next(e)}});

router.post('/intents/:intentId/submit',async(req,res,next)=>{try{
  const id=idParam(String(req.params.intentId)),hash=String(req.body?.txHash??'').trim() as `0x${string}`;
  if(!/^0x[a-fA-F0-9]{64}$/.test(hash))throw new HttpError(400,'Valid transaction hash required');
  const intent=(await query<{id:string;amount:string;status:string;tx_hash:string|null;token_address:string;receiver_address:string;sender_wallet_address:string;chain_id:number;expires_at:Date|string}>(
    `select id,amount,status,tx_hash,token_address,receiver_address,sender_wallet_address,chain_id,expires_at from deposit_intents where id=$1 and user_id=$2`,[id,req.auth!.userId])).rows[0];
  if(!intent)throw new HttpError(404,'Deposit intent not found');
  if(intent.status!=='pending')throw new HttpError(409,'Deposit intent is no longer pending');
  if(!intent.tx_hash&&new Date(intent.expires_at).getTime()<=Date.now()){
    await query(`update deposit_intents set status='expired',updated_at=now() where id=$1 and user_id=$2 and status='pending' and tx_hash is null`,[id,req.auth!.userId]);
    throw new HttpError(409,'Deposit intent has expired. Create a new deposit request before sending USDT.');
  }
  if(intent.tx_hash){if(intent.tx_hash.toLowerCase()===hash.toLowerCase())return res.json({status:'pending',txHash:intent.tx_hash});throw new HttpError(409,'A different transaction is already registered');}
  const tx=await chainClient.getTransaction({hash}).catch(()=>null);
  if(!tx)throw new HttpError(409,'Transaction is not yet visible on BNB Smart Chain; retry with the same hash');
  if(tx.value!==0n)throw new HttpError(400,'USDT deposit transactions must not include native BNB value');
  if(tx.chainId!=null&&Number(tx.chainId)!==Number(intent.chain_id))throw new HttpError(400,'Transaction is on the wrong network');
  if(!tx.from||tx.from.toLowerCase()!==intent.sender_wallet_address.toLowerCase()||tx.from.toLowerCase()!==req.auth!.walletAddress.toLowerCase())throw new HttpError(403,'Transaction sender does not match the authenticated wallet');
  if(!tx.to||tx.to.toLowerCase()!==intent.token_address.toLowerCase())throw new HttpError(400,'Transaction is not a USDT token transfer');
  let decoded;try{decoded=decodeFunctionData({abi:erc20Abi,data:tx.input});}catch{throw new HttpError(400,'Invalid USDT transfer calldata');}
  const {decimals}=await tokenInfo();
  if(decoded.functionName!=='transfer'||!decoded.args||String(decoded.args[0]).toLowerCase()!==intent.receiver_address.toLowerCase()||decoded.args[1]!==parseUnits(intent.amount,decimals))throw new HttpError(400,'Transaction does not match the exact deposit amount and receiver');
  const client=await pool.connect();
  let updated: {rows:Array<{id:string;status:string;tx_hash:string;amount:string;expires_at:Date|string}>;rowCount:number|null};
  try{
    await client.query('begin');
    const claim=await client.query(`insert into chain_transaction_claims(chain_id,tx_hash,claim_type,claim_id,user_id)
      values($1,$2,'deposit_intent',$3,$4) on conflict do nothing returning id`,[intent.chain_id,hash,id,req.auth!.userId]);
    if(!claim.rowCount)throw new HttpError(409,'This blockchain transaction has already been claimed by another deposit or package payment');
    updated=await client.query(`update deposit_intents set tx_hash=$3,updated_at=now()
      where id=$1 and user_id=$2 and status='pending' and tx_hash is null and expires_at>now()
      returning id,status,tx_hash,amount,expires_at`,[id,req.auth!.userId,hash]);
    if(!updated.rowCount)throw new HttpError(409,'Deposit intent expired or was updated; refresh your deposit history');
    await client.query(`insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
      values($1,'deposit_transaction_submitted','deposit_intent',$2,$3::jsonb)`,[req.auth!.userId,id,JSON.stringify({txHash:hash})]);
    await client.query('commit');
  }catch(error){await client.query('rollback').catch(()=>{});throw error;}
  finally{client.release();}
  res.json({deposit:updated.rows[0]});
}catch(e){
  const pgCode=typeof e==='object'&&e!==null&&'code' in e?String((e as {code?:unknown}).code??''):'';
  if(pgCode==='23505')return next(new HttpError(409,'This transaction hash has already been used for another deposit'));
  next(e);
}});

router.post('/intents/:intentId/confirm',async(req,res,next)=>{
  let client;
  try{
    const id=idParam(String(req.params.intentId)),hash=String(req.body?.txHash??'').trim() as `0x${string}`;
    if(!/^0x[a-fA-F0-9]{64}$/.test(hash))throw new HttpError(400,'Valid transaction hash required');
    const intent=(await query<{id:string;amount:string;status:string;tx_hash:string|null;token_address:string;receiver_address:string;sender_wallet_address:string;chain_id:number}>(
      `select id,amount,status,tx_hash,token_address,receiver_address,sender_wallet_address,chain_id from deposit_intents where id=$1 and user_id=$2`,[id,req.auth!.userId])).rows[0];
    if(!intent)throw new HttpError(404,'Deposit intent not found');
    if(intent.status==='confirmed'){if(intent.tx_hash?.toLowerCase()===hash.toLowerCase())return res.json({status:'confirmed',depositId:id});throw new HttpError(409,'Deposit was confirmed with another transaction');}
    if(intent.status!=='pending'||!intent.tx_hash||intent.tx_hash.toLowerCase()!==hash.toLowerCase())throw new HttpError(409,'Submit the matching transaction hash before confirmation');
    const receipt=await chainClient.getTransactionReceipt({hash}).catch(()=>null);
    if(!receipt)throw new HttpError(409,'Transaction receipt is not yet available; retry confirmation');
    if(receipt.status!=='success'){
      await query(`update deposit_intents set status='failed',updated_at=now() where id=$1 and user_id=$2 and status='pending'`,[id,req.auth!.userId]);
      throw new HttpError(400,'Deposit transaction failed on-chain');
    }
    const {token,decimals}=await tokenInfo();
    const transaction=await chainClient.getTransaction({hash}).catch(()=>null);
    if(!transaction)throw new HttpError(409,'Transaction details are not yet available; retry confirmation');
    if(transaction.value!==0n||!transaction.to||transaction.to.toLowerCase()!==token.toLowerCase()){
      throw new HttpError(400,'Deposit transaction must call the configured USDT contract without a native BNB transfer');
    }
    if(!transaction.from||transaction.from.toLowerCase()!==intent.sender_wallet_address.toLowerCase()||
      transaction.from.toLowerCase()!==req.auth!.walletAddress.toLowerCase()||
      (transaction.chainId!=null&&Number(transaction.chainId)!==Number(intent.chain_id))){
      throw new HttpError(403,'Deposit transaction sender or network does not match the registered intent');
    }
    const currentBlock=await chainClient.getBlockNumber();
    const verification=verifyDepositReceipt({
      receipt,currentBlock,tokenAddress:token,senderAddress:intent.sender_wallet_address,
      receiverAddress:intent.receiver_address,amount:intent.amount,tokenDecimals:decimals,
      requiredConfirmations:env.paymentConfirmations
    });
    if(!verification.valid){
      if(verification.reason==='insufficient_confirmations')throw new HttpError(409,`Deposit needs ${env.paymentConfirmations} confirmations; currently ${verification.confirmations}`);
      throw new HttpError(400,'A single exact USDT transfer to the deposit receiver was not found');
    }
    client=await pool.connect();await client.query('begin');
    const fresh=(await client.query<{amount:string;status:string;tx_hash:string|null}>(
      `select amount,status,tx_hash from deposit_intents where id=$1 and user_id=$2 for update`,[id,req.auth!.userId])).rows[0];
    if(!fresh)throw new HttpError(404,'Deposit intent not found');
    if(fresh.status==='confirmed'){await client.query('commit');if(fresh.tx_hash?.toLowerCase()===hash.toLowerCase())return res.json({status:'confirmed',depositId:id});throw new HttpError(409,'Deposit was confirmed with another transaction');}
    if(fresh.status!=='pending'||fresh.tx_hash?.toLowerCase()!==hash.toLowerCase())throw new HttpError(409,'Deposit intent changed while confirmation was running');
    // Serialize all balance mutations for this member. Package activation debits must
    // acquire the same app_users row lock before reading and changing the ledger balance.
    await client.query('select id from app_users where id=$1 for update',[req.auth!.userId]);
    await client.query(`update deposit_intents set status='confirmed',transfer_log_index=$2,block_number=$3,confirmations=$4,verified_at=now(),updated_at=now() where id=$1`,
      [id,verification.transferLogIndex,verification.blockNumber.toString(),verification.confirmations]);
    await client.query(`insert into deposit_ledger_entries(user_id,deposit_intent_id,entry_type,direction,amount,asset,reference,metadata)
      values($1,$2,'verified_deposit','credit',$3,'USDT',$4,$5::jsonb)`,
      [req.auth!.userId,id,fresh.amount,`deposit:${id}:credit`,JSON.stringify({txHash:hash,chainId:env.chainId,blockNumber:verification.blockNumber.toString(),transferLogIndex:verification.transferLogIndex,tokenContract:token,confirmations:verification.confirmations})]);
    await client.query(`insert into ledger_transactions(user_id,type,amount,asset,status,reference,tx_hash,description,metadata)
      values($1,'deposit',$2,'USDT','completed',$3,$4,'USDT deposit verified on BNB Smart Chain',$5::jsonb) on conflict(reference) do nothing`,
      [req.auth!.userId,fresh.amount,`deposit:${id}:verified`,hash,JSON.stringify({depositIntentId:id,chainId:env.chainId,receiver:intent.receiver_address})]);
    await client.query(`insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
      values($1,'deposit_verified','deposit_intent',$2,$3::jsonb)`,[req.auth!.userId,id,JSON.stringify({txHash:hash,amount:fresh.amount,confirmations:verification.confirmations})]);
    await client.query('commit');
    res.json({status:'confirmed',depositId:id,amount:fresh.amount,asset:'USDT',confirmations:verification.confirmations});
  }catch(e){if(client)await client.query('rollback').catch(()=>{});next(e);}
  finally{client?.release();}
});

export default router;
