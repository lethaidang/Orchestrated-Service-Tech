import { vi } from 'vitest';
import { isInContract } from './apiContract';

export interface FakeRequest {
  method: string;
  path: string;
  headers: Headers;
  json: any;
}

type Reply = Response | object | null | undefined;
type Handler = (request: FakeRequest) => Reply | Promise<Reply>;

export const failure = (status: number, error: string) => Response.json({ error }, { status });

/**
 * Máy chủ giả cho test giao diện. Khai báo theo dạng 'POST /api/v1/auth/login'.
 * Gọi API không có trong backend/openapi.yaml, hoặc chưa khai báo ở test, đều làm test lỗi.
 */
export function startFakeServer(handlers: Record<string, Handler>) {
  const requests: FakeRequest[] = [];
  const problems: string[] = [];

  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, location.origin);
    const request: FakeRequest = {
      method: init.method ?? 'GET',
      path: url.pathname,
      headers: new Headers(init.headers),
      json: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    const name = `${request.method} ${request.path}`;
    requests.push(request);
    if (!isInContract(request.method, request.path)) problems.push(`Ngoài hợp đồng API: ${name}`);
    const handler = handlers[name];
    if (!handler) {
      problems.push(`Test chưa khai báo: ${name}`);
      return failure(404, 'không có trong test');
    }
    const reply = await handler(request);
    return reply instanceof Response ? reply : Response.json(reply ?? {});
  });

  return {
    problems,
    handlers,
    sent: (method: string, path: string) =>
      requests.filter((request) => request.method === method && request.path === path),
  };
}

/** Luồng SSE điều khiển được từ test. */
export function createEventStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({
    start(value) {
      controller = value;
    },
  });
  return {
    response: () => new Response(stream),
    push: (name: string, data: unknown) =>
      controller.enqueue(new TextEncoder().encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`)),
  };
}
