// Kiểm tra cú pháp các file JS viết tay được phục vụ thẳng (không qua bước build): khung chat của khách.
// Giao diện nhân viên (React) được kiểm tra bằng tsc + vite build.
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const files = ['frontend/public/widget.js'];
for (const filename of files) new vm.Script(await readFile(filename, 'utf8'), { filename });

process.stdout.write(
  `Frontend syntax OK: ${files.length} hand-written file checked (${files.join(', ')}).\n`,
);
