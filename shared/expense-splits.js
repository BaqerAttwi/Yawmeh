import {entryCents} from './currency.js';

export const moneyCategories=[
 'Food & drinks','Groceries','Dining out','Housing','Utilities','Transport','Shopping',
 'Health','Insurance','Learning','Entertainment','Travel','Gifts','Bills','Work','Freelance','Savings','Other',
];
export const maxReceiptLines=40;
export const itemCategoryKey=title=>title.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
export const entryCategories=entry=>entry.splits?.length
 ?[...new Set(entry.splits.map(split=>split.category))]
 :[entry.category||'Other'];

export function expenseAllocations(entry,currency='USD'){
 const total=entryCents(entry,currency);
 if(!entry.splits?.length)return [{category:entry.category||'Other',cents:total}];
 const nativeTotal=Math.round(entry.amount*100);
 let nativeUsed=0,convertedUsed=0;
 return entry.splits.map(split=>{
  nativeUsed+=Math.round(split.amount*100);
  // Allocate rounding differences cumulatively so the splits add up to the converted receipt.
  const converted=Math.round(nativeUsed/nativeTotal*total);
  const cents=converted-convertedUsed;
  convertedUsed=converted;
  return {category:split.category,cents};
 });
}

export function expenseCategoryTotals(entries,currency='USD'){
 const groups=new Map();
 for(const entry of entries){
  if(entry.voided_on||entry.type!=='expense')continue;
  const counted=new Set();
  for(const {category,cents} of expenseAllocations(entry,currency)){
   const row=groups.get(category)||{category,count:0,amount:0};
   row.amount+=cents;
   if(!counted.has(category)){row.count++;counted.add(category);}
   groups.set(category,row);
  }
 }
 return [...groups.values()];
}

export function budgetSpending(entries,budget,through=budget.end){
 const end=through<budget.end?through:budget.end;
 return entries.reduce((sum,entry)=>{
  if(entry.type!=='expense'||entry.voided_on||entry.date<budget.start||entry.date>end)return sum;
  if(!budget.category)return sum+entryCents(entry,'USD');
  return expenseAllocations(entry,'USD').reduce((subtotal,split)=>split.category===budget.category?subtotal+split.cents:subtotal,sum);
 },0);
}
