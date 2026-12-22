// Channel-service: kiểu dữ liệu chung của các kênh (tin nhắn đến đã chuẩn hoá, tài khoản kênh, adapter gửi tin).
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
}
