import { randomUUID } from 'node:crypto';
import type { ChannelAccount, ChannelAdapter, ChannelName, NormalizedInbound, OutboundResult } from './types.js';

export class WebAdapter implements ChannelAdapter {
  constructor(public channel: ChannelName = 'web') {}

  verify(_req: any, _account: ChannelAccount): boolean {
    return true;
  }

  parseWebhook(_req: any, _account: ChannelAccount): NormalizedInbound[] {
    return [];
  }

  async send(_conversation: any, _text: string): Promise<OutboundResult> {
    return { status: 'sent', externalMessageId: `${this.channel}-${randomUUID()}` };
  }
}
