import { Router } from 'express';
import { query } from '../db.js';
import { parseLimit } from '../utils/http.js';

const router=Router();

// Published announcements are intentionally public and contain no member-specific data.
router.get('/announcements',async(req,res,next)=>{
  try{
    const limit=parseLimit(req.query.limit,30,100);
    const r=await query(`select id,title,body,published_at,created_at,updated_at
      from public_announcements where status='published'
      order by published_at desc nulls last,created_at desc limit $1`,[limit]);
    res.setHeader('Cache-Control','public, max-age=30, stale-while-revalidate=60');
    res.json({announcements:r.rows});
  }catch(e){next(e)}
});
export default router;
