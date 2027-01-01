import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { issueSession } from '../src/services/jwt.js';
import { completeTelegramLink } from '../src/services/telegram.js';
import { adminLogin, hashAdminPassword } from '../src/services/admin-auth.js';
import { createHash, randomBytes, randomInt, randomUUID, scryptSync } from 'node:crypto';
import { privateKeyToAccount } from 'viem/accounts';
import { encodeAbiParameters, encodeEventTopics, erc20Abi, type TransactionReceipt } from 'viem';

const integrationEnvironmentReady = Boolean(process.env.DATABASE_URL && process.env.JWT_SECRET);
const describeProduction = integrationEnvironmentReady ? describe : describe.skip;
const testPrivateKey = `0x${'1'.repeat(64)}` as `0x${string}`;
const testWallet = privateKeyToAccount(testPrivateKey);
const testAddress = testWallet.address;

describeProduction('production API against a real PostgreSQL test database', () => {
  let server: Server;
  let baseUrl: string;
  let database: typeof import('../src/db.js');
  let setDepositChainClientForTests: typeof import('../src/routes/deposits.js').setDepositChainClientForTests;
  let token = '';
  let userId = '';
  const testAccount = () => ({ address: testAddress });

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    const [{ createApp }, db, depositRoutes] = await Promise.all([import('../src/server.js'), import('../src/db.js'), import('../src/routes/deposits.js')]);
    database = db;
    setDepositChainClientForTests = depositRoutes.setDepositChainClientForTests;
    await database.pool.query(`delete from withdrawal_payout_intents where withdrawal_request_id in (select id from withdrawal_requests where user_id in (select id from app_users where wallet_address=$1))`, [testAccount().address]);
    await database.pool.query('delete from app_users where wallet_address=$1', [testAccount().address]);
    const created = await database.pool.query<{id:string}>(
      `insert into app_users(wallet_address,username,display_name,role,referral_code)
       values($1,$2,$3,'Member',$4) returning id`,
      [testAccount().address,'ci_member','CI Integration Member','C1C1AABBEE01']
    );
    userId = created.rows[0]!.id;
    const program = await database.pool.query<{id:string}>(`select id from programs where code='2x4' limit 1`);
    const node = await database.pool.query<{id:string;level:number;position:number}>(`select id,level,position from matrix_nodes where program_id=$1 and status='available' order by position limit 1`, [program.rows[0]!.id]);
    await database.pool.query(`update matrix_nodes set status='active',user_id=$1,activated_at=now() where id=$2`, [userId,node.rows[0]!.id]);
    await database.pool.query(`insert into matrix_memberships(user_id,program_id,node_id,level,position,status) values($1,$2,$3,$4,$5,'active')`, [userId,program.rows[0]!.id,node.rows[0]!.id,node.rows[0]!.level,node.rows[0]!.position]);
    const sessionId = randomUUID();
    await database.pool.query(
      `insert into user_sessions(id,user_id,wallet_address,expires_at) values($1,$2,$3,now()+interval '1 hour')`,
      [sessionId,userId,testAccount().address]
    );
    await database.pool.query(
      `insert into ledger_transactions(user_id,type,amount,asset,status,reference,description)
       values($1,'earned',5,'USDT','completed',$2,'CI integration opening balance')`,
      [userId,`ci:opening-balance:${userId}`]
    );
    token = await issueSession({userId,walletAddress:testAccount().address,role:'Member',sessionId});
    server = createApp().listen(0);
    await new Promise<void>(resolve => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not expose a TCP port');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (database) {
      await database.pool.query(`delete from withdrawal_payout_intents where withdrawal_request_id in (select id from withdrawal_requests where user_id in (select id from app_users where wallet_address=$1))`, [testAccount().address]);
      await database.pool.query('delete from app_users where wallet_address=$1', [testAccount().address]);
      await database.pool.end();
    }
  });

  it('allows browser CORS preflight for the authenticated profile avatar PUT endpoint', async () => {
    const allowedOrigin = (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(',')[0]!.trim();
    const response = await request('/api/me/profile/avatar', {
      method: 'OPTIONS',
      headers: { Origin: allowedOrigin, 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'authorization,content-type' }
    });
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe(allowedOrigin);
    expect(response.headers.get('access-control-allow-methods')).toContain('PUT');
  });

  it('creates a short-lived demo launch ticket and allows it to be redeemed only once', async () => {
    const unauthenticated = await request('/api/auth/demo-launch', { method: 'POST' });
    expect(unauthenticated.status).toBe(401);
    const issued = await request('/api/auth/demo-launch', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    expect(issued.status).toBe(201);
    const issuedBody = await issued.json() as {launchUrl:string;expiresInSeconds:number};
    expect(issuedBody.expiresInSeconds).toBe(90);
    const ticket = new URL(issuedBody.launchUrl).searchParams.get('demo_ticket');
    expect(ticket).toMatch(/^[A-Za-z0-9_-]{40,60}$/);
    const redeem = () => request('/api/auth/demo-launch/redeem', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticket }) });
    const first = await redeem();
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({member:{walletAddress:testAccount().address,displayName:'CI Integration Member',sponsor:null}});
    const replay = await redeem();
    expect(replay.status).toBe(401);
  });

  it('retires the legacy member-token admin API while keeping the separate admin portal available', async () => {
    const response = await request('/api/admin/summary', { headers: { Authorization: `Bearer ${token}` } });
    expect(response.status).toBe(410);
    expect(await response.json()).toMatchObject({ error: 'Legacy admin API retired. Use the separate admin portal.' });
  });

  async function request(path: string, init: RequestInit = {}) {
    return fetch(`${baseUrl}${path}`, init);
  }

  it('returns a complete member transaction statement through bounded pagination', async () => {
    const page=await request('/api/transactions/statement?limit=1&offset=0',{headers:{Authorization:`Bearer ${token}`}});
    expect(page.status).toBe(200);
    const payload=await page.json() as {transactions:Array<{reference:string;amount:string;status:string}>;hasMore:boolean;nextOffset:number};
    expect(payload.transactions).toHaveLength(1);
    expect(payload.transactions[0]).toMatchObject({reference:`ci:opening-balance:${userId}`,status:'completed'});
    expect(Number(payload.transactions[0].amount)).toBe(5);
    const invalid=await request('/api/transactions/statement?limit=1&offset=-1',{headers:{Authorization:`Bearer ${token}`}});
    expect(invalid.status).toBe(400);
  });

  it('saves a validated profile avatar independently and returns it from the member profile API', async () => {
    const avatarDataUrl='data:image/jpeg;base64,/9j/AA==';
    const saved=await request('/api/me/profile/avatar',{method:'PUT',headers:{'content-type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({avatarDataUrl})});
    expect(saved.status).toBe(200);
    const payload=await saved.json() as {saved:boolean;user:{id:string;avatar_url:string}};
    expect(payload.saved).toBe(true);
    expect(payload.user).toMatchObject({id:userId,avatar_url:avatarDataUrl});
    const persisted=await database.pool.query<{avatar_url:string}>('select avatar_url from app_users where id=$1',[userId]);
    expect(persisted.rows[0]?.avatar_url).toBe(avatarDataUrl);
    const invalid=await request('/api/me/profile/avatar',{method:'PUT',headers:{'content-type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({avatarDataUrl:'data:image/png;base64,iVBORw0KGgo='})});
    expect(invalid.status).toBe(400);
  });

  it('keeps historic direct package-payment ledger rows out of reusable deposit balance', async () => {
    await database.pool.query(
      `insert into ledger_transactions(user_id,type,amount,asset,status,reference,description)
       values($1,'deposit',25,'USDT','completed',$2,'Historical direct package payment')`,
      [userId,`ci:historic-package-payment:${userId}`]
    );
    const balanceResponse = await request('/api/deposits/balance', { headers: { Authorization: `Bearer ${token}` } });
    expect(balanceResponse.status).toBe(200);
    expect(await balanceResponse.json()).toMatchObject({
      balance: { deposited: '0', spent: '0', refunded: '0', available: '0' }
    });
    const historyResponse = await request('/api/deposits/intents', { headers: { Authorization: `Bearer ${token}` } });
    expect(historyResponse.status).toBe(200);
    expect(await historyResponse.json()).toMatchObject({ deposits: [] });
  });


  it('requires a submitted transaction hash before deposit confirmation and rejects malformed hashes', async () => {
    const intentId = randomUUID();
    await database.pool.query(`
      insert into deposit_intents(
        id,user_id,amount,asset,chain_id,token_address,sender_wallet_address,receiver_address,status
      ) values($1,$2,'10','USDT',56,$3,$4,$5,'pending')
    `, [intentId,userId,'0x'+'2'.repeat(40),testAddress,'0x'+'3'.repeat(40)]);
    try {
      const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
      const malformed = await request(`/api/deposits/intents/${intentId}/confirm`, {
        method: 'POST', headers, body: JSON.stringify({ txHash: 'not-a-transaction-hash' })
      });
      expect(malformed.status).toBe(400);

      const unsubmitted = await request(`/api/deposits/intents/${intentId}/confirm`, {
        method: 'POST', headers, body: JSON.stringify({ txHash: `0x${'a'.repeat(64)}` })
      });
      expect(unsubmitted.status).toBe(409);
      expect(await unsubmitted.json()).toMatchObject({
        error: 'Submit the matching transaction hash before confirmation'
      });
      const state = await database.pool.query<{status:string;tx_hash:string|null}>(
        `select status,tx_hash from deposit_intents where id=$1`, [intentId]
      );
      expect(state.rows[0]).toMatchObject({ status: 'pending', tx_hash: null });
      const credits = await database.pool.query<{count:string}>(
        `select count(*)::text as count from deposit_ledger_entries where deposit_intent_id=$1 and entry_type='verified_deposit'`,
        [intentId]
      );
      expect(credits.rows[0]?.count).toBe('0');
    } finally {
      await database.pool.query('delete from deposit_intents where id=$1', [intentId]);
    }
  });

  it('verifies a successful BSC USDT receipt and credits the deposit ledger exactly once', async () => {
    const intentId=randomUUID();
    const txHash=`0x${randomBytes(32).toString('hex')}` as `0x${string}`;
    const sender=testAddress;
    const tokenContractAddress=(process.env.USDT_CONTRACT_ADDRESS??'0x55d398326f99059ff775485246999027b3197955') as `0x${string}`;
    const amountRaw=10_000_000_000_000_000_000n;
    const blockHash=`0x${'b'.repeat(64)}` as `0x${string}`;
    const topics=encodeEventTopics({abi:erc20Abi,eventName:'Transfer',args:{from:sender,to:testAddress}});
    const receipt={
      status:'success',transactionHash:txHash,transactionIndex:0,blockHash,blockNumber:100n,
      from:sender,to:tokenContractAddress,cumulativeGasUsed:21000n,gasUsed:21000n,contractAddress:null,
      effectiveGasPrice:1n,logsBloom:`0x${'0'.repeat(512)}`,type:'legacy',
      logs:[{
        address:tokenContractAddress,topics,data:encodeAbiParameters([{type:'uint256'}],[amountRaw]),
        blockNumber:100n,transactionHash:txHash,transactionIndex:0,blockHash,logIndex:4,removed:false
      }]
    } as unknown as TransactionReceipt;
    const requiredConfirmations=Number(process.env.PAYMENT_CONFIRMATIONS??2);
    const fakeClient={
      getTransactionReceipt:async()=>receipt,
      getTransaction:async()=>({to:tokenContractAddress,from:sender,value:0n,chainId:56}),
      getBlockNumber:async()=>100n+BigInt(requiredConfirmations-1),
      readContract:async({functionName}:{functionName:string})=>functionName==='decimals'?18:'USDT'
    };
    await database.pool.query(`
      insert into deposit_intents(
        id,user_id,amount,asset,chain_id,token_address,sender_wallet_address,receiver_address,status,tx_hash
      ) values($1,$2,'10','USDT',56,$3,$4,$5,'pending',$6)
    `,[intentId,userId,tokenContractAddress,sender,testAddress,txHash]);
    try {
      setDepositChainClientForTests(fakeClient as never);
      const headers={authorization:`Bearer ${token}`,'content-type':'application/json'};
      const response=await request(`/api/deposits/intents/${intentId}/confirm`,{
        method:'POST',headers,body:JSON.stringify({txHash})
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({status:'confirmed',depositId:intentId,amount:'10.00000000',asset:'USDT',confirmations:requiredConfirmations});
      const persisted=await database.pool.query<{status:string;confirmations:number;tx_hash:string|null}>(`
        select status,confirmations,tx_hash from deposit_intents where id=$1
      `,[intentId]);
      expect(persisted.rows[0]).toMatchObject({status:'confirmed',confirmations:requiredConfirmations,tx_hash:txHash});
      const credits=await database.pool.query<{count:string;amount:string}>(`
        select count(*)::text as count,coalesce(sum(amount),0)::text as amount
        from deposit_ledger_entries where deposit_intent_id=$1 and entry_type='verified_deposit'
      `,[intentId]);
      expect(credits.rows[0]).toEqual({count:'1',amount:'10.00000000'});
      const repeated=await request(`/api/deposits/intents/${intentId}/confirm`,{
        method:'POST',headers,body:JSON.stringify({txHash})
      });
      expect(repeated.status).toBe(200);
      const afterRepeat=await database.pool.query<{count:string}>(`
        select count(*)::text as count from deposit_ledger_entries
        where deposit_intent_id=$1 and entry_type='verified_deposit'
      `,[intentId]);
      expect(afterRepeat.rows[0]?.count).toBe('1');
    } finally {
      setDepositChainClientForTests();
      await database.pool.query('alter table deposit_ledger_entries disable trigger deposit_ledger_entries_immutable');
      try {
        await database.pool.query('delete from deposit_ledger_entries where deposit_intent_id=$1',[intentId]);
      } finally {
        await database.pool.query('alter table deposit_ledger_entries enable trigger deposit_ledger_entries_immutable');
      }
      await database.pool.query('delete from ledger_transactions where reference=$1',[`deposit:${intentId}:verified`]);
      await database.pool.query(`delete from audit_logs where entity_type='deposit_intent' and entity_id=$1`,[intentId]);
      await database.pool.query('delete from deposit_intents where id=$1',[intentId]);
    }
  });

  it('makes repeated confirmation of an already credited deposit idempotent', async () => {
    const intentId=randomUUID();
    const txHash=`0x${randomBytes(32).toString('hex')}`;
    await database.pool.query(`
      insert into deposit_intents(
        id,user_id,amount,asset,chain_id,token_address,sender_wallet_address,receiver_address,
        status,tx_hash,transfer_log_index,block_number,confirmations,verified_at
      ) values($1,$2,'10','USDT',56,$3,$4,$5,'confirmed',$6,2,123456,2,now())
    `,[intentId,userId,'0x'+'2'.repeat(40),testAddress,'0x'+'3'.repeat(40),txHash]);
    await database.pool.query(`
      insert into deposit_ledger_entries(
        user_id,deposit_intent_id,entry_type,direction,amount,asset,reference,metadata
      ) values($1,$2,'verified_deposit','credit',10,'USDT',$3,'{}'::jsonb)
    `,[userId,intentId,`deposit:${intentId}:credit`]);
    try {
      const headers={authorization:`Bearer ${token}`,'content-type':'application/json'};
      const repeated=await request(`/api/deposits/intents/${intentId}/confirm`,{
        method:'POST',headers,body:JSON.stringify({txHash})
      });
      expect(repeated.status).toBe(200);
      expect(await repeated.json()).toMatchObject({status:'confirmed',depositId:intentId});
      const conflicting=await request(`/api/deposits/intents/${intentId}/confirm`,{
        method:'POST',headers,body:JSON.stringify({txHash:`0x${'f'.repeat(64)}`})
      });
      expect(conflicting.status).toBe(409);
      const credits=await database.pool.query<{count:string}>(`
        select count(*)::text as count from deposit_ledger_entries
        where deposit_intent_id=$1 and entry_type='verified_deposit' and direction='credit'
      `,[intentId]);
      expect(credits.rows[0]?.count).toBe('1');
    } finally {
      // Ledger rows are append-only in production. Disable the immutable trigger
      // only for this disposable CI fixture cleanup, then restore it immediately.
      await database.pool.query('alter table deposit_ledger_entries disable trigger deposit_ledger_entries_immutable');
      try {
        await database.pool.query('delete from deposit_ledger_entries where deposit_intent_id=$1',[intentId]);
      } finally {
        await database.pool.query('alter table deposit_ledger_entries enable trigger deposit_ledger_entries_immutable');
      }
      await database.pool.query('delete from deposit_intents where id=$1',[intentId]);
    }
  });

  it('activates a package atomically from verified deposits and prevents a second spend', async () => {
    const program=(await database.pool.query<{id:string}>(
      `select id from programs where code='2x4' limit 1`
    )).rows[0];
    const packages=(await database.pool.query<{id:string;program_id:string;tier:string;price:string}>(
      `select id,program_id,tier,price from program_packages where program_id=$1 and tier in ('starter','growth','elite') and active=true order by case tier when 'starter' then 1 when 'growth' then 2 else 3 end`,
      [program!.id]
    )).rows;
    const starter=packages.find(x=>x.tier==='starter'),growth=packages.find(x=>x.tier==='growth'),elite=packages.find(x=>x.tier==='elite');
    expect(starter?.id).toBeTruthy();expect(growth?.id).toBeTruthy();expect(elite?.id).toBeTruthy();
    const oldMembership=(await database.pool.query<{package_id:string|null;package_tier:string|null;status:string}>(
      `select package_id,package_tier,status from matrix_memberships where user_id=$1 and program_id=$2 limit 1`,[userId,program!.id]
    )).rows[0];
    expect(oldMembership).toBeTruthy();
    const intentId=randomUUID(),purchaseIds:string[]=[];
    const txHash=`0x${randomBytes(32).toString('hex')}`;
    const authorization={authorization:`Bearer ${token}`,'content-type':'application/json'};
    try{
      await database.pool.query(`update matrix_memberships set package_id=$3,package_tier='starter',status='active'
        where user_id=$1 and program_id=$2`,[userId,program!.id,starter!.id]);
      await database.pool.query(`insert into deposit_intents(
        id,user_id,amount,asset,chain_id,token_address,sender_wallet_address,receiver_address,status,
        tx_hash,transfer_log_index,block_number,confirmations,verified_at
      ) values($1,$2,$3,'USDT',56,$4,$5,$6,'confirmed',$7,0,123456,2,now())`,
      [intentId,userId,growth!.price,'0x'+'2'.repeat(40),testAddress,'0x'+'3'.repeat(40),txHash]);
      await database.pool.query(`insert into deposit_ledger_entries(user_id,deposit_intent_id,entry_type,direction,amount,asset,reference,metadata)
        values($1,$2,'verified_deposit','credit',$3,'USDT',$4,$5::jsonb)`,
        [userId,intentId,growth!.price,`ci:deposit-credit:${intentId}`,JSON.stringify({txHash})]);

      const createPending=async(packageId:string)=>{
        const result=await database.pool.query<{id:string}>(`insert into package_purchases(
          user_id,package_id,amount,asset,status,package_tier,direct_percent,matrix_percent,admin_percent,
          matrix_distribution_rules,funding_source
        )
        select $1,pp.id,pp.price,pp.asset,'pending',pp.tier,e.direct_percent,e.matrix_percent,e.admin_percent,
          coalesce((select jsonb_agg(jsonb_build_object('level',r.level,'percentOfMatrixPool',r.percent_of_matrix_pool) order by r.level)
            from matrix_distribution_rules r where r.package_id=pp.id),'[]'::jsonb),'deposit_balance'
        from program_packages pp join package_economics e on e.package_id=pp.id where pp.id=$2 returning id`,
        [userId,packageId]);
        purchaseIds.push(result.rows[0]!.id);return result.rows[0]!.id;
      };
      const growthPurchase=await createPending(growth!.id);
      const activated=await request(`/api/packages/purchases/${growthPurchase}/activate-from-deposit`,{method:'POST',headers:authorization,body:'{}'});
      expect(activated.status).toBe(200);
      expect(await activated.json()).toMatchObject({status:'confirmed',fundingSource:'deposit_balance'});
      const settled=(await database.pool.query<{status:string;funding_source:string;deposit_balance_debit_entry_id:string|null}>(
        `select status,funding_source,deposit_balance_debit_entry_id from package_purchases where id=$1`,[growthPurchase]
      )).rows[0];
      expect(settled).toMatchObject({status:'confirmed',funding_source:'deposit_balance'});
      expect(settled?.deposit_balance_debit_entry_id).toBeTruthy();

      const retry=await request(`/api/packages/purchases/${growthPurchase}/activate-from-deposit`,{method:'POST',headers:authorization,body:'{}'});
      expect(retry.status).toBe(200);
      const counts=await database.pool.query<{debits:string;available:string}>(
        `select count(*) filter(where entry_type='package_activation')::text as debits,
          coalesce(sum(case when direction='credit' then amount else -amount end),0)::text as available
         from deposit_ledger_entries where user_id=$1`,[userId]
      );
      expect(counts.rows[0]?.debits).toBe('1');
      expect(Number(counts.rows[0]?.available)).toBe(0);

      const historyResponse=await request('/api/deposits/ledger',{headers:authorization});
      expect(historyResponse.status).toBe(200);
      const history=(await historyResponse.json()).entries as Array<{type:string;amount:string;tx_hash:string|null}>;
      expect(history.some(row=>row.type==='verified_deposit'&&row.tx_hash===txHash)).toBe(true);
      expect(history.some(row=>row.type==='package_activation'&&Number(row.amount)<0)).toBe(true);
      const dashboardResponse=await request('/api/dashboard/summary',{headers:authorization});
      expect(dashboardResponse.status).toBe(200);
      const dashboard=await dashboardResponse.json();
      expect(Number(dashboard.depositBalance.available)).toBe(0);
      expect(Number(dashboard.depositBalance.deposited)).toBe(Number(growth!.price));
      expect(Number(dashboard.depositBalance.activation_spent)).toBe(Number(growth!.price));

      const elitePurchase=await createPending(elite!.id);
      const insufficient=await request(`/api/packages/purchases/${elitePurchase}/activate-from-deposit`,{method:'POST',headers:authorization,body:'{}'});
      expect(insufficient.status).toBe(409);
      const eliteState=await database.pool.query<{status:string;debit_count:string}>(
        `select pp.status,(select count(*)::text from deposit_ledger_entries d where d.package_purchase_id=pp.id and d.entry_type='package_activation') debit_count
         from package_purchases pp where pp.id=$1`,[elitePurchase]
      );
      expect(eliteState.rows[0]).toMatchObject({status:'pending',debit_count:'0'});
    }finally{
      await database.pool.query(`update matrix_memberships set package_id=$3,package_tier=$4,status=$5
        where user_id=$1 and program_id=$2`,[userId,program!.id,oldMembership?.package_id??null,oldMembership?.package_tier??null,oldMembership?.status??'active']);
      if(purchaseIds.length){
        await database.pool.query(`update package_purchases set deposit_balance_debit_entry_id=null where id=any($1::uuid[])`,[purchaseIds]);
        await database.pool.query(`delete from platform_revenue_ledger where package_purchase_id=any($1::uuid[])`,[purchaseIds]);
      }
      await database.pool.query('alter table deposit_ledger_entries disable trigger deposit_ledger_entries_immutable');
      await database.pool.query(`delete from deposit_ledger_entries where user_id=$1 and (deposit_intent_id=$2 or package_purchase_id=any($3::uuid[]))`,[userId,intentId,purchaseIds]);
      await database.pool.query('alter table deposit_ledger_entries enable trigger deposit_ledger_entries_immutable');
      await database.pool.query(`delete from deposit_intents where id=$1`,[intentId]);
      if(purchaseIds.length)await database.pool.query(`delete from package_purchases where id=any($1::uuid[])`,[purchaseIds]);
    }
  });

  it('redirects referral links into the splash-first application route while preserving the code', async () => {
    const response = await request('/r/a1b2c3d4e5f6', { redirect: 'manual' });
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('/?ref=A1B2C3D4E5F6&continue=1');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('rejects malformed referral links without rendering a pre-splash welcome page', async () => {
    const response = await request('/r/not-a-valid-code', { redirect: 'manual' });
    expect(response.status).toBe(404);
  });

  async function signedWalletVerification(address: `0x${string}`, privateKey: `0x${string}`, walletHandoffToken?: string, referralCode?: string) {
    const account = privateKeyToAccount(privateKey);
    const nonceResponse = await request('/api/auth/nonce', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ address })
    });
    expect(nonceResponse.status).toBe(200);
    const nonceData = await nonceResponse.json() as { nonce: string; message: string };
    const signature = await account.signMessage({ message: nonceData.message });
    return request('/api/auth/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ address, nonce: nonceData.nonce, signature, walletHandoffToken, referralCode })
    });
  }

  it('allows only an authenticated Super Admin to suspend and reactivate a member with audit and session revocation', async () => {
    const adminId = randomUUID();
    let appealId = '';
    let suspensionNotificationId = '';
    let reviewNonceValue = '';
    const adminEmail = `ci-super-${randomUUID().slice(0,8)}@example.test`;
    const adminPassword = 'CI-Super-Admin-Passphrase-2026!';
    const passwordHash = await hashAdminPassword(adminPassword);
    try {
      await database.pool.query(
        `insert into admin_users(id,email,password_hash,role,is_active) values($1,$2,$3,'super_admin',true)`,
        [adminId,adminEmail,passwordHash]
      );
      const login = await request('/api/admin-portal/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.88' },
        body: JSON.stringify({ email: adminEmail, password: adminPassword })
      });
      expect(login.status).toBe(200);
      const loginData = await login.json() as { token: string };
      const headers = { 'content-type': 'application/json', Authorization: `Bearer ${loginData.token}` };
      const detail = await request(`/api/admin-portal/users/${userId}`, { headers });
      expect(detail.status).toBe(200);
      const detailData = await detail.json() as { member: { id: string; username: string }; summary: { purchase_count: number; membership_count: number }; ledger: unknown[] };
      expect(detailData.member).toMatchObject({ id: userId, username: 'ci_member' });
      expect(detailData.summary.membership_count).toBeGreaterThan(0);
      expect(Array.isArray(detailData.ledger)).toBe(true);
      const suspended = await request(`/api/admin-portal/users/${userId}/access`, {
        method: 'PATCH', headers, body: JSON.stringify({ action: 'suspend', reason: 'CI suspension acceptance test' })
      });
      expect(suspended.status).toBe(200);
      const suspendedData = await suspended.json() as {notificationCreated:boolean};
      expect(suspendedData.notificationCreated).toBe(true);
      const account = await database.pool.query<{account_status:string;suspended_at:Date|null;suspension_reason:string|null}>(
        `select account_status,suspended_at,suspension_reason from app_users where id=$1`, [userId]
      );
      expect(account.rows[0]).toMatchObject({ account_status: 'suspended', suspension_reason: 'CI suspension acceptance test' });
      const suspensionNotice = await database.pool.query<{id:string;message:string}>(
        `select id,message from notifications where user_id=$1 and title='Account suspended' order by created_at desc limit 1`,[userId]
      );
      expect(suspensionNotice.rows[0]?.message).toMatch(/CI suspension acceptance test/);
      suspensionNotificationId = suspensionNotice.rows[0]!.id;

      const reviewChallenge = await request('/api/auth/review-nonce',{
        method:'POST',headers:{'content-type':'application/json','x-forwarded-for':'198.51.100.123'},body:JSON.stringify({address:testAddress})
      });
      expect(reviewChallenge.status).toBe(200);
      const challenge = await reviewChallenge.json() as {nonce:string;message:string};
      reviewNonceValue = challenge.nonce;
      const reviewSignature = await testWallet.signMessage({message:challenge.message});
      const loginWithReviewSignature = await request('/api/auth/verify',{
        method:'POST',headers:{'content-type':'application/json','x-forwarded-for':'198.51.100.123'},
        body:JSON.stringify({address:testAddress,nonce:challenge.nonce,signature:reviewSignature})
      });
      expect(loginWithReviewSignature.status).toBe(400);

      const review = await request('/api/auth/suspension-review',{
        method:'POST',headers:{'content-type':'application/json','x-forwarded-for':'198.51.100.123'},
        body:JSON.stringify({
          address:testAddress,nonce:challenge.nonce,signature:reviewSignature,
          reasonCode:'system_check',
          details:'I believe an automated system check may have suspended my account incorrectly. Please review the account activity and explain the reason.'
        })
      });
      expect(review.status).toBe(201);
      const reviewData = await review.json() as {message:{id:string;subject:string;status:string};token?:string};
      appealId = reviewData.message.id;
      expect(reviewData.message).toMatchObject({subject:'Account suspension review',status:'open'});
      expect(reviewData.token).toBeUndefined();

      const reviewInbox = await request('/api/admin-portal/support-messages?limit=200',{headers});
      expect(reviewInbox.status).toBe(200);
      const reviewInboxData = await reviewInbox.json() as {messages:Array<{id:string;subject:string;message:string}>};
      expect(reviewInboxData.messages.some(item=>item.id===appealId&&item.subject==='Account suspension review'&&item.message.includes('automated system check'))).toBe(true);
      const session = await database.pool.query<{revoked_at:Date|null}>(
        `select revoked_at from user_sessions where user_id=$1 order by created_at desc limit 1`, [userId]
      );
      expect(session.rows[0]?.revoked_at).toBeTruthy();
      const audit = await database.pool.query<{action:string;member_id:string}>(
        `select action,metadata->>'member_id' as member_id from admin_audit_logs where actor_admin_user_id=$1 and action='member.suspended' order by created_at desc limit 1`,
        [adminId]
      );
      expect(audit.rows[0]).toMatchObject({ action: 'member.suspended', member_id: userId });
      const auditTrail = await request('/api/admin-portal/audit', { headers });
      expect(auditTrail.status).toBe(200);
      const auditData = await auditTrail.json() as { logs: Array<{ action: string; entity_id: string | null }> };
      expect(auditData.logs.some(entry => entry.action === 'member.suspended' && entry.entity_id === userId)).toBe(true);
      const reactivated = await request(`/api/admin-portal/users/${userId}/access`, {
        method: 'PATCH', headers, body: JSON.stringify({ action: 'reactivate' })
      });
      expect(reactivated.status).toBe(200);
      const active = await database.pool.query<{account_status:string;suspended_at:Date|null}>(
        `select account_status,suspended_at from app_users where id=$1`, [userId]
      );
      expect(active.rows[0]).toMatchObject({ account_status: 'active', suspended_at: null });
      const renewedId = randomUUID();
      await database.pool.query(`insert into user_sessions(id,user_id,wallet_address,expires_at) values($1,$2,$3,now()+interval '1 hour')`, [renewedId,userId,testAccount().address]);
      token = await issueSession({userId,walletAddress:testAccount().address,role:'Member',sessionId:renewedId});
    } finally {
      if(appealId) await database.pool.query('delete from member_support_messages where id=$1',[appealId]);
      if(reviewNonceValue) await database.pool.query('delete from auth_nonces where nonce=$1',[reviewNonceValue]);
      if(suspensionNotificationId) await database.pool.query('delete from notifications where id=$1',[suspensionNotificationId]);
      await database.pool.query(`update app_users set account_status='active',suspended_at=null,suspension_reason=null where id=$1`, [userId]);
      await database.pool.query(`delete from admin_users where id=$1`, [adminId]);
    }
  });

  it('delivers member feedback to the admin inbox, increments the support count, and returns staff replies to the member', async () => {
    const adminId = randomUUID();
    const adminEmail = `ci-support-${randomUUID().slice(0,8)}@example.test`;
    const adminPassword = 'CI-Support-Admin-Passphrase-2026!';
    const passwordHash = await hashAdminPassword(adminPassword);
    let supportId = '';
    let replyNotificationId = '';
    try {
      await database.pool.query(
        `insert into admin_users(id,email,password_hash,role,is_active) values($1,$2,$3,'super_admin',true)`,
        [adminId,adminEmail,passwordHash]
      );
      const login = await request('/api/admin-portal/login', {
        method:'POST',
        headers:{'content-type':'application/json','x-forwarded-for':'198.51.100.99'},
        body:JSON.stringify({email:adminEmail,password:adminPassword})
      });
      expect(login.status).toBe(200);
      const loginData = await login.json() as {token:string};
      const adminHeaders = {authorization:`Bearer ${loginData.token}`,'content-type':'application/json'};
      const before = await request('/api/admin-portal/notifications',{headers:adminHeaders});
      expect(before.status).toBe(200);
      const beforeCount = Number(((await before.json()) as {counts:{open_messages:number}}).counts.open_messages);

      const pngFixture='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lN8AAAAASUVORK5CYII=';
      const submitted = await request('/api/me/support-messages',{
        method:'POST',
        headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},
        body:JSON.stringify({category:'feedback',subject:'CI support delivery verification',message:'Please review this integration-test feedback and confirm the admin inbox route.',attachments:[{fileName:'support-test.png',mimeType:'image/png',dataBase64:pngFixture}]})
      });
      expect(submitted.status).toBe(201);
      const submittedData = await submitted.json() as {message:{id:string;status:string};attachments:number};
      supportId = submittedData.message.id;
      expect(submittedData.message.status).toBe('open');
      expect(submittedData.attachments).toBe(1);

      const inbox = await request('/api/admin-portal/support-messages?limit=200',{headers:adminHeaders});
      expect(inbox.status).toBe(200);
      const inboxData = await inbox.json() as {messages:Array<{id:string;subject:string;message:string;attachments:Array<{id:string;file_name:string;mime_type:string;byte_size:number}>}>};
      const supportMessage=inboxData.messages.find(item=>item.id===supportId&&item.subject==='CI support delivery verification');
      expect(supportMessage).toBeDefined();
      expect(supportMessage?.attachments).toHaveLength(1);
      expect(supportMessage?.attachments[0]).toMatchObject({file_name:'support-test.png',mime_type:'image/png'});
      const attachment=await request(`/api/admin-portal/support-messages/${supportId}/attachments/${supportMessage!.attachments[0].id}`,{headers:adminHeaders});
      expect(attachment.status).toBe(200);
      expect(attachment.headers.get('content-type')).toContain('image/png');
      expect(Buffer.from(await attachment.arrayBuffer())).toEqual(Buffer.from(pngFixture,'base64'));

      const after = await request('/api/admin-portal/notifications',{headers:adminHeaders});
      const afterCount = Number(((await after.json()) as {counts:{open_messages:number}}).counts.open_messages);
      expect(afterCount).toBe(beforeCount+1);

      const reply = await request(`/api/admin-portal/support-messages/${supportId}/reply`,{
        method:'POST',headers:adminHeaders,body:JSON.stringify({message:'Thank you. Our team has received your feedback and will review it.'})
      });
      expect(reply.status).toBe(201);
      const replyData = await reply.json() as {notification:{id:string}};
      replyNotificationId = replyData.notification.id;

      const memberNotifications = await request('/api/me/notifications?limit=20',{headers:{authorization:`Bearer ${token}`}});
      expect(memberNotifications.status).toBe(200);
      const memberData = await memberNotifications.json() as {notifications:Array<{id:string;title:string;message:string}>};
      expect(memberData.notifications.some(item=>item.id===replyNotificationId&&item.title==='Reply from Zenith Protocol support')).toBe(true);
    } finally {
      if(replyNotificationId) await database.pool.query('delete from notifications where id=$1',[replyNotificationId]);
      if(supportId) await database.pool.query('delete from member_support_messages where id=$1',[supportId]);
      await database.pool.query('delete from admin_users where id=$1',[adminId]);
    }
  });

  it('blocks an existing member session immediately when the account is suspended', async () => {
    const sessionId = randomUUID();
    await database.pool.query(`insert into user_sessions(id,user_id,wallet_address,expires_at) values($1,$2,$3,now()+interval '1 hour')`, [sessionId,userId,testAccount().address]);
    const freshToken = await issueSession({userId,walletAddress:testAccount().address,role:'Member',sessionId});
    await database.pool.query(`update app_users set account_status='suspended' where id=$1`, [userId]);
    try {
      const response = await request('/api/me', { headers: { Authorization: `Bearer ${freshToken}` } });
      expect(response.status).toBe(401);
    } finally {
      await database.pool.query(`update app_users set account_status='active',suspended_at=null,suspension_reason=null where id=$1`, [userId]);
    }
  });

  it('returns 410 for all temporarily disabled WebAuthn authentication routes', async () => {
    const login = await request('/api/auth/webauthn/login/options', { method: 'POST' });
    const enrollment = await request('/api/auth/webauthn/register/options', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    });
    expect(login.status).toBe(410);
    expect(enrollment.status).toBe(410);
    expect((await login.json() as { error: string }).error).toMatch(/temporarily disabled/i);
    expect((await enrollment.json() as { error: string }).error).toMatch(/temporarily disabled/i);
  });

  it('exposes the WhatsApp PIN-recovery capability as a boolean only', async () => {
    const response = await request('/config/public');
    expect(response.status).toBe(200);
    const config = await response.json() as { whatsappPinRecoveryEnabled?: unknown };
    expect(typeof config.whatsappPinRecoveryEnabled).toBe('boolean');
    expect(JSON.stringify(config)).not.toMatch(/MAILERSEND_API_KEY|MAILERSEND_WHATSAPP_FROM|template_id/i);
  });

  it('does not seed a default administrator account', async () => {
    const result = await database.pool.query<{count:number}>(
      `select count(*)::int as count from admin_users where email='admin@zenitprotocol.com'`
    );
    expect(result.rows[0]?.count ?? 0).toBe(0);
  });

  it('stores registration wallet handoffs as short-lived one-time secrets without email verification', async () => {
    const id = randomUUID();
    const handoff = randomBytes(32).toString('base64url');
    const hash = (await import('node:crypto')).createHash('sha256').update(handoff).digest('hex');
    try {
      await database.pool.query(
        `insert into pending_registrations(
          id,username,email,display_name,token_hash,expires_at,verified_at,
          wallet_handoff_token_hash,wallet_handoff_expires_at
        ) values($1,'ci_handoff','ci-handoff@example.test','CI Handoff',$2,now()+interval '30 minutes',now(),$3,now()+interval '10 minutes')`,
        [id, randomBytes(32).toString('hex'), hash]
      );
      const first = await database.pool.query(
        `select id from pending_registrations
         where wallet_handoff_token_hash=$1
           and wallet_handoff_expires_at > now()
           and consumed_at is null
         for update`,
        [hash]
      );
      expect(first.rows[0]?.id).toBe(id);
      await database.pool.query(`update pending_registrations set consumed_at=now() where id=$1`, [id]);
      const second = await database.pool.query(
        `select id from pending_registrations
         where wallet_handoff_token_hash=$1
           and wallet_handoff_expires_at > now()
           and consumed_at is null`,
        [hash]
      );
      expect(second.rows).toHaveLength(0);
    } finally {
      await database.pool.query('delete from pending_registrations where id=$1', [id]);
    }
  });

  it('retires mandatory registration and directs members to wallet-first account creation', async () => {
    const response = await request('/api/auth/register/request', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({})
    });
    expect(response.status).toBe(410);
    expect((await response.json() as { error:string }).error).toMatch(/connect and sign your wallet/i);
  });

  it('does not allow PIN challenges to create member login sessions', async () => {
    const before = await database.pool.query<{count:number}>(
      'select count(*)::int as count from user_sessions where user_id=$1', [userId]
    );
    const verify = await request('/api/auth/pin/verify', {
      method:'POST',
      headers:{'content-type':'application/json'},
      body:JSON.stringify({challengeId:randomUUID(),pin:'4826'})
    });
    const setup = await request('/api/auth/pin/setup', {
      method:'POST',
      headers:{'content-type':'application/json'},
      body:JSON.stringify({challengeId:randomUUID(),pin:'4826'})
    });
    expect(verify.status).toBe(410);
    expect(setup.status).toBe(410);
    const after = await database.pool.query<{count:number}>(
      'select count(*)::int as count from user_sessions where user_id=$1', [userId]
    );
    expect(after.rows[0]?.count).toBe(before.rows[0]?.count);
  });

  it('moves a Telegram companion link to a newly wallet-authenticated member using a fresh single-use pairing token', async () => {
    const previousUserId = randomUUID();
    const previousWallet = `0x${randomBytes(20).toString('hex')}`;
    const chatId = String(700000000 + randomInt(1, 90000000));
    const telegramUserId = String(800000000 + randomInt(1, 90000000));
    const pairingToken = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(pairingToken).digest('hex');
    try {
      await database.pool.query(
        `insert into app_users(wallet_address,username,display_name,role,referral_code)
         values($1,$2,'Previous Telegram Member','Member',$3)`,
        [previousWallet, `ci_tg_${previousUserId.slice(0,8)}`, `T${previousUserId.replaceAll('-','').slice(0,10).toUpperCase()}`]
      );
      const previous = await database.pool.query<{id:string}>(
        'select id from app_users where wallet_address=$1', [previousWallet]
      );
      await database.pool.query(
        `insert into telegram_member_links(user_id,telegram_chat_id,telegram_user_id,telegram_username)
         values($1,$2,$3,'ci_previous')`,
        [previous.rows[0]!.id, chatId, telegramUserId]
      );
      await database.pool.query(
        `insert into telegram_link_tokens(token_hash,user_id,expires_at) values($1,$2,now()+interval '10 minutes')`,
        [tokenHash,userId]
      );

      const linked = await completeTelegramLink(pairingToken, chatId, telegramUserId, 'ci_relinked');
      expect(linked).toEqual({ linked: true, reassigned: true });

      const current = await database.pool.query<{user_id:string;telegram_username:string}>(
        'select user_id,telegram_username from telegram_member_links where telegram_user_id=$1',
        [telegramUserId]
      );
      expect(current.rows).toEqual([{user_id:userId,telegram_username:'ci_relinked'}]);

      const replay = await completeTelegramLink(pairingToken, chatId, telegramUserId, 'ci_relinked');
      expect(replay).toEqual({ linked: false, reassigned: false });
    } finally {
      await database.pool.query('delete from telegram_link_tokens where token_hash=$1',[tokenHash]);
      await database.pool.query('delete from telegram_member_links where telegram_chat_id=$1 or telegram_user_id=$2',[chatId,telegramUserId]);
      await database.pool.query('delete from app_users where wallet_address=$1',[previousWallet]);
    }
  });

  it('resets only the withdrawal PIN and never creates or revokes a wallet session', async () => {
    const challengeId = randomUUID();
    const recoveryCode = '246810';
    const otpHash = createHash('sha256').update(recoveryCode).digest('hex');
    const before = await database.pool.query<{count:number}>(
      'select count(*)::int as count from user_sessions where user_id=$1 and revoked_at is null', [userId]
    );
    await database.pool.query(
      `insert into telegram_member_links(user_id,telegram_chat_id,telegram_user_id,telegram_username)
       values($1,77777777,88888888,'ci_member') on conflict(user_id) do update
       set telegram_chat_id=excluded.telegram_chat_id,telegram_user_id=excluded.telegram_user_id`,
      [userId]
    );
    await database.pool.query(
      `insert into pin_reset_challenges(id,user_id,whatsapp_number,telegram_chat_id,otp_hash,expires_at)
       values($1,$2,null,77777777,$3,now()+interval '10 minutes')`,
      [challengeId,userId,otpHash]
    );
    try {
      const response = await request('/api/auth/pin/reset/verify', {
        method:'POST',
        headers:{'content-type':'application/json',Authorization:`Bearer ${token}`},
        body:JSON.stringify({challengeId,code:recoveryCode,newPin:'5731',confirmation:'5731'})
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({updated:true,purpose:'withdrawal_pin'});
      const after = await database.pool.query<{count:number}>(
        'select count(*)::int as count from user_sessions where user_id=$1 and revoked_at is null', [userId]
      );
      expect(after.rows[0]?.count).toBe(before.rows[0]?.count);
      const savedPin = await database.pool.query<{pin_hash:string|null}>(
        'select pin_hash from app_users where id=$1', [userId]
      );
      expect(savedPin.rows[0]?.pin_hash).toMatch(/^scrypt\$/);
    } finally {
      await database.pool.query('delete from pin_reset_challenges where id=$1',[challengeId]);
      await database.pool.query('delete from telegram_member_links where user_id=$1',[userId]);
      await database.pool.query('update app_users set pin_hash=null where id=$1',[userId]);
    }
  });

  it('issues a wallet-authenticated session immediately for a returning member and preserves the stored transaction PIN', async () => {
    const salt = randomBytes(16).toString('hex');
    const pinHash = `scrypt$${salt}$${scryptSync('4826', salt, 64).toString('hex')}`;
    await database.pool.query('update app_users set pin_hash=$1 where id=$2', [pinHash, userId]);
    const before = await database.pool.query<{count:number}>('select count(*)::int as count from user_sessions where user_id=$1', [userId]);
    try {
      const response = await signedWalletVerification(testAddress as `0x${string}`, testPrivateKey);
      expect(response.status).toBe(200);
      const data = await response.json() as { token?: string; user?: { walletAddress: string } };
      expect(data.token).toBeTruthy();
      expect(data.user?.walletAddress.toLowerCase()).toBe(testAddress.toLowerCase());
      const dashboard = await request('/api/me', { headers: { authorization: `Bearer ${data.token}` } });
      expect(dashboard.status).toBe(200);
      const preservedPin = await database.pool.query<{pin_hash:string}>('select pin_hash from app_users where id=$1', [userId]);
      expect(preservedPin.rows[0]?.pin_hash).toBe(pinHash);
      await database.pool.query('update app_users set pin_hash=null where id=$1', [userId]);
      const noPinWithdrawal = await request('/api/transactions/withdrawals', {
        method:'POST',
        headers:{authorization:`Bearer ${data.token}`,'content-type':'application/json'},
        body:JSON.stringify({amount:'1.5',address:testAddress})
      });
      expect(noPinWithdrawal.status).toBe(428);
      expect(await noPinWithdrawal.json()).toMatchObject({code:'PIN_SETUP_REQUIRED'});
      const pinSetup = await request('/api/auth/pin/change', {
        method:'POST',
        headers:{authorization:`Bearer ${data.token}`,'content-type':'application/json'},
        body:JSON.stringify({pin:'4826',confirmation:'4826'})
      });
      expect(pinSetup.status).toBe(200);
      const rejectedWithdrawal = await request('/api/transactions/withdrawals', {
        method:'POST',
        headers:{authorization:`Bearer ${data.token}`,'content-type':'application/json'},
        body:JSON.stringify({amount:'1.5',address:testAddress,pin:'0000'})
      });
      expect(rejectedWithdrawal.status).toBe(401);
      const protectedWithdrawal = await request('/api/transactions/withdrawals', {
        method:'POST',
        headers:{authorization:`Bearer ${data.token}`,'content-type':'application/json'},
        body:JSON.stringify({amount:'1.5',address:testAddress,pin:'4826'})
      });
      expect(protectedWithdrawal.status).toBe(201);
      const after = await database.pool.query<{count:number}>('select count(*)::int as count from user_sessions where user_id=$1', [userId]);
      expect(after.rows[0]?.count).toBe((before.rows[0]?.count ?? 0) + 1);
      const pendingChallenges = await database.pool.query('select id from pin_challenges where user_id=$1 and used_at is null', [userId]);
      expect(pendingChallenges.rows).toHaveLength(0);
    } finally {
      await database.pool.query('update app_users set pin_hash=null where id=$1', [userId]);
      await database.pool.query("delete from ledger_transactions where user_id=$1 and reference like 'withdrawal:%'", [userId]);
      await database.pool.query('delete from withdrawal_requests where user_id=$1', [userId]);
      await database.pool.query('delete from pin_challenges where user_id=$1', [userId]);
      await database.pool.query('delete from auth_nonces where address=$1', [testAddress]);
    }
  });

  it('creates a wallet-first member without registration and records referral attribution', async () => {
    const unknownPrivateKey = `0x${'2'.repeat(64)}` as `0x${string}`;
    const unknownWallet = privateKeyToAccount(unknownPrivateKey);
    try {
      const [response, concurrentResponse] = await Promise.all([
        signedWalletVerification(unknownWallet.address, unknownPrivateKey, undefined, 'C1C1AABBEE01'),
        signedWalletVerification(unknownWallet.address, unknownPrivateKey, undefined, 'C1C1AABBEE01')
      ]);
      expect(response.status).toBe(200);
      expect(concurrentResponse.status).toBe(200);
      const data = await response.json() as { token?: string; user?: { id:string; username: string|null; email: string|null; walletAddress: string } };
      const concurrentData = await concurrentResponse.json() as { token?: string; user?: { id:string } };
      expect(data.token).toBeTruthy();
      expect(concurrentData.token).toBeTruthy();
      expect(concurrentData.user?.id).toBe(data.user?.id);
      expect(data.user?.username).toBeNull();
      expect(data.user?.email).toBeNull();
      expect(data.user?.walletAddress.toLowerCase()).toBe(unknownWallet.address.toLowerCase());
      const member = await database.pool.query<{id:string;display_name:string|null;referral_code:string}>(`select id,display_name,referral_code from app_users where lower(wallet_address)=lower($1)`, [unknownWallet.address]);
      expect(member.rows).toHaveLength(1);
      expect(member.rows[0]?.display_name).toBeNull();
      expect(member.rows[0]?.referral_code).toMatch(/^[A-F0-9]{12}$/);
      const attribution = await database.pool.query<{referrer_user_id:string;referral_code:string}>(`select referrer_user_id,referral_code from member_referrals where referred_user_id=$1`, [member.rows[0]!.id]);
      expect(attribution.rows).toMatchObject([{referrer_user_id:userId,referral_code:'C1C1AABBEE01'}]);
      const newMemberId=member.rows[0]!.id;
      const referrerDashboard = await request('/api/dashboard/referrals', { headers: { authorization: `Bearer ${token}` } });
      expect(referrerDashboard.status).toBe(200);
      expect((await referrerDashboard.json() as {members:Array<{id:string}>}).members.some(item=>item.id===newMemberId)).toBe(true);
      const team = await request('/api/dashboard/team', { headers: { authorization: `Bearer ${token}` } });
      expect(team.status).toBe(200);
      expect((await team.json() as {team:Array<{id:string}>}).team.some(item=>item.id===newMemberId)).toBe(true);
      const dashboard = await request('/api/me', { headers: { authorization: `Bearer ${data.token}` } });
      expect(dashboard.status).toBe(200);
      const optionalProfile = await request('/api/me/profile', {
        method:'PATCH',
        headers:{authorization:`Bearer ${data.token}`,'content-type':'application/json'},
        body:JSON.stringify({fullName:'Wallet First Member'})
      });
      expect(optionalProfile.status).toBe(200);
      expect((await optionalProfile.json() as {user:{username:string|null;email:string|null;full_name:string}}).user).toMatchObject({username:null,email:null,full_name:'Wallet First Member'});
    } finally {
      await database.pool.query('delete from app_users where lower(wallet_address)=lower($1)', [unknownWallet.address]);
      await database.pool.query('delete from auth_nonces where address=$1', [unknownWallet.address]);
    }
  });

  it('keeps the admin portal separate from member authentication', async () => {
    const denied = await request('/api/admin-portal/overview', { headers: { authorization: `Bearer ${token}` } });
    expect(denied.status).toBe(401);
  });

  it('supports admin login, wrong-password rejection, lockout, and credential revocation', async () => {
    const adminEmail = `ci-admin-${randomUUID()}@example.test`;
    const adminPassword = randomBytes(24).toString('base64url');
    const replacementPassword = randomBytes(24).toString('base64url');
    const passwordHash = await hashAdminPassword(adminPassword);
    const admin = await database.pool.query<{id:string}>(
      `insert into admin_users(email,password_hash,role,is_active) values($1,$2,'super_admin',true) returning id`,
      [adminEmail,passwordHash]
    );
    const adminId = admin.rows[0]!.id;

    try {
      const wrong = await request('/api/admin-portal/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.31' },
        body: JSON.stringify({ email: adminEmail, password: 'definitely-wrong-password' })
      });
      expect(wrong.status).toBe(401);

      const login = await request('/api/admin-portal/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.31' },
        body: JSON.stringify({ email: adminEmail, password: adminPassword })
      });
      expect(login.status).toBe(200);
      const loginData = await login.json() as { token:string; admin:{id:string;email:string} };
      expect(loginData.admin.id).toBe(adminId);

      const me = await request('/api/admin-portal/me', { headers: { authorization: `Bearer ${loginData.token}` } });
      expect(me.status).toBe(200);
      expect((await me.json()).admin.email).toBe(adminEmail);

      const overview = await request('/api/admin-portal/overview', { headers: { authorization: `Bearer ${loginData.token}` } });
      expect(overview.status).toBe(200);

      const credentials = await request('/api/admin-portal/credentials', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${loginData.token}` },
        body: JSON.stringify({ currentPassword: adminPassword, newEmail: adminEmail, newPassword: replacementPassword })
      });
      expect(credentials.status).toBe(204);

      const revoked = await request('/api/admin-portal/me', { headers: { authorization: `Bearer ${loginData.token}` } });
      expect(revoked.status).toBe(401);

      const relogin = await request('/api/admin-portal/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.31' },
        body: JSON.stringify({ email: adminEmail, password: replacementPassword })
      });
      expect(relogin.status).toBe(200);

      await database.pool.query(
        `update admin_users set failed_attempts=0,locked_until=null where id=$1`,
        [adminId]
      );
      for (let i=0;i<4;i++) {
        await expect(adminLogin(adminEmail, 'still-wrong', '127.0.0.1', 'vitest')).rejects.toMatchObject({ status: 401 });
      }
      await expect(adminLogin(adminEmail, 'still-wrong', '127.0.0.1', 'vitest')).rejects.toMatchObject({ status: 401 });
      await expect(adminLogin(adminEmail, replacementPassword, '127.0.0.1', 'vitest')).rejects.toMatchObject({ status: 429 });
    } finally {
      await database.pool.query('delete from admin_users where id=$1', [adminId]);
    }
  });

  it('enforces Super Admin staff lifecycle permissions, revokes changed staff sessions, and audits updates', async () => {
    const rootEmail = `ci-staff-root-${randomUUID()}@example.test`;
    const staffEmail = `ci-staff-user-${randomUUID()}@example.test`;
    const rootPassword = randomBytes(24).toString('base64url');
    const staffPassword = randomBytes(24).toString('base64url');
    const [rootHash,staffHash] = await Promise.all([hashAdminPassword(rootPassword),hashAdminPassword(staffPassword)]);
    const root = await database.pool.query<{id:string}>(`insert into admin_users(email,password_hash,role,is_active) values($1,$2,'super_admin',true) returning id`,[rootEmail,rootHash]);
    const staff = await database.pool.query<{id:string}>(`insert into admin_users(email,password_hash,role,is_active) values($1,$2,'support',true) returning id`,[staffEmail,staffHash]);
    const rootId=root.rows[0]!.id;
    const staffId=staff.rows[0]!.id;
    try {
      const rootLogin=await request('/api/admin-portal/login',{method:'POST',headers:{'content-type':'application/json','x-forwarded-for':'198.51.100.32'},body:JSON.stringify({email:rootEmail,password:rootPassword})});
      expect(rootLogin.status).toBe(200);
      const rootToken=(await rootLogin.json()).token as string;
      const staffLogin=await request('/api/admin-portal/login',{method:'POST',headers:{'content-type':'application/json','x-forwarded-for':'198.51.100.32'},body:JSON.stringify({email:staffEmail,password:staffPassword})});
      expect(staffLogin.status).toBe(200);
      const staffToken=(await staffLogin.json()).token as string;

      const directory=await request('/api/admin-portal/staff',{headers:{authorization:`Bearer ${rootToken}`}});
      expect(directory.status).toBe(200);
      expect((await directory.json()).staff.some((x:{id:string})=>x.id===staffId)).toBe(true);

      const denied=await request('/api/admin-portal/staff',{headers:{authorization:`Bearer ${staffToken}`}});
      expect(denied.status).toBe(403);

      const rootAssignment=await request(`/api/admin-portal/staff/${staffId}`,{method:'PATCH',headers:{'content-type':'application/json',authorization:`Bearer ${rootToken}`},body:JSON.stringify({role:'super_admin'})});
      expect(rootAssignment.status).toBe(400);
      const lastRootDemotion=await request(`/api/admin-portal/staff/${rootId}`,{method:'PATCH',headers:{'content-type':'application/json',authorization:`Bearer ${rootToken}`},body:JSON.stringify({role:'support'})});
      expect(lastRootDemotion.status).toBe(409);

      const update=await request(`/api/admin-portal/staff/${staffId}`,{method:'PATCH',headers:{'content-type':'application/json',authorization:`Bearer ${rootToken}`},body:JSON.stringify({role:'finance'})});
      expect(update.status).toBe(200);
      expect((await update.json()).staff.role).toBe('finance');

      const revoked=await request('/api/admin-portal/me',{headers:{authorization:`Bearer ${staffToken}`}});
      expect(revoked.status).toBe(401);

      const audit=await request('/api/admin-portal/staff/audit',{headers:{authorization:`Bearer ${rootToken}`}});
      expect(audit.status).toBe(200);
      expect((await audit.json()).logs.some((x:{target_email:string;action:string})=>x.target_email===staffEmail&&x.action==='staff.account_updated')).toBe(true);
    } finally {
      await database.pool.query('delete from admin_users where id=any($1::uuid[])',[[rootId,staffId]]);
    }
  });

  it('serves bounded admin analytics chart periods and rejects unsupported ranges', async () => {
    const email=`ci-chart-admin-${randomUUID()}@example.test`;
    const password=randomBytes(24).toString('base64url');
    const hash=await hashAdminPassword(password);
    const inserted=await database.pool.query<{id:string}>(`insert into admin_users(email,password_hash,role,is_active) values($1,$2,'super_admin',true) returning id`,[email,hash]);
    try {
      const login=await request('/api/admin-portal/login',{method:'POST',headers:{'content-type':'application/json','x-forwarded-for':'198.51.100.34'},body:JSON.stringify({email,password})});
      expect(login.status).toBe(200);
      const authorization={authorization:`Bearer ${(await login.json()).token as string}`};
      const seven=await request('/api/admin-portal/charts?days=7',{headers:authorization});
      expect(seven.status).toBe(200);
      const sevenData=await seven.json() as {periodDays:number;dailyRevenue:unknown[]};
      expect(sevenData.periodDays).toBe(7);
      expect(Array.isArray(sevenData.dailyRevenue)).toBe(true);
      const year=await request('/api/admin-portal/charts?days=365',{headers:authorization});
      expect(year.status).toBe(200);
      expect((await year.json()).periodDays).toBe(365);
      const invalid=await request('/api/admin-portal/charts?days=14',{headers:authorization});
      expect(invalid.status).toBe(400);
    } finally {
      await database.pool.query('delete from admin_users where id=$1',[inserted.rows[0]!.id]);
    }
  });

  it('supports authenticated notification reads and admin withdrawal transition guards', async () => {
    const authorization = { authorization: `Bearer ${token}` };
    const reservedBefore=await request('/api/dashboard/summary',{headers:authorization});
    expect(reservedBefore.status).toBe(200);
    const reservedBeforeData=await reservedBefore.json() as {earnings:{reserved:string}};

    const notificationInsert=await database.pool.query<{id:string}>(`
      insert into notifications(user_id,title,message) values($1,'CI notification','Notification regression test') returning id
    `,[userId]);
    const notifications = await request('/api/me/notifications', { headers: authorization });
    expect(notifications.status).toBe(200);
    expect((await notifications.json()).notifications.some((x:{id:string})=>x.id===notificationInsert.rows[0]!.id)).toBe(true);
    const marked=await request(`/api/me/notifications/${notificationInsert.rows[0]!.id}/read`,{method:'PATCH',headers:authorization});
    expect(marked.status).toBe(200);
    expect((await database.pool.query<{read_at:Date|null}>(`select read_at from notifications where id=$1`,[notificationInsert.rows[0]!.id])).rows[0]?.read_at).not.toBeNull();

    const adminEmail = `ci-withdrawal-admin-${randomUUID()}@example.test`;
    const adminPassword = randomBytes(24).toString('base64url');
    const passwordHash = await hashAdminPassword(adminPassword);
    const admin = await database.pool.query<{id:string}>(`insert into admin_users(email,password_hash,role,is_active) values($1,$2,'super_admin',true) returning id`, [adminEmail,passwordHash]);
    const adminId = admin.rows[0]!.id;
    try {
      const withdrawal = await database.pool.query<{id:string}>(`
        insert into withdrawal_requests(user_id,amount,service_fee,payout_amount,asset,destination_address,status)
        values($1,1.25,1,0.25,'USDT',$2,'pending') returning id
      `, [userId,testAddress]);
      const reservedWithdrawal = await database.pool.query<{id:string}>(`
        insert into withdrawal_requests(user_id,amount,service_fee,payout_amount,asset,destination_address,status)
        values($1,0.75,0,0.75,'USDT',$2,'pending') returning id
      `, [userId,testAddress]);
      await database.pool.query(`
        insert into ledger_transactions(user_id,type,amount,asset,status,reference,description)
        values($1,'withdrawal',0.75,'USDT','pending',$2,'CI reserved withdrawal')
      `, [userId,`withdrawal:${reservedWithdrawal.rows[0]!.id}`]);
      const login = await request('/api/admin-portal/login', {
        method:'POST', headers:{'content-type':'application/json','x-forwarded-for':'198.51.100.33'},
        body:JSON.stringify({email:adminEmail,password:adminPassword})
      });
      expect(login.status).toBe(200);
      const adminToken=(await login.json()).token as string;

      const approved=await request(`/api/admin-portal/withdrawals/${withdrawal.rows[0]!.id}/status`,{
        method:'PATCH',headers:{authorization:`Bearer ${adminToken}`,'content-type':'application/json'},
        body:JSON.stringify({status:'approved'})
      });
      expect(approved.status).toBe(409);

      const goodApproval=await request(`/api/admin-portal/withdrawals/${reservedWithdrawal.rows[0]!.id}/status`,{
        method:'PATCH',headers:{authorization:`Bearer ${adminToken}`,'content-type':'application/json'},
        body:JSON.stringify({status:'approved'})
      });
      expect(goodApproval.status).toBe(200);
      const reservedSummary=await request('/api/dashboard/summary',{headers:authorization});
      expect(reservedSummary.status).toBe(200);
      const reservedAfterData=await reservedSummary.json() as {earnings:{reserved:string}};
      expect(Number(reservedAfterData.earnings.reserved)-Number(reservedBeforeData.earnings.reserved)).toBeCloseTo(0.75,8);
      const doubleSpendAttempt=await request('/api/transactions/withdrawals',{
        method:'POST',headers:{...authorization,'content-type':'application/json'},
        body:JSON.stringify({amount:'5.5',address:testAddress})
      });
      expect(doubleSpendAttempt.status).toBe(409);
      const processing=await request(`/api/admin-portal/withdrawals/${reservedWithdrawal.rows[0]!.id}/status`,{
        method:'PATCH',headers:{authorization:`Bearer ${adminToken}`,'content-type':'application/json'},
        body:JSON.stringify({status:'processing'})
      });
      expect(processing.status).toBe(200);

      // A prepared or submitted payout may already have been broadcast. Admin
      // rejection/failure must not release its reservation until on-chain
      // reconciliation has resolved the payout intent.
      for (const scenario of [
        { status:'prepared', withdrawalStatus:'pending', nextStatus:'rejected', nonce:'9191' },
        { status:'submitted', withdrawalStatus:'processing', nextStatus:'failed', nonce:'9192' }
      ] as const) {
        const guardedWithdrawal=(await database.pool.query<{id:string}>(`
          insert into withdrawal_requests(user_id,amount,service_fee,payout_amount,asset,destination_address,status)
          values($1,1.25,1,0.25,'USDT',$2,$3) returning id
        `,[userId,testAddress,scenario.withdrawalStatus])).rows[0]!;
        await database.pool.query(`
          insert into ledger_transactions(user_id,type,amount,asset,status,reference,description)
          values($1,'withdrawal',1.25,'USDT','pending',$2,'CI guarded payout reservation')
        `,[userId,`withdrawal:${guardedWithdrawal.id}`]);
        const payoutIntent=(await database.pool.query<{id:string}>(`
          insert into withdrawal_payout_intents(
            withdrawal_request_id,admin_user_id,sender_address,recipient_address,chain_id,nonce,
            token_address,token_decimals,amount,amount_raw,calldata,gas_estimate,gas_price_wei,status
          ) values($1,$2,$3,$3,56,$4,$3,18,0.25,250000000000000000,
            '0xa9059cbb',21000,1000000000,$5) returning id
        `,[guardedWithdrawal.id,adminId,testAddress,scenario.nonce,scenario.status])).rows[0]!;

        const blockedTransition=await request(`/api/admin-portal/withdrawals/${guardedWithdrawal.id}/status`,{
          method:'PATCH',headers:{authorization:`Bearer ${adminToken}`,'content-type':'application/json'},
          body:JSON.stringify({status:scenario.nextStatus,reason:'CI payout intent safety guard'})
        });
        expect(blockedTransition.status).toBe(409);
        expect((await blockedTransition.json()).error).toMatch(/payout intent is prepared or submitted/i);
        const guardedState=(await database.pool.query<{withdrawal_status:string;intent_status:string;ledger_status:string}>(`
          select w.status as withdrawal_status,pi.status as intent_status,lt.status as ledger_status
          from withdrawal_requests w
          join withdrawal_payout_intents pi on pi.withdrawal_request_id=w.id
          join ledger_transactions lt on lt.reference='withdrawal:'||w.id::text and lt.type='withdrawal'
          where w.id=$1 and pi.id=$2
        `,[guardedWithdrawal.id,payoutIntent.id])).rows[0];
        expect(guardedState).toEqual({withdrawal_status:scenario.withdrawalStatus,intent_status:scenario.status,ledger_status:'pending'});
      }

      const rejected=await request(`/api/admin-portal/withdrawals/${withdrawal.rows[0]!.id}/status`,{
        method:'PATCH',headers:{authorization:`Bearer ${adminToken}`,'content-type':'application/json'},
        body:JSON.stringify({status:'rejected',reason:'CI test rejection'})
      });
      expect(rejected.status).toBe(200);
      const final=(await database.pool.query<{status:string}>(`select status from withdrawal_requests where id=$1`,[withdrawal.rows[0]!.id])).rows[0];
      expect(final?.status).toBe('rejected');
    } finally {
      await database.pool.query(`delete from ledger_transactions where user_id=$1 and reference like 'withdrawal:%'`,[userId]);
      await database.pool.query('delete from notifications where user_id=$1',[userId]);
      await database.pool.query('delete from withdrawal_payout_intents where withdrawal_request_id in (select id from withdrawal_requests where user_id=$1)',[userId]);
      await database.pool.query('delete from withdrawal_requests where user_id=$1',[userId]);
      await database.pool.query('delete from admin_users where id=$1',[adminId]);
    }
  });

  it('exposes authenticated device push capability without allowing unauthenticated subscription writes', async () => {
    const unauthenticatedTest = await request('/api/me/push/test', { method:'POST' });
    expect(unauthenticatedTest.status).toBe(401);

    const authorization = { authorization: `Bearer ${token}` };
    const pushConfig = await request('/api/me/push/config', { headers: authorization });
    expect(pushConfig.status).toBe(200);
    const pushData = await pushConfig.json() as { enabled:boolean; publicKey:string|null };
    expect(typeof pushData.enabled).toBe('boolean');
    if (!pushData.enabled) {
      const disabled = await request('/api/me/push/subscriptions', {
        method:'POST',
        headers:{...authorization,'content-type':'application/json'},
        body:JSON.stringify({subscription:{endpoint:'https://push.example.test/subscription',keys:{p256dh:'bad',auth:'bad'}}})
      });
      expect(disabled.status).toBe(503);
    }
    const unauthenticated = await request('/api/me/push/subscriptions', {
      method:'POST',
      headers:{'content-type':'application/json'},
      body:JSON.stringify({subscription:{endpoint:'https://push.example.test/subscription',keys:{p256dh:'bad',auth:'bad'}}})
    });
    expect(unauthenticated.status).toBe(401);
  });

  it('locks the canonical package catalog and 20/70/10 settlement economics', async () => {
    const expected = {
      '2x4-starter': { price:'10.00000000', tier:'starter', direct:'20.0000', matrix:'70.0000', admin:'10.0000', distribution:[30,25,25,20] },
      '2x4-growth':  { price:'25.00000000', tier:'growth',  direct:'20.0000', matrix:'70.0000', admin:'10.0000', distribution:[30,25,25,20] },
      '2x4-elite':   { price:'50.00000000', tier:'elite',   direct:'20.0000', matrix:'70.0000', admin:'10.0000', distribution:[30,25,25,20] },
      '2x6-starter': { price:'30.00000000', tier:'starter', direct:'20.0000', matrix:'70.0000', admin:'10.0000', distribution:[30,20,15,10,10,15] },
      '2x6-growth':  { price:'60.00000000', tier:'growth',  direct:'20.0000', matrix:'70.0000', admin:'10.0000', distribution:[30,20,15,10,10,15] },
      '2x6-elite':   { price:'120.00000000',tier:'elite',   direct:'20.0000', matrix:'70.0000', admin:'10.0000', distribution:[30,20,15,10,10,15] }
    } as const;

    const result = await database.pool.query<{
      code:string;
      tier:string;
      price:string|null;
      entry_amount:string;
      direct_percent:string;
      matrix_percent:string;
      admin_percent:string;
      distribution:number[];
    }>(`
      select pp.code,pp.tier,pp.price::text,pe.entry_amount::text,
             pe.direct_percent::text,pe.matrix_percent::text,pe.admin_percent::text,
             coalesce(array_agg(r.percent_of_matrix_pool order by r.level), '{}'::numeric[])::numeric[] as distribution
      from program_packages pp
      join package_economics pe on pe.package_id=pp.id
      left join matrix_distribution_rules r on r.package_id=pp.id
      where pp.code = any($1::text[])
      group by pp.code,pp.tier,pp.price,pe.entry_amount,pe.direct_percent,pe.matrix_percent,pe.admin_percent
      order by pp.code
    `, [Object.keys(expected)]);

    expect(result.rows).toHaveLength(6);
    const availability = await database.pool.query<{active:boolean;packages_active:boolean}>(`
      select p.active, bool_and(pp.active) as packages_active
      from programs p join program_packages pp on pp.program_id=p.id
      where p.code='2x6' group by p.id
    `);
    expect(availability.rows[0]).toEqual({active:false,packages_active:false});
    for (const row of result.rows) {
      const item = expected[row.code as keyof typeof expected];
      expect(item).toBeTruthy();
      expect(row.tier).toBe(item.tier);
      expect(row.price).toBe(item.price);
      expect(row.entry_amount).toBe(item.price);
      expect(row.direct_percent).toBe(item.direct);
      expect(row.matrix_percent).toBe(item.matrix);
      expect(row.admin_percent).toBe(item.admin);
      expect(row.distribution.map(Number)).toEqual(item.distribution);
      expect(row.distribution.reduce((sum, value) => sum + Number(value), 0)).toBe(100);
    }
  });

  it('expires only abandoned package activations and preserves submitted transaction attempts', async () => {
    const packageRows = (await database.pool.query<{id:string;code:string}>(
      `select id,code from program_packages where code in ('2x4-starter','2x4-growth') order by code`
    )).rows;
    const starter = packageRows.find(row => row.code === '2x4-starter');
    const second = packageRows.find(row => row.code === '2x4-growth');
    expect(starter?.id).toBeTruthy();
    expect(second?.id).toBeTruthy();

    const abandoned = await database.pool.query<{id:string}>(
      `insert into package_purchases(
         user_id,package_id,amount,asset,status,created_at,
         package_tier,direct_percent,matrix_percent,admin_percent,matrix_distribution_rules
       ) values($1,$2,10,'USDT','pending',now()-interval '4 hours','starter',20,70,10,'[]'::jsonb)
       returning id`,
      [userId,starter!.id]
    );
    const submittedHash = `0x${'a'.repeat(64)}`;
    const submitted = await database.pool.query<{id:string}>(
      `insert into package_purchases(
         user_id,package_id,amount,asset,status,payment_tx_hash,
         package_tier,direct_percent,matrix_percent,admin_percent,matrix_distribution_rules
       ) values($1,$2,25,'USDT','pending',$3,'growth',20,70,10,'[]'::jsonb)
       returning id`,
      [userId,second!.id,submittedHash]
    );

    try {
      const authorization = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
      const list = await request('/api/packages/purchases?limit=20', { headers: authorization });
      expect(list.status).toBe(200);
      const purchases = (await list.json()).purchases as Array<{id:string;activation_expires_at:string|null}>;
      const abandonedRow = purchases.find(row => row.id === abandoned.rows[0]!.id);
      const submittedRow = purchases.find(row => row.id === submitted.rows[0]!.id);
      expect(abandonedRow?.activation_expires_at).toBeTruthy();
      expect(new Date(abandonedRow!.activation_expires_at!).getTime()).toBeLessThan(Date.now());
      expect(submittedRow?.activation_expires_at).toBeNull();

      const expired = await request(`/api/packages/purchases/${abandoned.rows[0]!.id}/expire`, {
        method:'POST', headers:authorization, body:'{}'
      });
      expect(expired.status).toBe(200);
      expect(await expired.json()).toMatchObject({status:'expired',purchase:{status:'cancelled'}});

      const protectedAttempt = await request(`/api/packages/purchases/${submitted.rows[0]!.id}/expire`, {
        method:'POST', headers:authorization, body:'{}'
      });
      expect(protectedAttempt.status).toBe(409);
      const final = await database.pool.query<{status:string}>(
        `select status from package_purchases where id=$1`,[submitted.rows[0]!.id]
      );
      expect(final.rows[0]?.status).toBe('pending');
    } finally {
      await database.pool.query('delete from package_purchases where id=any($1::uuid[])',[[abandoned.rows[0]!.id,submitted.rows[0]!.id]]);
    }
  });

  it('makes package confirmation retries idempotent to the recorded transaction hash', async () => {
    const packageRow = (await database.pool.query<{id:string}>(
      `select id from program_packages where code='2x4-starter' limit 1`
    )).rows[0];
    expect(packageRow?.id).toBeTruthy();

    const recordedTx = `0x${'1'.repeat(64)}`;
    const differentTx = `0x${'2'.repeat(64)}`;
    const purchase = await database.pool.query<{id:string}>(
      `insert into package_purchases(
         user_id,package_id,amount,asset,status,payment_tx_hash,confirmed_at,
         package_tier,direct_percent,matrix_percent,admin_percent,matrix_distribution_rules
       )
       values($1,$2,10,'USDT','confirmed',$3,now(),'starter',20,70,10,'[]'::jsonb)
       returning id`,
      [userId,packageRow!.id,recordedTx]
    );

    try {
      const authorization = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
      const sameHash = await request(`/api/packages/purchases/${purchase.rows[0]!.id}/confirm`, {
        method:'POST',
        headers:authorization,
        body:JSON.stringify({txHash:recordedTx})
      });
      expect(sameHash.status).toBe(200);

      const differentHash = await request(`/api/packages/purchases/${purchase.rows[0]!.id}/confirm`, {
        method:'POST',
        headers:authorization,
        body:JSON.stringify({txHash:differentTx})
      });
      expect(differentHash.status).toBe(409);

      await expect(
        database.pool.query(
          `update package_purchases set amount=11 where id=$1`,
          [purchase.rows[0]!.id]
        )
      ).rejects.toThrow('Package purchase settlement economics snapshot is immutable');

      await expect(
        database.pool.query(
          `update package_purchases set direct_percent=21 where id=$1`,
          [purchase.rows[0]!.id]
        )
      ).rejects.toThrow('Package purchase settlement economics snapshot is immutable');
    } finally {
      await database.pool.query('delete from package_purchases where id=$1',[purchase.rows[0]!.id]);
    }
  });

  it('serves health and public configuration', async () => {
    const [health, config] = await Promise.all([request('/health'), request('/config/public')]);
    expect(health.status).toBe(200);
    expect((await health.json()).ok).toBe(true);
    expect(config.status).toBe(200);
    expect((await config.json()).chainId).toBe(56);
  });

  it('issues a nonce challenge', async () => {
    const challenge = await request('/api/auth/nonce', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ address: testAccount().address.toLowerCase() })
    });
    expect(challenge.status).toBe(200);
    const challengeData = await challenge.json() as { nonce: string; message: string; address: string };
    expect(challengeData.nonce).toBeTruthy();
    expect(challengeData.message).toContain('Sign in to Zenit Protocol.');
    expect(challengeData.address).toBe(testAccount().address);
  });

  it('rejects malformed wallet verification requests', async () => {
    const invalid = await request('/api/auth/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ address: testAccount().address, nonce: 'missing', signature: '0x1234' })
    });
    expect(invalid.status).toBe(400);
  });

  it('reads and updates the authenticated profile, persisted preferences, and optional PIN status', async () => {
    const authorization = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
    const profileBefore = await request('/api/me', { headers: authorization });
    expect(profileBefore.status).toBe(200);
    expect((await profileBefore.json()).user.has_pin).toBe(false);
    expect((await request('/api/me/profile', { method: 'PATCH', headers: authorization, body: JSON.stringify({ username: 'ci_profile_member', displayName: 'Production Test Member' }) })).status).toBe(200);
    const preferences = await request('/api/me/preferences', { method: 'PATCH', headers: authorization, body: JSON.stringify({ theme: 'light', compactDensity: false, activityNotifications: true, reducedMotion: true }) });
    expect(preferences.status).toBe(200);
    expect((await preferences.json()).preference.theme).toBe('light');

    const unauthenticatedPin = await request('/api/auth/pin/change', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '4826', confirmation: '4826' })
    });
    expect(unauthenticatedPin.status).toBe(401);
    const malformedPin = await request('/api/auth/pin/change', {
      method: 'POST', headers: authorization,
      body: JSON.stringify({ pin: '482', confirmation: '482' })
    });
    expect(malformedPin.status).toBe(400);
    const pinSaved = await request('/api/auth/pin/change', {
      method: 'POST', headers: authorization,
      body: JSON.stringify({ pin: '4826', confirmation: '4826' })
    });
    expect(pinSaved.status).toBe(200);
    expect((await pinSaved.json()).updated).toBe(true);
    const profileAfter = await request('/api/me', { headers: authorization });
    expect((await profileAfter.json()).user.has_pin).toBe(true);
  });

  it('blocks every production 2x6 activation path while preserving the future package definitions', async () => {
    const authorization = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
    const catalog = await request('/api/packages/catalog', { headers: authorization });
    expect(catalog.status).toBe(200);
    const packages = (await catalog.json()).packages as Array<{code:string}>;
    expect(packages.every(item => !item.code.startsWith('2x6-'))).toBe(true);

    const matrix = await request('/api/dashboard/matrix/2x6', { headers: authorization });
    expect(matrix.status).toBe(423);
    expect(await matrix.json()).toMatchObject({code:'PROGRAM_COMING_SOON'});

    const activation = await request('/api/packages/purchases', {
      method:'POST', headers:authorization,
      body:JSON.stringify({packageCode:'2x6-starter',fundingSource:'deposit_balance'})
    });
    expect(activation.status).toBe(409);
    expect((await activation.json()).error).toMatch(/2×6 Matrix is coming soon/i);

    const packageRow = await database.pool.query<{id:string}>(
      `select id from program_packages where code='2x6-starter' limit 1`
    );
    expect(packageRow.rows[0]?.id).toBeTruthy();
    await expect(database.pool.query(`
      insert into package_purchases(
        user_id,package_id,amount,asset,status,package_tier,
        direct_percent,matrix_percent,admin_percent,matrix_distribution_rules
      ) values($1,$2,30,'USDT','pending','starter',20,70,10,'[]'::jsonb)
    `,[userId,packageRow.rows[0]!.id])).rejects.toThrow(/2x6 Matrix is coming soon/i);
  });

  it('enforces authenticated ownership for wallet, matrix, transactions, and withdrawals', async () => {
    const authorization = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
    expect((await request('/api/wallets/bind', { method: 'POST', headers: authorization, body: JSON.stringify({ address: testAccount().address.toLowerCase() }) })).status).toBe(201);
    expect((await request('/api/wallets', { headers: authorization })).status).toBe(200);
    expect((await request('/api/dashboard/matrix/2x4', { headers: authorization })).status).toBe(200);
    expect((await request('/api/transactions', { headers: authorization })).status).toBe(200);
    const catalog = await request('/api/packages/catalog', { headers: authorization });
    expect(catalog.status).toBe(200);
    const packages = (await catalog.json()).packages as Array<{code:string;price:string|null}>;
    expect(packages.find(x => x.code === '2x4-starter')?.price).toBe('10.00000000');
    expect(packages.some(x => x.code.startsWith('2x6-'))).toBe(false);
    expect((await request('/api/transactions/withdrawals', { method: 'POST', headers: authorization, body: JSON.stringify({ amount: '1.5', address: testAccount().address, pin: '4826' }) })).status).toBe(201);
    const summaryAfterWithdrawal=await request('/api/dashboard/summary',{headers:authorization});
    expect(summaryAfterWithdrawal.status).toBe(200);
    expect((await summaryAfterWithdrawal.json()).earnings.pending).toBe('0');
    await database.pool.query(`update matrix_memberships set status='completed' where user_id=$1 and program_id=(select id from programs where code='2x4')`, [userId]);
    const inactiveWithdrawal = await request('/api/transactions/withdrawals', { method: 'POST', headers: authorization, body: JSON.stringify({ amount: '1.5', address: testAccount().address, pin: '4826' }) });
    expect(inactiveWithdrawal.status).toBe(409);
    await database.pool.query(`update matrix_memberships set status='active' where user_id=$1 and program_id=(select id from programs where code='2x4')`, [userId]);
    const overdraw = await request('/api/transactions/withdrawals', {
      method: 'POST',
      headers: authorization,
      body: JSON.stringify({ amount: '4', address: testAccount().address, pin: '4826' })
    });
    expect(overdraw.status).toBe(409);
    expect((await request('/api/wallets', { headers: { authorization: 'Bearer malformed' } })).status).toBe(401);
  });

  it('revokes the server-side session at logout', async () => {
    const authorization = { authorization: `Bearer ${token}` };
    expect((await request('/api/auth/logout', { method: 'POST', headers: authorization })).status).toBe(204);
    expect((await request('/api/me', { headers: authorization })).status).toBe(401);
  });

  it('rejects a session whose database expiry has elapsed', async () => {
    const sessionId = randomUUID();
    await database.pool.query(
      `insert into user_sessions(id,user_id,wallet_address,expires_at) values($1,$2,$3,now()+interval '1 hour')`,
      [sessionId,userId,testAccount().address]
    );
    const expiredToken = await issueSession({userId,walletAddress:testAccount().address,role:'Member',sessionId});
    await database.pool.query(`update user_sessions set expires_at=now()-interval '1 minute' where id=$1`, [sessionId]);
    expect((await request('/api/me', { headers: { authorization: `Bearer ${expiredToken}` } })).status).toBe(401);
  });

  it('rate limits nonce issuance', async () => {
    const responses = await Promise.all(Array.from({ length: 11 }, () => request('/api/auth/nonce', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: testAccount().address }) })));
    expect(responses.some(response => response.status === 429)).toBe(true);
  });
  it('creates the shadow settlement evidence store with backend-only access and event uniqueness', async () => {
    const columns = await database.pool.query<{column_name:string;is_nullable:string;column_default:string|null}>(
      `select column_name, is_nullable, column_default from information_schema.columns
       where table_schema='public' and table_name='chain_settlement_evidence'`
    );
    const names = new Set(columns.rows.map(row => row.column_name));
    const verifiedAt = columns.rows.find(row => row.column_name === 'verified_at');
    expect(verifiedAt?.is_nullable).toBe('YES');
    expect(verifiedAt?.column_default).toBeNull();
    for (const required of [
      'purchase_id','evidence_version','chain_id','transaction_hash','block_number',
      'block_hash','transaction_index','log_index','token_contract','sender_address',
      'receiver_address','raw_amount','token_decimals','receipt_status',
      'observed_confirmations','provider_id','canonicality_status','verified_at'
    ]) expect(names.has(required)).toBe(true);

    const security = await database.pool.query<{
      rls:boolean;
      anon_select:boolean;
      authenticated_select:boolean;
      anon_insert:boolean;
      authenticated_insert:boolean;
    }>(
      `select c.relrowsecurity as rls,
              has_table_privilege('anon','public.chain_settlement_evidence','SELECT') as anon_select,
              has_table_privilege('authenticated','public.chain_settlement_evidence','SELECT') as authenticated_select,
              has_table_privilege('anon','public.chain_settlement_evidence','INSERT') as anon_insert,
              has_table_privilege('authenticated','public.chain_settlement_evidence','INSERT') as authenticated_insert
       from pg_class c
       where c.oid='public.chain_settlement_evidence'::regclass`
    );
    expect(security.rows[0]).toEqual({
      rls:true,
      anon_select:false,
      authenticated_select:false,
      anon_insert:false,
      authenticated_insert:false
    });

    const constraints = await database.pool.query<{conname:string}>(
      `select conname from pg_constraint
       where conrelid='public.chain_settlement_evidence'::regclass`
    );
    const constraintNames = new Set(constraints.rows.map(row => row.conname));
    expect(constraintNames.has('chain_settlement_evidence_one_per_purchase')).toBe(true);
    expect(constraintNames.has('chain_settlement_evidence_unique_event')).toBe(true);

    const policies = await database.pool.query<{count:number}>(
      `select count(*)::int as count from pg_policies
       where schemaname='public' and tablename='chain_settlement_evidence'`
    );
    expect(policies.rows[0]?.count).toBe(0);
  });


  it('creates activation-only deposit intents and an append-only balance ledger', async () => {
    const intentColumns = await database.pool.query<{column_name:string}>(
      `select column_name from information_schema.columns
       where table_schema='public' and table_name='deposit_intents'`
    );
    const intentNames = new Set(intentColumns.rows.map(row => row.column_name));
    for (const required of [
      'user_id','amount','asset','chain_id','token_address','sender_wallet_address',
      'receiver_address','status','tx_hash','transfer_log_index','block_number',
      'confirmations','verified_at','expires_at'
    ]) expect(intentNames.has(required)).toBe(true);

    const ledgerColumns = await database.pool.query<{column_name:string}>(
      `select column_name from information_schema.columns
       where table_schema='public' and table_name='deposit_ledger_entries'`
    );
    const ledgerNames = new Set(ledgerColumns.rows.map(row => row.column_name));
    for (const required of [
      'user_id','deposit_intent_id','package_purchase_id','entry_type',
      'direction','amount','asset','reference','metadata'
    ]) expect(ledgerNames.has(required)).toBe(true);

    const security = await database.pool.query<{
      table_name:string; rls:boolean; anon_select:boolean; authenticated_select:boolean;
      anon_insert:boolean; authenticated_insert:boolean;
    }>(
      `select c.relname as table_name,c.relrowsecurity as rls,
              has_table_privilege('anon',format('public.%I',c.relname),'SELECT') as anon_select,
              has_table_privilege('authenticated',format('public.%I',c.relname),'SELECT') as authenticated_select,
              has_table_privilege('anon',format('public.%I',c.relname),'INSERT') as anon_insert,
              has_table_privilege('authenticated',format('public.%I',c.relname),'INSERT') as authenticated_insert
       from pg_class c
       where c.oid in ('public.deposit_intents'::regclass,'public.deposit_ledger_entries'::regclass,'public.chain_transaction_claims'::regclass)
       order by c.relname`
    );
    expect(security.rows).toHaveLength(3);
    for (const row of security.rows) {
      expect(row.rls).toBe(true);
      expect(row.anon_select).toBe(false);
      expect(row.authenticated_select).toBe(false);
      expect(row.anon_insert).toBe(false);
      expect(row.authenticated_insert).toBe(false);
    }

    const indexes = await database.pool.query<{indexname:string}>(
      `select indexname from pg_indexes
       where schemaname='public' and tablename in ('deposit_intents','deposit_ledger_entries','chain_transaction_claims')`
    );
    const indexNames = new Set(indexes.rows.map(row => row.indexname));
    for (const required of [
      'uq_deposit_intents_chain_transfer','uq_deposit_intents_chain_tx_hash',
      'uq_deposit_ledger_verified_deposit','uq_deposit_ledger_activation_debit',
      'uq_deposit_ledger_activation_refund','uq_chain_transaction_claims_chain_hash',
      'uq_chain_transaction_claims_owner'
    ]) expect(indexNames.has(required)).toBe(true);

    const claimClient=await database.pool.connect();
    try{
      await claimClient.query('begin');
      const hash=`0x${'a'.repeat(64)}`;
      await claimClient.query(`insert into chain_transaction_claims(chain_id,tx_hash,claim_type,claim_id,user_id)
        values(56,$1,'deposit_intent',$2,$3)`,[hash,randomUUID(),userId]);
      await expect(claimClient.query(`insert into chain_transaction_claims(chain_id,tx_hash,claim_type,claim_id,user_id)
        values(56,$1,'package_purchase',$2,$3)`,[hash,randomUUID(),userId])).rejects.toThrow();
      await claimClient.query('rollback');
    }finally{claimClient.release();}

    const purchaseColumns = await database.pool.query<{column_name:string;column_default:string|null}>(
      `select column_name,column_default from information_schema.columns
       where table_schema='public' and table_name='package_purchases'
         and column_name in ('funding_source','deposit_balance_debit_entry_id')`
    );
    expect(purchaseColumns.rows).toHaveLength(2);
    expect(purchaseColumns.rows.find(row => row.column_name === 'funding_source')?.column_default).toContain('wallet_direct');

    const trigger = await database.pool.query<{trigger_name:string;event_manipulation:string}>(
      `select trigger_name,event_manipulation from information_schema.triggers
       where event_object_schema='public' and event_object_table='deposit_ledger_entries'
         and trigger_name='deposit_ledger_entries_immutable'`
    );
    expect(trigger.rows).toHaveLength(2);
    expect(new Set(trigger.rows.map(row => row.event_manipulation))).toEqual(new Set(['UPDATE','DELETE']));

    const claimTriggers=await database.pool.query<{event_manipulation:string}>(
      `select event_manipulation from information_schema.triggers
       where event_object_schema='public' and event_object_table='chain_transaction_claims'
         and trigger_name='chain_transaction_claims_immutable'`
    );
    expect(new Set(claimTriggers.rows.map(row=>row.event_manipulation))).toEqual(new Set(['UPDATE','DELETE']));
  });


  it('indexes foreign keys on financial transaction and payout tables', async () => {
    const indexes=await database.pool.query<{indexname:string}>(
      `select indexname from pg_indexes where schemaname='public'
       and indexname=any($1::text[])`,
      [[
        'idx_chain_transaction_claims_user_id',
        'idx_withdrawal_payout_intents_admin_user_id',
        'idx_withdrawal_payout_intents_submitted_by_admin_id'
      ]]
    );
    expect(new Set(indexes.rows.map(row=>row.indexname))).toEqual(new Set([
      'idx_chain_transaction_claims_user_id',
      'idx_withdrawal_payout_intents_admin_user_id',
      'idx_withdrawal_payout_intents_submitted_by_admin_id'
    ]));
  });

  it('creates the separate withdrawal service-fee and network-gas ledger with backend-only access', async () => {
    const columns = await database.pool.query<{column_name:string}>(`
      select column_name from information_schema.columns
      where table_schema='public' and table_name='platform_withdrawal_ledger'
    `);
    const names = new Set(columns.rows.map(row=>row.column_name));
    for (const required of ['withdrawal_request_id','kind','amount','asset','tx_hash','metadata','created_at']) {
      expect(names.has(required)).toBe(true);
    }
    const security = await database.pool.query<{rls:boolean;anon_select:boolean;authenticated_select:boolean}>(
      `select c.relrowsecurity as rls,
              has_table_privilege('anon','public.platform_withdrawal_ledger','SELECT') as anon_select,
              has_table_privilege('authenticated','public.platform_withdrawal_ledger','SELECT') as authenticated_select
       from pg_class c where c.oid='public.platform_withdrawal_ledger'::regclass`
    );
    expect(security.rows[0]).toEqual({rls:true,anon_select:false,authenticated_select:false});
    const unique = await database.pool.query<{conname:string}>(
      `select conname from pg_constraint where conrelid='public.platform_withdrawal_ledger'::regclass and contype='u'`
    );
    expect(unique.rows.some(row=>row.conname==='platform_withdrawal_ledger_withdrawal_request_id_kind_key')).toBe(true);
    const immutableTriggers=await database.pool.query<{event_manipulation:string}>(
      `select event_manipulation from information_schema.triggers
       where event_object_schema='public' and event_object_table='platform_withdrawal_ledger'
         and trigger_name='platform_withdrawal_ledger_immutable'`
    );
    expect(new Set(immutableTriggers.rows.map(row=>row.event_manipulation))).toEqual(new Set(['UPDATE','DELETE']));
  });

  it('creates backend-only wallet-confirmed payout intents with duplicate protection', async () => {
    const columns=await database.pool.query<{column_name:string}>(`
      select column_name from information_schema.columns
      where table_schema='public' and table_name='withdrawal_payout_intents'
    `);
    const names=new Set(columns.rows.map(row=>row.column_name));
    for(const required of ['withdrawal_request_id','admin_user_id','submitted_by_admin_id','sender_address','recipient_address','chain_id','nonce','token_address','token_decimals','amount','amount_raw','calldata','gas_estimate','gas_price_wei','status','tx_hash','gas_used','effective_gas_price_wei','actual_gas_cost_wei'])expect(names.has(required)).toBe(true);
    const security=await database.pool.query<{rls:boolean;anon_select:boolean;authenticated_select:boolean}>(
      `select c.relrowsecurity as rls,
        has_table_privilege('anon','public.withdrawal_payout_intents','SELECT') as anon_select,
        has_table_privilege('authenticated','public.withdrawal_payout_intents','SELECT') as authenticated_select
       from pg_class c where c.oid='public.withdrawal_payout_intents'::regclass`
    );
    expect(security.rows[0]).toEqual({rls:true,anon_select:false,authenticated_select:false});
    const indexes=await database.pool.query<{indexname:string}>(`
      select indexname from pg_indexes where schemaname='public' and tablename='withdrawal_payout_intents'
    `);
    const indexNames=new Set(indexes.rows.map(row=>row.indexname));
    expect(indexNames.has('uq_withdrawal_payout_intents_active_withdrawal')).toBe(true);
    expect(indexNames.has('uq_withdrawal_payout_intents_active_sender_nonce')).toBe(true);
    expect(indexNames.has('uq_withdrawal_payout_intents_tx_hash')).toBe(true);
  });

});
