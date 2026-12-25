// Chỉ dùng ở bản chạy thử (server bật CHATOS_DEV_BYPASS).
import { api } from '../../shared/api/client';

/** Mở lại trang = làm lại demo: chat mẫu ban đầu, giỏ món và khung đặt món của khách đều trống. */
export async function resetDemo() {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith('chatos.cart.') || key.startsWith('hostia_')) localStorage.removeItem(key);
  } catch {
    /* bộ nhớ trình duyệt bị chặn */
  }
  await api('/api/v1/inbox/dev/reset', { method: 'POST' }).catch(() => undefined);
}

const SAMPLES = [
  ['messenger', 'Hoàng Yến', 'Quán còn bàn cho 4 người tối nay lúc 7h không ạ?'],
  ['instagram', 'Bảo Ngọc', 'Cho mình xem thực đơn với ạ'],
  ['zalo', 'Đức Anh', 'Cho mình 2 phở bò tái với 1 trà đào giao tận nơi nhé'],
  ['messenger', 'Thu Trang', 'Quán mở cửa mấy giờ vậy?'],
  ['zalo', 'Minh Khôi', 'Đơn của mình giao tới đâu rồi ạ?'],
  ['instagram', 'Gia Hân', 'Có giảm giá cho đơn lớn không ạ? 🥰'],
] as const;

export function simulateGuestMessage() {
  const [channel, name, text] = SAMPLES[Math.floor(Math.random() * SAMPLES.length)];
  return api('/api/v1/inbox/dev/simulate', {
    method: 'POST',
    json: {
      channel,
      sender_name: name,
      text,
      external_user_id: `sim-${channel}-${name.toLowerCase().replace(/\s+/g, '-')}`,
    },
  });
}
