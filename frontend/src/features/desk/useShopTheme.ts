import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from '../../shared/api/client';

/** Bộ màu chủ quán chọn (Cài đặt quán → Màu quán): gắn lên <html data-theme> để CSS đổi màu cả trang. */
export function useShopTheme(isSignedIn: boolean) {
  const { data } = useQuery({
    queryKey: ['shop'],
    queryFn: () => api<{ theme?: string; open_time?: string; close_time?: string }>('/api/v1/inbox/shop'),
    enabled: isSignedIn,
  });
  const theme = isSignedIn ? data?.theme : undefined;
  useEffect(() => {
    const root = document.documentElement;
    if (theme && theme !== 'logo') root.dataset.theme = theme;
    else delete root.dataset.theme;
  }, [theme]);
}
