// App Dify "ChatOS AI Assistant" trả lời khách các câu hỏi, tư vấn. Dify không có công cụ giữ bàn, lên đơn, tra đơn,
// nên những việc đó vẫn do bot của web làm (xem difyCanAnswer).
import { expandShort, fold } from './extract.js';

// App Dify viết riêng cho quán này (thực đơn, địa chỉ nằm trong lời dặn): quán khác trên ChatOS không dùng.
export const DIFY_SHOP = 'hostia-demo-homestay';
const TIMEOUT_MS = 15_000;
const REST_MS = 5 * 60_000; // Dify lỗi (thường là hết lượt) → nghỉ 5 phút, khách sau khỏi chờ thử lại
let restUntil = 0;

export interface Turn {
  role: string;
  content: string;
}
export const difyReady = (property: any) =>
  !!process.env.DIFY_API_KEY && property?.slug === DIFY_SHOP && Date.now() >= restUntil;
export const difyRest = () => {
  restUntil = Date.now() + REST_MS;
};

// Có số (số lượng, giờ, SĐT) hoặc nhắc tới đặt món, bàn, giao, tiền, đơn, dị ứng, khiếu nại, gặp nhân viên → bot web làm.
const NEEDS_TOOLS =
  /\d|\b(dat|lay|goi mon|order|them|bot|huy|doi|chot|xac nhan|ship|giao|mang ve|mang di|lay ve|take ?away|to go|deliver\w*|ban|cho ngoi|giu cho|book\w*|reserv\w*|table|tong|het bao nhieu|chuyen khoan|thanh toan|tra tien|tien mat|quet the|qr|pay|paid|transfer\w*|don|ten|so dien thoai|di ung|allerg\w*|kieng|khieu nai|nguoi|thieu|sai|te|lau|tre|cham|xin loi|hoan tien|refund|complain\w*|nhan vien|quan ly|staff|manager|giam gia|khuyen mai|discount|sinh nhat|tiec|nhu cu|moi khi|cancel|change|confirm)\b/;
// Bài khó trong docs/dify/tri-thuc-fnb.md cần báo nhân viên hoặc không nên gửi ra ngoài (OTP, mật khẩu): bot web làm,
// nên lời dặn trong app Dify không cần có các bài này.
const NEEDS_STAFF =
  /\b(tra lai tien|den tien|den bu|boi thuong|bill|otp|mat khau|password|so the|xin so|khach (khac|kia)|chu (quan|tiem)|owner|re hon|gia khac|dau bung|noi man|kho tho|(hoc|mac) xuong|bi (oi|non|hoc)|buon non|ngo doc|cap cuu|benh vien|xe (lan|day)|wheelchair|sick|poison\w*|breath\w*|hospital|my friend|dep|view|khong gian|rong (khong|rai))\b/;
// Bot vừa hỏi để lên đơn / giữ bàn: câu khách trả lời thuộc về đơn đó.
const MID_ORDER =
  /ho ten|so dien thoai|xac nhan|chot|mang ve|giao tan noi|dia chi|may (phan|nguoi|to|ly)|phone|your name|confirm|takeaway|delivery|how many/;
const SHORT_ANSWER =
  /^(da |vang |u |uh )?(ok\w*|duoc|dung( roi)?|co|khong|roi|vang|yes|yep|no|sure)( a| nha| nhe| em| ban)*$/;

export function difyCanAnswer(message: string, turns: Turn[]) {
  const said = expandShort(message.replace(/đói/giu, ' ')).trim();
  const asked = fold(turns.filter((turn) => turn.role === 'assistant').at(-1)?.content);
  return (
    !!said &&
    !/bỏ/iu.test(message) &&
    !NEEDS_TOOLS.test(said) &&
    !NEEDS_STAFF.test(said) &&
    !SHORT_ANSWER.test(said) &&
    !MID_ORDER.test(asked)
  );
}

// Không gửi số điện thoại của khách ra ngoài: câu tư vấn không cần tới.
const hidePhones = (text: string) => text.replace(/\+?\d[\d .-]{7,}\d/g, '(số điện thoại)');

// Mã lỗi kèm lý do thật trong câu báo lỗi (mã của Dify chỉ là "invalid_param"). Chỉ lấy từ khoá, không đưa nguyên câu ra /version.
export const errorReason = (error: any) =>
  [
    ...new Set([
      error?.code,
      ...(String(error?.message || '').match(
        /rate_limit_exceeded|insufficient_quota|invalid_api_key|model_not_found|unsupported_\w+|quota|credits?|not published|high demand|overloaded|\b[RT]P[MD]\b/gi,
      ) || []),
    ]),
  ]
    .filter(Boolean)
    .join(' ');

export async function askDify(message: string, turns: Turn[], user: string) {
  const before = turns
    .slice(-6)
    .map((turn) => `${turn.role === 'user' ? 'Khách' : 'Quán'}: ${turn.content}`)
    .join('\n');
  const query = before
    ? `Đoạn chat trước (chỉ để hiểu ngữ cảnh):\n${before}\n\nTin mới nhất của khách: ${message}`
    : message;
  const response = await fetch('https://api.dify.ai/v1/chat-messages', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.DIFY_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      query: hidePhones(query),
      inputs: {},
      user,
      response_mode: 'blocking',
      auto_generate_name: false,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body: any = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Object.assign(new Error(String(body.message || 'Dify lỗi')), {
      status: response.status,
      code: body.code,
    });
  const content = String(body.answer || '').trim();
  if (!content) throw new Error('Dify trả lời rỗng');
  return {
    content,
    inputTokens: Number(body.metadata?.usage?.prompt_tokens || 0),
    outputTokens: Number(body.metadata?.usage?.completion_tokens || 0),
  };
}
