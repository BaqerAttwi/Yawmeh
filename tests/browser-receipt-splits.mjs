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
const user={id:1,name:'Receipt split tester',email:'split@test.local',role:'user',active:true,permissions:['money','tasks','assistant']};
const seed=Object.fromEntries(Object.entries(demoData()).filter(([,value])=>Array.isArray(value))
 .map(([key,rows])=>[key,rows.map(row=>({...row,user_id:1}))]));
const records={};
const server=createApp({db:memoryDatabase(records,[user]),authStore:{session:async()=>user,listSessions:async()=>[]},recoveryOptions:null}).listen(0,'127.0.0.1');
await once(server,'listening');
const url=`http://127.0.0.1:${server.address().port}`;
const title='Receipt split test';
const longItem='مجموعة هدايا صغيرة من المتجر لأفراد العائلة';
let browser;

try{
 browser=await chromium.launch({headless:true,channel:'msedge'});
 for(const width of [360,1280])for(const language of ['en','ar']){
  for(const key of Object.keys(records))records[key]=structuredClone(seed[key]||[]);
  records.budgets.push({...seed.budgets[0],id:90,title:'Gifts budget',category:'Gifts',amount:4});
  const t=workspaceText(language);
  const context=await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce'});
  await context.route('https://**/*',route=>route.abort());
  await context.route('**/api/companion/ai',route=>route.fulfill({json:{available:true}}));
  let scan=0;
  await context.route('**/api/companion/receipt',route=>route.fulfill({json:{
   merchant:scan++===0?title:'Second receipt',amount:12.5,currency:'USD',
   items:[{title:longItem,amount:6.5,category:'Shopping'},{title:'Book',amount:6,category:'Learning'}],
  }}));
  await context.addInitScript(language=>{
   localStorage.setItem('yawmeh:workspace-language:live:1',language);
   localStorage.setItem('daywell-companion:live:1:language',language);
  },language);
  await context.addCookies([{name:'daywell_session',value:'a'.repeat(64),url}]);
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(url);
  const form=page.locator('dialog[open]');
  async function scanReceipt(){
   await page.locator('.companion-launcher').click();
   await page.locator('.companion-bottom-tools button').nth(2).click();
   const png=await page.evaluate(()=>document.createElement('canvas').toDataURL('image/png').split(',')[1]);
   await page.locator('.companion-tools input[type=file]').last().setInputFiles({name:'receipt.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
   await form.getByRole('region',{name:t('Receipt items')}).waitFor();
  }
  async function go(name){
   if(width<=700)await page.locator('.phone-navigation .sidebar-toggle').click();
   await page.locator('.sidebar').getByRole('button',{name,exact:true}).click();
  }
  await scanReceipt();
  const split=form.getByRole('group',{name:t('Item {number}',{number:1})});
  assert.equal(await split.getByLabel(t('Item name')).inputValue(),longItem);
  await split.getByLabel(t('Category')).selectOption('Gifts');
  await split.getByLabel(t('Amount'),{exact:true}).fill('5.5');
  await form.getByText(t('Still to assign'),{exact:false}).waitFor();
  const save=form.getByRole('button',{name:/^(Save transaction|احفظ العملية)$/});
  await save.click();
  await form.getByRole('alert').waitFor();
  assert.equal(records.entries.some(entry=>entry.title===title),false);
  await split.getByLabel(t('Amount'),{exact:true}).fill('6.5');
  await form.getByText(t('Split total matches'),{exact:true}).waitFor();
  await save.click();
  await form.waitFor({state:'hidden'});
  const entry=records.entries.find(entry=>entry.title===title);
  assert.equal(entry.amount,12.5);
  assert.deepEqual(records.entry_splits.filter(line=>line.entry_id===entry.id).map(line=>[line.amount,line.category]),[[6.5,'Gifts'],[6,'Learning']]);

  await page.locator('.overview-tabs').getByRole('button',{name:t('History'),exact:true}).click();
  const history=page.locator('.history-record').filter({hasText:title});
  await page.locator('.history-controls select').nth(1).selectOption('Learning');
  await history.getByText(t('Receipt items'),{exact:true}).click();
  await history.getByText(longItem,{exact:true}).waitFor();

  await go('Money');
  if(width<=700)await page.locator('.budget-notices-compact summary').click();
  await page.locator('.budget-notice').filter({hasText:'Gifts budget'}).getByText(t('Limit reached'),{exact:false}).waitFor();
  await page.getByRole('group',{name:t('Money views')}).getByRole('button',{name:t('Budgets'),exact:true}).click();
  await page.locator('.item-tile').filter({hasText:'Gifts budget'}).getByText('$6.50',{exact:false}).waitFor();

  await go('Reports');
  await page.locator('.report-details>summary').click();
  await page.locator('.report-details select').first().selectOption('expenses');
  const reportRow=page.locator('.report-details tbody tr').filter({hasText:'Gifts'});
  await reportRow.getByText('$6.50',{exact:true}).waitFor();
  await scanReceipt();
  assert.equal(await split.getByLabel(t('Category')).inputValue(),'Gifts');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  await context.close();
  console.log(`Split receipt workflow passed at ${width}px in ${language}.`);
 }
}finally{
 await browser?.close();
 server.closeAllConnections();
 server.close();
}
