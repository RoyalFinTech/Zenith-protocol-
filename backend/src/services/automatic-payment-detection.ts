import { pool, query } from '../db.js';
import { env } from '../config.js';
import { createPublicClient, decodeFunctionData, erc20Abi, getAddress, http, parseUnits } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({ chain: bsc, transport: http(env.bscRpcUrl, { timeout: 12_000 }) });
const POLL_MS = 15_000;
const LOOKBACK_BLOCKS = 5_000n;
// Start with modest ranges, then recursively split when a public RPC rejects eth_getLogs.
const CHUNK_BLOCKS = 100n;
let timer: NodeJS.Timeout | undefined;
let running = false;
let nextBlock: bigint | undefined;

type PendingPurchase = {
  id: string;
  user_id: string;
  wallet_address: string;
  amount: string;
  created_at: Date;
};

type PendingDepositIntent = {
  id: string;
  user_id: string;
  amount: string;
  created_at: Date;
  expires_at: Date;
};

async function scanRange(fromBlock: bigint, toBlock: bigint) {
  if (!env.paymentReceiverAddress) return;
  const receiver = getAddress(env.paymentReceiverAddress);
  const token = getAddress(env.usdtContractAddress);
  const decimals = await client.readContract({ address: token, abi: erc20Abi, functionName: 'decimals' });
  let logs;
  try {
    logs = await client.getLogs({
      address: token,
      event: {
        type: 'event',
        name: 'Transfer',
        inputs: [
          { indexed: true, name: 'from', type: 'address' },
          { indexed: true, name: 'to', type: 'address' },
          { indexed: false, name: 'value', type: 'uint256' }
        ]
      },
      args: { to: receiver },
      fromBlock,
      toBlock
    });
  } catch (error) {
    const rpcError = error as { shortMessage?: string; details?: string; message?: string };
    const message = [rpcError?.shortMessage, rpcError?.details, rpcError?.message].filter(Boolean).join(' ');
    const isRangeLimit = /limit exceeded|exceeds defined limit|block range|too many results|query returned more than/i.test(message);
    if (!isRangeLimit || fromBlock >= toBlock) throw error;

    // Some public RPCs impose stricter limits than documented, or limit by
    // result count rather than block count. Split and retry without skipping blocks.
    const midpoint = fromBlock + (toBlock - fromBlock) / 2n;
    console.warn('BSC RPC rejected an eth_getLogs range; retrying smaller ranges', {
      fromBlock: Number(fromBlock),
      toBlock: Number(toBlock),
      midpoint: Number(midpoint)
    });
    await scanRange(fromBlock, midpoint);
    await scanRange(midpoint + 1n, toBlock);
    return;
  }

  for (const log of logs) {
    if (!log.transactionHash || !log.args.from || log.args.value == null) continue;
    const sender = getAddress(log.args.from);
    const txHash = log.transactionHash;
    const tx = await client.getTransaction({ hash: txHash }).catch(() => null);
    if (!tx || tx.value !== 0n || !tx.from || getAddress(tx.from) !== sender || getAddress(tx.to ?? '0x0000000000000000000000000000000000000000') !== token) continue;

    let decoded;
    try { decoded = decodeFunctionData({ abi: erc20Abi, data: tx.input }); } catch { continue; }
    if (decoded.functionName !== 'transfer' || !decoded.args || getAddress(String(decoded.args[0])) !== receiver || decoded.args[1] !== log.args.value) continue;

    const block = await client.getBlock({ blockNumber: log.blockNumber });
    const transferTime = Number(block.timestamp) * 1000;
    const pending = await query<PendingPurchase>(`
      select pp.id, pp.user_id, u.wallet_address, pp.amount, pp.created_at
      from package_purchases pp
      join app_users u on u.id=pp.user_id
      where pp.status='pending'
        and pp.payment_tx_hash is null
        and lower(u.wallet_address)=lower($1)
        and pp.created_at >= now() - interval '3 hours'
        and pp.asset=$2
    `, [sender, env.primaryAsset]);

    const exactPurchases = pending.rows.filter((p: PendingPurchase) => {
      try { return new Date(p.created_at).getTime() <= transferTime && parseUnits(String(p.amount), decimals) === log.args.value; }
      catch { return false; }
    });
    // Also consider activation-balance deposit intents. A chain transfer must
    // never be guessed between a package purchase and a deposit of the same
    // amount from the same wallet.
    const pendingDeposits = await query<PendingDepositIntent>(`
      select id,user_id,amount,created_at,expires_at
      from deposit_intents
      where status='pending' and tx_hash is null
        and chain_id=$3 and asset=$4
        and lower(sender_wallet_address)=lower($1)
        and lower(receiver_address)=lower($2)
        and created_at >= now() - interval '3 hours'
    `, [sender, receiver, env.chainId, env.primaryAsset]);
    const exactDeposits = pendingDeposits.rows.filter((d: PendingDepositIntent) => {
      try {
        const createdAt = new Date(d.created_at).getTime();
        const expiresAt = new Date(d.expires_at).getTime();
        return createdAt <= transferTime && expiresAt > transferTime && parseUnits(String(d.amount), decimals) === log.args.value;
      } catch { return false; }
    });

    const candidateCount = exactPurchases.length + exactDeposits.length;
    if (candidateCount !== 1) {
      if (candidateCount > 1) console.warn('Automatic USDT payment match is ambiguous; leaving transaction unassigned', {
        txHash, packageCandidates: exactPurchases.length, depositCandidates: exactDeposits.length
      });
      continue;
    }

    if (exactPurchases.length === 1) {
      const purchase = exactPurchases[0]!;
      const saved = await query(`
        update package_purchases
        set payment_tx_hash=$2, settlement_error=null
        where id=$1 and status='pending' and payment_tx_hash is null
        returning id
      `, [purchase.id, txHash]);
      if (saved.rowCount) {
        console.info('Automatic USDT payment detected and linked to pending purchase', { purchaseId: purchase.id, txHash, blockNumber: Number(log.blockNumber) });
      }
      continue;
    }

    const deposit = exactDeposits[0]!;
    const db = await pool.connect();
    try {
      await db.query('begin');
      const claim = await db.query(`
        insert into chain_transaction_claims(chain_id,tx_hash,claim_type,claim_id,user_id)
        values($1,$2,'deposit_intent',$3,$4)
        on conflict do nothing returning id
      `, [env.chainId, txHash, deposit.id, deposit.user_id]);
      if (!claim.rowCount) {
        await db.query('rollback');
        console.warn('Automatic deposit payment was already claimed; leaving intent unchanged', { depositIntentId: deposit.id, txHash });
        continue;
      }
      const linked = await db.query(`
        update deposit_intents
        set tx_hash=$2,updated_at=now()
        where id=$1 and user_id=$3 and status='pending' and tx_hash is null
          and created_at <= to_timestamp($4 / 1000.0)
          and expires_at > to_timestamp($4 / 1000.0)
        returning id
      `, [deposit.id, txHash, deposit.user_id, transferTime]);
      if (!linked.rowCount) {
        await db.query('rollback');
        continue;
      }
      await db.query(`
        insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
        values($1,'deposit_transaction_auto_detected','deposit_intent',$2,$3::jsonb)
      `, [deposit.user_id, deposit.id, JSON.stringify({
        txHash, chainId: env.chainId, blockNumber: log.blockNumber.toString(),
        transferLogIndex: log.logIndex, amount: deposit.amount
      })]);
      await db.query('commit');
      console.info('Automatic USDT payment detected and linked to deposit intent', {
        depositIntentId: deposit.id, txHash, blockNumber: Number(log.blockNumber)
      });
    } catch (error) {
      await db.query('rollback').catch(() => {});
      throw error;
    } finally {
      db.release();
    }
  }
}

async function poll() {
  if (running || !env.paymentReceiverAddress) return;
  running = true;
  try {
    const latest = await client.getBlockNumber();
    const requiredDepth = BigInt(Math.max(1, env.paymentConfirmations));
    // Do not associate a hash until the event block has reached the configured
    // confirmation depth, reducing the chance of saving a reorged transaction.
    if (latest + 1n < requiredDepth) return;
    const confirmedThrough = latest - requiredDepth + 1n;
    if (nextBlock == null) nextBlock = confirmedThrough > LOOKBACK_BLOCKS ? confirmedThrough - LOOKBACK_BLOCKS : 0n;
    let cursor: bigint = nextBlock;
    const scanFrom = cursor;
    while (cursor <= confirmedThrough) {
      const end: bigint = cursor + CHUNK_BLOCKS - 1n > confirmedThrough ? confirmedThrough : cursor + CHUNK_BLOCKS - 1n;
      await scanRange(cursor, end);
      cursor = end + 1n;
      nextBlock = cursor;
    }
    if (cursor > scanFrom) {
      console.info('Automatic USDT payment scan completed', {
        fromBlock: Number(scanFrom),
        throughBlock: Number(cursor - 1n),
        latestBlock: Number(latest),
        confirmedThroughBlock: Number(confirmedThrough),
        blocksScanned: Number(cursor - scanFrom)
      });
    }
  } catch (error) {
    console.error('Automatic USDT payment scan failed; it will retry', error instanceof Error ? error.message : error);
  } finally {
    running = false;
  }
}

export function startAutomaticPaymentDetection() {
  if (timer) return;
  if (!env.paymentReceiverAddress) {
    console.warn('Automatic USDT payment detection is disabled: PAYMENT_RECEIVER_ADDRESS is not configured');
    return;
  }
  void poll();
  timer = setInterval(() => void poll(), POLL_MS);
  timer.unref?.();
  console.log('Automatic BNB Smart Chain USDT payment detection started');
}
