import { expect, it } from 'vitest';
import { readServerEvents, type ServerEvent } from './serverEvents';

async function read(chunks: Uint8Array[]) {
  const events: ServerEvent[] = [];
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(chunk));
      controller.close();
    },
  });
  await readServerEvents(stream, (event) => events.push(event));
  return events;
}

it('ghép đúng sự kiện dù mạng cắt giữa một chữ có dấu', async () => {
  const bytes = new TextEncoder().encode('event: message.created\ndata: {"content":"phở"}\n\n');
  const chunks = [...bytes].map((byte) => Uint8Array.of(byte));
  expect(await read(chunks)).toEqual([{ name: 'message.created', data: { content: 'phở' } }]);
});

it('bỏ qua nhịp giữ kết nối và gói tin hỏng', async () => {
  const text = ': heartbeat\n\nevent: a\ndata: {hỏng\n\nevent: b\ndata: {}\n\n';
  expect(await read([new TextEncoder().encode(text)])).toEqual([{ name: 'b', data: {} }]);
});
