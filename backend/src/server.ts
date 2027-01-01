import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import authRoutes from './routes/auth.js';
import meRoutes from './routes/me.js';
import dashboardRoutes from './routes/dashboard.js';
import walletRoutes from './routes/wallet.js';
import transactionRoutes from './routes/transactions.js';
import adminPortalRoutes from './routes/admin-portal.js';
import publicRoutes from './routes/public.js';
import telegramRoutes from './routes/telegram.js';
import { startTelegramIntegration } from './services/telegram.js';
import { renderReferralPreviewHtml } from './utils/referral-preview.js';
import mutationRoutes from './routes/mutations.js';
import packageRoutes from './routes/packages.js';
import depositRoutes from './routes/deposits.js';
import { env } from './config.js';
import { healthcheck } from './db.js';
import { HttpError } from './utils/http.js';
import { RateLimiterMemory } from 'rate-limiter-flexible';
import { recordApiFailure, recordRateLimitedAuth, startAdminAlertMonitor } from './services/admin-alerts.js';
import { startAutomaticPaymentDetection } from './services/automatic-payment-detection.js';

const app=express();
app.set('trust proxy', 1);
const authRateLimiter = new RateLimiterMemory({ points: 10, duration: 60 });
const verifyRateLimiter = new RateLimiterMemory({ points: 5, duration: 60 });
const registrationRateLimiter = new RateLimiterMemory({ points: 6, duration: 60 });
const pinResetRequestRateLimiter = new RateLimiterMemory({ points: 3, duration: 300 });
const pinResetVerifyRateLimiter = new RateLimiterMemory({ points: 5, duration: 60 });
const availabilityRateLimiter = new RateLimiterMemory({ points: 30, duration: 60 });
const pinRateLimiter = new RateLimiterMemory({ points: 5, duration: 60 });
const adminLoginRateLimiter = new RateLimiterMemory({ points: 5, duration: 300 });
const limitAdminLogin = (limiter: RateLimiterMemory) => async (req: express.Request, _res: express.Response, next: express.NextFunction) => {
  try { await limiter.consume(req.ip ?? 'unknown'); next(); }
  catch { void recordRateLimitedAuth(req.originalUrl,req.ip??null).catch(()=>{}); next(new HttpError(429, 'Too many admin login attempts; please try again later')); }
};

const limitAuth = (limiter: RateLimiterMemory) => async (req: express.Request, _res: express.Response, next: express.NextFunction) => {
  try { await limiter.consume(req.ip ?? 'unknown'); next(); }
  catch { void recordRateLimitedAuth(req.originalUrl,req.ip??null).catch(()=>{}); next(new HttpError(429, 'Too many authentication attempts; please try again shortly')); }
};
app.disable('x-powered-by');
app.use(helmet({
  crossOriginResourcePolicy:{policy:'cross-origin'},
  contentSecurityPolicy:{
    directives:{
      scriptSrc:["'self'", "'unsafe-inline'", 'https://telegram.org'],
      imgSrc:["'self'", 'data:', 'blob:', 'https:'],
      connectSrc:["'self'", 'https:', 'wss:'],
      frameSrc:["'self'", 'https:']
    }
  }
}));
const allowedOrigins=new Set([...env.corsOrigins,process.env.ADMIN_PORTAL_ORIGIN?.trim()].filter((origin):origin is string=>Boolean(origin)));
app.use(cors({origin:(origin,cb)=>{if(!origin||allowedOrigins.has(origin))return cb(null,true);return cb(new Error('CORS origin denied'));},credentials:false,methods:['GET','POST','PUT','PATCH','DELETE','OPTIONS'],allowedHeaders:['Content-Type','Authorization']}));
app.use(express.json({limit:'20mb'}));
app.use((req,_res,next)=>{ if(req.path.startsWith('/api/auth/')) { const body=req.body ?? {}; if(typeof body==='object') { if(typeof body.signature==='string' && body.signature.length>500) return next(new HttpError(400,'Invalid signature')); if(typeof body.address==='string' && body.address.length>64) return next(new HttpError(400,'Invalid address')); } } next(); });
app.get('/health',async(_req,res,next)=>{try{res.json({ok:await healthcheck(),service:'zenit-api',timestamp:new Date().toISOString()})}catch(e){next(e)}});
app.get('/config/public',(_req,res)=>res.json({chainId:env.chainId,chainName:env.chainName,primaryAsset:env.primaryAsset,appOrigin:env.appOrigin,walletConnectProjectId:env.walletConnectProjectId,usdtContractAddress:env.usdtContractAddress,paymentReceiverAddress:env.paymentReceiverAddress || null,whatsappPinRecoveryEnabled:env.whatsappEnabled,push:{enabled:env.pushEnabled,publicKey:env.pushEnabled?env.vapidPublicKey:null},metadata:{name:env.walletConnectMetadataName,description:env.walletConnectMetadataDescription,url:env.appOrigin,icons:[`${env.appOrigin.replace(/\/$/,'')}/zenit-logo.png?v=zenit-official-20260922`]}}));
app.use('/api/auth/register/request', limitAuth(registrationRateLimiter));
app.use('/api/auth/register/check', limitAuth(availabilityRateLimiter));
app.use('/api/auth/demo-launch', limitAuth(authRateLimiter));
app.use('/api/auth/nonce', limitAuth(authRateLimiter));
app.use('/api/auth/review-nonce', limitAuth(authRateLimiter));
app.use('/api/auth/suspension-review', limitAuth(verifyRateLimiter));
app.use('/api/auth/verify', limitAuth(verifyRateLimiter));
app.use('/api/auth/pin/verify', limitAuth(pinRateLimiter));
app.use('/api/auth/pin/setup', limitAuth(pinRateLimiter));
app.use('/api/auth/pin/reset/request', limitAuth(pinResetRequestRateLimiter));
app.use('/api/auth/pin/reset/verify', limitAuth(pinResetVerifyRateLimiter));
app.use('/api/admin-portal/login', limitAdminLogin(adminLoginRateLimiter));
app.use('/api/auth',authRoutes); app.use('/api/public',publicRoutes); app.use('/api/telegram',telegramRoutes); app.use('/api/me',meRoutes); app.use('/api/dashboard',dashboardRoutes); app.use('/api/wallets',walletRoutes); app.use('/api/transactions',transactionRoutes);
// Retire the legacy member-JWT admin API. All administration must use the separate
// admin_users/admin_sessions portal with server-enforced staff permissions.
app.use('/api/admin',(_req,res)=>res.status(410).json({error:'Legacy admin API retired. Use the separate admin portal.'}));
app.use('/api/admin-portal',adminPortalRoutes); app.use('/api/packages',packageRoutes); app.use('/api/deposits',depositRoutes); app.use('/api',mutationRoutes);
const __dirname=path.dirname(fileURLToPath(import.meta.url));
const frontend=path.resolve(__dirname,'../frontend-dist');
// Referral URLs must enter through the same application shell as every other
// visit. The splash is the first visible screen; the welcome screen appears only
// after the splash-ready router runs. Keep the referral code in the query string
// so wallet authentication can attribute it after the user connects.
app.get('/r/:code',(req,res,next)=>{
  const code=String(req.params.code ?? '').trim().toUpperCase();
  if(!/^[A-F0-9]{12}$/.test(code)) return next(new HttpError(404,'Referral invitation not found'));
  const userAgent=String(req.get('user-agent')??'');
  const isPreviewCrawler=/(TelegramBot|Twitterbot|facebookexternalhit|WhatsApp|LinkedInBot|Discordbot|Slackbot|Googlebot|bingbot|Pinterest|vkShare)/i.test(userAgent);
  if(isPreviewCrawler){
    const html=renderReferralPreviewHtml(code,env.appOrigin);
    if(!html) return next(new HttpError(404,'Referral invitation not found'));
    res.setHeader('Vary','User-Agent');
    res.setHeader('Cache-Control','public, max-age=300, s-maxage=300');
    res.type('html').status(200).send(html);
    return;
  }
  res.setHeader('Cache-Control','no-store');
  res.redirect(302,'/?ref='+encodeURIComponent(code)+'&continue=1');
});
app.use((req,res,next)=>{
  if(req.method==='GET'&&(req.path==='/'||req.path==='/index.html'||!path.extname(req.path)||req.path==='/sw.js')){
    res.setHeader('Cache-Control','no-store, no-cache, must-revalidate');
    res.setHeader('Pragma','no-cache');
    res.setHeader('Expires','0');
  }
  next();
});
app.use(express.static(frontend,{index:'index.html',fallthrough:true}));
app.use((req,res,next)=>{if(req.path.startsWith('/api/')||req.path==='/health'||req.path==='/config/public')return next(new HttpError(404,'Route not found'));const index=path.join(frontend,'index.html');res.sendFile(index,err=>err?next(new HttpError(404,'Frontend build not found; run npm run build')):undefined);});
app.use((_req,_res,next)=>next(new HttpError(404,'Route not found')));
app.use((err:unknown,req:express.Request,res:express.Response,_next:express.NextFunction)=>{
 const status=err instanceof HttpError?err.status:500;
 if(status>=500) void recordApiFailure(req.path,status).catch(()=>{});
 res.status(status).json({error:status===500?'Internal server error':(err as Error).message, ...(err instanceof HttpError&&err.details?{details:err.details}: {})});
});

export function createApp() { return app; }

// Only listen when this module is the actual Node entrypoint. Importing the
// application for integration tests must not create an unexpected listener.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  app.listen(env.port, '0.0.0.0',()=>{ startAdminAlertMonitor(); startTelegramIntegration(); startAutomaticPaymentDetection(); console.log(`Zenit API listening on 0.0.0.0:${env.port}`); });
}
