// YourHearth: ChatGPT trả lời khách trước, lỗi thì Gemini thay; khách chỉ thấy một tên.
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { closeDb, initDb, query } from '../src/db.js';
import { aiHealth, aiProvider, providerAgent } from '../src/svc/ai/agent.js';

const KEYS = ['CHATGPT_API_KEY', 'CHATGPT_MODEL', 'GEMINI_API_KEY', 'GCP_API_KEY', 'OPENAI_API_KEY'];
KEYS.push('ANTHROPIC_API_KEY', 'LLM_MODEL');
const before = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));
let now = Date.now();
let property: any;
let asked: { host: string; body: any }[] = [];
let chatGpt: (body: any) => Response;

const say = (content: string | null, tool_calls?: any[]) =>
  Response.json({ model: 'gpt-6-luna', choices: [{ message: { role: 'assistant', content, tool_calls } }] });

beforeAll(async () => {
  await initDb({ memory: true });
  property = (await query<any>('select * from svc_shop.properties limit 1')).rows[0];
});
beforeEach(() => {
  now += 3_600_000; // mỗi test cách nhau 1 giờ: hết thời gian ChatGPT nghỉ sau lỗi của test trước
  vi.useFakeTimers({ toFake: ['Date'], now });
  for (const key of KEYS) delete process.env[key];
  process.env.CHATGPT_API_KEY = 'chatgpt-test';
  process.env.GEMINI_API_KEY = 'gemini-test';
  asked = [];
  vi.stubGlobal('fetch', async (input: any, init: any) => {
    const url = new URL(String(input?.url ?? input));
    const body = JSON.parse(init.body);
    asked.push({ host: url.host, body });
    if (url.host === 'api.openai.com') return chatGpt(body);
    return Response.json({ candidates: [{ content: { parts: [{ text: 'Gemini trả lời' }] } }] });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
afterAll(async () => {
  for (const key of KEYS)
    if (before[key] === undefined) delete process.env[key];
    else process.env[key] = before[key];
  await closeDb();
});

const hosts = () => asked.map((call) => call.host);
const GEMINI = 'generativelanguage.googleapis.com';

it('có cả hai khoá: ChatGPT trả lời, dùng chung tên và lời dặn; không gọi Gemini', async () => {
  chatGpt = () => say('ChatGPT trả lời');
  expect((await providerAgent('quán có phở không', { property })).content).toBe('ChatGPT trả lời');
  expect(hosts()).toEqual(['api.openai.com']);
  expect(asked[0]!.body).toMatchObject({ model: 'gpt-6-luna', reasoning_effort: 'none' });
  expect(asked[0]!.body.messages[0].content).toContain('You are YourHearth');
  expect(aiProvider()).toBe('chatgpt+gemini');
});

it('ChatGPT hết tiền: Gemini trả lời ngay, khách sau không phải chờ ChatGPT lỗi lại', async () => {
  chatGpt = () =>
    Response.json({ error: { message: 'insufficient_quota', code: 'insufficient_quota' } }, { status: 429 });
  expect((await providerAgent('quán có phở không', { property })).content).toBe('Gemini trả lời');
  expect((await providerAgent('quán có bún không', { property })).content).toBe('Gemini trả lời');
  expect(hosts()).toEqual(['api.openai.com', GEMINI, GEMINI]);
  expect(asked[1]!.body.systemInstruction.parts[0].text).toContain('You are YourHearth');
  expect(aiHealth.last_error?.status).toBe('chatgpt 429 insufficient_quota');
});

it('ChatGPT đã giữ bàn / lên đơn rồi mới lỗi: không để Gemini làm lại lần nữa', async () => {
  chatGpt = () => Response.json({ error: { message: 'down' } }, { status: 500 });
  const ctx = { property, committedAction: { type: 'ORDER', data: { code: 'A1' } } };
  const reply = await providerAgent('ok chốt đơn phở nha', ctx);
  expect(reply.content).toContain('đã ghi nhận đơn');
  expect(hosts()).toEqual(['api.openai.com']);
});

it('mẫu fine-tune cũ không nhận reasoning_effort', async () => {
  process.env.CHATGPT_MODEL = 'ft:gpt-4.1-mini:quan::abc';
  chatGpt = () => say('ok');
  await providerAgent('quán có phở không', { property });
  expect(asked[0]!.body.model).toBe('ft:gpt-4.1-mini:quan::abc');
  expect(asked[0]!.body).not.toHaveProperty('reasoning_effort');
});

it('những gì đã học khi dùng Gemini thì ChatGPT nhận y hệt: câu nhân viên trả lời, chữ viết tắt, luật quán, thực đơn', async () => {
  await query('insert into svc_ai.kb_chunks(property_id,source,content) values($1,$2,$3)', [
    property.id,
    'owner_answer:amen:chỗ đậu xe',
    '[amen:chỗ đậu xe] có chỗ đậu xe không\nDạ quán có bãi xe miễn phí bên hông ạ',
  ]);
  await query('insert into svc_ai.ai_shorthand(property_id,term,meaning) values($1,$2,$3)', [
    property.id,
    'dxe',
    'đậu xe',
  ]);
  chatGpt = () => say('ok');
  await providerAgent('quán có chỗ dxe ko', { property });
  delete process.env.CHATGPT_API_KEY;
  await providerAgent('quán có chỗ dxe ko', { property });

  expect(hosts()).toEqual(['api.openai.com', GEMINI]);
  const [toChatGpt, toGemini] = asked.map((call) => call.body);
  const learned = toChatGpt.messages[0].content;
  expect(learned).toContain('bãi xe miễn phí bên hông');
  expect(learned).toContain('Phở bò tái — 65.000đ');
  expect(learned).toContain('OWNER RULES FOR AI');
  expect(learned).toBe(toGemini.systemInstruction.parts[0].text);
  expect(toChatGpt.messages.at(-1).content).toContain('dau xe'); // đã hiểu chữ viết tắt vừa học
  expect(toChatGpt.messages.at(-1).content).toBe(toGemini.contents.at(-1).parts[0].text);
  expect(toChatGpt.tools.map((tool: any) => tool.function.name)).toEqual(
    toGemini.tools[0].functionDeclarations.map((tool: any) => tool.name),
  );
});

it('AI đọc sai tổng tiền: khách nhận đúng tổng máy chủ tính, và "ok chốt" thì đơn được tạo thật', async () => {
  const conversation = (
    await query<any>(
      "insert into svc_inbox.conversations(property_id,channel,external_user_id,mode) values($1,'web','sai-tong','ai') returning id",
      [property.id],
    )
  ).rows[0].id;
  const write = (role: string, content: string) =>
    query(
      "insert into svc_inbox.messages(conversation_id,role,content,direction,delivery_status) values($1,$2,$3,$4,'sent')",
      [conversation, role, content, role === 'guest' ? 'in' : 'out'],
    );
  const order = {
    fulfillment: 'takeaway',
    items: [
      { name: 'Cơm gà xối mỡ', qty: 2 },
      { name: 'Trà đào cam sả', qty: 1, note: 'ít ngọt' },
    ],
    guest_name: 'Trang',
    guest_phone: '0901234567',
  };
  const call = {
    id: 'c1',
    type: 'function',
    function: { name: 'create_order', arguments: JSON.stringify(order) },
  };
  const orders = async () =>
    (await query<any>('select total from svc_order.orders where conversation_id=$1', [conversation])).rows;
  const wrong = 'Dạ em đọc lại đơn: 2 cơm gà, 1 trà đào (tổng 45.000đ). Chị xác nhận nhé?';
  chatGpt = (body) => (body.messages.at(-1).role === 'tool' ? say(wrong) : say(null, [call]));

  await write('guest', '0901234567, không dị ứng gì');
  const ctx = () => ({ property, conversation_id: conversation });
  const first = await providerAgent('0901234567, không dị ứng gì', ctx());
  expect(first.content).toContain('2 Cơm gà xối mỡ, 1 Trà đào cam sả (ít ngọt), mang về, tổng 163.000đ');
  expect(first.content).not.toContain('45.000đ');
  expect(await orders()).toHaveLength(0);

  await write('ai', first.content);
  await write('guest', 'ok chốt nha');
  chatGpt = (body) => (body.messages.at(-1).role === 'tool' ? say('Dạ em lên đơn rồi ạ') : say(null, [call]));
  const second = await providerAgent('ok chốt nha', ctx());
  expect(second.content).toBe('Dạ em lên đơn rồi ạ');
  expect(await orders()).toHaveLength(1);
});

it('khách hỏi "hết nhiêu": AI nói sai tổng thì gửi đúng tổng máy chủ đã tính', async () => {
  const conversation = (
    await query<any>(
      "insert into svc_inbox.conversations(property_id,channel,external_user_id,mode) values($1,'web','het-nhieu','ai') returning id",
      [property.id],
    )
  ).rows[0].id;
  const ask = async () =>
    (
      await providerAgent('2 phở 3 cà phê 1 flan hết nhiêu', {
        property,
        conversation_id: conversation,
      })
    ).content;
  const items = [
    { name: 'Phở bò tái', qty: 2 },
    { name: 'Cà phê sữa đá', qty: 3 },
    { name: 'Bánh flan caramel', qty: 1 },
  ];
  const call = {
    id: 'c1',
    type: 'function',
    function: { name: 'price_items', arguments: JSON.stringify({ items }) },
  };
  let answer = 'Dạ tổng cộng 25.000đ ạ.';
  chatGpt = (body) => (body.messages.at(-1).role === 'tool' ? say(answer) : say(null, [call]));
  expect(await ask()).toBe(
    'Dạ 2 Phở bò tái, 3 Cà phê sữa đá, 1 Bánh flan caramel tổng 260.000đ ạ. Mình lấy mang về hay giao tận nơi ạ?',
  );
  answer = 'Dạ của mình hết 260.000đ ạ.';
  expect(await ask()).toBe(answer);
});

it('khách dị ứng: không để AI bảo món "không có sữa, yên tâm"; món có ghi rõ chất đó thì vẫn cảnh báo', async () => {
  const reply = async (message: string, answer: string) => {
    chatGpt = () => say(answer);
    return (await providerAgent(message, { property })).content;
  };
  const unsafe = await reply(
    'bé nhà chị dị ứng sữa, có món nào cho bé không',
    'Dạ quán có phở bò tái 65.000đ ạ. Món này không có sữa nên chị yên tâm cho bé dùng nha.',
  );
  expect(unsafe).toContain('phở bò tái 65.000đ');
  expect(unsafe).toContain('nhờ bếp kiểm tra');
  expect(unsafe).not.toMatch(/yên tâm|không có sữa/);
  for (const fine of [
    'Dạ gỏi cuốn tôm thịt có tôm ạ, mình dị ứng tôm thì không nên dùng món này.',
    'Dạ mô tả gỏi cuốn không ghi đậu phộng, để an toàn em hỏi lại bếp rồi báo mình nha.',
  ])
    expect(await reply('mình dị ứng tôm với đậu phộng', fine)).toBe(fine);
  // không nói tới dị ứng thì giữ nguyên
  expect(await reply('đơn mình ổn chưa', 'Dạ mình yên tâm nha.')).toBe('Dạ mình yên tâm nha.');
});
