import assert from 'node:assert/strict';
import {once} from 'node:events';
import {isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createApp} from '../server/src/app.js';
import {demoData} from '../client/src/features/demo/data.js';
import {memoryDatabase} from './helpers/memory-db.js';

const module=process.env.PLAYWRIGHT_MODULE||'playwright';
const {chromium,webkit}=await import(isAbsolute(module)?pathToFileURL(module).href:module);
const engine=process.env.LAYOUT_BROWSER||'chrome';
const user={id:1,name:'Sticky tabs tester',email:'sticky@test.local',active:true,role:'user',permissions:['money','tasks','assistant']};
const records=Object.fromEntries(Object.entries(demoData()).filter(([,value])=>Array.isArray(value))
 .map(([key,rows])=>[key,rows.map(row=>({...row,user_id:1}))]));
const server=createApp({db:memoryDatabase(records,[user]),authStore:{session:async()=>user,listSessions:async()=>[]},recoveryOptions:null}).listen(0,'127.0.0.1');
await once(server,'listening');
const url=`http://127.0.0.1:${server.address().port}`;
let browser;

try{
 browser=await (engine==='webkit'?webkit.launch():chromium.launch({channel:engine}));
 for(const width of [320,360,390,1280])for(const language of ['en','ar'])for(const colorScheme of ['light','dark']){
  const context=await browser.newContext({viewport:{width,height:800},colorScheme,reducedMotion:'reduce'});
  await context.route('https://**/*',route=>route.abort());
  await context.addInitScript(language=>{
   localStorage.setItem('yawmeh:workspace-language:live:1',language);
   localStorage.setItem('yawmeh:theme','system');
  },language);
  await context.addCookies([{name:'daywell_session',value:'a'.repeat(64),url}]);
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(8000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(url);
  const bar=page.locator('.workspace-tab-bar');
  await bar.waitFor();
  await page.waitForFunction(direction=>
   getComputedStyle(document.querySelector('.workspace-tabs')).direction===direction,language==='ar'?'rtl':'ltr');
  // Desktop WebKit and Chrome report a zero safe area. Exercise a nonzero inset as well.
  const inset=width===390?16:0;
  if(inset)await page.evaluate(inset=>document.documentElement.style.setProperty('--workspace-tabs-inset',inset+'px'),inset);

  async function checkSticky(section){
   await bar.evaluate(()=>{
    const content=document.querySelector('.workspace-page-content');
    // Give short or empty views enough content to test scrolling past the tab row.
    if(!content.querySelector('#sticky-test-target')){
     const target=document.createElement('div');
     target.id='sticky-test-target';
     target.style.cssText='margin-block-start:950px;block-size:900px';
     content.append(target);
    }
   });
   const before=await bar.evaluate(bar=>getComputedStyle(bar).borderBlockEndColor);
   assert.equal(before,'rgba(0, 0, 0, 0)',section+' border before scrolling');
   const selected=bar.locator('.workspace-tabs button').last();
   await selected.evaluate(button=>button.click());
   await page.waitForFunction(()=>{
    const row=document.querySelector('.workspace-tabs'),active=row.querySelector('.selected');
    const bounds=row.getBoundingClientRect(),tab=active.getBoundingClientRect();
    return tab.left>=bounds.left-1&&tab.right<=bounds.right+1;
   });
   await page.locator('#sticky-test-target').evaluate(target=>target.scrollIntoView({block:'start'}));
   await page.waitForFunction(inset=>{
    const bar=document.querySelector('.workspace-tab-bar');
    return bar.hasAttribute('data-stuck')&&Math.abs(bar.getBoundingClientRect().top-inset)<=1;
   },inset);
   const result=await bar.evaluate(bar=>{
    const css=getComputedStyle(bar),rect=bar.getBoundingClientRect();
    const target=document.querySelector('#sticky-test-target').getBoundingClientRect();
    const scrollAncestors=[];
    for(let node=bar.parentElement;node&&node!==document.documentElement;node=node.parentElement){
     if(['auto','hidden','scroll'].includes(getComputedStyle(node).overflowY))scrollAncestors.push(node.className);
    }
    const title=document.querySelector('.workspace-page-header h1').getBoundingClientRect();
    const topmost=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
    return {border:css.borderBlockEndColor,background:css.backgroundColor,page:getComputedStyle(document.body).backgroundColor,
     shadow:css.boxShadow,blur:css.backdropFilter,title:title.bottom,offset:target.top-rect.bottom,
     scrollY:window.scrollY,scrollAncestors,overflow:document.documentElement.scrollWidth-innerWidth,aboveContent:bar.contains(topmost)};
   });
   assert.notEqual(result.border,before,section+' border while sticky');
   assert.equal(result.background,result.page);
   assert.equal(result.shadow,'none');
   assert.equal(result.blur,'none');
   assert.ok(result.title<inset&&result.scrollY>0);
   assert.ok(Math.abs(result.offset)<=2,section+' scroll padding '+result.offset);
   assert.deepEqual(result.scrollAncestors,[]);
   assert.ok(result.overflow<=1);
   assert.equal(result.aboveContent,true);
   if(section==='Tasks'){
    const launcher=page.locator('.companion-launcher');
    await launcher.click();
    const panel=page.locator('.companion-chat-panel');
    await panel.waitFor();
    assert.equal(await panel.evaluate(panel=>{
     const tabs=document.querySelector('.workspace-tab-bar');
     const layer=panel.closest('.companion-dock');
     return Number(getComputedStyle(layer).zIndex)>Number(getComputedStyle(tabs).zIndex);
    }),true);
    await launcher.evaluate(button=>button.click());
    await panel.waitFor({state:'hidden'});
    await page.locator('[data-tour="add-task"]').evaluate(button=>button.click());
    const dialog=page.locator('dialog[open]');
    await dialog.waitFor();
    assert.equal(await dialog.evaluate(dialog=>dialog.matches(':modal')),true);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
   }
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.waitForFunction(()=>!document.querySelector('.workspace-tab-bar').hasAttribute('data-stuck'));
  }

  await checkSticky('Overview');
  for(const section of ['Money','Tasks','Reports']){
   if(width<=700){
    await page.locator('.phone-navigation .sidebar-toggle').click();
   }
   await page.locator('.sidebar').getByRole('button',{name:section,exact:true}).click();
   await bar.waitFor();
   await checkSticky(section);
  }
  await page.getByRole('button',{name:'Account menu',exact:true}).click();
  assert.equal(await page.locator('.account-menu').evaluate(menu=>
   Number(getComputedStyle(menu).zIndex)>Number(getComputedStyle(document.querySelector('.workspace-tab-bar')).zIndex)),true);
  assert.deepEqual(errors,[]);
  await context.close();
  console.log(`${engine} ${width}px ${language} ${colorScheme} sticky tabs passed.`);
 }
}finally{
 await browser?.close();
 server.closeAllConnections();
 server.close();
}
