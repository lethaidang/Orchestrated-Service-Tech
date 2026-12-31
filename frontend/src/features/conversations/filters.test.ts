import { expect, it } from 'vitest';
import type { Conversation } from '../inbox/types';
import { filterConversations } from './filters';

const rows = [
  { id: '1', channel: 'instagram', guest_display_name: 'Bảo Ngọc', preview: 'Tối mai còn bàn không?' },
  { id: '2', channel: 'zalo', guest_display_name: 'Đức Anh', preview: 'mang về ạ' },
] as Conversation[];
const found = (search: string) => filterConversations(rows, 'all', search).map((row) => row.id);

it('tìm hội thoại: gõ có dấu hay không dấu đều ra, theo tên và tin nhắn', () => {
  expect(found('ngoc')).toEqual(['1']);
  expect(found('Ngọc')).toEqual(['1']);
  expect(found('duc')).toEqual(['2']);
  expect(found('toi mai')).toEqual(['1']);
  expect(found('zzzz')).toEqual([]);
  expect(found('')).toEqual(['1', '2']);
});
