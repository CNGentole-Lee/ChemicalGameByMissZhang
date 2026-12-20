/* 认证工具：PBKDF2 密码哈希 + HMAC 签名 token
 * 全部基于 Web Crypto API，Cloudflare Workers 原生支持。
 * token 无状态，前端存 localStorage，用 Authorization: Bearer <token> 传递，
 * WebSocket 用 ?token= 传递 —— 跨域不依赖 Cookie。
 */

const enc = new TextEncoder();
const dec = new TextDecoder();

function toHex(buf){
  const bytes = new Uint8Array(buf);
  let s='';
  for(const b of bytes) s += b.toString(16).padStart(2,'0');
  return s;
}
function fromHex(hex){
  const out = new Uint8Array(hex.length/2);
  for(let i=0;i<out.length;i++) out[i]=parseInt(hex.slice(i*2,i*2+2),16);
  return out;
}

/* 生成随机盐（16 字节） */
export function genSalt(){
  return toHex(crypto.getRandomValues(new Uint8Array(16)));
}

/* PBKDF2-SHA256 哈希，10 万次迭代 */
export async function hashPassword(password, saltHex){
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name:'PBKDF2', salt: fromHex(saltHex), iterations:100000, hash:'SHA-256' },
    key, 256
  );
  return toHex(bits);
}

export async function verifyPassword(password, saltHex, expectedHash){
  const actual = await hashPassword(password, saltHex);
  // 恒定时间比较
  if(actual.length !== expectedHash.length) return false;
  let diff=0;
  for(let i=0;i<actual.length;i++) diff |= actual.charCodeAt(i)^expectedHash.charCodeAt(i);
  return diff===0;
}

function b64urlEncode(str){
  const bytes = enc.encode(str);
  let bin='';
  for(const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function b64urlDecode(str){
  let s = str.replace(/-/g,'+').replace(/_/g,'/');
  while(s.length%4) s+='=';
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
  return dec.decode(bytes);
}

async function hmacKey(secret){
  return crypto.subtle.importKey('raw', enc.encode(secret), {name:'HMAC',hash:'SHA-256'}, false, ['sign','verify']);
}

/* 签发 token：payload = {uid, username, exp}，7 天有效 */
export async function signToken(user, secret){
  const payload = { uid:user.id, username:user.username, exp: Math.floor(Date.now()/1000)+7*24*3600 };
  const body = b64urlEncode(JSON.stringify(payload));
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  return body + '.' + toHex(sig);
}

/* 校验 token，成功返回 payload，失败返回 null */
export async function verifyToken(token, secret){
  try{
    if(!token || typeof token!=='string') return null;
    const [body, sigHex] = token.split('.');
    if(!body || !sigHex) return null;
    const key = await hmacKey(secret);
    const sig = fromHex(sigHex);
    const ok = await crypto.subtle.verify('HMAC', key, sig, enc.encode(body));
    if(!ok) return null;
    const payload = JSON.parse(b64urlDecode(body));
    if(!payload.exp || payload.exp < Math.floor(Date.now()/1000)) return null;
    return payload;
  }catch(e){
    return null;
  }
}

/* 从请求里提取 token：优先 Authorization: Bearer，其次 ?token= （WebSocket 用） */
export function extractToken(request){
  const auth = request.headers.get('Authorization')||'';
  if(auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const url = new URL(request.url);
  return url.searchParams.get('token')||'';
}
