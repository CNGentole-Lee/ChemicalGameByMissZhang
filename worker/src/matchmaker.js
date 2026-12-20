/* Matchmaker：全局单例 Durable Object
 * 维护等待队列，凑够 2 人自动建房。
 * 流程：先到者加入队列 → 后到者配对成功 → 双方都写入 match:<token> →
 *       先到者轮询 /poll 取结果，后到者 /quick 直接拿到结果。
 * 用 idFromName('global') 保证全局只有一个实例。
 */

import { DurableObject } from 'cloudflare:workers';

const CORS = {
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'Content-Type, Authorization'
};

export class Matchmaker extends DurableObject {
  constructor(ctx, env){
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request){
    const url = new URL(request.url);
    const path = url.pathname;
    const json = (obj,status=200) => new Response(JSON.stringify(obj), { status, headers:{ 'Content-Type':'application/json', ...CORS } });

    if(request.method==='OPTIONS') return new Response(null, { status:204, headers:CORS });

    let body;
    try{ body = await request.json(); }catch(e){ body={}; }
    const token = body.token||'';
    const name = (body.name||'玩家').slice(0,20);

    if(path==='/quick' && request.method==='POST'){
      const waiting = await this.ctx.storage.get('waiting') || [];
      const now = Date.now();
      const fresh = waiting.filter(w => now - w.t < 60000 && w.token !== token);
      const idx = fresh.findIndex(w => w.token !== token);

      if(idx>=0){
        const other = fresh.splice(idx,1)[0];
        await this.ctx.storage.put('waiting', fresh);
        const code = genRoomCode();
        // 双方都写入自己的匹配结果
        await this.ctx.storage.put('match:'+token,     { code, side:1, opponent:other.name, matched:true });
        await this.ctx.storage.put('match:'+other.token, { code, side:0, opponent:name,     matched:true });
        return json({ code, side:1, opponent:other.name, matched:true });
      }else{
        const selfIdx = fresh.findIndex(w => w.token === token);
        if(selfIdx>=0) fresh.splice(selfIdx,1);
        fresh.push({ token, name, t:now });
        await this.ctx.storage.put('waiting', fresh);
        // 清除旧的匹配结果
        await this.ctx.storage.delete('match:'+token);
        return json({ waiting:true, queue:fresh.length });
      }
    }

    if(path==='/poll' && request.method==='POST'){
      const match = await this.ctx.storage.get('match:'+token);
      if(match) return json(match);
      return json({ waiting:true });
    }

    if(path==='/cancel' && request.method==='POST'){
      const waiting = await this.ctx.storage.get('waiting') || [];
      await this.ctx.storage.put('waiting', waiting.filter(w=>w.token!==token));
      await this.ctx.storage.delete('match:'+token);
      return json({ ok:true });
    }

    return json({ error:'not found' }, 404);
  }
}

export function genRoomCode(){
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s='';
  const bytes=crypto.getRandomValues(new Uint8Array(6));
  for(const b of bytes) s+=chars[b%chars.length];
  return s;
}
