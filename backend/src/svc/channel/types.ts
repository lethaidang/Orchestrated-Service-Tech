// Channel-service: kiểu dữ liệu chung của các kênh (tin nhắn đến đã chuẩn hoá, cảm xúc khách thả, tài khoản kênh, adapter gửi tin).
export type ChannelName = 'messenger' | 'instagram' | 'zalo' | 'web' | 'telegram';
export type ChannelAccount = {
  id: string;
  property_id: string;
  channel: ChannelName;
  external_account_id: string;
  display_name: string;
  access_token: string | null;
  app_secret: string | null;
  verify_token: string | null;
  status: 'active' | 'disabled';
};
export type NormalizedInbound = {
  propertyId: string;
  channel: ChannelName;
  channelAccountId: string | null;
  externalUserId: string;
  externalMessageId: string | null;
  text: string;
  senderName: string | null;
  avatarUrl: string | null;
  attachments: any[];
  replyToExternalId?: string | null;
  createdAt?: Date | string;
};
// Khách thả / bỏ cảm xúc trên một tin (emoji null = bỏ). externalMessageId: mã tin bên kênh (mid / msg_id).
export type NormalizedReaction = {
  propertyId: string;
  channel: ChannelName;
  channelAccountId: string | null;
  externalUserId: string;
  externalMessageId: string;
  emoji: string | null;
};
export interface ChannelAdapter {
  readonly channel: ChannelName;
  parseWebhook(req: any, account: ChannelAccount): NormalizedInbound[];
  verify(req: any, account: ChannelAccount): Promise<boolean> | boolean;
  send(
    conversation: any,
    text: string,
  ): Promise<{ status: 'sent' | 'failed'; externalMessageId?: string; error?: string }>;
  sendImage?(
    conversation: any,
    imageUrl: string,
  ): Promise<{ status: 'sent' | 'failed'; externalMessageId?: string; error?: string }>;
  sendAttachment?(
    conversation: any,
    attachment: { url: string; name: string; mime: string; caption?: string },
  ): Promise<{ status: 'sent' | 'failed'; externalMessageId?: string; error?: string }>;
  // Thả cảm xúc: đọc cảm xúc khách thả từ webhook, và gửi cảm xúc của quán lên một tin (emoji null = bỏ).
  parseReactions?(req: any, account: ChannelAccount): NormalizedReaction[];
  react?(
    conversation: any,
    externalMessageId: string,
    emoji: string | null,
  ): Promise<{ ok: boolean; error?: string }>;
}

// Chưa có access token của kênh: trên máy (dev/test) chỉ in ra log như đã gửi để chạy thử;
// bản chạy thật thì báo gửi lỗi, không giả vờ "đã gửi" trong khi khách không nhận được gì.
export const NO_TOKEN = 'Kênh chưa kết nối (thiếu access token), tin chưa gửi được.';
export const noMockSend = () => process.env.NODE_ENV === 'production';
