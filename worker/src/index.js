/* Worker 主入口：API 路由 + 认证 + 排行榜 + WebSocket 升级
 * 环境变量（secrets / vars）：
 *   JWT_SECRET   —— 必填，token 签名密钥（wrangler secret put JWT_SECRET）
 *   ALLOWED_ORIGIN —— 可选，前端域名，逗号分隔；不填则允许所有（带警告）
 */

import { genSalt, hashPassword, verifyPassword, signToken, verifyToken, extractToken } from './auth.js';
import { Matchmaker } from './matchmaker.js';
import { Room } from './room.js';
import { genRoomCode } from './matchmaker.js';

export { Matchmaker, Room };

const json = (obj,status=200,extra={}) => new Response(JSON.stringify(obj), {
  status, headers:{ 'Content-Type':'application/json; charset=utf-8', ...extra }
});

function corsHeaders(request, env){
  const origin = request.headers.get('Origin')||'';
  const allowed = (env.ALLOWED_ORIGIN||'').split(',').map(s=>s.trim()).filter(Boolean);
  if(allowed.length===0 || allowed.includes(origin)){
    return {
      'Access-Control-Allow-Origin': allowed.length ? origin : '*',
      'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers':'Content-Type, Authorization',
      'Access-Control-Max-Age':'86400'
    };
  }
  return {};
}

/* 从请求鉴权，返回 user payload 或 null */
async function auth(request, env){
  const token = extractToken(request);
  if(!token) return null;
  return verifyToken(token, env.JWT_SECRET);
}

export default {
  async fetch(request, env, ctx){
    const url = new URL(request.url);
    const path = url.pathname;
    const cors = corsHeaders(request, env);

    if(request.method==='OPTIONS') return new Response(null, { status:204, headers:cors });

    try{
      /* ---------- 健康检查 ---------- */
      if(path==='/' || path==='/health'){
        return json({ ok:true, service:'ion-match-online', time:Date.now() }, 200, cors);
      }

      /* ---------- 注册 ---------- */
      if(path==='/api/register' && request.method==='POST'){
        const b = await request.json();
        const username = (b.username||'').trim();
        const password = b.password||'';
        if(username.length<2 || username.length>20) return json({ error:'用户名需 2-20 字符' },400,cors);
        if(password.length<6) return json({ error:'密码至少 6 位' },400,cors);
        if(!/^[\w\u4e00-\u9fa5-]+$/.test(username)) return json({ error:'用户名只能含中文、字母、数字、下划线、横线' },400,cors);

        const exists = await env.DB.prepare('SELECT id FROM users WHERE username=?').bind(username).first();
        if(exists) return json({ error:'用户名已被占用' },409,cors);

        const salt = genSalt();
        const hash = await hashPassword(password, salt);
        const info = await env.DB.prepare(
          'INSERT INTO users (username, pass_hash, salt, created_at) VALUES (?,?,?,?)'
        ).bind(username, hash, salt, Date.now()).run();
        const uid = info.lastInsertRowid;
        const token = await signToken({ id:uid, username }, env.JWT_SECRET);
        return json({ token, user:{ id:uid, username } }, 200, cors);
      }

      /* ---------- 登录 ---------- */
      if(path==='/api/login' && request.method==='POST'){
        const b = await request.json();
        const username = (b.username||'').trim();
        const password = b.password||'';
        const row = await env.DB.prepare('SELECT * FROM users WHERE username=?').bind(username).first();
        if(!row || !(await verifyPassword(password, row.salt, row.pass_hash))){
          return json({ error:'用户名或密码错误' },401,cors);
        }
        const token = await signToken({ id:row.id, username:row.username }, env.JWT_SECRET);
        return json({ token, user:{ id:row.id, username:row.username } }, 200, cors);
      }

      /* ---------- 当前用户 ---------- */
      if(path==='/api/me'){
        const user = await auth(request, env);
        if(!user) return json({ error:'未登录或已过期' },401,cors);
        return json({ user:{ id:user.uid, username:user.username } }, 200, cors);
      }

      /* ---------- 快速匹配 ---------- */
      if(path==='/api/match/quick' && request.method==='POST'){
        const user = await auth(request, env);
        if(!user) return json({ error:'请先登录' },401,cors);
        const id = env.MATCHMAKER.idFromName('global');
        const stub = env.MATCHMAKER.get(id);
        const r = await stub.fetch('https://matchmaker/quick', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ token:user.uid+'|'+request.headers.get('Authorization'), name:user.username })
        });
        return new Response(await r.text(), { headers:{ 'Content-Type':'application/json', ...cors } });
      }

      if(path==='/api/match/poll' && request.method==='POST'){
        const user = await auth(request, env);
        if(!user) return json({ error:'请先登录' },401,cors);
        const id = env.MATCHMAKER.idFromName('global');
        const stub = env.MATCHMAKER.get(id);
        const r = await stub.fetch('https://matchmaker/poll', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ token:user.uid+'|'+request.headers.get('Authorization') })
        });
        return new Response(await r.text(), { headers:{ 'Content-Type':'application/json', ...cors } });
      }

      if(path==='/api/match/cancel' && request.method==='POST'){
        const user = await auth(request, env);
        if(!user) return json({ error:'请先登录' },401,cors);
        const id = env.MATCHMAKER.idFromName('global');
        const stub = env.MATCHMAKER.get(id);
        await stub.fetch('https://matchmaker/cancel', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ token:user.uid+'|'+request.headers.get('Authorization') })
        });
        return json({ ok:true },200,cors);
      }

      /* ---------- 创建房间 ---------- */
      if(path==='/api/room/create' && request.method==='POST'){
        const user = await auth(request, env);
        if(!user) return json({ error:'请先登录' },401,cors);
        const code = genRoomCode();
        return json({ code, seat:0 }, 200, cors);
      }

      /* ---------- 提交单人成绩 ---------- */
      if(path==='/api/solo' && request.method==='POST'){
        const user = await auth(request, env);
        if(!user) return json({ error:'请先登录' },401,cors);
        const b = await request.json();
        const level = parseInt(b.level)||1;
        const score = Math.max(0, parseInt(b.score)||0);
        const stars = Math.min(3, Math.max(0, parseInt(b.stars)||0));
        await env.DB.prepare(
          `INSERT INTO solo_scores (user_id, level, score, stars, achieved_at) VALUES (?,?,?,?,?)
           ON CONFLICT(user_id, level) DO UPDATE SET
             score = MAX(solo_scores.score, excluded.score),
             stars = MAX(solo_scores.stars, excluded.stars),
             achieved_at = excluded.achieved_at`
        ).bind(user.uid, level, score, stars, Date.now()).run();
        return json({ ok:true }, 200, cors);
      }

      /* ---------- 排行榜：对战 ---------- */
      if(path==='/api/leaderboard/duel'){
        const rows = await env.DB.prepare(`
          SELECT u.username,
            COUNT(m.id) AS games,
            SUM(CASE WHEN (m.winner=0 AND m.player_a=u.id) OR (m.winner=1 AND m.player_b=u.id) THEN 1 ELSE 0 END) AS wins,
            MAX(m.score_a + m.score_b) AS best_total
          FROM users u
          JOIN matches m ON m.player_a=u.id OR m.player_b=u.id
          GROUP BY u.id
          ORDER BY wins DESC, games DESC, best_total DESC
          LIMIT 50
        `).all();
        const list = (rows.results||[]).map((r,i)=>({
          rank:i+1, username:r.username, games:r.games, wins:r.wins,
          winRate: r.games ? Math.round(r.wins/r.games*100) : 0
        }));
        return json({ list }, 200, cors);
      }

      /* ---------- 排行榜：单人闯关 ---------- */
      if(path==='/api/leaderboard/solo'){
        const rows = await env.DB.prepare(`
          SELECT u.username, MAX(s.score) AS best, SUM(s.stars) AS stars, COUNT(s.level) AS cleared
          FROM users u JOIN solo_scores s ON s.user_id=u.id
          GROUP BY u.id
          ORDER BY best DESC, stars DESC
          LIMIT 50
        `).all();
        const list = (rows.results||[]).map((r,i)=>({
          rank:i+1, username:r.username, best:r.best, stars:r.stars, cleared:r.cleared
        }));
        return json({ list }, 200, cors);
      }

      /* ---------- WebSocket：对战房间 ---------- */
      if(path.startsWith('/ws/room/') && request.headers.get('Upgrade')==='websocket'){
        const user = await auth(request, env);
        if(!user) return new Response('Unauthorized', { status:401 });
        const code = path.slice('/ws/room/'.length).split('/')[0].toUpperCase();
        if(!/^[A-Z2-9]{4,10}$/.test(code)) return new Response('Bad room code', { status:400 });
        const id = env.ROOM.idFromName(code);
        const stub = env.ROOM.get(id);
        // 把身份参数透传给 Room
        const target = new URL(request.url);
        target.searchParams.set('uid', user.uid);
        target.searchParams.set('name', user.username);
        return stub.fetch(new Request(target.toString(), request));
      }

      return json({ error:'not found', path }, 404, cors);
    }catch(e){
      return json({ error:'server error', detail:String(e&&e.message||e) }, 500, cors);
    }
  }
};
