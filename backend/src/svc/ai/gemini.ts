// Gọi thẳng Gemini cho việc phụ (đọc chat để điền panel, chép tin nhắn thoại, dịch). Mỗi mẫu có hạn mức riêng:
// mẫu chính hết lượt, quá tải, treo hoặc bị Google ngừng thì hỏi mẫu dự phòng (bận nữa thì chờ rồi hỏi lại một lần).
// Tối đa 3 lần gọi: khớp providerRounds đã giữ chỗ ngân sách ở inbox/pipeline.ts.
export async function geminiFetch(
  body: unknown,
  timeoutMs: number,
  main = process.env.LLM_MODEL || 'gemini-3.5-flash-lite',
): Promise<Response> {
  const ask = (model: string) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': String(process.env.GEMINI_API_KEY || process.env.GCP_API_KEY),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  const first = await ask(main).catch(() => null);
  if (first && ![404, 429, 500, 503].includes(first.status)) return first;
  const backup = process.env.LLM_BACKUP_MODEL || 'gemini-3.1-flash-lite';
  const second = await ask(backup);
  if (second.status !== 429 && second.status !== 503) return second;
  await new Promise((ok) => setTimeout(ok, 1500));
  return ask(backup);
}
