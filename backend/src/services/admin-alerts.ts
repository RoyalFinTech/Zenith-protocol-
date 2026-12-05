import { createHash } from 'node:crypto';
import { pool } from '../db.js';
import { createPublicClient, http } from 'viem';
import { env } from '../config.js';

export type AdminAlertCategory='security'|'api'|'blockchain'|'operations';
export type AdminAlertSeverity='info'|'warning'|'critical';

export async function upsertAdminAlert(input:{
  dedupeKey:string;category:AdminAlertCategory;severity:AdminAlertSeverity;
  title:string;message:string;source:string;metadata?:Record<string,unknown>;
}) {
  await pool.query(`insert into admin_alerts
    (dedupe_key,category,severity,title,message,source,metadata)
    values($1,$2,$3,$4,$5,$6,$7::jsonb)
    on conflict(dedupe_key) do update set
      category=excluded.category,
      severity=case when admin_alerts.status='resolved' then excluded.severity
        when excluded.severity='critical' then 'critical'
        when admin_alerts.severity='critical' then 'critical'
        else excluded.severity end,
      status=case when admin_alerts.status='resolved' then 'open' else admin_alerts.status end,
      title=excluded.title,message=excluded.message,source=excluded.source,
      metadata=excluded.metadata,
      occurrence_count=case when admin_alerts.last_counted_at<now()-interval '5 minutes' then admin_alerts.occurrence_count+1 else admin_alerts.occurrence_count end,
      last_counted_at=case when admin_alerts.last_counted_at<now()-interval '5 minutes' then now() else admin_alerts.last_counted_at end,
      last_seen_at=now(),updated_at=now(),
      acknowledged_by=case when admin_alerts.status='resolved' then null else admin_alerts.acknowledged_by end,
      acknowledged_at=case when admin_alerts.status='resolved' then null else admin_alerts.acknowledged_at end,
      resolved_by=case when admin_alerts.status='resolved' then null else admin_alerts.resolved_by end,
      resolved_at=case when admin_alerts.status='resolved' then null else admin_alerts.resolved_at end,
      resolution_note=case when admin_alerts.status='resolved' then null else admin_alerts.resolution_note end`,
    [input.dedupeKey,input.category,input.severity,input.title,input.message,input.source,JSON.stringify(input.metadata??{})]);
}

export async function resolveAdminAlert(dedupeKey:string) {
  await pool.query(`update admin_alerts set status='resolved',resolved_at=now(),updated_at=now(),
    resolution_note='Automatically cleared after a successful health check'
    where dedupe_key=$1 and status<>'resolved'`,[dedupeKey]);
}

function logChainMonitorSampleWriteFailure(status:'healthy'|'chain_mismatch'|'unavailable',error:unknown):void {
  // Log only a bounded status and a database error code; never serialize the raw error,
  // which may contain provider URLs, credentials, SQL parameters, or other secrets.
  const rawCode=error&&typeof error==='object'&&'code' in error?(error as {code?:unknown}).code:undefined;
  const code=typeof rawCode==='string'&&/^[A-Z0-9_]{1,32}$/.test(rawCode)?rawCode:undefined;
  console.warn(JSON.stringify({level:'warn',event:'chain_monitor_sample_persist_failed',sampleStatus:status,...(code?{errorCode:code}:{})}));
}

let adminAlertMonitorStarted=false;

/**
 * Periodically checks operational queues and the configured BNB RPC without
 * depending on an administrator keeping the portal open. A transaction-scoped
 * advisory lock ensures only one API instance performs each monitoring cycle.
 */
export async function runAdminOperationalChecks():Promise<boolean> {
  const lockClient=await pool.connect();
  try {
    await lockClient.query('begin');
    const lock=(await lockClient.query<{locked:boolean}>(
      'select pg_try_advisory_xact_lock($1,$2) as locked',[902026,1]
    )).rows[0]?.locked;
    if(!lock){
      await lockClient.query('rollback');
      return false;
    }

    const overdue=(await pool.query<{count:number}>(`select count(*)::int as count from withdrawal_requests
      where status in ('pending','approved','processing') and created_at<now()-interval '24 hours'`)).rows[0]?.count??0;
    if(overdue>0) await upsertAdminAlert({
      dedupeKey:'operations:withdrawals-awaiting-review',category:'operations',severity:overdue>=10?'critical':'warning',
      title:'Withdrawals awaiting admin review',
      message:overdue+' withdrawal request(s) have remained pending for more than 24 hours. Review the withdrawal queue and follow the approved review process.',
      source:'withdrawal-queue-monitor',metadata:{overdueCount:overdue,ageThresholdHours:24}
    });
    else await resolveAdminAlert('operations:withdrawals-awaiting-review');

    const evidence=(await pool.query<{count:number;disputed:number;orphaned:number}>(`select
      count(*)::int as count,count(*) filter(where canonicality_status='disputed')::int as disputed,
      count(*) filter(where canonicality_status='orphaned')::int as orphaned
      from chain_settlement_evidence where canonicality_status in ('disputed','orphaned')`)).rows[0]??{count:0,disputed:0,orphaned:0};
    if(evidence.count>0) await upsertAdminAlert({
      dedupeKey:'blockchain:settlement-evidence-anomaly',category:'blockchain',severity:'critical',
      title:'Blockchain settlement evidence needs investigation',
      message:evidence.count+' settlement evidence record(s) are marked disputed or orphaned. Investigate possible chain reorganisation or evidence inconsistency; do not treat this alert as an instruction to alter financial records.',
      source:'chain-evidence-monitor',metadata:{disputed:evidence.disputed,orphaned:evidence.orphaned}
    });
    else await resolveAdminAlert('blockchain:settlement-evidence-anomaly');

    const rpcStarted=Date.now();
    try {
      const rpc=createPublicClient({transport:http(env.bscRpcUrl,{timeout:8000,retryCount:0})});
      const [chainId,blockNumber]=await Promise.all([rpc.getChainId(),rpc.getBlockNumber()]);
      const rpcLatencyMs=Date.now()-rpcStarted;
      const chainStatus=chainId===env.chainId?'healthy':'chain_mismatch';
      if(chainStatus==='healthy') {
        // Compare against a sample old enough to rule out normal block cadence.
        // BNB blocks advance frequently; a flat height across this window indicates
        // a responsive but stale provider, distinct from an unavailable RPC.
        const baseline=(await pool.query<{block_number:string;checked_at:Date}>(`select block_number::text,checked_at
          from chain_monitor_samples
          where provider_id='configured_primary_bsc_rpc' and status='healthy' and chain_id=$1
            and checked_at<=now()-interval '3 minutes'
            and checked_at>=now()-interval '10 minutes'
          order by checked_at desc limit 1`,[chainId])).rows[0];
        if(baseline && blockNumber<=BigInt(baseline.block_number)) {
          await upsertAdminAlert({
            dedupeKey:'blockchain:primary-rpc-stale',category:'blockchain',severity:'critical',
            title:'Primary blockchain RPC block height is stale',
            message:'The configured RPC is responding but its reported block height has not advanced across the monitoring window. Check provider synchronization and failover readiness before relying on chain observations.',
            source:'chain-health-probe',metadata:{chainId,observedBlockNumber:blockNumber.toString(),baselineBlockNumber:baseline.block_number,baselineCheckedAt:baseline.checked_at}
          });
        } else {
          await resolveAdminAlert('blockchain:primary-rpc-stale');
        }
      }
      await pool.query(`insert into chain_monitor_samples(provider_id,chain_id,block_number,latency_ms,status)
        values('configured_primary_bsc_rpc',$1,$2,$3,$4)`,
        [chainId,blockNumber.toString(),rpcLatencyMs,chainStatus]).catch(error=>logChainMonitorSampleWriteFailure(chainStatus,error));
      if(chainId!==env.chainId) {
        await upsertAdminAlert({
          dedupeKey:'blockchain:primary-rpc-chain-mismatch',category:'blockchain',severity:'critical',
          title:'Blockchain RPC chain mismatch',
          message:'The configured RPC responded with a chain ID different from the production BNB Smart Chain setting. Verify provider configuration before relying on chain observations.',
          source:'chain-health-probe',metadata:{expectedChainId:env.chainId,observedChainId:chainId,blockNumber:blockNumber.toString()}
        });
        await resolveAdminAlert('blockchain:primary-rpc-unavailable');
      } else {
        await resolveAdminAlert('blockchain:primary-rpc-unavailable');
        await resolveAdminAlert('blockchain:primary-rpc-chain-mismatch');
        const evidenceRows=await pool.query<{id:string;transaction_hash:string;block_number:string;block_hash:string}>(
          `select id,transaction_hash,block_number::text,block_hash
           from chain_settlement_evidence
           where canonicality_status in ('observed','canonical')
             and (last_checked_at is null or last_checked_at<now()-interval '2 minutes')
           order by block_number desc limit 100`
        );
        for(const evidence of evidenceRows.rows) {
          const evidenceBlock=BigInt(evidence.block_number);
          let checkStage:'canonical_block'|'transaction_receipt'='canonical_block';
          try {
            if(blockNumber<evidenceBlock) {
              await pool.query('update chain_settlement_evidence set last_checked_at=now(),updated_at=now() where id=$1',[evidence.id]);
              await resolveAdminAlert('blockchain:evidence-check-failed:'+evidence.id);
              continue;
            }
            const confirmations=Number(blockNumber-evidenceBlock+1n);
            const canonicalBlock=await rpc.getBlock({blockNumber:evidenceBlock});
            if(!canonicalBlock) {
              await pool.query('update chain_settlement_evidence set last_checked_at=now(),updated_at=now() where id=$1',[evidence.id]);
              await resolveAdminAlert('blockchain:evidence-check-failed:'+evidence.id);
              continue;
            }
            if(canonicalBlock.hash.toLowerCase()!==evidence.block_hash.toLowerCase()) {
              await pool.query(`update chain_settlement_evidence set canonicality_status='orphaned',
                observed_confirmations=$2,last_checked_at=now(),verified_at=null,updated_at=now() where id=$1`,
                [evidence.id,confirmations]);
              await upsertAdminAlert({
                dedupeKey:'blockchain:evidence-orphaned:'+evidence.id,category:'blockchain',severity:'critical',
                title:'Settlement evidence block is no longer canonical',
                message:'A previously observed settlement event no longer matches the canonical block at its recorded height. Investigate the chain evidence; no financial records were changed.',
                source:'chain-canonicality-monitor',metadata:{evidenceId:evidence.id,transactionHash:evidence.transaction_hash,blockNumber:evidence.block_number}
              });
              continue;
            }
            if(confirmations>=env.paymentConfirmations) {
              checkStage='transaction_receipt';
              const receipt=await rpc.getTransactionReceipt({hash:evidence.transaction_hash as `0x${string}`});
              if(receipt && receipt.status==='success' && receipt.blockHash.toLowerCase()===evidence.block_hash.toLowerCase()) {
                await pool.query(`update chain_settlement_evidence set canonicality_status='canonical',
                  observed_confirmations=$2,verified_at=coalesce(verified_at,now()),last_checked_at=now(),updated_at=now()
                  where id=$1`,[evidence.id,confirmations]);
                await resolveAdminAlert('blockchain:evidence-orphaned:'+evidence.id);
              } else if(receipt && (receipt.status!=='success' || receipt.blockHash.toLowerCase()!==evidence.block_hash.toLowerCase())) {
                await pool.query(`update chain_settlement_evidence set canonicality_status='disputed',
                  observed_confirmations=$2,verified_at=null,last_checked_at=now(),updated_at=now() where id=$1`,
                  [evidence.id,confirmations]);
                await upsertAdminAlert({
                  dedupeKey:'blockchain:evidence-disputed:'+evidence.id,category:'blockchain',severity:'critical',
                  title:'Settlement transaction receipt does not match evidence',
                  message:'The RPC receipt differs from the stored successful settlement observation. Investigate before treating the evidence as verified; no financial records were changed.',
                  source:'chain-canonicality-monitor',metadata:{evidenceId:evidence.id,transactionHash:evidence.transaction_hash}
                });
              } else {
                await pool.query('update chain_settlement_evidence set observed_confirmations=$2,last_checked_at=now(),updated_at=now() where id=$1',[evidence.id,confirmations]);
              }
            } else {
              await pool.query('update chain_settlement_evidence set observed_confirmations=$2,last_checked_at=now(),updated_at=now() where id=$1',[evidence.id,confirmations]);
            }
            await resolveAdminAlert('blockchain:evidence-check-failed:'+evidence.id);
          } catch(error) {
            const rawCode=error&&typeof error==='object'&&'code' in error?(error as {code?:unknown}).code:undefined;
            const errorCode=typeof rawCode==='string'&&/^[A-Z0-9_]{1,32}$/.test(rawCode)?rawCode:undefined;
            console.warn(JSON.stringify({level:'warn',event:'chain_evidence_check_failed',evidenceId:evidence.id,stage:checkStage,...(errorCode?{errorCode}:{})}));
            await upsertAdminAlert({
              dedupeKey:'blockchain:evidence-check-failed:'+evidence.id,category:'blockchain',severity:'critical',
              title:'Settlement evidence could not be rechecked',
              message:'The monitor could not complete a canonical block or transaction receipt check for a settlement evidence record. The evidence remains unverified until a later successful check; investigate the provider or database failure.',
              source:'chain-evidence-monitor',metadata:{evidenceId:evidence.id,stage:checkStage,...(errorCode?{errorCode}:{})}
            });
          }
        }
      }
    } catch {
      await pool.query(`insert into chain_monitor_samples(provider_id,chain_id,block_number,latency_ms,status)
        values('configured_primary_bsc_rpc',null,null,$1,'unavailable')`,[Date.now()-rpcStarted]).catch(error=>logChainMonitorSampleWriteFailure('unavailable',error));
      await upsertAdminAlert({
        dedupeKey:'blockchain:primary-rpc-unavailable',category:'blockchain',severity:'critical',
        title:'Primary blockchain RPC unavailable',
        message:'The configured BNB Smart Chain RPC did not respond to the read-only background health probe. Check provider availability and API configuration.',
        source:'chain-health-probe',metadata:{expectedChainId:env.chainId}
      });
    }

    await lockClient.query('commit');
    return true;
  } catch(error) {
    await lockClient.query('rollback').catch(()=>{});
    throw error;
  } finally {
    lockClient.release();
  }
}

/** Start one non-overlapping monitor loop for this API process. */
export function startAdminAlertMonitor():void {
  if(adminAlertMonitorStarted||env.nodeEnv!=='production') return;
  adminAlertMonitorStarted=true;
  const tick=()=>{void runAdminOperationalChecks().catch(()=>console.error('Admin operational monitor cycle failed'));};
  tick();
  const timer=setInterval(tick,60_000);
  timer.unref?.();
}

export async function recordApiFailure(path:string,status:number) {
  const safePath=path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi,':id').replace(/\/\d+(?=\/|$)/g,'/:id').replace(/[^a-zA-Z0-9_./:-]/g,'').slice(0,180)||'/api/unknown';
  await upsertAdminAlert({
    dedupeKey:'api:failure:'+safePath,category:'api',severity:status>=500?'critical':'warning',
    title:status>=500?'Critical API failure':'API operation needs attention',
    message:'The API returned an unexpected server error for '+safePath+'. Review service logs and request traces.',
    source:'api-error-handler',metadata:{path:safePath,status}
  });
}

export async function recordAdminLoginFailure(ip:string|null) {
  const fingerprint=ip?createHash('sha256').update(ip).digest('hex').slice(0,16):'unknown';
  await upsertAdminAlert({
    dedupeKey:'security:admin-login-failure:'+fingerprint,category:'security',severity:'warning',
    title:'Failed admin sign-in attempt',
    message:'An admin sign-in attempt was rejected. Repeated attempts from the same source are grouped in this incident.',
    source:'admin-authentication',metadata:{sourceFingerprint:fingerprint}
  });
}

export async function recordRateLimitedAuth(route:string,ip:string|null) {
  const fingerprint=ip?createHash('sha256').update(ip).digest('hex').slice(0,16):'unknown';
  const safeRoute=route.replace(/\?.*$/,'').replace(/[^a-zA-Z0-9_./:-]/g,'').slice(0,120)||'/api/auth';
  await upsertAdminAlert({
    dedupeKey:'security:auth-rate-limit:'+safeRoute+':'+fingerprint,category:'security',severity:'warning',
    title:'Repeated authentication requests blocked',
    message:'The API rate limiter blocked repeated authentication or registration requests. Review the authentication logs for this route.',
    source:'authentication-rate-limiter',metadata:{route:safeRoute,sourceFingerprint:fingerprint}
  });
}
