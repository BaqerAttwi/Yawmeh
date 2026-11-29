import React from 'react';
import {Plus,Trash2} from 'lucide-react';
import {maxReceiptLines,moneyCategories} from '../../../../shared/expense-splits.js';
import {cents} from '../../../../shared/domain.js';
import {currencyCatalog,currencyOf,formatMoney,savedRates} from '../../../../shared/currency.js';
import {workspaceText} from '../../lib/workspace-text.js';
import './receipt-splits.css';

export function ReceiptSplits({language,lines,setLines,enabled,onEnable,total,currency,settings,categories,busy}){
 const t=workspaceText(language);
 const remaining=cents(total||0)-lines.reduce((sum,line)=>sum+cents(line.amount||0),0);
 const options=[...new Set([...moneyCategories,...categories,...lines.map(line=>line.category)].filter(Boolean))];
 const update=(index,field,value)=>setLines(current=>current.map((line,i)=>i===index?{...line,[field]:value}:line));
 return <section className="receipt-splits" aria-label={t('Receipt items')}>
  <label className="receipt-split-toggle"><input type="checkbox" checked={enabled} disabled={busy} onChange={event=>onEnable(event.target.checked)}/>{t('Split this receipt into categories')}</label>
  {enabled&&<>
   <p>{t('Check the items and categories before saving. Split amounts must match the expense total.')}</p>
   {lines.map((line,index)=><fieldset key={line.id} disabled={busy}>
    <legend>{t('Item {number}',{number:index+1})}</legend>
    <label className="field"><span>{t('Item name')}</span><input required maxLength={160} dir="auto" value={line.title} onChange={event=>update(index,'title',event.target.value)}/></label>
    <label className="field"><span>{t('Amount')}</span><input required type="number" inputMode="decimal" min=".01" max="999999999" step=".01" value={line.amount??''} onChange={event=>update(index,'amount',event.target.value)}/></label>
    <label className="field"><span>{t('Category')}</span><select required value={line.category} onChange={event=>update(index,'category',event.target.value)}>
     <option value="">{t('Choose a category')}</option>
     {options.map(category=><option key={category} value={category}>{t(category)}</option>)}
    </select></label>
    <button className="secondary" type="button" onClick={()=>setLines(current=>current.filter(item=>item.id!==line.id))}><Trash2 size={15} aria-hidden="true"/>{t('Remove item')}</button>
   </fieldset>)}
   <div className="button-row">
    <button className="secondary" type="button" disabled={busy||lines.length>=maxReceiptLines} onClick={()=>setLines(current=>[...current,receiptLine()])}><Plus size={15} aria-hidden="true"/>{t('Add item line')}</button>
   </div>
   <p className="receipt-split-difference" role="status">{t(!lines.length?'Add at least one item line':remaining===0?'Split total matches':remaining<0?'Over the receipt total':'Still to assign')} {remaining!==0&&<bdi>{formatMoney(Math.abs(remaining),currency||'USD',currencyCatalog(settings))}</bdi>}</p>
  </>}
 </section>;
}

export function ReceiptBreakdown({entry,language}){
 if(!entry.splits?.length)return null;
 const t=workspaceText(language);
 return <details className="receipt-breakdown">
  <summary>{t('Receipt items')}</summary>
  <ul className="receipt-split-lines">{entry.splits.map((line,index)=><li key={index}>
   <bdi>{line.title}</bdi> · {t(line.category)} · <bdi>{formatMoney(cents(line.amount),currencyOf(entry),savedRates(entry))}</bdi>
  </li>)}</ul>
 </details>;
}

export function receiptLine(item={}){
 return {id:crypto.randomUUID(),title:item.title||'',amount:item.amount??'',category:item.category||''};
}
