import React from 'react';
import {CircleAlert,CircleCheck} from 'lucide-react';
import './money-period-summary.css';

export function moneyPeriodHeading(t,language,start,end,currency){
 const format=new Intl.DateTimeFormat(language==='ar'?'ar':'en',{
  month:end?'short':'long',...(end&&{day:'numeric'}),year:'numeric',timeZone:'UTC',numberingSystem:'latn',
 });
 const first=new Date(start+'T00:00:00Z');
 const period=end?format.formatRange(first,new Date(end+'T00:00:00Z')):format.format(first);
 return t('{month} · {currency}',{month:period,currency});
}

export function MoneyPeriodSummary({heading,rows,status,chartNote,children}){
 const StatusIcon=status?.over?CircleAlert:CircleCheck;
 return <section className="money-period-summary">
  <h3>{heading}</h3>
  <dl>
   {rows.map(({key,label,value,color})=><div key={key}>
    <dt>{color&&<span className="money-period-dot" style={{backgroundColor:color}} aria-hidden="true"/>}{label}</dt>
    <dd><bdi>{value}</bdi></dd>
   </div>)}
  </dl>
  <div className="money-period-status" aria-live="polite">
   {status&&<p data-over={status.over}><StatusIcon size={17} aria-hidden="true"/>{status.label} <strong><bdi>{status.value}</bdi></strong></p>}
  </div>
  {chartNote&&<p className="money-period-chart-note"><span className="money-period-dot" style={{backgroundColor:chartNote.color}} aria-hidden="true"/>{chartNote.label}</p>}
  {children}
 </section>;
}
