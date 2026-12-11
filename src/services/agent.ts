import { query } from '../db.js';
import { checkAvailableRooms } from './availability.js';
import { createHold } from './reservations.js';
import { guestLanguage, nextIsoDay } from './profile.js';
import { receptionReply, recordOpenQuestion, ownerTopicOf } from './reception.js';
import { isIsoDate } from '../utils/security.js';

const svcLine = (services: any[] = []) =>
  services.length ? services.map((s) => `${s.name}: ${Number(s.price).toLocaleString('vi-VN')}đ${s.unit ? '/' + s.unit : ''}`).join('; ') : 'chưa có';

const todayVN = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

export const systemPrompt = (property: any, services: any[] = property?.services || []) =>
  `You are the AI host and table-booking receptionist for the F&B restaurant "${property.name}". Accurately answer diner questions and use tools to check table zone availability and package/deposit rates.
Restaurant facts:
- Address: ${property.address || 'n/a'}
- Opening hours: ${String(property.check_in_time || '10:30').slice(0, 5)} – ${String(property.check_out_time || '22:30').slice(0, 5)} daily (last order 21:45)
- Deposit policy: ${Number(property.deposit_pct || 30)}% deposit on table package / minimum spend for holding VIP rooms or reserved tables (100% deducted from the dining bill)
- Featured Set Menus & Dining Packages: ${svcLine(services)}
Guidelines:
- If the guest asks about a set menu, birthday table decoration, vegetarian dishes, or dining packages, answer directly first with the exact listed price; if a question is not covered by these facts or the manager-provided answers below, call handoff_to_human with reason "missing_info" and say you will confirm with the restaurant manager — never invent facts.
- Be warm, hospitable, refined, and concise (like an attentive Saigon bistro host), never robotic.
- Prices are fixed; politely explain there are no extra unannounced discounts. Never negotiate discounts.
- Today is ${todayVN()} (Asia/Ho_Chi_Minh). Turn relative dates (hôm nay, tối nay, trưa mai, tối mai, cuối tuần này, "thứ 7 này", tonight, tomorrow, this weekend) into YYYY-MM-DD before calling check_available_rooms. For single-day dining reservations, set check_in to the dining date and check_out to the next day (YYYY-MM-DD). Never invent a date the diner did not mention.
- When the diner wants to book a table, check availability for their date, time, and party size. Once they pick a seating zone, collect their full name, phone number, dining time (if not already given), and ask if they have any special requests (birthday, allergies, vegetarian, baby chair), asking one missing step naturally at the end of your reply.
- Never ask for national ID/CCCD/passport photos — this is a restaurant, not a hotel.
- Never create payment links or send a deposit QR yourself: once the guest has chosen a table zone and shared name, phone, and dining time, tell them the receptionist will send the confirmation slip & deposit QR shortly.
- If the diner wants to cancel or reschedule an existing table booking, or has a complaint, call handoff_to_human and ask for their booking code (FNB-...) or name + phone.
- Reply in the diner's language (Vietnamese by default, English if they write in English).`;

async function chatHistory(ctx: any, message: string) {
  const { loadHistory } = await import('./reception.js');
  const turns = (await loadHistory(ctx?.conversation_id))
    .filter((t) => (t.role === 'guest' || t.role === 'ai' || t.role === 'staff') && t.content.trim())
    .slice(-20)
    .map((t) => ({ role: t.role === 'guest' ? 'user' : 'assistant', content: t.content }));
  if (turns.length && turns.at(-1)!.role === 'user' && turns.at(-1)!.content.trim() === message.trim()) turns.pop();
  const out: { role: string; content: string }[] = [];
  for (const m of [...turns, { role: 'user', content: message }]) {
    const last = out.at(-1);
    if (last && last.role === m.role) last.content += '\n' + m.content;
    else out.push({ ...m });
  }
  while (out[0]?.role === 'assistant') out.shift();
  return out;
}

export const guestQuestions = {
  vi: {
    full_name: 'Dạ để em giữ bàn, anh/chị cho em xin tên người đặt bàn ạ?',
    phone: 'Anh/chị cho em xin số điện thoại để nhà hàng xác nhận và liên hệ khi tới bàn nhé ạ.',
    dining_time: 'Anh/chị dự định ghé dùng bữa lúc mấy giờ ạ? (Nhà hàng mở cửa 10:30 – 22:30)',
    special_requests: 'Anh/chị có lưu ý đặc biệt nào như dị ứng thực phẩm, món chay, ghế trẻ em hay trang trí sinh nhật không ạ?',
    agreement: 'Em gửi anh/chị phiếu xác nhận đặt bàn: {{agreement_link}} — anh/chị xem lại và bấm "Xác nhận đặt bàn" giúp em nhé ạ.',
    deposit:
      'Em gửi mã QR đặt cọc giữ bàn {{deposit_amount}} (nội dung: {{payment_description}}). Tiền cọc sẽ được trừ 100% trực tiếp vào hóa đơn dùng bữa ạ.',
    fixed: 'Dạ hiện bảng giá thực đơn và gói bàn bên em được niêm yết cố định, mong anh/chị thông cảm ạ.',
  },
  en: {
    full_name: 'To hold your table, may I have the name for the reservation?',
    phone: 'Could you share a phone number so our host team can confirm your table?',
    dining_time: 'What time would you like to dine with us? (We are open 10:30 – 22:30)',
    special_requests: 'Do you have any special requests such as dietary notes, allergies, a high chair, or birthday setup?',
    agreement: 'Here is your table reservation confirmation slip: {{agreement_link}} — please review and tap "Confirm".',
    deposit:
      'Here is the table deposit QR for {{deposit_amount}} (reference: {{payment_description}}). The deposit is 100% credited to your dining bill.',
    fixed: 'Our menu and table package rates are fixed as listed — thank you for understanding.',
  },
};

export const toolDefs = [
  {
    name: 'update_guest_profile',
    description: 'Note diner reservation details from the conversation.',
    input_schema: {
      type: 'object',
      properties: {
        full_name: { type: 'string' },
        phone: { type: 'string' },
        dining_time: { type: 'string', description: 'Dining time in HH:MM format, e.g. 19:00' },
        special_requests: { type: 'string', description: 'Allergies, birthday setup, vegetarian, kids chair, window seat' },
      },
    },
  },
  {
    name: 'check_available_rooms',
    description: 'Kiểm tra các khu vực bàn còn trống và mức chi tiêu / gói giữ bàn theo ngày và số lượng khách.',
    input_schema: {
      type: 'object',
      properties: {
        check_in: { type: 'string', description: 'Ngày dùng bữa (YYYY-MM-DD)' },
        check_out: { type: 'string', description: 'Ngày hôm sau (YYYY-MM-DD), tự tính nếu bỏ trống' },
        adults: { type: 'integer', description: 'Số lượng khách dùng bữa (1-30)' },
        children: { type: 'integer' },
        dining_time: { type: 'string', description: 'Khung giờ dùng bữa (HH:MM)' },
      },
      required: ['check_in', 'adults'],
    },
  },
  {
    name: 'create_reservation',
    description: 'Giữ một bàn theo khu vực bàn, ngày giờ dùng bữa và số lượng khách.',
    input_schema: {
      type: 'object',
      properties: {
        room_type_id: { type: 'string' },
        check_in: { type: 'string' },
        check_out: { type: 'string' },
        dining_time: { type: 'string' },
        special_requests: { type: 'string' },
        adults: { type: 'integer' },
        children: { type: 'integer' },
        guest_name: { type: 'string' },
        guest_phone: { type: 'string' },
      },
      required: ['room_type_id', 'check_in', 'adults', 'guest_name', 'guest_phone'],
    },
  },
  {
    name: 'generate_payment_link',
    description: 'Tạo mã QR đặt cọc giữ bàn cho đơn đặt bàn.',
    input_schema: {
      type: 'object',
      properties: { reservation_id: { type: 'string' } },
      required: ['reservation_id'],
    },
  },
  {
    name: 'handoff_to_human',
    description: 'Chuyển cuộc hội thoại cho nhân viên lễ tân / quản lý nhà hàng.',
    input_schema: {
      type: 'object',
      properties: {
        reason: { type: 'string' },
        summary: { type: 'string' },
        guest_phone: { type: 'string' },
      },
      required: ['reason', 'summary'],
    },
  },
];

export async function executeTool(name: string, args: any, ctx: any) {
  await query("insert into public.messages(conversation_id,role,content,tool_name,tool_payload) values($1,'tool',$2,$3,$4)", [
    ctx.conversation_id,
    `Calling ${name}`,
    name,
    JSON.stringify({ arguments: args }),
  ]);
  try {
    let result: any;
    if (name === 'update_guest_profile') {
      result = { noted: true, saved: false, fields: args };
    } else if (name === 'check_available_rooms') {
      const ci = String(args.check_in || '').slice(0, 10);
      const co = args.check_out && String(args.check_out).slice(0, 10) > ci ? String(args.check_out).slice(0, 10) : isIsoDate(ci) ? nextIsoDay(ci) : '';
      result = await checkAvailableRooms(ctx.property.id, ci, co, Number(args.adults || 2), Number(args.children || 0));
    } else if (name === 'create_reservation') {
      result = await createHold(ctx.property, { ...args, conversation_id: ctx.conversation_id });
    } else if (name === 'generate_payment_link') {
      result = await ctx.createPaymentLink(args.reservation_id);
    } else if (name === 'handoff_to_human' && args.reason === 'missing_info') {
      const guest =
        (
          await query<any>(
            "select content from public.messages where conversation_id=$1 and role='guest' order by created_at desc,id desc limit 1",
            [ctx.conversation_id]
          )
        ).rows[0]?.content || String(args.summary || '');
      await recordOpenQuestion(ctx.property.id, ctx.conversation_id, guest, ownerTopicOf(guest));
      result = { noted: true, notice: 'Đã ghi câu hỏi để quản lý nhà hàng trả lời.' };
    } else if (name === 'handoff_to_human') {
      await query("update public.conversations set mode='human' where id=$1 and mode<>'review'", [ctx.conversation_id]);
      result = { mode: 'human', notice: 'Đã chuyển yêu cầu đến lễ tân nhà hàng.' };
    } else {
      throw new Error('Unknown tool: ' + name);
    }
    await query("insert into public.messages(conversation_id,role,content,tool_name,tool_payload) values($1,'tool',$2,$3,$4)", [
      ctx.conversation_id,
      JSON.stringify(result),
      name,
      JSON.stringify({ arguments: args, result }),
    ]);
    return result;
  } catch (error: any) {
    await query("insert into public.messages(conversation_id,role,content,tool_name,tool_payload) values($1,'tool',$2,$3,$4)", [
      ctx.conversation_id,
      error.message,
      name,
      JSON.stringify({ arguments: args, error: error.message }),
    ]);
    throw error;
  }
}

export function inferDates(text: string) {
  const iso = [...text.matchAll(/(20\d{2}-\d{2}-\d{2})/g)].map((x) => x[1]);
  if (iso.length >= 1 && isIsoDate(iso[0])) {
    const co = iso.length >= 2 && isIsoDate(iso[1]) && iso[1] > iso[0] ? iso[1] : nextIsoDay(iso[0]);
    return { check_in: iso[0], check_out: co };
  }
  const numeric = [
    ...text.matchAll(
      /(?:ngày\s*)?(?<!\d)(\d{1,2})[\/\-](\d{1,2})(?!\d)/gi
    ),
  ];
  const [vnY, vnM, vnD] = todayVN().split('-').map(Number);
  const now = new Date(vnY, vnM - 1, vnD);
  const year = now.getFullYear();
  if (numeric.length) {
    const m = numeric[0];
    const day1 = Number(m[1]);
    const month1 = Number(m[2]);
    if (month1 < 1 || month1 > 12 || day1 < 1 || day1 > 31) return undefined;
    const ci = new Date(year, month1 - 1, day1);
    if (ci.getMonth() !== month1 - 1 || ci.getDate() !== day1) return undefined;
    if (ci < now) ci.setFullYear(year + 1);
    const co = new Date(ci.getFullYear(), ci.getMonth(), ci.getDate() + 1);
    return { check_in: date(ci), check_out: date(co) };
  }
  const lower = text.toLowerCase();
  const f = text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();
  let target: Date | undefined;
  const plus = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
  if (/\b(hom nay|toi nay|trua nay|chieu nay|dem nay|tonight|today|this evening)\b/.test(f)) target = plus(0);
  else if (/\b(ngay mai|toi mai|trua mai|sang mai|chieu mai|tomorrow)\b|^\s*mai\s+(con|co|minh|em|dat|an|ghe|toi)\b/.test(f)) target = plus(1);
  else if (/\b(ngay kia|ngay mot|toi mot|trua mot|day after tomorrow)\b/.test(f)) target = plus(2);
  else if (/cuoi tuan|this weekend|weekend/.test(f)) {
    target = plus((6 - now.getDay() + 7) % 7 || 7);
  } else {
    const weekday = lower.match(/thứ\s*([2-7])|chủ nhật/);
    if (weekday) {
      const weekdayNo = Number(weekday[1]);
      const n = weekday[0].includes('chủ') ? 0 : weekdayNo === 7 ? 6 : weekdayNo - 1;
      target = plus((n - now.getDay() + 7) % 7 || 7);
    }
  }
  if (target) {
    const end = new Date(target);
    end.setDate(end.getDate() + 1);
    return { check_in: date(target), check_out: date(end) };
  }
  return undefined;
}

function date(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function mockAgent(message: string, ctx: any) {
  const normalized = message.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  if (/giam gia|uu dai|khuyen mai|discount|promotion|\bdeal\b/.test(normalized)) {
    const lang = ctx.conversation_id ? await guestLanguage(ctx.conversation_id) : 'vi';
    return { content: lang === 'en' ? guestQuestions.en.fixed : guestQuestions.vi.fixed, action: { type: 'NONE' } };
  }
  if (
    /(gặp|nói chuyện với|nói chuyện|gọi|cần|chuyển|cho gặp|kết nối)\s+(với\s+)?(nhân viên|lễ tân|người thật|quản lý|chủ nhà hàng)|khiếu nại|(gap|noi chuyen voi|goi|can|chuyen) (nhan vien|le tan|nguoi that|quan ly)|khieu nai|talk to (a |the )?(human|person|staff|someone|manager)|real person|speak to (a |the )?(human|person|staff|someone|manager)|complain/i.test(
      message
    )
  ) {
    await executeTool('handoff_to_human', { reason: 'guest_requested', summary: message }, ctx);
    const en = !/[à-ỹđ]/i.test(message) && /\b(talk|speak|human|person|staff|complain|manager|someone)\b/i.test(message);
    return {
      content: en
        ? "I've alerted our restaurant host team 🙏 Please hold on a moment — a staff member will message you directly."
        : 'Dạ em đã báo lễ tân nhà hàng rồi ạ 🙏 Anh/chị chờ em một chút, nhân viên sẽ nhắn trực tiếp hỗ trợ mình ngay nhé.',
      action: { type: 'HANDOFF' },
      handled: true,
    };
  }
  const r = await receptionReply(message, ctx);
  return { ...r, handled: true };
}

export async function providerAgent(message: string, ctx: any) {
  const defs = toolDefs.map(({ name, description, input_schema }) => ({ name, description, parameters: input_schema }));
  const examples = (
    await query<any>('select guest_text,ai_draft,staff_text from public.review_pairs where property_id=$1 and edited=true order by created_at desc limit 5', [
      ctx.property.id,
    ])
  ).rows;
  const words = (message.match(/[\p{L}\p{N}]{4,}/gu) || []).slice(0, 5).map((w: string) => '%' + w + '%');
  const kb = (
    await query<any>('select content from public.kb_chunks where property_id=$1 and (source=$2 or content ilike any($3::text[])) order by id desc limit 5', [
      ctx.property.id,
      'owner_answer:' + ownerTopicOf(message),
      words,
    ])
  ).rows;
  const prompt =
    systemPrompt(ctx.property) +
    (kb.length ? '\nManager-provided answers (use only when relevant; do not infer beyond them):\n' + kb.map((x: any) => x.content).join('\n') : '') +
    (examples.length
      ? '\nHost corrections from this restaurant:\n' +
        examples.map((x: any) => `Khách hỏi: ${x.guest_text}\nAI định trả lời: ${x.ai_draft}\nLễ tân sửa thành: ${x.staff_text}`).join('\n\n')
      : '');

  if (process.env.ANTHROPIC_API_KEY) {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    let msgs: any[] = await chatHistory(ctx, message);
    for (let i = 0; i < 5; i++) {
      const r = await client.messages.create({
        model: process.env.LLM_MODEL || 'claude-3-5-haiku-latest',
        max_tokens: 900,
        system: prompt,
        messages: msgs,
        tools: toolDefs as any,
      });
      const blocks = r.content as any[];
      const calls = blocks.filter((x: any) => x.type === 'tool_use');
      if (!calls.length) return { content: blocks.filter((x: any) => x.type === 'text').map((x: any) => x.text).join(''), action: ctx.actionFromTools };
      msgs = [...msgs, { role: 'assistant', content: blocks }];
      const results = [];
      for (const c of calls) {
        const result = await executeTool(c.name, c.input, ctx);
        ctx.actionFromTools = actionFor(c.name, result);
        results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(result) });
      }
      msgs = [...msgs, { role: 'user', content: results }];
    }
    throw new Error('Agent reached tool call limit');
  }

  if (process.env.OPENAI_API_KEY) {
    const { default: OpenAI } = await import('openai');
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const msgs: any[] = [{ role: 'system', content: prompt }, ...(await chatHistory(ctx, message))];
    for (let i = 0; i < 5; i++) {
      const r = await client.chat.completions.create({
        model: process.env.LLM_MODEL || 'gpt-4o-mini',
        messages: msgs,
        tools: defs.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })) as any,
      });
      const m = r.choices[0].message;
      const calls = (m.tool_calls || []) as any[];
      if (!calls.length) return { content: m.content || '', action: ctx.actionFromTools };
      msgs.push(m as any);
      for (const call of calls) {
        let parsedArgs: any = {};
        try {
          parsedArgs = typeof call.function.arguments === 'string' ? JSON.parse(call.function.arguments || '{}') : call.function.arguments || {};
        } catch {
          parsedArgs = {};
        }
        const result = await executeTool(call.function.name, parsedArgs, ctx);
        ctx.actionFromTools = actionFor(call.function.name, result);
        msgs.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
      }
    }
    throw new Error('Agent reached tool call limit');
  }

  if (process.env.GEMINI_API_KEY) {
    const { GoogleGenAI } = await import('@google/genai');
    const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    let contents: any[] = (await chatHistory(ctx, message)).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));
    for (let i = 0; i < 5; i++) {
      const r = await client.models.generateContent({
        model: process.env.LLM_MODEL || 'gemini-2.5-flash',
        contents,
        config: { systemInstruction: prompt, tools: [{ functionDeclarations: defs as any }] },
      });
      const calls = r.functionCalls || [];
      if (!calls.length) return { content: r.text || '', action: ctx.actionFromTools };
      const parts = [];
      for (const call of calls) {
        const result = await executeTool(call.name || '', call.args || {}, ctx);
        ctx.actionFromTools = actionFor(call.name || '', result);
        parts.push({ functionResponse: { name: call.name, response: { result } } });
      }
      contents = [...contents, { role: 'model', parts: r.candidates?.[0]?.content?.parts || [] }, { role: 'user', parts }];
    }
    throw new Error('Agent reached tool call limit');
  }

  return mockAgent(message, ctx);
}

function actionFor(name: string, result: any) {
  if (name === 'check_available_rooms') return { type: 'DISPLAY_ROOM_CARDS', data: result };
  if (name === 'create_reservation') return { type: 'HOLD', data: result };
  if (name === 'generate_payment_link') return { type: 'PAYMENT_QR', data: result };
  if (name === 'handoff_to_human' && !result?.noted) return { type: 'HANDOFF', data: result };
  return { type: 'NONE' };
}
