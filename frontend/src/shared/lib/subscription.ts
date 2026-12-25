export interface StatusLabel {
  label: string;
  tone: 'ok' | 'info' | 'warn' | 'bad';
}

const SUBSCRIPTION_STATUS: Record<string, StatusLabel> = {
  trialing: { label: 'Đang dùng thử', tone: 'info' },
  active: { label: 'Đang hoạt động', tone: 'ok' },
  past_due: { label: 'Quá hạn thanh toán', tone: 'warn' },
  canceled: { label: 'Đã huỷ gói', tone: 'bad' },
  expired: { label: 'Hết hạn', tone: 'bad' },
};

export const subscriptionStatus = (status: string | null | undefined): StatusLabel =>
  SUBSCRIPTION_STATUS[status ?? ''] ?? { label: 'Chưa có gói', tone: 'warn' };
