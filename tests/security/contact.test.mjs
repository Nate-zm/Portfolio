import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{ContactLimits,reserve} from '../../worker/index.mjs';

test('cooldown, rolling 15 minute and 24 hour boundaries',()=>{
  assert.equal(reserve([0],59000).wait,1);
  assert.deepEqual(reserve([0],60000).times,[0,60000]);
  assert.equal(reserve([0,60000,120000],180000).wait,720);
  assert.ok(reserve([0,60000,120000],900000).times);
  const ten=Array.from({length:10},(_,i)=>i*3600000);
  assert.equal(reserve(ten,86399000).wait,1);
  assert.equal(reserve(ten,86400000).times.length,10);
});

test('contact rejects invalid traffic and sends only to owner with visitor Reply-To',async t=>{
  const records=new Map();
  const storage={transaction:fn=>fn(storage),get:key=>records.get(key),
    put:(key,value)=>records.set(key,value),setAlarm:()=>{}};
  const limiter=new ContactLimits({storage});
  const env={TURNSTILE_SECRET:'fake',GOOGLE_CLIENT_ID:'fake',GOOGLE_CLIENT_SECRET:'fake',
    GOOGLE_REFRESH_TOKEN:'fake',LIMITS:{idFromName:ip=>ip,get:()=>limiter}};
  const origin='https://nate-zm.github.io';
  const submit=(fields={},source=origin)=>{
    const body=JSON.stringify({name:'Example',email:'visitor@example.com',message:'Hello portfolio',token:'test',...fields});
    return worker.fetch(new Request('https://example.test/contact',{method:'POST',body,
      headers:{Origin:source,'CF-Connecting-IP':'192.0.2.1','Content-Type':'application/json',
        'Content-Length':String(Buffer.byteLength(body))}}),env);
  };
  let verified=false;
  const sent=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if(url.includes('siteverify')) return Response.json({success:verified,hostname:'nate-zm.github.io',action:'contact'});
    if(url.includes('oauth2')) return Response.json({access_token:'fake'});
    assert.equal(url,'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
    sent.push(Buffer.from(JSON.parse(options.body).raw,'base64url').toString());
    return Response.json({id:'fake'});
  });
  assert.equal((await submit({},'https://example.org')).status,403);
  assert.equal((await submit({website:'spam'})).status,400);
  assert.equal((await submit({email:'visitor@example.com\r\nBcc: evil@example.com'})).status,400);
  assert.equal((await submit()).status,403);
  verified=true;
  assert.equal((await submit()).status,200);
  assert.equal((await submit()).status,429);
  assert.equal(sent.length,1);
  assert.ok(sent[0].includes('\r\nTo: n8.vision.00@gmail.com\r\nReply-To: visitor@example.com\r\n'));
});
