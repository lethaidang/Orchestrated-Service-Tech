import { api } from '../../../shared/api/client';

export interface PlaceSuggestion {
  place_id: string;
  main: string;
  secondary: string;
  address?: string;
}

export interface DeliveryQuote {
  address: string;
  km: number | null;
  minutes?: number | null;
  /** null: ngoài vùng giao, phải hỏi chủ quán. */
  fee: number | null;
  straight_line?: boolean;
  to?: { lat: number; lon: number };
}

/** Các link bản đồ máy chủ được phép nhờ trình duyệt lấy giúp. */
const MAP_HOSTS = ['photon.komoot.io', 'nominatim.openstreetmap.org', 'router.project-osrm.org'];
const MAX_ROUNDS = 3;
const FETCH_TIMEOUT_MS = 10_000;

async function fetchMapData(url: string): Promise<unknown> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/**
 * Bản đồ miễn phí hay chặn máy chủ. Khi đó API trả 502 kèm `need` (các link còn thiếu):
 * trình duyệt lấy giúp rồi gọi lại với `fetched`, tối đa 3 lượt.
 */
async function callMapApi<T>(path: string, params: Record<string, string>): Promise<T> {
  const fetched: Record<string, unknown> = {};
  for (let round = 0; ; round++) {
    const result = await api<T & { need?: string[]; error?: string }>(path, {
      method: 'POST',
      json: { ...params, fetched },
      acceptBadGateway: true,
    });
    const missing = Array.isArray(result.need) ? result.need : [];
    if (missing.length && round < MAX_ROUNDS) {
      const urls = missing.filter((url) => MAP_HOSTS.includes(new URL(url).host) && !(url in fetched));
      await Promise.all(
        urls.map(async (url) => {
          fetched[url] = await fetchMapData(url);
        }),
      );
      continue;
    }
    if (missing.length || result.error)
      throw new Error(result.error || 'Bản đồ đang bận, thử lại sau ít giây.');
    return result;
  }
}

export const suggestPlaces = (query: string) =>
  callMapApi<PlaceSuggestion[]>('/api/v1/inbox/maps/suggest', { q: query });

/** Địa chỉ khách nói → vị trí khớp nhất trên bản đồ, kèm km và phí ship. null: không khớp vị trí nào. */
export async function locateAddress(address: string) {
  const { quote } = await callMapApi<{ quote: DeliveryQuote | null }>('/api/v1/inbox/maps/locate', {
    address,
  });
  return quote;
}

export async function quoteDelivery(place: PlaceSuggestion) {
  const quote = await callMapApi<DeliveryQuote>('/api/v1/inbox/maps/quote', {
    place_id: place.place_id,
    address: place.address ?? '',
  });
  if (!quote.address) throw new Error('Không lấy được địa chỉ.');
  return quote;
}
