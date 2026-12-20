/* Room：每个房间一个 Durable Object，服务器权威对战
 * - 持有棋盘、分数、回合、倒计时（内存状态，连接期间稳定）
 * - 客户端只发 swap 意图，消除/计分/换手全在这里判定
 * - 用普通 WebSocket API（非 hibernation）：房间只活几分钟，成本可忽略，
 *   但倒计时 setInterval 与内存状态稳定可靠
 * - 对局结束写回 D1 战绩
 */

import { DurableObject } from 'cloudflare:workers';
import { DUEL_CFG, generateBoard, findRuns, resolveMatches, adjacent } from './game.js';

const ROUND_SECONDS = 120;

export class Room extends DurableObject {
  constructor(ctx, env){
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.sessions = new Map();   // ws -> {seat, uid, name}
    this.initState();
  }

  initState(){
    this.started = false;
    this.ended = false;
    this.board = [];
    this.scores = [0,0];
    this.turn = 0;
    this.timeLeft = ROUND_SECONDS;
    this.players = [null, null];
    this.ticker = null;
  }

  async fetch(request){
    if(request.headers.get('Upgrade') !== 'websocket'){
      return new Response('Expected websocket', { status:426 });
    }
    if(this.sessions.size===0) this.initState();

    const url = new URL(request.url);
    const seat = parseInt(url.searchParams.get('seat')||'0')===1 ? 1 : 0;
    const uid = parseInt(url.searchParams.get('uid')||'0')||0;
    let name = '玩家';
    try{ name = decodeURIComponent(url.searchParams.get('name')||'玩家').slice(0,20); }catch(e){}

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    this.sessions.set(server, { seat, uid, name });
    this.players[seat] = { uid, name, seat };

    server.addEventListener('message', (ev)=>this.onMessage(server, ev.data));
    server.addEventListener('close', ()=>this.onClose(server));
    server.addEventListener('error', ()=>{});

    this.broadcast({ t:'roster', players:this.players.filter(Boolean) });
    if(this.players[0] && this.players[1] && !this.started) this.startGame();

    return new Response(null, { status:101, webSocket:client });
  }

  startGame(){
    this.started = true;
    this.board = generateBoard(DUEL_CFG);
    this.scores = [0,0];
    this.turn = 0;
    this.timeLeft = ROUND_SECONDS;
    this.broadcast({ t:'start', board:this.board, scores:this.scores, turn:this.turn });
    this.ticker = setInterval(()=>this.tick(), 1000);
  }

  tick(){
    if(this.ended) return;
    this.timeLeft--;
    this.broadcast({ t:'tick', time:this.timeLeft });
    if(this.timeLeft<=0) this.endGame('timeout');
  }

  onMessage(ws, raw){
    let msg;
    try{ msg = typeof raw==='string' ? JSON.parse(raw) : {}; }catch(e){ return; }
    if(msg.t!=='swap') return;
    const att = this.sessions.get(ws);
    if(!att) return;
    const seat = att.seat;
    if(!this.started || this.ended) return;
    if(seat !== this.turn){ this.send(ws, { t:'reject', reason:'还没轮到你' }); return; }

    const a = msg.a, b = msg.b;
    if(!Number.isInteger(a) || !Number.isInteger(b) || a<0 || a>63 || b<0 || b>63 || !adjacent(a,b)){
      this.send(ws, { t:'reject', reason:'无效交换' }); return;
    }

    [this.board[a], this.board[b]] = [this.board[b], this.board[a]];
    if(findRuns(this.board).filter(x=>x.cat==='split').length===0){
      [this.board[a], this.board[b]] = [this.board[b], this.board[a]];
      this.send(ws, { t:'reject', reason:'没有连成三个能拆的物质' });
      return;
    }

    const res = resolveMatches(this.board, DUEL_CFG);
    this.board = res.board;
    this.scores[seat] += res.gain;
    this.turn = 1 - seat;

    this.broadcast({
      t:'move', seat, events:res.events, gain:res.gain, combo:res.combo,
      board:this.board, scores:this.scores, turn:this.turn
    });
  }

  onClose(ws){
    const att = this.sessions.get(ws);
    this.sessions.delete(ws);
    if(att && this.players[att.seat]){
      this.players[att.seat] = null;
    }
    this.broadcast({ t:'roster', players:this.players.filter(Boolean) });
    if(this.started && !this.ended && (this.sessions.size===0 || !this.players[0] || !this.players[1])){
      this.endGame('forfeit');
    }
  }

  endGame(reason){
    if(this.ended) return;
    this.ended = true;
    if(this.ticker){ clearInterval(this.ticker); this.ticker=null; }
    const [a,b] = this.scores;
    const winner = a===b ? -1 : (a>b?0:1);
    this.broadcast({ t:'end', reason, scores:this.scores, winner });
    this.recordMatch(winner);
  }

  async recordMatch(winner){
    try{
      await this.env.DB.prepare(
        'INSERT INTO matches (room_code, player_a, player_b, score_a, score_b, winner, played_at) VALUES (?,?,?,?,?,?,?)'
      ).bind(
        this.ctx.id.toString(),
        this.players[0]?.uid||0, this.players[1]?.uid||0,
        this.scores[0], this.scores[1], winner, Date.now()
      ).run();
    }catch(e){ /* 战绩写入失败不影响对局结果 */ }
  }

  send(ws, obj){ try{ ws.send(JSON.stringify(obj)); }catch(e){} }

  broadcast(obj){
    const s = JSON.stringify(obj);
    for(const ws of this.sessions.keys()){
      try{ ws.send(s); }catch(e){}
    }
  }
}
