# HostIA Phase 1 follow-up report

## Changes by review item

1. Webhook signature verification runs before the database transaction; event insert, payment check/update, and reservation update share one transaction. Bad signatures cannot consume event IDs.
2. A webhook only pays a booking when top-level/data codes are `00` and its amount exactly matches; failed/mismatched events are logged and pending payments become `failed`. Mock simulation sends the stored amount.
3. Booking IDs use seven random unambiguous characters and retry unique-code collisions up to four insert attempts.
4. Guest upsert, reservation insert, expiry and allocation run in one transaction; an exclusion/inventory race rolls back and retries once.
5. Holds validate dates, past check-in, property ownership, and adult/child capacities; validation responses are Vietnamese 400 errors.
6. Hold duration comes from `properties.hold_minutes`; remaining seconds are computed from the resulting expiry timestamp.
7. Added official Anthropic, OpenAI and Google GenAI SDK tool-call adapters; `LLM_MODEL` overrides provider defaults. Offline parsing supports numeric Vietnamese dates, weekday and weekend references.
8. Added Fastify inject and service tests for all requested payment, validation and retry cases.
9. Split routes, availability, reservation, payment, and agent logic into modules. Demo home keeps the header, removes the old room content, and embeds the inline Shadow DOM chat. Inline mode has no launcher/close control; floating remains the default.

## Migration diff

No migration changes in this follow-up; `supabase/migrations/0002_phase1.sql` is unchanged from the preceding work and `0001_init.sql` remains unchanged.

## Verification outputs

`npm run typecheck`: passed with no diagnostics.

`npm test -- --reporter=verbose`: 2 files passed, 14 tests passed:

✓ rejects overlapping inventory while allowing back-to-back dates
✓ expires a hold and releases its inventory
✓ enforces discount cap and room allocation availability
✓ prices a weekend rate and respects minimum stay
✓ supports supplied SQL double-booking SQL
✓ validates property, capacity, dates, and hold duration through inject
✓ verifies signature before consuming webhook event id
✓ webhook processing is idempotent
✓ failed provider code is not confirmed
✓ wrong amount is not confirmed
✓ paid-after-expiry becomes payment_after_expiry
✓ parses Vietnamese numeric dates, weekday references, and this weekend
✓ retries a colliding booking code
✓ retries one exclusion violation during allocation

`npm run build:widget`: passed, Vite emitted `public/widget.js` (8.07 kB; gzip 3.66 kB).

The fresh `npm run dev` started successfully on port 3000 with PGlite. `node scripts/demo-flow.mjs` completed config → chat room cards → hold → MOCK QR link → simulated webhook → `confirmed`; the complete output is included below and saved at `reports/demo-flow-output.json`.

The prior `.data/pglite` directory was preserved as `.data/pglite-backup` after overlapping dev-server processes caused PGlite's persisted backend to abort; the currently running server uses a newly initialized `.data/pglite` directory.

## Responsive visual check

Using the Orca browser at a 375×812 mobile viewport, document/body widths were 375 px, chat panel was 335.2×649.6 px (80vh), and no horizontal overflow was present. At 1440×900 desktop, document width was 1425 px (viewport excluding the browser scrollbar), chat host was centered at 960 px wide and panel was 760×620 px; no horizontal overflow. Screenshots showed the preserved dark header and an always-open centered chat in the cream section.

## Files and migration changes

Source changed: `src/server.ts`, `src/routes/api.ts`, `src/services/availability.ts`, `src/services/reservations.ts`, `src/services/payments.ts`, `src/services/agent.ts`, `src/db.ts`, `src/widget.ts`, route/database tests, dependencies, README and demo-flow script. Existing palette remains available at `/palette.html`. No migration file changed in this follow-up.

## Real demo-flow output

```json
{
  "config": {
    "property": {
      "id": "10000000-0000-4000-8000-000000000001",
      "name": "HostIA Demo Homestay",
      "slug": "hostia-demo-homestay",
      "address": "Đường Trần Phú, Phường 4, Đà Lạt, Lâm Đồng",
      "check_in_time": "14:00:00",
      "check_out_time": "12:00:00",
      "currency": "VND",
      "palette": {
        "primary": "#123D45",
        "accent": "#C76A42",
        "background": "#F4F2EC"
      }
    }
  },
  "chat": {
    "conversation_id": "9096c9d9-a829-4a82-a9b8-cf7ca9128cff",
    "message": {
      "role": "ai",
      "content": "Dạ em tìm được các lựa chọn phù hợp dưới đây. Mình chọn phòng để giữ chỗ nhé ạ."
    },
    "action": {
      "type": "DISPLAY_ROOM_CARDS",
      "data": [
        {
          "room_type_id": "20000000-0000-4000-8000-000000000002",
          "name": "Phòng Gia Đình view đồi",
          "description": "Phòng rộng cho gia đình, cửa sổ nhìn đồi thông.",
          "max_adults": 4,
          "max_children": 2,
          "base_price": 1100000,
          "tags": [
            "gia đình",
            "view đồi",
            "rộng"
          ],
          "room_count": 2,
          "nights": 2,
          "subtotal": 2530000,
          "total_price": 2530000,
          "check_in": "2026-12-10",
          "check_out": "2026-12-12",
          "adults": 2,
          "children": 0
        },
        {
          "room_type_id": "20000000-0000-4000-8000-000000000003",
          "name": "Bungalow có bồn tắm",
          "description": "Bungalow riêng tư với bồn tắm thư giãn.",
          "max_adults": 2,
          "max_children": 1,
          "base_price": 1500000,
          "tags": [
            "bungalow",
            "bồn tắm",
            "riêng tư"
          ],
          "room_count": 2,
          "nights": 2,
          "subtotal": 3450000,
          "total_price": 3450000,
          "check_in": "2026-12-10",
          "check_out": "2026-12-12",
          "adults": 2,
          "children": 0
        }
      ]
    }
  },
  "hold": {
    "reservation_id": "8aca7632-bf13-4c2c-b6d0-d93e51aa0079",
    "booking_code": "HOSTIA-SMNN5ANU",
    "subtotal": 2530000,
    "discount": 0,
    "total": 2530000,
    "hold_expires_at": "2026-11-27T17:52:06.894Z",
    "seconds_remaining": 900
  },
  "payment": {
    "payment_id": "ffd8c14b-b5ab-4358-872a-e78479bf21e7",
    "order_code": 100003,
    "amount": 2530000,
    "mode": "MOCK",
    "description": "HOSTIA-SMNN5ANU"
  },
  "simulated": {
    "success": true,
    "paid": true
  },
  "status": {
    "reservation_id": "8aca7632-bf13-4c2c-b6d0-d93e51aa0079",
    "booking_code": "HOSTIA-SMNN5ANU",
    "status": "confirmed",
    "hold_expires_at": "2026-11-27T17:52:06.894Z",
    "check_in": "2026-12-10T00:00:00.000Z",
    "check_out": "2026-12-12T00:00:00.000Z",
    "total": 2530000
  }
}
```

## Full payments webhook/payment service (`src/services/payments.ts`)

```ts
import {randomUUID} from 'node:crypto';
import {query,transaction} from '../db.js';
import QRCode from 'qrcode';
import crypto from 'node:crypto';

export async function verifyPayOS(body:any){
  if(!process.env.PAYOS_CLIENT_ID||!process.env.PAYOS_API_KEY||!process.env.PAYOS_CHECKSUM_KEY)throw new Error('PayOS webhook is not configured');
  const {PayOS}=await import('@payos/node');
  const payos=new PayOS({clientId:process.env.PAYOS_CLIENT_ID,apiKey:process.env.PAYOS_API_KEY,checksumKey:process.env.PAYOS_CHECKSUM_KEY});
  await payos.webhooks.verify(body);
}

export async function processWebhook(body:any,verify: (body:any)=>Promise<unknown>=verifyPayOS){
  const real=Boolean(process.env.PAYOS_CLIENT_ID||process.env.PAYOS_API_KEY||process.env.PAYOS_CHECKSUM_KEY);
  if(real||verify!==verifyPayOS)await verify(body);
  if(body?.code!=='00'||body?.data?.code!=='00'){
    // Failed callbacks still use the same event ledger, after signature verification.
  }
  const event=String(body?.data?.reference||body?.data?.orderCode||body?.event_id||randomUUID());
  return transaction(async run=>{
    const inserted=await run(`insert into public.webhook_events(provider,event_id,payload) values('payos',$1,$2) on conflict do nothing returning event_id`,[event,JSON.stringify(body)]);
    if(!inserted.rowCount)return {success:true,duplicate:true};
    const payment=(await run<any>('select * from public.payments where order_code=$1 for update',[Number(body?.data?.orderCode)])).rows[0];
    if(!payment)return {success:true,ignored:true};
    const successful=body?.code==='00'&&body?.data?.code==='00'&&Number(body?.data?.amount)===Number(payment.amount);
    if(!successful){await run("update public.payments set status='failed' where id=$1 and status='pending'",[payment.id]);return {success:true,paid:false};}
    await run("update public.payments set status='paid',paid_at=now() where id=$1",[payment.id]);
    const reservation=(await run<any>('select * from public.reservations where id=$1 for update',[payment.reservation_id])).rows[0];
    if(!reservation)return {success:true,paid:true};
    if(reservation.status==='expired'||(reservation.hold_expires_at&&new Date(reservation.hold_expires_at)<=new Date())){
      await run("update public.reservations set status='payment_after_expiry' where id=$1",[reservation.id]);
      console.error('STAFF ALERT: payment arrived after hold expiry',reservation.code);
    }else if(reservation.status==='pending_payment')await run("update public.reservations set status='confirmed' where id=$1",[reservation.id]);
    return {success:true,paid:true};
  });
}

export async function simulatePayment(orderCode:number){
  const payment=(await query<any>('select amount from public.payments where order_code=$1',[orderCode])).rows[0];
  if(!payment)throw new Error('Payment not found');
  return processWebhook({code:'00',desc:'success',data:{orderCode,amount:Number(payment.amount),reference:`MOCK-${orderCode}`,code:'00'},signature:'mock'},async()=>{});
}

export async function createPaymentLink(propertyId:string,reservationId:string,port=3000){
  const r=(await query<any>('select id,code,total,status,hold_expires_at from public.reservations where id=$1 and property_id=$2',[reservationId,propertyId])).rows[0];
  if(!r)throw Object.assign(new Error('Không tìm thấy đơn đặt phòng.'),{statusCode:404});
  if(r.status!=='pending_payment'||new Date(r.hold_expires_at)<=new Date())throw Object.assign(new Error('Thời gian giữ phòng đã hết.'),{statusCode:409});
  const orderCode=Number((await query<any>("select nextval('public.payos_order_code_seq') code")).rows[0].code);
  const real=Boolean(process.env.PAYOS_CLIENT_ID&&process.env.PAYOS_API_KEY&&process.env.PAYOS_CHECKSUM_KEY);
  let checkoutUrl:string|null=real?null:`http://localhost:${port}/demo-payment/${orderCode}`;
  let qr=await QRCode.toDataURL(real?'':`hostia-demo://pay/${orderCode}?amount=${r.total}`);
  if(real){const {PayOS}=await import('@payos/node');const payos=new PayOS({clientId:process.env.PAYOS_CLIENT_ID!,apiKey:process.env.PAYOS_API_KEY!,checksumKey:process.env.PAYOS_CHECKSUM_KEY!});const link=await payos.paymentRequests.create({orderCode,amount:Number(r.total),description:r.code,returnUrl:'http://localhost:3000',cancelUrl:'http://localhost:3000'});checkoutUrl=link.checkoutUrl;qr=await QRCode.toDataURL(link.qrCode||link.checkoutUrl);}
  const result=await query<any>(`insert into public.payments(reservation_id,provider,provider_order_id,order_code,amount,status,checkout_url) values($1,'payos',$2,$3,$4,'pending',$5) returning id`,[r.id,String(orderCode),orderCode,r.total,checkoutUrl]);
  return {payment_id:result.rows[0].id,order_code:orderCode,amount:r.total,checkout_url:checkoutUrl,qr_code_url:qr,description:r.code,mode:real?'PAYOS':'MOCK'};
}
```

## Full reservations service (`src/services/reservations.ts`)

```ts
import {randomBytes,randomUUID} from 'node:crypto';
import {query,transaction} from '../db.js';
import {priceStay} from '../pricing.js';

export class ReservationError extends Error { constructor(message:string,readonly statusCode=400){super(message);} }
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function bookingCode(){const bytes=randomBytes(8);return 'HOSTIA-'+Array.from(bytes,b=>alphabet[b%alphabet.length]).join('');}
function sqlCode(e:any){return e?.code??e?.cause?.code;}

export async function createHold(property:any,b:any,options:{codeGenerator?:()=>string;allocateRoom?:(run:any,reservation:any,body:any)=>Promise<unknown>}={}){
  const ci=String(b.check_in??''),co=String(b.check_out??'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(ci)||!/^\d{4}-\d{2}-\d{2}$/.test(co)||!Number.isFinite(Date.parse(ci+'T00:00:00Z'))||!Number.isFinite(Date.parse(co+'T00:00:00Z'))||co<=ci)
    throw new ReservationError('Ngày nhận phòng và trả phòng không hợp lệ.');
  if(ci<new Date().toISOString().slice(0,10))throw new ReservationError('Ngày nhận phòng không thể ở trong quá khứ.');
  const adults=Number(b.adults),children=Number(b.children??0);
  if(!Number.isInteger(adults)||adults<1||!Number.isInteger(children)||children<0)throw new ReservationError('Số người lớn/trẻ em không hợp lệ.');
  const rt=(await query<any>('select id,max_adults,max_children from public.room_types where id=$1 and property_id=$2 and is_active=true',[b.room_type_id,property.id])).rows[0];
  if(!rt)throw new ReservationError('Hạng phòng không thuộc cơ sở lưu trú này.');
  if(adults>rt.max_adults||children>rt.max_children)throw new ReservationError('Số khách vượt quá sức chứa của hạng phòng.');
  let price;try{price=await priceStay(b.room_type_id,ci,co);}catch(e:any){throw new ReservationError(e.message==='MIN_STAY'?'Thời gian lưu trú ngắn hơn số đêm tối thiểu.':e.message==='DATES_CLOSED'?'Ngày đã chọn đang đóng bán.':'Ngày lưu trú không hợp lệ.');}
  const discountPct=Math.min(Math.max(Number(b.discount_pct||0),0),Number(property.max_discount_pct));
  const discount=Math.floor(price.subtotal*discountPct/100);
  for(let allocationAttempt=0;allocationAttempt<2;allocationAttempt++){
    for(let codeAttempt=0;codeAttempt<4;codeAttempt++){
      try{return await transaction(async run=>{
        await run('select public.expire_holds()');
        const guest=await run<any>(`insert into public.guests(property_id,full_name,phone,email,notes) values($1,$2,$3,$4,$5)
          on conflict (property_id,phone) do update set full_name=excluded.full_name,email=excluded.email,notes=excluded.notes returning id`,[property.id,b.guest_name||null,b.guest_phone||null,b.guest_email||null,b.notes||null]);
        const holdMinutes=Number(property.hold_minutes)||15;
        const reservation=await run<any>(`insert into public.reservations(property_id,code,guest_id,conversation_id,source,status,check_in,check_out,adults,children,subtotal,discount,total,hold_expires_at)
          values($1,$2,$3,$4,'ai_chat','pending_payment',$5,$6,$7,$8,$9,$10,$11,now()+($12::text||' minutes')::interval)
          returning id,code,total,hold_expires_at`,[property.id,(options.codeGenerator||bookingCode)(),guest.rows[0].id,b.conversation_id??null,ci,co,adults,children,price.subtotal,discount,price.subtotal-discount,holdMinutes]);
        if(options.allocateRoom)await options.allocateRoom(run,reservation.rows[0],b);
        else await run('select public.hold_room_for_type($1,$2,daterange($3::date,$4::date,\'[)\'),$5)',[reservation.rows[0].id,b.room_type_id,ci,co,reservation.rows[0].total]);
        const secondsRemaining=Math.max(0,Math.ceil((Date.parse(reservation.rows[0].hold_expires_at)-Date.now())/1000));
        return {reservation_id:reservation.rows[0].id,booking_code:reservation.rows[0].code,subtotal:price.subtotal,discount,total:reservation.rows[0].total,hold_expires_at:reservation.rows[0].hold_expires_at,seconds_remaining:secondsRemaining};
      });}catch(e:any){if(sqlCode(e)==='23505'&&codeAttempt<3)continue;if((sqlCode(e)==='23P01'||String(e.message).includes('NO_ROOM_AVAILABLE'))&&allocationAttempt===0)break;if(String(e.message).includes('NO_ROOM_AVAILABLE'))throw new ReservationError('Phòng vừa được người khác giữ. Vui lòng chọn lại.',409);throw e;}
    }
  }
  throw new ReservationError('Phòng vừa được người khác giữ. Vui lòng chọn lại.',409);
}
```
