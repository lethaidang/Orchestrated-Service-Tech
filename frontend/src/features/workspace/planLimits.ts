import type { Workspace } from './useWorkspace';

export interface Quota {
  used: number;
  limit: number;
}

/** Hạn mức âm nghĩa là không giới hạn. */
export const isUnlimited = ({ limit }: Quota) => limit < 0;
export const isFull = (quota: Quota) => !isUnlimited(quota) && quota.used >= quota.limit;

export function planQuotas({ context, members, properties, channels }: Workspace) {
  const { subscription, usage = {} } = context.billing;
  const limits = subscription.limits ?? {};
  return {
    messages: {
      used: Number(usage.inbound_message ?? 0),
      limit: Number(limits.monthly_inbound_messages ?? 0),
    },
    aiReplies: {
      used: Number(usage.ai_credits ?? usage.ai_reply ?? 0),
      limit: Number(limits.monthly_ai_replies ?? 0),
    },
    /** null: tài khoản không được xem danh sách nhân sự. */
    seats: members && {
      used: members.filter((member) => member.status === 'active').length,
      limit: Number(limits.seats ?? 0),
    },
    branches: { used: properties.length, limit: Number(limits.branches ?? 0) },
    channels: { used: channels.length, limit: Number(limits.channels ?? 0) },
  };
}
