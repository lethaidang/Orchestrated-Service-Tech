import {createServer} from 'node:http';

const base=process.env.HOSTIA_URL||'http://127.0.0.1:3000';
const staff=process.env.STAFF_TOKEN||'demo-staff';
const root=await fetch(base).then(r=>r.text());
const key=root.match(/data-key="([^"]+)"/)?.[1];
if(!key)throw new Error('Could not read widget API key from /');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2ioAAAAASUVORK5CYII=','base64');
const imageServer=createServer((req,res)=>{res.writeHead(200,{'content-type':'image/png','content-length':png.length});res.end(png);});
await new Promise(resolve=>imageServer.listen(0,'127.0.0.1',resolve));
const port=imageServer.address().port, external='integration-demo-'+Date.now();
async function json(url,body,headers={}){const r=await fetch(base+url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});const data=await r.json().catch(()=>({text:'<non-json>'}));return {status:r.status,data};}
function compact(value){if(Array.isArray(value))return value.map(compact);if(value&&typeof value==='object'){const out={};for(const [k,v] of Object.entries(value))out[k]=k==='qr_data_url'&&typeof v==='string'?`<QR data URL omitted; ${v.length} chars>`:compact(v);return out;}return value;}
function show(label,result){const d=result?.data||result;let out=result;if(d?.ai_reply)out={status:result.status,conversation_id:d.conversation_id,message:d.message?.content,ai_reply:d.ai_reply?.content,attachments:d.message?.attachments||[]};else if(d?.qr_data_url)out={status:result.status,amount:d.amount,deposit_pct:d.deposit_pct,mode:d.mode,description:d.description,guest_name:d.guest_name,bank:d.bank,qr_data_url:`<QR data URL omitted; ${d.qr_data_url.length} chars>`};console.log(`\n[${label}]`);console.log(JSON.stringify(out,null,2));}
try{
 let result=await json('/api/v1/inbox/dev/simulate',{channel:'zalo',external_user_id:external,sender_name:'Nguyễn An',text:'Mình muốn đặt phòng. Tên mình là Nguyễn An, số 0912 345 678, quốc tịch Việt Nam, dùng CCCD.'},{'x-staff-token':staff});show('Zalo guest profile details',result);
 const conversationId=result.data.conversation_id;
 result=await json('/api/v1/inbox/dev/simulate',{channel:'zalo',external_user_id:external,sender_name:'Nguyễn An',text:'Vâng, tôi đồng ý.'},{'x-staff-token':staff});show('Consent',result);
 for(const side of ['front','back']){result=await json('/api/v1/inbox/dev/simulate',{channel:'zalo',external_user_id:external,sender_name:'Nguyễn An',text:`Ảnh CCCD ${side==='front'?'mặt trước':'mặt sau'}`,attachments:[{type:'image',url:`http://127.0.0.1:${port}/${side}`}]},{'x-staff-token':staff});show(`Store ${side} ID photo`,result);}
 const profile=await fetch(`${base}/api/v1/inbox/conversations/${conversationId}/profile`,{headers:{'x-staff-token':staff}}).then(r=>r.json());show('Auto-filled profile',profile);
 const now=new Date();now.setDate(now.getDate()+15+(Date.now()%20));const check_in=now.toISOString().slice(0,10);now.setDate(now.getDate()+2);const check_out=now.toISOString().slice(0,10);
 result=await json('/api/v1/reservations/hold',{room_type_id:'20000000-0000-4000-8000-000000000001',check_in,check_out,adults:2,children:0,guest_name:profile.full_name,guest_phone:profile.phone,conversation_id:conversationId},{'x-hostia-key':key});show('Link reservation to Zalo conversation',result);
 if(result.status!==201)throw new Error('Could not link demo reservation');
 result=await json('/api/v1/inbox/dev/simulate',{channel:'zalo',external_user_id:external,sender_name:'Nguyễn An',text:'Mình xác nhận đặt phòng nhé.'},{'x-staff-token':staff});show('Automatic agreement/deposit sequence (agreement is withheld until approved template exists)',result);
 const noLegal=await json(`/api/v1/inbox/conversations/${conversationId}/agreement`,{}, {'x-staff-token':staff});show('Agreement creation requires owner legal template',noLegal);
 const deposit=await fetch(`${base}/api/v1/inbox/conversations/${conversationId}/deposit`,{method:'POST',headers:{'x-staff-token':staff}});show('Deposit QR response',{status:deposit.status,data:await deposit.json()});
}finally{await new Promise(resolve=>imageServer.close(resolve));}
