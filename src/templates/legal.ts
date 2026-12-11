import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { escapeHtml, renderAgreement } from './agreement.js';

export async function legalAgreement(snapshot: any, token: string): Promise<{ html: string; html_sha256: string }> {
  const templatePath = path.join(process.cwd(), 'templates', 'agreement-legal.html');
  let html: string;
  try {
    const tpl = await fs.readFile(templatePath, 'utf8');
    const map: Record<string, string> = {
      ...(snapshot || {}),
      token,
    };
    html = tpl;
    for (const [k, v] of Object.entries(map)) {
      html = html.replaceAll(`{{${k}}}`, escapeHtml(v));
    }
    html = html.replace(/\{\{[^}]+\}\}/g, '');
  } catch {
    html = renderAgreement(snapshot, token);
  }
  const html_sha256 = createHash('sha256').update(html).digest('hex');
  return { html, html_sha256 };
}
