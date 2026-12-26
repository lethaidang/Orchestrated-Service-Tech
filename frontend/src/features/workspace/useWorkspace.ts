import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import {
  canOpenWorkspace,
  isWorkspaceAdmin,
  type AiBudget,
  type Channel,
  type Member,
  type Property,
  type Settings,
  type TenantContext,
} from './types';

export interface Workspace {
  context: TenantContext;
  properties: Property[];
  channels: Channel[];
  settings: Settings;
  /** null: tài khoản không có quyền xem. */
  members: Member[] | null;
  aiBudget: AiBudget | null;
}

const fetchMembers = () => api<Member[]>('/api/v1/tenant/members');
const fetchChannels = () => api<Channel[]>('/api/v1/tenant/channels');
const fetchAiBudget = () => api<AiBudget>('/api/v1/tenant/ai-budget');

/** Trả null khi tài khoản phải sang trang khác. */
async function fetchWorkspace(): Promise<Workspace | null> {
  const me = await api<{ tenant?: { organization_id?: string; is_platform_admin?: boolean } }>(
    '/api/v1/auth/me',
  );
  if (!me.tenant?.organization_id) {
    location.replace(me.tenant?.is_platform_admin ? '/platform' : '/');
    return null;
  }
  const [context, properties, channels, settings] = await Promise.all([
    api<TenantContext>('/api/v1/tenant/context'),
    api<Property[]>('/api/v1/tenant/properties'),
    fetchChannels(),
    api<Settings>('/api/v1/tenant/settings'),
  ]);
  const role = context.membership?.role;
  if (!canOpenWorkspace(role)) {
    location.replace('/');
    return null;
  }
  const [members, aiBudget] = await Promise.all([
    fetchMembers().catch(() => null),
    isWorkspaceAdmin(role)
      ? fetchAiBudget().catch((error) => {
          console.warn('AI budget summary unavailable', error);
          return null;
        })
      : null,
  ]);
  return { context, properties, channels, settings, members, aiBudget };
}

const WORKSPACE_KEY = ['workspace'];

export function useWorkspace() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: WORKSPACE_KEY, queryFn: fetchWorkspace });
  const patch = (changes: Partial<Workspace>) =>
    queryClient.setQueryData<Workspace | null>(WORKSPACE_KEY, (old) => old && { ...old, ...changes });

  return {
    workspace: query.data ?? null,
    error: query.error,
    isFetching: query.isFetching,
    reload: query.refetch,
    setSettings: (settings: Settings) => patch({ settings }),
    reloadMembers: async () => patch({ members: await fetchMembers() }),
    reloadChannels: async () => patch({ channels: await fetchChannels() }),
    reloadAiBudget: async () => patch({ aiBudget: await fetchAiBudget() }),
  };
}
