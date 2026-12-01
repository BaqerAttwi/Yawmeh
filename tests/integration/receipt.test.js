import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../../server/src/app.js';
import {tokenHash} from '../../server/src/modules/auth/passwords.js';

test('receipt scans require Money access and return only draft fields',async t=>{
  const shop={merchant:'Corner Market',amount:12.5,currency:'USD',tax:1.5,service:.25,discount:1.75,taxIncluded:false,items:[
    {title:'Milk',amount:4.5,category:'Groceries'},{title:'Soap',amount:8,category:'Household supplies'},
  ]};
  const users=new Map(['a','b'].map((letter,index)=>[tokenHash(letter.repeat(64)),{id:index+1,email:letter+'@test.local',active:true,role:'user',permissions:index?['tasks']:['money']}]));
  const calls=[];
  let output=shop,reserved=0;
  const db={query(){assert.fail('Receipt scanning must not access records');}};
  const options={
    env:{COMPANION_AI_ENABLED:'true',GEMINI_API_KEY:'test-key'},
    usage:{async reserve(){reserved++;return true;}},
    fetchAI:async(url,request)=>{
      calls.push({url,request});
      return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(output)}]}}]});
    },
  };
  const server=createApp({db,authStore:{session:async hash=>users.get(hash)},recoveryOptions:null,companionOptions:options}).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.closeAllConnections();server.close();});
  const url=`http://127.0.0.1:${server.address().port}/api/companion/receipt`;
  const image=Buffer.concat([Buffer.from([255,216,255]),Buffer.alloc(70000),Buffer.from([255,217])]).toString('base64');
  const send=(letter,body={image},headers={})=>fetch(url,{method:'POST',headers:{'content-type':'application/json',...(letter?{cookie:'daywell_session='+letter.repeat(64)}:{}),...headers},body:JSON.stringify(body)});
  assert.equal((await send()).status,401);
  assert.equal((await send('b')).status,403);
  assert.equal((await send('a',{image},{origin:'https://other.test'})).status,403);
  assert.equal((await send('a',{image:'bm90IGEgcGhvdG8='})).status,400);
  assert.equal((await send('a',{image:'A'.repeat(1048576)})).status,413);
  assert.equal(reserved,0);
  const result=await send('a',{image,categories:['Household supplies','Groceries','Household supplies']});
  assert.equal(result.status,200);
  assert.equal(result.headers.get('cache-control'),'no-store');
  assert.deepEqual(await result.json(),shop);
  assert.equal(reserved,1);
  assert.equal(calls[0].request.redirect,'error');
  const wire=JSON.parse(calls[0].request.body);
  assert.equal(wire.generationConfig.maxOutputTokens,8192);
  assert.deepEqual(wire.generationConfig.thinkingConfig,{thinkingLevel:'LOW'});
  assert.deepEqual(wire.contents,[{role:'user',parts:[{inlineData:{mimeType:'image/jpeg',data:image}}]}]);
  const categorySchema=wire.generationConfig.responseJsonSchema.properties.items.items.properties.category;
  const allowed=categorySchema.anyOf.find(option=>option.enum).enum;
  assert.equal(allowed.filter(name=>name==='Household supplies').length,1);
  assert.equal(allowed.filter(name=>name==='Groceries').length,1);
  output={merchant:'Corner Market',amount:3.333,currency:null};
  assert.deepEqual(await (await send('a')).json(),{merchant:'Corner Market',amount:null,currency:null});
  output={...shop,card:'1234',items:[
    {...shop.items[0],extra:'not returned'},
    {title:'Soap',amount:8,category:'Invented category'},
    shop.items[1],
  ]};
  const tolerant=await send('a',{image,categories:['Household supplies']});
  assert.equal(tolerant.status,200);
  assert.deepEqual(await tolerant.json(),shop);
});

test('truncated or rate-limited receipts release allowances and large responses keep valid mismatched totals',async t=>{
  const user={id:1,active:true,role:'user',permissions:['money']};
  const counts=new Map();
  const db={
    async getConnection(){
      const previous=new Map(counts);
      return {async beginTransaction(){},async commit(){},async rollback(){
        counts.clear();for(const [scope,value] of previous)counts.set(scope,value);
      },release(){},async query(sql,[scope]=[]){
        if(sql.startsWith('SELECT chat_daily'))return [[{receipt_daily:1,global_daily:10}]];
        if(sql.startsWith('INSERT IGNORE')){if(!counts.has(scope))counts.set(scope,0);return [];}
        if(sql.startsWith('SELECT requests'))return [[{requests:counts.get(scope)}]];
        if(sql.includes('requests+1'))counts.set(scope,counts.get(scope)+1);
        else if(sql.includes('requests-1')&&counts.get(scope)>0)counts.set(scope,counts.get(scope)-1);
        else assert.fail('Unexpected allowance query');
        return [];
      }};
    },
  };
  const receipt={merchant:'Maamoura Pharmacy',amount:50.50,currency:null,items:[
    {title:'BD Microfine Plus 4mm 100pcs',amount:13,category:'Health'},
    {title:'Accu-Chek Instant 50 strips',amount:38,category:'Health'},
  ]};
  let attempt=0;
  const replies=[
    ()=>Response.json({candidates:[{finishReason:'MAX_TOKENS',content:{parts:[{text:'{"merchant":"private receipt text'}]}}]}),
    ()=>new Response('private provider error',{status:429}),
    ()=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"merchant":null,"amount":null,"currency":null,"items":[]}'}]}}]}),
    ()=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[
      {thoughtSignature:'x'.repeat(70000),text:JSON.stringify(receipt)},
    ]}}]}),
  ];
  const warn=t.mock.method(console,'warn',()=>{});
  const server=createApp({db,authStore:{session:async()=>user},recoveryOptions:null,companionOptions:{
    env:{COMPANION_AI_ENABLED:'true',GEMINI_API_KEY:'private-test-key'},
    fetchAI:async()=>replies[attempt++](),
  }}).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.closeAllConnections();server.close();});
  const url=`http://127.0.0.1:${server.address().port}/api/companion/receipt`;
  const image=Buffer.from([255,216,255,255,217]).toString('base64');
  const send=()=>fetch(url,{method:'POST',headers:{'content-type':'application/json',cookie:'daywell_session='+'a'.repeat(64)},body:JSON.stringify({image})});
  for(const code of ['invalid_response','provider_quota','invalid_response']){
    const response=await send();
    assert.equal(response.status,503);
    assert.equal((await response.json()).code,code);
    assert.deepEqual([...counts.values()],[0,0,0,0]);
  }
  const success=await send();
  assert.equal(success.status,200);
  assert.deepEqual(await success.json(),receipt);
  assert.deepEqual([...counts.values()],[1,1,1,1]);
  const limit=await send();
  assert.equal(limit.status,429);
  assert.equal((await limit.json()).code,'allowance_reached');
  assert.equal(attempt,4);
  const lines=warn.mock.calls.map(({arguments:args})=>args.join(' ')).filter(line=>line.startsWith('[receipt-ai]'));
  assert.equal(lines.length,4);
  assert.match(lines[0],/code=invalid_response finishReason=MAX_TOKENS status=200 model=gemini-[\w.-]+ ms=\d+$/);
  assert.match(lines[1],/code=provider_quota finishReason=- status=429/);
  assert.ok(lines.every(line=>!line.includes('private')&&!line.includes(image)));
});
