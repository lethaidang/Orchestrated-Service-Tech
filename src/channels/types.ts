export type ChannelName = 'messenger' | 'instagram' | 'zalo' | 'telegram' | 'web';

export type ChannelAccount = {
  id: string;
  property_id: string;
  channel: ChannelName;
  external_account_id: string;
  display_name: string | null;
  access_token: string | null;
  app_secret: string | null;
  verify_token: string | null;
  status: string;
};

export type NormalizedAttachment = {
  type?: string;
  url?: string;
  name?: string;
  mime?: string;
  size?: number;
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
  attachments: NormalizedAttachment[];
  replyToExternalId?: string | null;
  createdAt?: Date;
};

export type OutboundResult = {
  status: 'sent' | 'failed' | 'queued';
  externalMessageId?: string | null;
  error?: string | null;
};

export interface ChannelAdapter {
  verify(req: any, account: ChannelAccount): Promise<boolean> | boolean;
  parseWebhook(req: any, account: ChannelAccount): NormalizedInbound[];
  send(conversation: any, text: string): Promise<OutboundResult>;
  sendAttachment?(conversation: any, attachment: { type?: string; url: string; name?: string; mime?: string; caption?: string }): Promise<OutboundResult>;
  sendImage?(conversation: any, imageUrl: string): Promise<OutboundResult>;
}
