import React,{useEffect,useState} from 'react';
import {assistantLooks,Character} from './Character.jsx';
import './companion-look.css';

export function useCompanionLook(account){
 const key=account+':look';
 const [look,setLook]=useState(()=>{
  try{return assistantLooks.find(option=>option.id===localStorage.getItem(key))?.id||'logo';}catch{return 'logo';}
 });
 useEffect(()=>{
  const update=event=>{
   const {key:changed,look}=event.detail;
   if(changed===key)setLook(look);
  };
  window.addEventListener('yawmeh:companion-look',update);
  return()=>window.removeEventListener('yawmeh:companion-look',update);
 },[key]);
 return [look,value=>{
  setLook(value);
  try{localStorage.setItem(key,value);}catch{}
  window.dispatchEvent(new CustomEvent('yawmeh:companion-look',{detail:{key,look:value}}));
 }];
}

export function CompanionLook({account,language}){
 const [look,choose]=useCompanionLook(account);
 const ar=language==='ar';
 return <section className="card companion-look" aria-labelledby="companion-look-heading">
  <h3 id="companion-look-heading">{ar?'شكل المساعد':'Companion look'}</h3>
  <div className="companion-look-options" role="group" aria-labelledby="companion-look-heading">
   {assistantLooks.map(option=><button key={option.id} type="button" className="secondary" aria-pressed={look===option.id} onClick={()=>choose(option.id)}>
    <Character look={option.id}/><span>{ar?option.ar:option.label}</span>
   </button>)}
  </div>
 </section>;
}
