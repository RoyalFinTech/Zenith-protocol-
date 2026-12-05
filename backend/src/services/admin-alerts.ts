import { createHash } from 'node:crypto';
import { pool } from '../db.js';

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
