// Channel-service: tài khoản kênh (trang Facebook / Instagram / Zalo OA) đang hoạt động.
import { query } from '../../db.js';
import type { ChannelAccount } from './types.js';
// Tài khoản kênh (Messenger / Instagram / Zalo) đang hoạt động
export async function activeAccount(id: string | null | undefined): Promise<ChannelAccount | undefined> {
  if (!id) return undefined;
  return (
    await query<any>(
      "select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from svc_channel.channel_accounts where id=$1 and status='active'",
      [id],
    )
  ).rows[0];
}
