import nodemailer from 'npm:nodemailer@7';
import {brandedEmail,sender} from '../_shared/email-brand.ts';
import {service,reply,same} from '../_shared/common.ts';

async function sendEmail(destination:string,subject:string,body:string){
 const host=Deno.env.get('SMTP_HOST'),pass=Deno.env.get('SMTP_PASSWORD')||Deno.env.get('SMTP_PASS');
 const address=Deno.env.get('SMTP_FROM_EMAIL')||Deno.env.get('SMTP_FROM');
 const user=Deno.env.get('SMTP_USER')||address;
 if(!host||!user||!pass||!address)throw Error('SMTP not configured');
 const port=Number(Deno.env.get('SMTP_PORT')||465);
 if(!Number.isInteger(port)||port<1||port>65535||port===25||port===587)throw Error('Use an allowed SMTP port (typically TLS 465 or alternative 2587); Supabase Edge blocks 25 and 587');
 const transporter=nodemailer.createTransport({host,port,secure:port===465,requireTLS:true,auth:{user,pass},connectionTimeout:8000,socketTimeout:15000});
 await transporter.sendMail({from:sender(address),to:[{name:'',address:destination}],subject,text:body});
}
async function sendWhatsapp(destination:string,body:string){
 const endpoint=Deno.env.get('TURBODEV_SEND_URL'),apiKey=Deno.env.get('TURBODEV_API_KEY');
 if(!endpoint||!apiKey||Deno.env.get('TURBODEV_PAYLOAD_CONFIRMED')!=='true')throw Error('TurboDev adapter requires account-verified endpoint and approved template payload');
 const url=new URL(endpoint);if(url.protocol!=='https:')throw Error('WhatsApp endpoint must be HTTPS');
 const response=await fetch(url.toString(),{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},body:JSON.stringify({to:destination,message:body})});
 if(!response.ok)throw Error('TurboDev delivery rejected: '+response.status);
}
Deno.serve(async req=>{
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 const secret=Deno.env.get('AUTOMATION_WORKER_SECRET');
 if(!secret||!same(req.headers.get('x-worker-secret')||'',secret))return reply({error:'Unauthorized'},401);
 const db=service();
 if(new URL(req.url).searchParams.get('scope')==='enquiry'&&
    (!Deno.env.get('SMTP_PASSWORD')&&!Deno.env.get('SMTP_PASS'))){
   return reply({paused:true,reason:'SMTP configuration required'},503);
 }
 const {data:jobs,error}=new URL(req.url).searchParams.get('scope')==='enquiry'
  ?await db.rpc('claim_enquiry_receipts')
  :await db.rpc('claim_communication_jobs',{batch_size:15});
 if(error)return reply({error:'Unable to claim jobs'},500);
 const results=[];
 for(const job of jobs||[]){
  try{
   if(job.channel==='email'){
    const mail=brandedEmail(job.subject||'',job.body);
    job.subject=mail.subject;
    job.body=mail.text;
    await sendEmail(job.destination,mail.subject,mail.text);
   }
   else await sendWhatsapp(job.destination,job.body);
   const {error:upError}=await db.from('communication_outbox').update({status:'sent',sent_at:new Date().toISOString(),last_error:null}).eq('id',job.id);
   if(upError)throw upError;
   if(job.lead_id)await db.from('crm_messages').insert({lead_id:job.lead_id,channel:job.channel,destination:job.destination,subject:job.subject||null,body:job.body,status:'sent'});
   results.push({id:job.id,status:'sent'});
  }catch(e){
   const attempts=job.attempts||1,dead=attempts>=5,delay=Math.min(24*3600,Math.pow(2,attempts)*60);
   await db.from('communication_outbox').update({status:dead?'dead':'queued',last_error:'Delivery failed',run_after:new Date(Date.now()+delay*1000).toISOString()}).eq('id',job.id);
   results.push({id:job.id,status:dead?'dead':'queued'});
  }
 }
 return reply({processed:results.length,results});
});
