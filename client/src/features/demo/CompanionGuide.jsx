import React,{useEffect,useRef,useState} from 'react';
import {Check} from 'lucide-react';
import {hasAccess} from '../../../../shared/access.js';
import {GuideVideo} from './GuideVideo.jsx';
import './companion-guide.css';

export const learningTopics=[
 ['all','Full tour','جولة كاملة','getting-started'],
 ['money','Money','المال','record-money'],
 ['tasks','Tasks','المهام','create-task'],
 ['receipt','Scan a receipt','امسح إيصالًا','receipt'],
 ['reports','Reports','التقارير','reports'],
];
const steps={
 today:{page:'overview',overviewTab:'checkin',target:'today-add',fallback:'today-tab',copy:['Start on Today to see your available spending and next task.','ابدأ من اليوم لمعرفة المبلغ المتاح للصرف ومهمتك التالية.']},
 expense:{page:'money',tab:'transactions',target:'add-expense',copy:['Open Expense to record a purchase with its amount and category.','افتح المصروف لتسجيل عملية شراء مع مبلغها وفئتها.']},
 budget:{page:'money',tab:'budgets',target:'add-budget',copy:['Set a budget to track spending against a limit.','حدّد ميزانية لمتابعة الإنفاق مقارنةً بالحد.']},
 task:{page:'tasks',target:'add-task',copy:['Open Add task to give your task a name and due date.','افتح إضافة مهمة لتحديد اسمها وتاريخ استحقاقها.']},
 scan:{page:'overview',overviewTab:'checkin',target:'companion-launcher',scan:true,copy:['Open the receipt scanner to photograph a receipt and review its suggested categories.','افتح ماسح الإيصالات لتصوير إيصال ومراجعة الفئات المقترحة.']},
 history:{page:'overview',overviewTab:'history',target:'edit-split',fallback:'history-search',copy:['Open History to find a saved receipt and edit its item names or categories.','افتح السجل للعثور على إيصال محفوظ وتعديل أسماء البنود أو فئاتها.']},
 reports:{page:'reports',target:'report-details',copy:['Open detailed reports to choose a report and a date range.','افتح التقارير التفصيلية لاختيار تقرير ونطاق زمني.']},
};
export function availableLearningTopics(user,mode){
 const money=hasAccess(user,'money'),tasks=hasAccess(user,'tasks');
 return learningTopics.filter(([id])=>id==='all'||(id==='money'&&money)||(id==='tasks'&&tasks)||
  (id==='receipt'&&money&&mode==='live')||(id==='reports'&&(money||tasks)));
}

export function CompanionGuide({topic,user,mode,language,paused,onNavigate,onScan,onFinish,onClose}){
 const ar=language==='ar',t=(en,arText)=>ar?arText:en;
 const [index,setIndex]=useState(0);
 const [ready,setReady]=useState(false);
 const [finished,setFinished]=useState(false);
 const heading=useRef(null),target=useRef(null),navigate=useRef(onNavigate);
 navigate.current=onNavigate;
 const available=availableLearningTopics(user,mode).map(([id])=>id);
 const list={
  all:['today',...(available.includes('money')?['expense','budget']:[]),...(available.includes('tasks')?['task']:[]),
   ...(available.includes('receipt')?['scan','history']:[]),...(available.includes('reports')?['reports']:[])],
  money:['expense','budget'],tasks:['task'],receipt:['scan','history'],reports:['reports'],
 }[topic];
 const step=steps[list[index]];
 const [,en,arabic,video]=learningTopics.find(([id])=>id===topic);
 useEffect(()=>{
  if(finished)return;
  const frame=requestAnimationFrame(()=>navigate.current(step));
  return()=>cancelAnimationFrame(frame);
 },[step,finished]);
 useEffect(()=>{
  if(paused||finished)return;
  setReady(false);
  let frame;
  const find=()=>{
   const next=document.querySelector(`[data-tour="${step.target}"]`)||
    (step.fallback&&document.querySelector(`[data-tour="${step.fallback}"]`));
   if(!next?.getClientRects().length)return;
   observer.disconnect();
   target.current=next;
   next.classList.add('tour-target');
   frame=requestAnimationFrame(()=>{
    next.scrollIntoView({block:next.closest('.workspace-tab-bar,.companion-dock')?'nearest':'start',inline:'nearest',behavior:'instant'});
    setReady(true);
    heading.current?.focus({preventScroll:true});
   });
  };
  const observer=new MutationObserver(find);
  observer.observe(document.querySelector('.app-shell'),{childList:true,subtree:true});
  find();
  return()=>{observer.disconnect();cancelAnimationFrame(frame);target.current?.classList.remove('tour-target');target.current=null;};
 },[step,paused,finished]);
 useEffect(()=>{if(finished)heading.current?.focus({preventScroll:true});},[finished]);
 if(paused)return null;
 return <section className="getting-started-coach companion-coach" aria-labelledby="companion-guide-title" dir={ar?'rtl':'ltr'}
  onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();onClose();}}}>
  <div className="tour-top"><span>{t(`Step ${index+1} of ${list.length}`,`الخطوة ${index+1} من ${list.length}`)}</span>
   <button type="button" className="text-button" onClick={onClose}>{finished?t('Close','إغلاق'):t('Skip','تخطَّ')}</button>
  </div>
  <div className="tour-body">
   <h2 id="companion-guide-title" tabIndex={-1} ref={heading}>{ar?arabic:en}</h2>
   {finished?<><p role="status"><Check size={16} aria-hidden="true"/> {t('Topic completed','اكتمل الموضوع')}</p><GuideVideo id={video} language={language}/></>:
    <p aria-live="polite">{step.copy[ar?1:0]}</p>}
  </div>
  {!finished&&<footer className="button-row">
   <button type="button" className="text-button" disabled={!index} onClick={()=>setIndex(index-1)}>{t('Back','رجوع')}</button>
   <button type="button" className="secondary" disabled={!ready} onClick={()=>{
    if(step.scan)onScan();
    else if(target.current instanceof HTMLInputElement)target.current.focus();
    else target.current?.click();
   }}>{t('Do it now','جرّب الآن')}</button>
   <button type="button" className="primary" onClick={()=>{if(index+1<list.length)setIndex(index+1);else{onFinish(topic);setFinished(true);}}}>{index+1<list.length?t('Next','التالي'):t('Finish','إنهاء')}</button>
  </footer>}
 </section>;
}
