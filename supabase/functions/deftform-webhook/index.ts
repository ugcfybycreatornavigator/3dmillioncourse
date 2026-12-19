import {reply,service} from '../_shared/common.ts';

export async function handle(req:Request, db=service) {
 if(req.method!=='POST')return reply({},405);
 const secret=Deno.env.get('DEFTFORM_WEBHOOK_SECRET');
 const form=Deno.env.get('DEFTFORM_FORM_ID');
 if(!secret||!form)return reply({},503);
 const signature=req.headers.get('X-Deftform-Signature-256')||'';
 if(!/^sha256=[a-f0-9]{64}$/.test(signature))return reply({},401);
 const raw=await req.arrayBuffer();
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const bytes=Uint8Array.from(signature.slice(7).match(/../g)!,x=>parseInt(x,16));
 if(!await crypto.subtle.verify('HMAC',key,bytes,raw))return reply({},401);
 let event;
 try{event=JSON.parse(new TextDecoder().decode(raw))}catch{return reply({},400)}
 if(event?.form_id!==form)return reply({},403);
 if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(event.id)||!Array.isArray(event.data))return reply({},422);
 const fields=event.data.flat(2).filter((f:any)=>typeof f?.response==='string');
 function field(pattern:RegExp){
  const found=fields.filter((f:any)=>[f.custom_key,f.label].some(k=>typeof k==='string'&&pattern.test(k.trim())));
  return found.length===1?found[0].response.trim():'';
 }
 const email=field(/^(your[ _-]?)?e-?mail([ _-]?address)?$/i).toLowerCase();
 if(email.length>200||!/^[-a-z0-9._+%]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email))return reply({},422);
 const name=field(/^(your[ _-]?)?(full[ _-]?)?name$/i).slice(0,120);
 // The existing submission trigger creates the receipt in this transaction.
 const {error}=await db().from('crm_leads').upsert({
  visitor_key:event.id,name:name||null,email,source:'deftform',stage:'submitted',
  submitted_at:new Date().toISOString()
 },{onConflict:'visitor_key',ignoreDuplicates:true});
 return error?reply({},503):reply({received:true});
}
if(import.meta.main)Deno.serve(req=>handle(req));
