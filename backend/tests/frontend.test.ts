// CSS giao diện nhân viên được tách thành nhiều file nhỏ (frontend/chatos/css); server ghép lại thành /chatos.css.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { buildChatosCss } from '../src/gateway/frontend-assets.js';

const DIR = 'frontend/chatos';

describe('ghép giao diện ChatOS', () => {
  it('chatos.css có đủ mọi file nguồn', async () => {
    const css = await buildChatosCss(DIR);
    for (const f of fs.readdirSync(DIR + '/css'))
      expect(css, f).toContain(
        fs
          .readFileSync(path.join(DIR, 'css', f), 'utf8')
          .replace(/\r\n/g, '\n')
          .split('\n')[1],
      );
  });
});
