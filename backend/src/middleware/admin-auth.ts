import type {NextFunction,Request,Response} from 'express';
import {getBearer,HttpError} from '../utils/http.js';
import {requireAdminSession} from '../services/admin-auth.js';

export type AdminRole='super_admin'|'admin'|'finance'|'support'|'compliance'|'operations';
export type AdminPermission=
  |'session.read'|'dashboard.read'|'members.read'|'members.financial.read'|'members.manage'|'purchases.read'|'revenue.read'
  |'withdrawals.read'|'withdrawals.manage'|'matrix.read'|'blockchain.read'
  |'transactions.read'|'notifications.read'|'notifications.manage'|'support.read'|'support.manage'|'audit.read'|'security.manage'|'staff.read'|'staff.manage'|'alerts.read'|'alerts.manage';

declare global {
  namespace Express {
    interface Request { admin?: {id:string;email:string;role:AdminRole} }
  }
}

const ROLE_PERMISSIONS:Record<Exclude<AdminRole,'super_admin'>,ReadonlySet<AdminPermission>>={
  admin:new Set(['session.read','dashboard.read','members.read','members.financial.read','purchases.read','revenue.read','withdrawals.read','matrix.read','blockchain.read','audit.read','alerts.read','alerts.manage','transactions.read','notifications.read','notifications.manage','support.read','support.manage']),
  finance:new Set(['session.read','dashboard.read','purchases.read','revenue.read','withdrawals.read','withdrawals.manage','blockchain.read','audit.read','alerts.read','transactions.read','notifications.read']),
  support:new Set(['session.read','dashboard.read','members.read','purchases.read','alerts.read','notifications.read','notifications.manage','support.read','support.manage']),
  compliance:new Set(['session.read','dashboard.read','members.read','members.financial.read','purchases.read','revenue.read','withdrawals.read','matrix.read','blockchain.read','audit.read','alerts.read','alerts.manage','transactions.read','notifications.read']),
  operations:new Set(['session.read','dashboard.read','purchases.read','withdrawals.read','matrix.read','blockchain.read','alerts.read','alerts.manage','transactions.read','notifications.read'])
};

export function adminPermissionForRoute(method:string,path:string):AdminPermission|null {
  const p=path.replace(/\/+$/,'')||'/';
  if(method==='GET'&&p==='/me') return 'session.read';
  if(method==='POST'&&p==='/logout') return 'session.read';
  if(method==='PATCH'&&p==='/credentials') return 'security.manage';
  if(method==='GET'&&(p==='/staff'||p==='/staff/audit')) return 'staff.read';
  if(method==='PATCH'&&/^\/staff\/[^/]+$/.test(p)) return 'staff.manage';
  if(method==='GET'&&(p==='/overview'||p==='/charts')) return 'dashboard.read';
  if(method==='GET'&&p==='/users') return 'members.read';
  if(method==='GET'&&/^\/users\/[^/]+$/.test(p)) return 'members.read';
  if(method==='PATCH'&&/^\/users\/[^/]+\/access$/.test(p)) return 'members.manage';
  if(method==='GET'&&p==='/transactions') return 'transactions.read';
  if(method==='GET'&&p==='/notifications') return 'notifications.read';
  if(method==='POST'&&p==='/notifications') return 'notifications.manage';
  if(method==='GET'&&(p==='/support-messages'||/^\/support-messages\/[^/]+\/attachments\/[^/]+$/.test(p))) return 'support.read';
  if((method==='PATCH'&&/^\/support-messages\/[^/]+$/.test(p))||(method==='POST'&&/^\/support-messages\/[^/]+\/reply$/.test(p))) return 'support.manage';
  if(method==='GET'&&p==='/purchases') return 'purchases.read';
  if(method==='GET'&&p==='/revenue') return 'revenue.read';
  if(method==='GET'&&p==='/withdrawals') return 'withdrawals.read';
  if((method==='PATCH'&&/^\/withdrawals\/[^/]+\/status$/.test(p))||
     (method==='POST'&&/^\/withdrawals\/[^/]+\/complete$/.test(p))) return 'withdrawals.manage';
  if(method==='GET'&&p==='/matrix') return 'matrix.read';
  if(method==='GET'&&(p==='/chain-evidence'||p==='/chain-health'||p==='/chain-monitor/history'||/^\/chain-transaction\/[^/]+$/.test(p)||/^\/chain-address\/[^/]+\/history$/.test(p))) return 'blockchain.read';
  if(method==='GET'&&p==='/audit') return 'audit.read';
  if(method==='GET'&&p==='/alerts') return 'alerts.read';
  if(method==='GET'&&p==='/alert-assignees') return 'alerts.manage';
  if(method==='PATCH'&&/^\/alerts\/[^/]+$/.test(p)) return 'alerts.manage';
  return null;
}

export function hasAdminPermission(role:AdminRole,permission:AdminPermission):boolean {
  if(role==='super_admin') return true;
  return ROLE_PERMISSIONS[role]?.has(permission)??false;
}

export async function requireAdminPortal(req:Request,_res:Response,next:NextFunction){
  try{
    const token=getBearer(req);
    if(!token) throw new HttpError(401,'Admin authentication required');
    req.admin=await requireAdminSession(token) as Request['admin'];
    if(!req.admin) throw new HttpError(401,'Admin authentication required');
    const permission=adminPermissionForRoute(req.method,req.path);
    if(!permission||!hasAdminPermission(req.admin.role,permission)){
      throw new HttpError(403,'Your staff role does not have permission to perform this action');
    }
    next();
  }catch(e){next(e instanceof HttpError?e:new HttpError(503,'Admin authentication service temporarily unavailable'))}
}