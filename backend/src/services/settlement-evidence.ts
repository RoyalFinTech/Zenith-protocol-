import type { PoolClient } from 'pg';

export interface ShadowSettlementEvidenceInput {
  purchaseId: string;
  chainId: number;
  transactionHash: string;
  blockNumber: bigint;
  blockHash: string;
  transactionIndex: number;
  logIndex: number;
  tokenContract: string;
  senderAddress: string;
  receiverAddress: string;
  rawAmount: bigint;
  tokenDecimals: number;
  observedConfirmations: number;
}

/**
 * Best-effort shadow evidence write. This is deliberately called only after
 * the existing package settlement transaction commits. Evidence failures
 * must never roll back or block the established financial settlement path.
 *
 * "observed" is not a canonicality/finality claim. The independent
 * production monitor later reconciles stored block hashes and successful
 * receipts after the configured confirmation threshold before marking evidence
 * canonical. This writer itself never makes a finality claim.
 */
export async function recordShadowSettlementEvidence(
  client: Pick<PoolClient, 'query'>,
  evidence: ShadowSettlementEvidenceInput
): Promise<void> {
  try {
    await client.query(
      `
        insert into chain_settlement_evidence (
          purchase_id,
          chain_id,
          transaction_hash,
          block_number,
          block_hash,
          transaction_index,
          log_index,
          token_contract,
          sender_address,
          receiver_address,
          raw_amount,
          token_decimals,
          receipt_status,
          observed_confirmations,
          provider_id,
          canonicality_status
        ) values (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'success',$13,
          'configured_primary_bsc_rpc','observed'
        )
        on conflict do nothing
      `,
      [
        evidence.purchaseId,
        evidence.chainId,
        evidence.transactionHash.toLowerCase(),
        evidence.blockNumber.toString(),
        evidence.blockHash.toLowerCase(),
        evidence.transactionIndex,
        evidence.logIndex,
        evidence.tokenContract.toLowerCase(),
        evidence.senderAddress.toLowerCase(),
        evidence.receiverAddress.toLowerCase(),
        evidence.rawAmount.toString(),
        evidence.tokenDecimals,
        evidence.observedConfirmations
      ]
    );
  } catch (error) {
    // Shadow evidence is observational only and cannot affect member funds,
    // package activation, ledger writes, or the response to a valid payment.
    console.warn('shadow settlement evidence write failed', {
      purchaseId: evidence.purchaseId,
      error
    });
  }
}
