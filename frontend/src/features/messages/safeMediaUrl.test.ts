// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { safeMediaUrl } from './safeMediaUrl';

it('nhận tệp của ChatOS và ảnh nhúng', () => {
  expect(safeMediaUrl('/media/a.png?t=1')).toBe('/media/a.png?t=1');
  expect(safeMediaUrl(`${location.origin}/media/a.png`)).toBe('/media/a.png');
  expect(safeMediaUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
});

it('nhận ảnh / tệp https từ CDN của Messenger, Instagram, Zalo', () => {
  expect(safeMediaUrl('https://scontent.xx.fbcdn.net/v/a.jpg?x=1')).toBe(
    'https://scontent.xx.fbcdn.net/v/a.jpg?x=1',
  );
  expect(safeMediaUrl('https://zalo.example/f.pdf')).toBe('https://zalo.example/f.pdf');
});

it.each([
  'javascript:alert(1)',
  'http://example.com/a.png',
  '//example.com/media/a.png',
  '/media/../api/v1/auth/me',
  'data:image/svg+xml;base64,AAAA',
  'data:text/html;base64,AAAA',
  '',
  null,
])('chặn link lạ: %s', (url) => {
  expect(safeMediaUrl(url)).toBe('');
});
