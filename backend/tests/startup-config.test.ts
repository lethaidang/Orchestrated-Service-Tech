// Bản chạy thật thiếu cấu hình phải báo rõ từng mục (Render deploy lỗi khi chưa đặt DATABASE_URL).
import { describe, expect, it } from 'vitest';
import { productionConfigProblems } from '../src/server.js';

describe('kiểm tra cấu hình khi chạy thật', () => {
  it('bản chạy thử không đòi gì', () => {
    expect(productionConfigProblems({ NODE_ENV: 'development' })).toEqual([]);
  });
  it('thiếu DATABASE_URL và STAFF_TOKEN thì báo cả hai', () => {
    const problems = productionConfigProblems({ NODE_ENV: 'production', STAFF_TOKEN: 'demo-staff' });
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain('DATABASE_URL');
    expect(problems[1]).toContain('STAFF_TOKEN');
  });
  it('đủ cấu hình thì không báo', () => {
    expect(
      productionConfigProblems({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://u:p@host:5432/postgres',
        STAFF_TOKEN: 'abcdefghijklmnopqrstuvwxyz123456',
      }),
    ).toEqual([]);
  });
});
