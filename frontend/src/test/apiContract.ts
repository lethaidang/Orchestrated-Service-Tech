import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface Operation {
  method: string;
  pattern: RegExp;
}

/** Danh sách API ghi trong backend/openapi.yaml, dạng [method, đường dẫn]. */
function readOperations(): Operation[] {
  const yaml = readFileSync(resolve(process.cwd(), 'backend/openapi.yaml'), 'utf8');
  const operations: Operation[] = [];
  let pattern: RegExp | null = null;
  for (const line of yaml.split(/\r?\n/)) {
    const path = /^ {2}(\/\S*):\s*$/.exec(line);
    if (path) pattern = new RegExp(`^${path[1].replace(/\{[^}]+\}/g, '[^/]+')}$`);
    const method = /^ {4}(get|post|put|patch|delete):/.exec(line);
    if (method && pattern) operations.push({ method: method[1].toUpperCase(), pattern });
  }
  return operations;
}

const operations = readOperations();

/** API có trong hợp đồng hay không. Frontend không được gọi API ngoài hợp đồng. */
export const isInContract = (method: string, path: string) =>
  operations.some((operation) => operation.method === method && operation.pattern.test(path));
