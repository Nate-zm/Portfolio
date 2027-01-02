const origin = 'https://nate-zm.github.io';
const inbox = 'n8.vision.00@gmail.com';
const day = 86400000;

// Keep only successful reservations. Provider failures still consume a slot.
export function reserve(history, now) {
  const times = history.filter(t => t > now-day);
  const wait = Math.max(0, (times.at(-1) ?? -Infinity)+60000-now,
    (times.at(-3) ?? -Infinity)+900000-now, (times.at(-10) ?? -Infinity)+day-now);
  return wait ? {wait: Math.ceil(wait/1000)} : {times:[...times,now]};
}

export class ContactLimits {
  constructor(state) { this.storage = state.storage; }
  async fetch() {
    const now = Date.now();
    const result = await this.storage.transaction(async tx => {
      const next = reserve(await tx.get('times') ?? [], now);
      if (next.times) {
        await tx.put('times',next.times);
        await tx.setAlarm(now+day);
      }
      return next;
    });
    return Response.json({wait:result.wait ?? 0});
  }
  async alarm() {
    await this.storage.transaction(async tx => {
      const times = await tx.get('times');
      if (times && times.at(-1)+day <= Date.now()) await tx.delete('times');
      else if (times) await tx.setAlarm(times.at(-1)+day);
    });
  }
}

function base64(text) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
}

async function post(url,body,headers={}) {
  const response = await fetch(url,{method:'POST',body,headers,signal:AbortSignal.timeout(8000)});
  if (!response.ok) throw new Error('Provider unavailable');
  return response.json();
}

async function deliver(env,{name,email,message}) {
  const token = await post('https://oauth2.googleapis.com/token',new URLSearchParams({
    client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,
    refresh_token:env.GOOGLE_REFRESH_TOKEN,grant_type:'refresh_token'
  }));
  if (!token.access_token) throw new Error('Authorization failed');
  const body = base64('Name: '+name+'\nEmail: '+email+'\n\n'+message).match(/.{1,76}/g).join('\r\n');
  const mime = ['From: '+inbox,'To: '+inbox,'Reply-To: '+email,
    'Subject: Portfolio inquiry','MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64','',body].join('\r\n');
  const raw = base64(mime).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const mail = await post('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    JSON.stringify({raw}),{'Content-Type':'application/json',Authorization:'Bearer '+token.access_token});
  if (!mail.id) throw new Error('Delivery unconfirmed');
}

export default {
  async fetch(request,env) {
    if (new URL(request.url).pathname !== '/contact' || request.headers.get('Origin') !== origin)
      return new Response(null,{status:403});
    const headers = {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST',
      'Access-Control-Allow-Headers':'Content-Type','Cache-Control':'no-store'};
    const reply = (status,wait=0) => Response.json({ok:status===200,wait},{status,headers});
    if (request.method==='OPTIONS') return new Response(null,{status:204,headers});
    if (request.method!=='POST') return reply(405);
    if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return reply(415);
    const size = Number(request.headers.get('Content-Length'));
    if (!size || size>24000 || request.headers.has('Content-Encoding')) return reply(413);
    const ip = request.headers.get('CF-Connecting-IP');
    if (!ip || !env.LIMITS || !env.TURNSTILE_SECRET || !env.GOOGLE_CLIENT_ID ||
        !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_REFRESH_TOKEN) return reply(503);
    const data = await request.json().catch(()=>null);
    if (!data || data.website || !['name','email','message','token'].every(k=>typeof data[k]==='string')) return reply(400);
    const {name,email,message,token}=data;
    if (!name.trim() || name.length>100 || /[\r\n]/.test(name) ||
        message.trim().length<10 || message.length>3000 || !token || token.length>2048 ||
        email.length>200 || !/^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)) return reply(400);
    try {
      const check=await post('https://challenges.cloudflare.com/turnstile/v0/siteverify',
        new URLSearchParams({secret:env.TURNSTILE_SECRET,response:token,remoteip:ip}));
      if (!check.success || check.hostname!=='nate-zm.github.io' || check.action!=='contact') return reply(403);
      const limiter=env.LIMITS.get(env.LIMITS.idFromName(ip));
      const limit=await limiter.fetch('https://internal/reserve');
      if (!limit.ok) return reply(503);
      const {wait}=await limit.json();
      if (wait) return reply(429,wait);
      await deliver(env,data);
      return reply(200);
    } catch { return reply(503); }
  }
};
