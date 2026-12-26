// Quyền của tài khoản nhân viên (agent): làm được việc hằng ngày trong hội thoại, không đổi cấu hình chi nhánh.
import { describe, expect, it } from 'vitest';
import { canAgentMutate } from '../src/svc/auth/routes.js';

describe('quyền tài khoản nhân viên (agent)', () => {
  it('được lưu thông tin khách, tìm địa chỉ ship, sửa / thu hồi / xoá / thả cảm xúc tin, lên đơn, đặt bàn', () => {
    const c = '/api/v1/inbox/conversations/abc';
    for (const [method, path] of [
      ['PUT', c + '/profile'],
      ['POST', '/api/v1/inbox/maps/suggest'],
      ['POST', '/api/v1/inbox/maps/quote'],
      ['PATCH', '/api/v1/inbox/messages/12'],
      ['DELETE', '/api/v1/inbox/messages/12'],
      ['POST', '/api/v1/inbox/messages/12/recall'],
      ['PUT', '/api/v1/inbox/messages/12/reaction'],
      ['POST', c + '/orders'],
      ['POST', c + '/bookings'],
      ['POST', c + '/analyze'],
      ['PATCH', '/api/v1/inbox/orders/o1'],
    ])
      expect(canAgentMutate(method, path), method + ' ' + path).toBe(true);
  });
  it('không được xoá hội thoại, đổi mẫu trả lời chung, chạy công cụ thử', () => {
    for (const [method, path] of [
      ['DELETE', '/api/v1/inbox/conversations/abc'],
      ['POST', '/api/v1/inbox/quick-replies'],
      ['DELETE', '/api/v1/inbox/quick-replies/1'],
      ['POST', '/api/v1/inbox/dev/reset'],
      ['PUT', '/api/v1/tenant/properties/p1'],
    ])
      expect(canAgentMutate(method, path), method + ' ' + path).toBe(false);
  });
});
