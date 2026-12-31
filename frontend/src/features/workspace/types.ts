export type Role = 'owner' | 'admin' | 'manager' | 'agent' | 'viewer';

export interface TenantContext {
  organization: { id: string; name: string };
  property: { id: string; name: string | null; slug: string | null };
  membership?: { role?: Role };
  user?: { id: string };
  billing: {
    subscription: {
      plan_name: string | null;
      price_monthly_vnd: number | string | null;
      status: string;
      trial_ends_at: string | null;
      limits?: Partial<
        Record<'seats' | 'branches' | 'channels' | 'monthly_inbound_messages' | 'monthly_ai_replies', number>
      >;
    };
    usage?: Partial<Record<'inbound_message' | 'ai_credits' | 'ai_reply', number>>;
  };
}

export interface Property {
  id: string;
  name: string;
  address: string | null;
  is_primary: boolean;
}

export interface Member {
  id: string;
  user_id: string;
  username: string;
  display_name: string | null;
  email: string;
  role: Role;
  status: 'active' | 'suspended' | 'removed';
  property_ids?: string[];
}

export interface Channel {
  id: string;
  channel: 'messenger' | 'instagram' | 'zalo';
  display_name: string;
  external_account_id: string;
  status: string;
  app_id: string | null;
}

export interface Settings {
  name: string | null;
  address: string | null;
  open_time: string | null;
  close_time: string | null;
  delivery_fee: number | null;
  allowed_origins: string[] | null;
  public_api_key: string | null;
  theme?: ShopTheme;
  ai_rules?: AiRules;
  shippers?: Shipper[];
}

export type ShopTheme = 'logo' | 'cam' | 'la' | 'ngoc';

export interface Shipper {
  name: string;
  phone: string;
}

export interface AiRules {
  /** Bật: nhân viên tự bấm "✦ Tích hợp". Tắt: AI tự lên đơn, gửi bill QR, giữ bàn, đánh dấu đã thu tiền. */
  manual_integrate: boolean;
  take_orders: boolean;
  book_tables: boolean;
  quote_delivery: boolean;
  tone: 'than_mat' | 'lich_su';
  greeting: string;
  extra_rules: string;
}

export interface AiBudget {
  budget?: { monthly_limit_usd?: number | string | null; hard_limit?: boolean };
  usage?: Partial<
    Record<
      | 'estimated_cost_usd'
      | 'operations'
      | 'unpriced_operations'
      | 'input_tokens'
      | 'output_tokens'
      | 'audio_bytes',
      number | string
    >
  >;
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Chủ sở hữu',
  admin: 'Quản trị',
  manager: 'Quản lý',
  agent: 'Nhân viên',
  viewer: 'Chỉ xem',
};

export const CHANNEL_LABELS: Record<Channel['channel'], string> = {
  messenger: 'Facebook Messenger',
  instagram: 'Instagram',
  zalo: 'Zalo OA',
};

export const isWorkspaceAdmin = (role?: Role) => role === 'owner' || role === 'admin';
export const canOpenWorkspace = (role?: Role) => isWorkspaceAdmin(role) || role === 'manager';
