// Dùng chung cho route của các service: chỉ nhân viên (x-staff-token) và đổi lỗi nghiệp vụ thành 4xx.
import { safeEqual } from './security.js';
import { FnbError } from './errors.js';
export const staffOnly = (r: any, p: any) => {
  const token = process.env.STAFF_TOKEN || (process.env.NODE_ENV === 'production' ? '' : 'demo-staff');
  if (!token || !safeEqual(r.headers['x-staff-token'], token)) {
    p.code(401).send({ error: 'Unauthorized' });
    return false;
  }
  return true;
};
// lỗi nghiệp vụ (FnbError) → 4xx kèm thông báo tiếng Việt cho panel
export const run = async (p: any, fn: () => Promise<any>) => {
  try {
    return await fn();
  } catch (e: any) {
    if (e instanceof FnbError) return p.code(e.statusCode).send({ error: e.message });
    throw e;
  }
};
