# ChatOST backend follow-up report

## Completion summary

- VietQR: corrected Tag 38 order to AID, beneficiary BIN/account, then QRIBFTTA; field lengths use ASCII byte counts; holder and reference normalize to ASCII uppercase. Exact CRC known vector and normalized holder tests pass.
- PayOS deposit: creates a PayOS payment with kind=deposit and QR/checkout URL when all keys exist; VietQR remains the fallback. The PayOS webhook marks it paid and broadcasts deposit.paid with conversation, reservation and amount. Deposit references use the dash-free booking code plus the ASCII guest name, preserving the code and truncating the name to fit 25 characters; missing guest name returns 409.
- Auto flow: after profile, consent, required ID photos and a linked reservation exist, the pipeline sends a deposit exactly once per reservation. Agreement creation/send occurs only if templates/agreement-legal.html exists; otherwise it is skipped by the AI and staff creation returns 409, per the owner's updated decision.
- Inbound images: consent required, sequential front/back assignment (passport front only), server-side fetch timeout 10 seconds and 8 MB limit, image MIME validation, private disk storage. Web upload creates a guest message then executes the same inbound pipeline.
- APIs/events: profile responses and profile.updated use the UI's full shape; agreement.updated carries the agreed shape; deposit.created includes guest_name and the deposit details. Acceptance stores rendered HTML SHA-256, typed name, accepted timestamp, IP and user-agent.
- Owner direction: discount negotiation was removed from tools; createHold forces discount=0; /suggest returns no promotional suggestions; mock discount requests get the fixed-price reply. Promo/deal columns remain in the schema for future use.

## Migrations and changed files

Added 0006_agreement_audit.sql for agreement hash and accepted user-agent. 0005_integration.sql remains additive and includes guest profiles, private files, agreements, fake demo bank details and deposit payment kind; DB startup now applies 0005/0006. Added integration services/routes, template setup documentation, demo script and tests. The owner-authored docs/agreement-template.md and all UI-owned files were left untouched.

## Verification

- Typecheck: npm run typecheck passed.
- Vitest: 4 files, 26 tests passed. Test names: extracts names/international and Vietnamese phones/countries/ID type; VietQR known vector/CRC; HTML escaping and all seven preview sections/no unresolved placeholders; fixed-price reply; no agreement without legal file; overlapping/back-to-back inventory; hold expiry; discount cap/inventory allocation; weekend/minimum stay pricing; supplied SQL double booking; Meta verify/idempotency; private-file auth/property scope/consent/type/size/retention; profile event shape/staff override/deposit and legal-template gates/acceptance audit; reservation/payment route validation and webhook success/failure/idempotency/late payment; reservation date parsing and retry collisions.
- Dev server: GET / returned HTTP 200; the running server was not stopped.
- Live node scripts/integration-demo.mjs: Zalo profile details 200; consent 200; both image messages 200; profile complete with Nguy?n An, +84912345678, VN, CCCD, front/back private file IDs and missing=[]; reservation hold 201 (HOSTIA-AE5WYTJ7, total 1,300,000 VND); agreement POST 409 because no owner-approved legal template exists; deposit response 200, VietQR, 390,000 VND at 30%, reference HOSTIAAE5WYTJ7 NGUYEN AN, fake Vietcombank account 0000000000. The AI sequence did not create/send an unapproved agreement; it created the deposit once.

## VietQR builder (full content)

```ts
import QRCode from 'qrcode';
export function crc16ccitt(input:string){let crc=0xffff;for(const b of Buffer.from(input,'utf8')){crc^=b<<8;for(let i=0;i<8;i++)crc=(crc&0x8000)?((crc<<1)^0x1021)&0xffff:(crc<<1)&0xffff;}return crc.toString(16).toUpperCase().padStart(4,'0');}
const field=(id:string,value:string)=>id+String(Buffer.byteLength(value,'ascii')).padStart(2,'0')+value;
const ascii=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\u0111/g,'d').replace(/\u0110/g,'D').replace(/[^\x20-\x7E]/g,'');
export function buildVietQrPayload({bin,account,amount,addInfo,holder}:{bin:string;account:string;amount:number;addInfo:string;holder:string}){const consumer=field('00',ascii(bin))+field('01',ascii(account));const mai=field('00','A000000727')+field('01',consumer)+field('02','QRIBFTTA');const name=ascii(holder).toUpperCase().slice(0,25),info=ascii(addInfo).toUpperCase().replace(/[^A-Z0-9 ]/g,'').slice(0,25);const payload=field('00','01')+field('01','12')+field('38',mai)+field('53','704')+field('54',String(Math.round(amount)))+field('58','VN')+field('59',name)+field('60','VIETNAM')+field('62',field('08',info))+'6304';return payload+crc16ccitt(payload);}
export async function vietQrDataUrl(args:{bin:string;account:string;amount:number;addInfo:string;holder:string}){return QRCode.toDataURL(buildVietQrPayload(args));}
```

## Sequencing code (full content)

```ts
export async function advanceGuestJourney(conversation:any,property?:any){
 const profile=await getProfile(conversation.id);if(!profile||missingProfile(profile).length)return {ready:false};
 const reservation=(await query<any>('select * from public.reservations where conversation_id=$1 order by created_at desc limit 1',[conversation.id])).rows[0];if(!reservation)return {ready:false};
 property=property||(await query<any>('select * from public.properties where id=$1',[conversation.property_id])).rows[0];
 let agreement=(await query<any>('select * from public.agreements where conversation_id=$1 order by created_at desc limit 1',[conversation.id])).rows[0];
 if(!agreement){const room=(await query<any>('select rt.name from public.reservation_rooms rr join public.rooms rm on rm.id=rr.room_id join public.room_types rt on rt.id=rm.room_type_id where rr.reservation_id=$1 limit 1',[reservation.id])).rows[0];const pct=Number(property.deposit_pct||30),depositAmount=Math.ceil(Number(reservation.total)*pct/100/1000)*1000;const snapshot={...profile,property_name:property.name,property_address:property.address,booking_code:reservation.code,check_in:reservation.check_in,check_out:reservation.check_out,check_in_time:property.check_in_time,check_out_time:property.check_out_time,room_name:room?.name||'',nights:Math.round((Date.parse(reservation.check_out)-Date.parse(reservation.check_in))/86400000),adults:reservation.adults,children:reservation.children,total:reservation.total,deposit_pct:pct,deposit_amount:depositAmount,balance_amount:Number(reservation.total)-depositAmount,currency:property.currency};const token=agreementToken(),rendered=await legalAgreement(snapshot,token);if(rendered){agreement=(await query<any>("insert into public.agreements(property_id,conversation_id,reservation_id,token,status,snapshot,html,html_sha256) values($1,$2,$3,$4,'sent',$5,$6,$7) returning *",[property.id,conversation.id,reservation.id,token,JSON.stringify(snapshot),rendered.html,rendered.html_sha256])).rows[0];const link=`${process.env.PUBLIC_BASE_URL||'http://localhost:3000'}/a/${token}`;const english=/^[\x00-\x7F]*$/.test(String(conversation.last_message_preview||''));const msg=(english?guestQuestions.en.agreement:guestQuestions.vi.agreement).replace('{{agreement_link}}',link);await sendOutbound(conversation,msg,'ai',null);broadcast('agreement.updated',{conversation_id:conversation.id,id:agreement.id,status:'sent',public_url:'/a/'+token,accepted_at:null});}}
 const payment=(await query<any>("select * from public.payments where reservation_id=$1 and kind='deposit' order by created_at limit 1",[reservation.id])).rows[0];if(!payment){const deposit=await createDepositPayment(property,reservation,profile.full_name);const english=/^[\x00-\x7F]*$/.test(String(conversation.last_message_preview||''));const msg=(english?guestQuestions.en.deposit:guestQuestions.vi.deposit).replace('{{deposit_amount}}',Number(deposit.amount).toLocaleString('vi-VN')+' VND').replace('{{payment_description}}',deposit.description);await sendOutbound(conversation,msg,'ai',null);broadcast('deposit.created',{conversation_id:conversation.id,amount:deposit.amount,deposit_pct:deposit.deposit_pct,mode:deposit.mode,qr_data_url:deposit.qr_data_url,description:deposit.description,bank:deposit.bank,guest_name:deposit.guest_name});return {ready:true,agreement_id:agreement?.id||null,deposit};}return {ready:true,agreement_id:agreement?.id||null};
}
```
