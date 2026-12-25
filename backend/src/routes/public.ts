import { Router } from 'express';
import { query } from '../db.js';

const router=Router();

// Public announcements are intentionally readable without a wallet session.
router.get('/announcements',async(req,res,next)=>{
  try{
    const limit=Math.min(Math.max(Number(req.query.limit??30),1),100);
    const r=await query(`select id,title,body,created_at,updated_at
      from public_announcements where status='published'
      order by created_at desc limit $1`,[limit]);
    res.setHeader('Cache-Control','public, max-age=30, stale-while-revalidate=60');
    res.json({announcements:r.rows});
  }catch(e){next(e)}
});
export default router;
