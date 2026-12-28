export interface FreeTable {
  id: string;
  code: string;
  area: string;
  seats: number;
}

/** Đặt bàn đang chọn dở (chưa giữ bàn). Lưu trên máy cùng giỏ món; "✦ Tích hợp" điền sẵn từ đoạn chat. */
export interface BookingDraft {
  date: string;
  time: string;
  people: number;
  /** Khu khách muốn ngồi; rỗng: bàn nào trống cũng được. */
  area: string;
  /** Ghế em bé, sinh nhật, dị ứng… gửi kèm khi giữ bàn. */
  note: string;
  /** Bàn trống theo lần kiểm tra gần nhất; đổi lựa chọn thì phải kiểm tra lại. */
  freeTables: FreeTable[] | null;
}

export const EMPTY_BOOKING: BookingDraft = {
  date: '',
  time: '',
  people: 2,
  area: '',
  note: '',
  freeTables: null,
};
