import assert from 'node:assert/strict';
import {once} from 'node:events';
import {isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createApp} from '../server/src/app.js';
import {demoData} from '../client/src/features/demo/data.js';
import {workspaceText} from '../client/src/lib/workspace-text.js';
import {memoryDatabase} from './helpers/memory-db.js';

const module=process.env.PLAYWRIGHT_MODULE||'playwright';
const {chromium}=await import(isAbsolute(module)?pathToFileURL(module).href:module);
const user={id:1,name:'Review Tester',email:'review@test.local',role:'user',active:true,permissions:['money','tasks','assistant'],current_rate:89000};
const data=demoData();
const records=Object.fromEntries(Object.entries(data).filter(([,value])=>Array.isArray(value)).map(([key,value])=>[key,value.map(row=>({...row,user_id:1}))]));
records.entries.push({...records.entries[3],id:999,title:'Old Other expense',category:'Other'});
const server=createApp({db:memoryDatabase(records,[user]),authStore:{session:async()=>user,listSessions:async()=>[]},recoveryOptions:null}).listen(0,'127.0.0.1');
await once(server,'listening');
const url=`http://127.0.0.1:${server.address().port}`;
let browser;
try{
 browser=await chromium.launch({headless:true,channel:'msedge'});
 for(const width of [1280,360])for(const language of ['en','ar'])for(const colorScheme of ['light','dark']){
  const t=workspaceText(language);
  const context=await browser.newContext({viewport:{width,height:850},colorScheme,reducedMotion:'reduce'});
  await context.route('https://**/*',route=>route.abort());
  await context.route('**/api/companion/ai',route=>route.fulfill({json:{available:true}}));
  const title=`Receipt queue ${width} ${language} ${colorScheme}`;
  await context.route('**/api/companion/receipt',route=>route.fulfill({json:{merchant:title,amount:12.5,currency:'USD'}}));
  if(language==='ar')await context.addInitScript(()=>localStorage.setItem('yawmeh:workspace-language:live:1','ar'));
  await context.addInitScript(language=>localStorage.setItem('daywell-companion:live:1:language',language),language);
  await context.addCookies([{name:'daywell_session',value:'a'.repeat(64),url}]);
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(url);
  const form=page.locator('dialog[open]');
  async function status(container,state,label){
   const chip=container.locator(`[data-record-status="${state}"]`).filter({hasText:t(label)});
   await chip.waitFor();
   assert.equal(await chip.locator('svg').getAttribute('aria-hidden'),'true');
  }
  async function keyboard(height){
   await page.evaluate(height=>{
    Object.defineProperty(window.visualViewport,'height',{configurable:true,get:()=>height});
    window.visualViewport.dispatchEvent(new Event('resize'));
   },height);
  }
  await page.locator('.companion-launcher').click();
  if(width===360){
   const panel=page.locator('.companion-chat-panel');
   await page.waitForFunction(()=>{
    const panel=document.querySelector('.companion-chat-panel').getBoundingClientRect();
    const bar=document.querySelector('.phone-navigation').getBoundingClientRect();
    return panel.bottom<=bar.top;
   });
   await keyboard(300);
   await panel.and(page.locator('.companion-keyboard-open')).waitFor();
   const composer=await panel.locator('.companion-composer').boundingBox();
   assert.ok(composer.y+composer.height<=300);
   await keyboard(850);
  }
  const beforeHelp=records.entries.length;
  const message=page.locator('#companion-question');
  await message.fill(language==='ar'?'وين قائمة المراجعة؟':'Where is Needs review?');
  await message.press('Enter');
  await page.locator('.companion-reply-sections').getByText(language==='ar'?'اختر الفئة لاحقًا':'Choose a category later',{exact:false}).waitFor();
  assert.equal(records.entries.length,beforeHelp);
  await page.locator('.companion-bottom-tools button').nth(2).click();
  const photo=page.locator('.companion-tools input[type=file]').last();
  const png=await page.evaluate(()=>document.createElement('canvas').toDataURL('image/png').split(',')[1]);
  await photo.setInputFiles({name:'receipt.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await form.waitFor();
  await status(form.locator('.modal-heading'),'draft','Draft to review');
  assert.equal(await form.locator('[name=title]').inputValue(),title);
  assert.equal(await form.locator('[name=amount]').inputValue(),'12.5');
  await form.locator('.modal-heading button').click();
  assert.equal(records.entries.filter(entry=>entry.title===title).length,0);
  await page.reload();
  if(width<=700)await page.locator('.sidebar-toggle').click();
  await page.locator('.sidebar').getByRole('button',{name:'Money',exact:true}).click();
  const queue=page.locator('.money-review');
  await queue.locator('summary').click();
  assert.equal(await queue.getByText('Old Other expense',{exact:true}).count(),0);
  await queue.getByRole('button',{name:t('Review receipt'),exact:true}).click();
  await status(form.locator('.modal-heading'),'draft','Draft to review');
  assert.equal(await form.locator('[name=title]').inputValue(),title);
  assert.equal(await form.locator('[name=category]').inputValue(),'');
  await form.getByRole('button',{name:/^(Save transaction|احفظ العملية)$/}).click();
  await form.waitFor({state:'hidden'});
  await status(page.locator('.toast'),'workspace','Saved to workspace');
  assert.equal(await page.locator('.toast [data-record-status="workspace"]').evaluate(chip=>{
   const probe=document.createElement('span');
   Object.assign(probe.style,{backgroundColor:'var(--success-soft)',borderColor:'var(--success)',color:'var(--text)'});
   chip.append(probe);
   const actual=getComputedStyle(chip),expected=getComputedStyle(probe);
   const matches=actual.backgroundColor===expected.backgroundColor&&actual.borderBlockStartColor===expected.borderBlockStartColor&&actual.color===expected.color;
   probe.remove();
   return matches;
  }),true);
  assert.equal(records.entries.filter(entry=>entry.title===title).length,1);
  const row=queue.locator('.money-review-row').filter({hasText:title});
  if(await queue.getAttribute('open')===null)await queue.locator('summary').click();
  await row.getByRole('button',{name:t('Review category'),exact:true}).click();
  assert.equal(await form.locator('[name=category]').inputValue(),'Other');
  await form.getByRole('button',{name:t('Confirm review'),exact:true}).click();
  await row.waitFor({state:'hidden'});
  const entry=records.entries.find(item=>item.title===title);
  assert.equal(entry.reviewed,true);
  assert.equal(entry.category_review_requested,false);
  assert.equal(entry.amount,12.5);
  await page.locator('.transaction-register .card-heading').getByRole('button',{name:t('Expense'),exact:true}).click();
  const deliberateOther='Intentional Other '+title;
  await form.locator('[name=title]').fill(deliberateOther);
  await form.locator('[name=amount]').fill('1.25');
  await form.locator('[name=category]').selectOption('Other');
  await form.getByRole('button',{name:/^(Save transaction|احفظ العملية)$/}).click();
  await form.waitFor({state:'hidden'});
  assert.equal(await queue.getByText(deliberateOther,{exact:true}).count(),0);
  assert.equal(records.entries.find(item=>item.title===deliberateOther)?.category_review_requested,undefined);

  await page.locator('.companion-launcher').click();
  await message.fill(`Rename expense "${title}" to ${title} updated`);
  await message.press('Enter');
  await status(page.locator('.companion-reply').last(),'draft','Draft to review');
  await page.getByRole('button',{name:language==='ar'?'راجع التغيير':'Review change',exact:true}).click();
  await status(form.locator('.modal-heading'),'draft','Draft to review');
  assert.equal(entry.title,title);
  if(width===360){
   await keyboard(300);
   await form.and(page.locator('.record-review-keyboard')).waitFor();
   const submit=await form.locator('.modal-footer .primary').boundingBox();
   assert.ok(submit.y>=0&&submit.y+submit.height<=300);
  }
  await form.getByRole('button',{name:language==='ar'?'أكّد التغيير':'Confirm change',exact:true}).click();
  await form.waitFor({state:'hidden'});
  if(width===360)await keyboard(850);
  await status(page.locator('.toast'),'workspace','Saved to workspace');
  await page.locator('.companion-launcher').click();
  await status(page.locator('.companion-reply').last(),'workspace','Saved to workspace');

  if(width===360){
   await page.locator('.companion-panel-header button').last().click();
   await page.locator('.phone-add').click();
   await status(form.locator('.modal-heading'),'draft','Draft to review');
   await form.getByRole('button',{name:new RegExp(t('Expense'))}).click();
  }else{
   await page.locator('.companion-bottom-tools button').nth(2).click();
   await page.locator('.companion-add-grid').getByRole('button',{name:language==='ar'?'مصروف':'Expense',exact:true}).click();
  }
  await status(form.locator('.modal-heading'),'draft','Draft to review');
  await form.locator('[name=title]').fill(`Offline ${title}`);
  await form.locator('[name=amount]').fill('2.50');
  await context.setOffline(true);
  await form.getByRole('button',{name:/^(Save transaction|احفظ العملية)$/}).click();
  await form.waitFor({state:'hidden'});
  await status(page.locator('.toast'),'device','Saved on this device');
  assert.equal(records.entries.some(item=>item.title===`Offline ${title}`),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log(`Companion review, Quick Add, and receipts passed at ${width}px in ${language}, ${colorScheme}.`);
  await context.close();
 }
}finally{
 await browser?.close();
 server.closeAllConnections();
 server.close();
}
