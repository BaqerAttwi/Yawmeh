import React,{useLayoutEffect,useRef} from 'react';

function showSelectedTab(row){
 const selected=row.querySelector('.selected');
 if(!selected)return;
 const viewport=row.getBoundingClientRect();
 const tab=selected.getBoundingClientRect();
 const inset=4;
 const before=tab.left-viewport.left-inset;
 const after=tab.right-viewport.right+inset;
 if(before<0||after>0)row.scrollBy({left:before<0?before:after,behavior:'instant'});
}

export function WorkspaceTabs({as:Row='div',label,className='',selected,language,children}){
 const anchor=useRef(null),bar=useRef(null),row=useRef(null);
 useLayoutEffect(()=>{
  const marker=anchor.current,container=bar.current,strip=row.current;
  const root=document.documentElement;
  function updateStuck(){
   const inset=parseFloat(getComputedStyle(container).insetBlockStart)||0;
   container.toggleAttribute('data-stuck',marker.getBoundingClientRect().top<inset);
  }
  function resize(){
   root.style.setProperty('--workspace-tabs-height',container.getBoundingClientRect().height+'px');
   updateStuck();
   showSelectedTab(strip);
  }
  const observer=new ResizeObserver(resize);
  observer.observe(container);
  window.addEventListener('scroll',updateStuck,{passive:true});
  window.addEventListener('resize',resize);
  let active=true;
  void document.fonts.ready.then(()=>{if(active)resize();});
  resize();
  return ()=>{
   active=false;
   observer.disconnect();
   window.removeEventListener('scroll',updateStuck);
   window.removeEventListener('resize',resize);
   root.style.removeProperty('--workspace-tabs-height');
  };
 },[]);
 useLayoutEffect(()=>{showSelectedTab(row.current);},[selected,language]);
 return <>
  <div className="workspace-tab-anchor" aria-hidden="true" ref={anchor}/>
  <div className="workspace-tab-bar" ref={bar}>
   <Row className={`workspace-tabs ${className}`} role={Row==='nav'?undefined:'group'} aria-label={label} ref={row}>{children}</Row>
  </div>
 </>;
}
