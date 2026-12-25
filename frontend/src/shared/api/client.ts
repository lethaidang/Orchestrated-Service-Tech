import { expireSession, getToken } from './session';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiOptions extends Omit<RequestInit, 'body' | 'headers'> {
  headers?: Record<string, string>;
  /** Gửi dạng JSON. */
  json?: unknown;
  /** Gửi nguyên dữ liệu nhị phân (ảnh, tệp, ghi âm); content-type lấy theo Blob. */
  body?: Blob;
  /** Vài API trả dữ liệu cần dùng kèm mã 502, ví dụ tin nhắn đã lưu nhưng kênh báo lỗi. */
  acceptBadGateway?: boolean;
  /** Không coi 401 là hết phiên: chỉ báo lỗi cho nơi gọi. */
  ignoreUnauthorized?: boolean;
  /** Gọi trước khi đăng nhập: không gửi mã phiên, 401 nghĩa là sai tài khoản hoặc mật khẩu. */
  anonymous?: boolean;
}

let onUnauthorized: () => void = () => {};

/** Mỗi trang tự quyết định làm gì khi hết phiên: hộp thư hiện màn đăng nhập, các trang khác quay về trang chủ. */
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

export async function api<T = unknown>(path: string, options: ApiOptions = {}): Promise<T> {
  const { json, body, headers, acceptBadGateway, ignoreUnauthorized, anonymous, ...init } = options;
  // Chỉ gửi content-type khi có nội dung: Fastify từ chối JSON rỗng.
  const contentType = json !== undefined ? 'application/json' : body?.type.split(';')[0];
  const response = await fetch(path, {
    ...init,
    body: json !== undefined ? JSON.stringify(json) : body,
    headers: {
      ...(contentType ? { 'content-type': contentType } : {}),
      ...(anonymous ? {} : { 'x-staff-token': getToken() }),
      ...headers,
    },
  });
  if (response.status === 401 && !ignoreUnauthorized && !anonymous) {
    expireSession();
    onUnauthorized();
    throw new ApiError('Phiên đăng nhập đã hết hạn.', 401);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok && !(acceptBadGateway && response.status === 502))
    throw new ApiError(
      data?.error || response.statusText || `Lỗi máy chủ (${response.status})`,
      response.status,
    );
  return data as T;
}

export const isUnauthorized = (error: unknown) => error instanceof ApiError && error.status === 401;

/** Gửi lại cùng một khoá thì server không tạo bản ghi trùng. */
export const createIdempotencyKey = () =>
  crypto.randomUUID?.() ?? `web-${Date.now()}-${Math.random().toString(16).slice(2)}`;
