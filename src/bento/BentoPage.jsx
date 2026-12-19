import React,{useEffect,useRef,useState,Suspense,lazy} from 'react';
import {createPortal} from 'react-dom';
import bentoStyle from './bento.css?inline';
const TrayWorkspace=lazy(()=>import('./features/tray/components/TrayWorkspace').then(m=>({default:m.TrayWorkspace})));
export default function BentoPage({fullHeight=false}){
 const [root,setRoot]=useState(null);
 const [host,setHost]=useState(null);
 const styleRef=useRef(null);
 useEffect(()=>{if(!host)return;const shadow=host.shadowRoot||host.attachShadow({mode:'open'});const style=document.createElement('style');style.textContent=bentoStyle;shadow.append(style);styleRef.current=style;const mount=document.createElement('div');mount.style.cssText='width:100%;height:100%';shadow.append(mount);setRoot(mount);return()=>{setRoot(null);styleRef.current=null;mount.remove();style.remove()};},[host]);
 useEffect(()=>{if(styleRef.current)styleRef.current.textContent=bentoStyle;},[bentoStyle]);
 const frameStyle=fullHeight
  ?{width:'100%',height:'100%',minHeight:560,overflow:'hidden',background:'#eaedf2'}
  :{width:'100%',height:'min(820px, calc(100dvh - 196px))',minHeight:620,overflow:'hidden',borderRadius:14,border:'1px solid #e1e5ed',boxShadow:'0 4px 20px #14233a0a',background:'#eaedf2'};
 return <div className={'bento-embedded'+(fullHeight?' bento-full':'')} ref={setHost} style={frameStyle}>{root&&createPortal(<Suspense fallback={<div style={{padding:32,color:'#64748b',fontSize:13}}>Loading 3D CAD engine…</div>}><TrayWorkspace/></Suspense>,root)}</div>;
}
