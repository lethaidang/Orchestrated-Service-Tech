// Bản đồ giao hàng (OpenStreetMap, miễn phí, không cần khoá): gợi ý địa chỉ khách (Photon), quãng đường quán → khách (OSRM),
// tiền ship tính theo kiểu Grab. Dùng ở phần "Lên món" (khi chọn Giao tận nơi) và khung "Đặt shipper giao hàng".
import {FnbError} from './fnb.js';
import {fold} from './extract.js';

// Toạ độ quán (Hẻm 212B Nguyễn Trãi, Cầu Ông Lãnh, Q1 — tra từ OpenStreetMap): điểm xuất phát khi tính đường.
const SHOP_COORD={lat:10.7651858,lon:106.6871501};
const UA={'User-Agent':'ChatOS-inbox/1.0 (restaurant staff inbox)'};

// Tiền ship tham khảo GrabExpress Siêu Tốc (xe máy, TP.HCM): 16.000đ cho 2 km đầu, mỗi km tiếp theo 5.000đ,
// làm tròn lên bội 1.000đ. Nguồn: các trang tổng hợp giá Grab (không có bảng giá chính thức 2026) —
// kiểm tra lại trên app Grab rồi sửa 3 số dưới đây nếu khác.
export const SHIP_PRICE={baseKm:2,baseFee:16000,perKm:5000};
export function grabShipFee(km:number){
 const extra=Math.max(0,km-SHIP_PRICE.baseKm)*SHIP_PRICE.perKm;
 return Math.ceil((SHIP_PRICE.baseFee+extra)/1000)*1000;
}

async function osmJson(url:string){
 const r=await fetch(url,{headers:UA,signal:AbortSignal.timeout(10_000)}).catch(()=>null);
 if(!r||!r.ok){console.error('Bản đồ lỗi',new URL(url).host,r?r.status:'không kết nối được');throw new FnbError('Bản đồ đang bận, thử lại sau ít giây.',502);}
 return r.json() as any;
}
// Photon hay chặn / giới hạn máy chủ dùng chung (vd. Render) → thử lại 1 lần rồi chuyển sang Nominatim (cũng dữ liệu OpenStreetMap)
async function osmPlaces(q:string):Promise<{p:any;lat:number;lon:number}[]>{
 const url='https://photon.komoot.io/api/?'+new URLSearchParams({q,limit:'10',lat:String(SHOP_COORD.lat),lon:String(SHOP_COORD.lon)});
 const j=await osmJson(url).catch(()=>new Promise(ok=>setTimeout(ok,400)).then(()=>osmJson(url))).catch(()=>null);
 if(j)return (j.features||[]).filter((f:any)=>f.properties?.countrycode==='VN').map((f:any)=>({p:f.properties,lon:f.geometry.coordinates[0],lat:f.geometry.coordinates[1]}));
 const n=await osmJson('https://nominatim.openstreetmap.org/search?'+new URLSearchParams({q,format:'jsonv2',addressdetails:'1',countrycodes:'vn',limit:'10',viewbox:'106.35,11.15,107.05,10.35'}));
 return (n||[]).map((x:any)=>{const a=x.address||{};return {lat:Number(x.lat),lon:Number(x.lon),p:{housenumber:a.house_number,street:a.road,name:x.name||undefined,locality:a.suburb||a.quarter,district:a.city_district,city:a.city||a.state}};});
}
async function photon(q:string){
 return (await osmPlaces(q)).map(({p,lat,lon})=>{
  const main=[p.housenumber,p.street].filter(Boolean).join(' ')||p.name||'';
  const secondary=[p.housenumber||p.street?p.name:null,p.locality,p.district,p.city].filter((x:any)=>x&&x!==main).join(', ');
  return {place_id:`osm:${lat},${lon}`,main,secondary,address:[main,secondary,'Việt Nam'].filter(Boolean).join(', '),p,lat,lon};
 });
}
const near=(s:any)=>Math.hypot(s.lat-SHOP_COORD.lat,(s.lon-SHOP_COORD.lon)*Math.cos(SHOP_COORD.lat*Math.PI/180));
const out=({p:_p,lat:_a,lon:_o,...s}:any)=>s;
// "142 Lê Lợi, Bến Thành" → số nhà "142", tên đường "Lê Lợi"; không bắt đầu bằng số nhà → null
export function splitAddress(text:string){
 const m=/^\s*(?:số\s*)?(\d+[a-z]?(?:\/\d+[a-z]?)*)\s+(?:(?:đường|duong|đ\.)\s+)?([^,]+)/iu.exec(text);if(!m)return null;
 const street=m[2]!.replace(/\s+(?:p|q|phường|phuong|quận|quan)\.?\s*\d+.*$/iu,'').trim(); // "Lê Lợi quận 1" → "Lê Lợi"
 return street.length>=2?{number:m[1]!.toLowerCase(),street}:null;
}
// Gợi ý địa chỉ khi nhân viên gõ (chỉ Việt Nam, ưu tiên quanh quán).
// OpenStreetMap thiếu phần lớn số nhà ở VN và chưa biết tên quận cũ → gõ "số nhà + tên đường" thì gợi ý đầu là ĐÚNG địa chỉ đã gõ,
// vị trí lấy theo con đường đó (gần quán nhất) để tính km gần đúng; bỏ gợi ý sai tên đường (gõ Lê Thánh Tôn ra Lê Duẩn).
// Có GOOGLE_MAPS_API_KEY → dùng Google Maps (có số nhà VN như app Grab: Places API (New) + Routes API); khoá lỗi → quay về OpenStreetMap.
const gKey=()=>process.env.GOOGLE_MAPS_API_KEY||'';
async function googleJson(url:string,body:any,fields?:string){
 const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json','X-Goog-Api-Key':gKey(),...(fields?{'X-Goog-FieldMask':fields}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(10_000)}).catch(()=>null);
 if(!r||!r.ok){console.error('Google Maps lỗi',r?.status,await r?.text().catch(()=>''));throw new FnbError('Bản đồ đang bận, thử lại sau ít giây.',502);}
 return r.json() as any;
}
async function googleSuggest(q:string){
 const j=await googleJson('https://places.googleapis.com/v1/places:autocomplete',{input:q,includedRegionCodes:['vn'],languageCode:'vi',locationBias:{circle:{center:{latitude:SHOP_COORD.lat,longitude:SHOP_COORD.lon},radius:30000}}});
 return (j.suggestions||[]).map((s:any)=>s.placePrediction).filter(Boolean).slice(0,6).map((p:any)=>{
  const main=p.structuredFormat?.mainText?.text||p.text?.text||'',secondary=p.structuredFormat?.secondaryText?.text||'';
  return {place_id:'g:'+p.placeId,main,secondary,address:p.text?.text||[main,secondary].filter(Boolean).join(', ')};
 });
}
export async function suggestPlaces(input:string){
 const q=String(input||'').trim().slice(0,200);if(q.length<3)return [];
 if(gKey()){try{return await googleSuggest(q);}catch{/* khoá sai / hết hạn mức → dùng OpenStreetMap bên dưới */}}
 const typed=splitAddress(q);
 if(!typed)return (await photon(q)).slice(0,6).map(out);
 const said=fold(q).split(/[\s,]+/),rest=q.split(',').slice(1).map(x=>x.trim()).join(', ');
 const [a,b]=await Promise.all([photon(q),photon([typed.street,rest].filter(Boolean).join(', ')).catch(()=>[])]);
 const seen=new Set<string>(),onStreet=[...a,...b].filter((s:any)=>{const st=fold(s.p.street||s.p.name||'').replace(/^(duong|hem \S+) /,'').split(/\s+/).filter(Boolean);const k=s.main+'|'+s.secondary;if(seen.has(k)||!st.length||!st.every(w=>said.includes(w)))return false;seen.add(k);return true;});
 const exact=onStreet.find((s:any)=>String(s.p.housenumber||'').toLowerCase()===typed.number);
 if(exact)return [exact,...onStreet.filter((s:any)=>s!==exact)].slice(0,6).map(out);
 const base=[...onStreet].sort((x:any,y:any)=>near(x)-near(y))[0];
 if(!base)return [];
 const where=[base.p.street||base.p.name,base.p.locality||base.p.district,base.p.city].filter(Boolean).join(', ');
 return [{approx:true,place_id:base.place_id,main:q,secondary:'Đúng địa chỉ bạn gõ · km tính gần đúng theo đường '+where,address:q},...onStreet.slice(0,5).map(out)];
}

// Quãng đường (theo đường đi) từ quán tới điểm đã chọn + tiền ship
export async function deliveryQuote(placeId:string,address:string){
 if(String(placeId||'').startsWith('g:')){ // Google: đường đi xe máy từ quán tới địa điểm đã chọn
  const route=async(travelMode:string)=>(await googleJson('https://routes.googleapis.com/directions/v2:computeRoutes',{origin:{location:{latLng:{latitude:SHOP_COORD.lat,longitude:SHOP_COORD.lon}}},destination:{placeId:placeId.slice(2)},travelMode},'routes.distanceMeters,routes.duration')).routes?.[0];
  const r=await route('TWO_WHEELER').catch(()=>null)||await route('DRIVE');
  if(!r?.distanceMeters)throw new FnbError('Không tìm được đường đi tới địa chỉ này.',422);
  const km=Math.round(r.distanceMeters/100)/10;
  return {address:String(address||'').trim().slice(0,300),km,minutes:Math.max(1,Math.round(parseInt(r.duration||'0')/60)),fee:grabShipFee(km)};
 }
 const m=/^osm:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(String(placeId||''));if(!m)throw new FnbError('Địa điểm không hợp lệ.');
 const j=await osmJson(`https://router.project-osrm.org/route/v1/driving/${SHOP_COORD.lon},${SHOP_COORD.lat};${m[2]},${m[1]}?overview=false`);
 const r=j.routes?.[0];if(!r?.distance)throw new FnbError('Không tìm được đường đi tới địa chỉ này.',422);
 const km=Math.round(r.distance/100)/10;
 return {address:String(address||'').trim().slice(0,300),km,minutes:Math.max(1,Math.round(r.duration/60)),fee:grabShipFee(km)};
}

// Cách tính phí ship bằng lời (cho AI và gợi ý trả lời nhân viên)
export const shipRuleText=()=>`phí ship tính theo km đường đi từ quán: ${SHIP_PRICE.baseFee.toLocaleString('vi-VN')}đ cho ${SHIP_PRICE.baseKm} km đầu, mỗi km tiếp theo ${SHIP_PRICE.perKm.toLocaleString('vi-VN')}đ`;

// AI: địa chỉ khách viết bằng chữ → địa điểm khớp nhất trên bản đồ → km + phí ship (null nếu không tìm được)
export async function quoteAddress(text:string){
 // chỉ nhận gợi ý có tên đường / tên địa điểm khớp chữ khách viết (vd. "02 Hải Triều" ≠ "2 Hàm Nghi"); không khớp → null, không đoán
 const said=fold(text),words=(s:string)=>fold(s).match(/[a-z]+/g)||[];
 const pick=async(q:string)=>(await suggestPlaces(q)).find((s:any)=>{if(s.approx)return false;const w=words(s.main);return w.length>0&&w.every(x=>said.includes(x));});
 // bản đồ không biết tên phường/quận cũ ("Bến Nghé, Quận 1") → thử lại với phần "số nhà + tên đường" trước dấu phẩy đầu
 const street=text.split(',')[0]!.trim();
 const best=await pick(text)||(street!==text.trim()&&/\d+[a-z]?(?:\/\d+)*\s+\p{L}/u.test(street)?await pick(street):undefined);if(!best)return null;
 const q=await deliveryQuote(best.place_id,best.address);
 return {...q,matched:best.address};
}
