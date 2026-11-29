import test from 'node:test';
import assert from 'node:assert/strict';
import {budgetSpending,expenseAllocations,expenseCategoryTotals} from '../../shared/expense-splits.js';
import {buildWorkspaceReport} from '../../shared/workspace-reports.js';
import {weeklyReview} from '../../shared/planner.js';
import {balances} from '../../shared/domain.js';

test('splits preserve the ledger total and allocate converted cents across reports and budgets',()=>{
 const date='2026-11-29';
 const entry={id:1,type:'expense',date,title:'Receipt',currency:'LBP',exchange_rate:3,amount:.06,category:'Other',splits:[
  {title:'Milk',amount:.02,category:'Groceries'},{title:'Eggs',amount:.02,category:'Groceries'},{title:'Soap',amount:.02,category:'Health'},
 ]};
 const budget={title:'Food',start:'2026-11-01',end:date,amount:10,category:'Groceries'};
 const data={entries:[entry,{...entry,id:2,voided_on:date}],budgets:[budget],tasks:[],subscriptions:[],goal_moves:[]};
 const user={permissions:['money']};
 const range={start:budget.start,end:date,current:date,currency:'USD'};
 assert.deepEqual(expenseAllocations(entry).map(row=>row.cents),[1,0,1]);
 assert.deepEqual(expenseCategoryTotals(data.entries),[
  {category:'Groceries',count:1,amount:1},{category:'Health',count:1,amount:1},
 ]);
 assert.equal(budgetSpending(data.entries,budget),1);
 assert.equal(budgetSpending(data.entries,{...budget,category:null}),2);
 assert.equal(balances(data.entries).available,-2);
 assert.deepEqual(buildWorkspaceReport('expenses',data,user,range).rows,[['Groceries',1,1],['Health',1,1]]);
 assert.equal(buildWorkspaceReport('budgets',data,user,range).rows[0][4],1);
 assert.equal(weeklyReview(data,date).spendingCategories.reduce((sum,category)=>sum+category.amount,0),2);
});
