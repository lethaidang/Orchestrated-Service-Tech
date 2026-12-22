// Inbox-service: dịch tin của khách nước ngoài sang tiếng Việt, dịch câu trả lời sang ngôn ngữ của khách.
import { query } from '../../db.js';
import { broadcast } from '../../shared/events.js';

export async function translateToLanguage(text: string, language: string): Promise<string | null> {
  const target =
    language === 'vi'
      ? 'Vietnamese'
      : language === 'ko'
        ? 'Korean'
        : language === 'zh'
          ? 'Chinese'
          : language === 'ja'
            ? 'Japanese'
            : 'English';
  const prompt = `Translate this guest-facing message into natural ${target}. Keep names, numbers, links and placeholders unchanged. Return only the translation:\n\n${text}`;
  if (process.env.ANTHROPIC_API_KEY) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: process.env.LLM_MODEL || 'claude-haiku-5-5',
        max_tokens: 900,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!r.ok) throw new Error('Translation provider failed');
    const d: any = await r.json();
    return d.content?.find((x: any) => x.type === 'text')?.text?.trim() || null;
  }
  if (process.env.OPENAI_API_KEY) {
    const r = await fetch(
      (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1') + '/chat/completions',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: process.env.LLM_MODEL || 'gpt-4o-mini',
          messages: [{ role: 'user', content: prompt }],
        }),
      },
    );
    if (!r.ok) throw new Error('Translation provider failed');
    const d: any = await r.json();
    return d.choices?.[0]?.message?.content?.trim() || null;
  }
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GCP_API_KEY;
  if (geminiKey) {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${process.env.LLM_MODEL || 'gemini-3.5-flash-lite'}:generateContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      },
    );
    if (!r.ok) throw new Error('Translation provider failed');
    const d: any = await r.json();
    return d.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
  }
  return null;
}
export const translateToVietnamese = (text: string) => translateToLanguage(text, 'vi');
export function translateMessageInBackground(
  message: any,
  language: string,
  translate = translateToVietnamese,
): Promise<void> {
  if (
    language === 'vi' ||
    !(
      process.env.ANTHROPIC_API_KEY ||
      process.env.OPENAI_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.GCP_API_KEY
    )
  )
    return Promise.resolve();
  return translate(String(message.content || ''))
    .then(async (translation) => {
      if (!translation) return;
      const saved = await query<any>(
        'update svc_inbox.messages set translation_vi=$2 where id=$1 and content=$3 and recalled_at is null and hidden_at is null returning *',
        [message.id, translation, message.content],
      );
      if (saved.rows[0]) broadcast('message.updated', saved.rows[0]);
    })
    .catch((error) => {
      console.error('Message translation failed', error);
    });
}
