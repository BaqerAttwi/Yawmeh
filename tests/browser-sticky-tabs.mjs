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
let browser,server;

try{
 browser=await (engine==='webkit'?webkit.launch():chromium.launch({channel:engine}));
 for(const width of [320,360,390,1280])for(const language of ['en','ar'])for(const colorScheme of ['light','dark']){
  server=createApp({db:memoryDatabase(records,[user]),authStore:{session:async()=>user,listSessions:async()=>[]},recoveryOptions:null}).listen(0,'127.0.0.1');
  await once(server,'listening');
  const url=`http://127.0.0.1:${server.address().port}`;
  const context=await browser.newContext({viewport:{width,height:800},colorScheme,reducedMotion:'reduce'});
  await context.route('https://**/*',route=>route.abort());
  await context.route('**/api/companion/ai',route=>route.fulfill({json:{available:true}}));
  await context.addInitScript(language=>{
   localStorage.setItem('yawmeh:workspace-language:live:1',language);
   localStorage.setItem('daywell-companion:live:1:language',language);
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
  const inset=width===390?24:8;
  if(width===390)await page.evaluate(inset=>document.documentElement.style.setProperty('--workspace-tabs-inset',inset+'px'),inset);
  const ar=language==='ar';
  const launcher=page.locator('.companion-launcher');
  const panel=page.locator('.companion-chat-panel');
  const learn=page.locator('.companion-learn');
  await launcher.locator('.assistant-icon-logo').waitFor();
  if(width<=700){
   const box=await launcher.boundingBox();
   assert.deepEqual([box.width,box.height],[64,64]);
  }
  await launcher.click();
  await learn.waitFor();
  await panel.locator('.companion-header-avatar .assistant-icon-logo').waitFor();
  assert.equal((await panel.locator('.companion-header-avatar').boundingBox()).width,44);
  assert.equal(await learn.getByRole('button').count(),6);
  await learn.getByRole('button',{name:ar?'اسألني مباشرةً':'Just ask me'}).click();
  await learn.waitFor({state:'hidden'});
  async function closeChat(){
   await panel.locator('.companion-panel-header button').last().click();
   await panel.waitFor({state:'hidden'});
  }
  await closeChat();
  await launcher.click();
  assert.equal(await learn.count(),0);
  await panel.locator('.companion-guide-chip').click();
  await learn.getByRole('button',{name:ar?'المهام':'Tasks',exact:true}).click();
  const coach=page.locator('.companion-coach');
  await coach.waitFor();
  await page.locator('[data-tour="add-task"].tour-target').waitFor();
  await coach.getByRole('button',{name:ar?'جرّب الآن':'Do it now'}).click();
  await page.locator('dialog[open]').waitFor();
  await page.keyboard.press('Escape');
  await coach.getByRole('button',{name:ar?'إنهاء':'Finish'}).click();
  const video=coach.locator('video');
  assert.equal(await video.locator('source').getAttribute('src'),`/guides/create-task.${language}.mp4`);
  assert.equal(await video.locator('track').getAttribute('srclang'),language);
  assert.equal(await video.getAttribute('poster'),`/guides/create-task.${language}.webp`);
  await coach.getByRole('button',{name:ar?'إغلاق':'Close',exact:true}).click();
  await launcher.click();
  await panel.locator('.companion-guide-chip').click();
  await learn.getByRole('button',{name:ar?'مكتمل المهام':'Completed Tasks'}).waitFor();
  await closeChat();
  async function chooseTopic(en,arabic){
   await launcher.click();
   await panel.locator('.companion-guide-chip').click();
   await learn.getByRole('button',{name:ar?arabic:en,exact:true}).click();
   await coach.waitFor();
  }
  const next=coach.getByRole('button',{name:ar?'التالي':'Next',exact:true});
  const doIt=coach.getByRole('button',{name:ar?'جرّب الآن':'Do it now',exact:true});
  const skip=coach.getByRole('button',{name:ar?'تخطَّ':'Skip',exact:true});
  await chooseTopic('Full tour','جولة كاملة');
  await page.locator('[data-tour="today-add"].tour-target').waitFor();
  await next.click();
  await page.locator('[data-tour="add-expense"].tour-target').waitFor();
  await coach.getByRole('button',{name:ar?'رجوع':'Back',exact:true}).click();
  await page.locator('[data-tour="today-add"].tour-target').waitFor();
  await skip.click();
  await chooseTopic('Money','المال');
  await next.click();
  await page.locator('[data-tour="add-budget"].tour-target').waitFor();
  await skip.click();
  await chooseTopic('Scan a receipt','امسح إيصالًا');
  await doIt.click();
  await panel.locator('input[type=file]').last().waitFor({state:'attached'});
  await closeChat();
  await next.click();
  await page.locator('[data-tour="history-search"].tour-target').waitFor();
  await skip.click();
  await chooseTopic('Reports','التقارير');
  await doIt.click();
  await page.locator('.report-details[open]').waitFor();
  await skip.click();
  await page.locator('[data-tour="nav-overview"]').evaluate(button=>button.click());
  await bar.locator('.overview-tabs').waitFor();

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
   assert.notEqual(before,'rgba(0, 0, 0, 0)',section+' glass border');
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
    return Math.abs(bar.getBoundingClientRect().top-inset)<=1;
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
    const ink=bar.querySelector('button:not(.selected)'),selected=bar.querySelector('.selected');
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
    const context=canvas.getContext('2d',{willReadFrequently:true});
    const rgba=color=>{
     context.clearRect(0,0,1,1);context.fillStyle=color;context.fillRect(0,0,1,1);
     return [...context.getImageData(0,0,1,1).data];
    };
    const luminance=color=>color.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
     .reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
    const ratio=(fg,bg)=>{
     const a=luminance(fg),b=luminance(bg);
     return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    };
    const bg=rgba(css.backgroundColor),alpha=bg[3]/255;
    const against=base=>bg.slice(0,3).map(x=>x*alpha+base*(1-alpha));
    return {border:css.borderBlockEndColor,background:css.backgroundColor,page:getComputedStyle(document.body).backgroundColor,
     shadow:css.boxShadow,blur:css.backdropFilter,title:title.bottom,offset:target.top-rect.bottom,
     scrollY:window.scrollY,scrollAncestors,overflow:document.documentElement.scrollWidth-innerWidth,aboveContent:bar.contains(topmost),alpha,
     contrast:Math.min(...[0,255].map(base=>ratio(rgba(getComputedStyle(ink).color),against(base)))),
     selectedContrast:ratio(rgba(getComputedStyle(selected).color),rgba(getComputedStyle(selected,'::before').backgroundColor))};
   });
   assert.equal(result.border,before,section+' border while sticky');
   assert.ok(Math.abs(result.alpha-.75)<.02);
   assert.equal(result.shadow,'none');
   assert.match(result.blur,/blur\(12px\) saturate\(1.4\)/);
   assert.ok(result.contrast>=4.5&&result.selectedContrast>=4.5,JSON.stringify(result));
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
   await bar.locator('button').first().evaluate(button=>button.click());
   await page.waitForFunction(()=>window.scrollY===0);
  }

  await checkSticky('Overview');
  await page.locator('#sticky-test-target').evaluate(target=>target.scrollIntoView());
  await page.locator('[data-tour="nav-money"]').evaluate(button=>button.click());
  await bar.locator('.segmented').waitFor();
  assert.equal(await page.evaluate(()=>window.scrollY),0);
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
  await page.locator('.account-menu').getByRole('button',{name:'Settings',exact:true}).click();
  const looks=page.locator('.companion-look-options button');
  assert.equal(await looks.count(),4);
  assert.equal(await looks.first().getAttribute('aria-pressed'),'true');
  await looks.nth(2).click();
  assert.equal(await looks.nth(2).getAttribute('aria-pressed'),'true');
  await page.reload();
  await launcher.waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('daywell-companion:live:1:look')),'nova');
  assert.equal(await launcher.locator('.assistant-icon-logo').count(),0);
  assert.match(await launcher.locator(width<=700?'.companion-portrait':'.assistant-icon-artwork').evaluate(el=>getComputedStyle(el).backgroundImage),/nova-wave/);
  if(engine==='chrome'&&width===320&&language==='en'&&colorScheme==='light'){
   const cdp=await context.newCDPSession(page);
   await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});
   assert.equal(await bar.evaluate(el=>getComputedStyle(el).backdropFilter),'none');
   await cdp.detach();
  }
  assert.deepEqual(errors,[]);
  await context.close();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
  server=null;
  console.log(`${engine} ${width}px ${language} ${colorScheme} sticky tabs passed.`);
 }
}finally{
 await browser?.close();
 server?.closeAllConnections();
 server?.close();
}
