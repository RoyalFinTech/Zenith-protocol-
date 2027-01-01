type QueryResult = { rowCount: number | null };
export type DepositClaimClient = {
  query(sql: string, values?: unknown[]): Promise<QueryResult>;
  release(): void;
};
export type DepositClaimPool = {
  connect(): Promise<DepositClaimClient>;
};

export type DepositClaimInput = {
  chainId: number;
  txHash: string;
  depositIntentId: string;
  userId: string;
  transferTime: number;
  blockNumber: bigint;
  transferLogIndex: number;
  amount: string;
};

/** Atomically reserve the chain hash, attach it to the pending intent and audit the link. */
export async function linkDetectedDepositIntent(pool: DepositClaimPool, input: DepositClaimInput): Promise<boolean> {
  const db = await pool.connect();
  try {
    await db.query('begin');
    const claim = await db.query(`
      insert into chain_transaction_claims(chain_id,tx_hash,claim_type,claim_id,user_id)
      values($1,$2,'deposit_intent',$3,$4)
      on conflict do nothing returning id
    `, [input.chainId, input.txHash, input.depositIntentId, input.userId]);
    if (!claim.rowCount) {
      await db.query('rollback');
      return false;
    }
    const linked = await db.query(`
      update deposit_intents
      set tx_hash=$2,updated_at=now()
      where id=$1 and user_id=$3 and status='pending' and tx_hash is null
        and created_at <= to_timestamp($4 / 1000.0)
        and expires_at > to_timestamp($4 / 1000.0)
      returning id
    `, [input.depositIntentId, input.txHash, input.userId, input.transferTime]);
    if (!linked.rowCount) {
      await db.query('rollback');
      return false;
    }
    await db.query(`
      insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
      values($1,'deposit_transaction_auto_detected','deposit_intent',$2,$3::jsonb)
    `, [input.userId, input.depositIntentId, JSON.stringify({
      txHash: input.txHash, chainId: input.chainId, blockNumber: input.blockNumber.toString(),
      transferLogIndex: input.transferLogIndex, amount: input.amount
    })]);
    await db.query('commit');
    return true;
  } catch (error) {
    await db.query('rollback').catch(() => {});
    throw error;
  } finally {
    db.release();
  }
}
