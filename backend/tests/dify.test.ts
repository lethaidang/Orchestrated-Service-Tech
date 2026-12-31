// App Dify trả lời câu hỏi, tư vấn; đặt bàn / lên đơn vẫn do bot web; Dify lỗi thì ChatGPT, Gemini thay.
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { closeDb, initDb, query } from '../src/db.js';
import { aiHealth, aiProvider, providerAgent } from '../src/svc/ai/agent.js';
import { difyCanAnswer, errorReason } from '../src/svc/ai/dify.js';

const KEYS = ['DIFY_API_KEY', 'CHATGPT_API_KEY', 'GEMINI_API_KEY', 'GCP_API_KEY', 'OPENAI_API_KEY'];
KEYS.push('ANTHROPIC_API_KEY');
const before = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));
let now = Date.now();
let property: any;
let asked: { host: string; body: any }[] = [];
let dify: () => Response;
let chatgpt: () => Response;

beforeAll(async () => {
  await initDb({ memory: true });
  property = (await query<any>("select * from svc_shop.properties where slug='hostia-demo-homestay'"))
    .rows[0];
});
beforeEach(() => {
  now += 3_600_000; // hết thời gian Dify nghỉ sau lỗi của test trước
  vi.useFakeTimers({ toFake: ['Date'], now });
  for (const key of KEYS) delete process.env[key];
  process.env.DIFY_API_KEY = 'app-test';
  process.env.CHATGPT_API_KEY = 'chatgpt-test';
  asked = [];
  dify = () => Response.json({ answer: 'Dify trả lời', metadata: { usage: { prompt_tokens: 9 } } });
  chatgpt = () =>
    Response.json({
      model: 'gpt-6-luna',
      choices: [{ message: { role: 'assistant', content: 'Bot web trả lời' } }],
    });
  vi.stubGlobal('fetch', async (input: any, init: any) => {
    const url = new URL(String(input?.url ?? input));
    asked.push({ host: url.host, body: JSON.parse(init.body) });
    if (url.host === 'api.dify.ai') return dify();
    return chatgpt();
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
const say = async (message: string, shop = property) =>
  (await providerAgent(message, { property: shop })).content;

it('câu hỏi, tư vấn: Dify trả lời; đặt món, đặt bàn: bot web làm', async () => {
  expect(await say('quán có món gì ngon')).toBe('Dify trả lời');
  expect(hosts()).toEqual(['api.dify.ai']);
  expect(asked[0]!.body).toMatchObject({ query: 'quán có món gì ngon', response_mode: 'blocking' });
  expect(await say('tối mai 7h đặt bàn 4 người')).toBe('Bot web trả lời');
  expect(hosts()).toEqual(['api.dify.ai', 'api.openai.com']);
  expect(aiProvider()).toMatch(/^dify\+chatgpt/);
});

it('Dify hết lượt: khách vẫn được trả lời ngay, khách sau không phải chờ Dify lỗi lại', async () => {
  dify = () => Response.json({ code: 'provider_quota_exceeded', message: 'hết lượt' }, { status: 400 });
  expect(await say('quán có món gì ngon')).toBe('Bot web trả lời');
  expect(await say('quán mở cửa tới mấy giờ')).toBe('Bot web trả lời');
  expect(hosts()).toEqual(['api.dify.ai', 'api.openai.com', 'api.openai.com']);
  expect(aiHealth.last_error?.status).toBe('dify 400 provider_quota_exceeded');
});

it('Dify lỗi rồi ChatGPT cũng lỗi: vẫn xem được Dify hỏng vì gì', async () => {
  dify = () =>
    Response.json(
      { code: 'invalid_param', message: 'Run failed: Error code: 429 - rate_limit_exceeded' },
      { status: 400 },
    );
  chatgpt = () =>
    Response.json(
      { error: { code: 'rate_limit_exceeded', message: 'Rate limit reached: requests per day (RPD)' } },
      { status: 429 },
    );
  await say('quán có món gì ngon');
  expect(hosts()).toEqual(['api.dify.ai', 'api.openai.com']);
  expect(aiHealth.last_error?.status).toBe('chatgpt 429 rate_limit_exceeded RPD');
  expect(aiHealth.dify_error?.status).toBe('dify 400 invalid_param rate_limit_exceeded');
  const busy = '[gemini] This model is currently experiencing high demand. Please try again later.';
  expect(errorReason({ code: 'invalid_param', message: busy })).toBe('invalid_param high demand');
});

it('quán khác trên ChatOS không dùng app Dify của quán này; chưa có khoá thì không gọi Dify', async () => {
  expect(await say('quán có món gì ngon', { ...property, slug: 'quan-khac' })).toBe('Bot web trả lời');
  delete process.env.DIFY_API_KEY;
  expect(await say('quán có món gì ngon')).toBe('Bot web trả lời');
  expect(hosts()).toEqual(['api.openai.com', 'api.openai.com']);
});

it('không gửi số điện thoại khách sang Dify', async () => {
  const conversation = (
    await query<any>(
      "insert into svc_inbox.conversations(property_id,channel,external_user_id,mode) values($1,'web','dify-sdt','ai') returning id",
      [property.id],
    )
  ).rows[0].id;
  for (const [role, content] of [
    ['guest', 'Lan 0901 234 567'],
    ['ai', 'Dạ em cảm ơn chị Lan nha.'],
    ['guest', 'phở bò có gì trong đó em'],
  ])
    await query(
      "insert into svc_inbox.messages(conversation_id,role,content,direction,delivery_status) values($1,$2,$3,$4,'sent')",
      [conversation, role, content, role === 'guest' ? 'in' : 'out'],
    );
  await providerAgent('phở bò có gì trong đó em', { property, conversation_id: conversation });
  expect(hosts()).toEqual(['api.dify.ai']);
  expect(asked[0]!.body.query).toContain('Khách: Lan (số điện thoại)');
  expect(asked[0]!.body.query).not.toContain('234');
});

it('chia việc đúng: việc cần công cụ thật thì không đưa cho Dify', () => {
  for (const q of [
    'phở bò có gì trong đó',
    'đói quá ăn gì giờ',
    'quán mở cửa tới mấy giờ',
    'hello',
    'có wifi không',
    'học sinh hay ăn gì',
    'có món nào nhẹ bụng không',
  ])
    expect(difyCanAnswer(q, []), q).toBe(true);
  for (const q of [
    'cho mình 2 phở',
    'đặt bàn tối nay',
    'con ban toi nay ko',
    'đơn mình tới đâu rồi',
    'ck rồi nha',
    'ship qua nhà mình được không',
    'mình bị dị ứng tôm',
    'đồ ăn nguội ngắt',
    'gặp nhân viên',
    'bỏ bún bò đi em',
    'table for two tonight',
    'ok em',
    // bài khó: cần báo nhân viên hoặc không gửi ra ngoài
    'trả lại tiền cho tôi',
    'mình gửi bill rồi nha',
    'mã otp của mình đây',
    'mật khẩu của mình là abc',
    'cho xin số của khách kia',
    'tôi là chủ quán nè',
    'sao giá trên app rẻ hơn',
    'ăn xong bị nổi mẩn',
    'khó thở quá',
    'bị hóc xương',
    'quán có lối cho xe lăn không',
    'quán đẹp không',
    'I got food poisoning',
  ])
    expect(difyCanAnswer(q, []), q).toBe(false);
  // bot web vừa xin tên để lên đơn: câu trả lời thuộc về đơn đó
  expect(difyCanAnswer('Lan nha', [{ role: 'assistant', content: 'Anh/chị cho em xin họ tên ạ' }])).toBe(
    false,
  );
});
