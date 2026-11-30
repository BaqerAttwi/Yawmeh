import {workspaceText} from "../../lib/workspace-text.js";
import React from 'react';
import {cents} from '../../../../shared/domain.js';
import {budgetSpending} from '../../../../shared/expense-splits.js';
import {formatMoney} from '../../../../shared/currency.js';
import {CardTitle} from '../../components/ui.jsx';

export function BudgetOverview({language,data,start,end,onManage}){
 const t=workspaceText(language);
  const budgets=data.budgets.filter(budget=>budget.start<=end&&budget.end>=start);
  return <section className="card budget-overview" aria-label="Budget overview">
    <CardTitle title={t("Budgets")} subtitle={t("USD limit · Other currencies converted at saved rates")} action={<button className="secondary" onClick={onManage}>{t("Manage")}</button>}/>
    <div className="budget-overview-list">
      {budgets.length===0&&<p>{t("No budgets for these dates.")}</p>}
      {budgets.map(budget=>{
        const limit=cents(budget.amount);
        const spent=budgetSpending(data.entries,budget);
        const ratio=limit>0?spent/limit:0;
        const known=Number.isFinite(ratio);
        return <div className="budget-overview-row" key={budget.id}>
          <div><span>{budget.title}{budget.category&&<small> · {t(budget.category)}</small>}</span><span>{formatMoney(spent)} / {formatMoney(limit)}</span></div>
          {known&&<div className="progress-track" role="img" aria-label={t('{percent}% of monthly budget spent',{percent:Math.round(ratio*100)})}><div className={spent>limit?'over':ratio>=.8?'near':undefined} style={{width:Math.min(100,ratio*100)+'%'}}/></div>}
          {spent>limit&&<small className="budget-over-label">{t('{amount} over budget',{amount:formatMoney(spent-limit)})}</small>}
        </div>;
      })}
    </div>
  </section>;
}
