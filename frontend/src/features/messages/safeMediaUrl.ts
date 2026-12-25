/** Chỉ hiện ảnh nhúng sẵn hoặc tệp trong /media/ của chính ChatOS; link lạ trả về chuỗi rỗng. */
export function safeMediaUrl(value: string | null | undefined) {
  if (!value) return '';
  if (/^data:image\/(png|jpeg|webp|gif);base64,/.test(value)) return value;
  try {
    const url = new URL(value, location.origin);
    if (url.origin === location.origin && url.pathname.startsWith('/media/'))
      return url.pathname + url.search;
  } catch {
    /* link sai định dạng */
  }
  return '';
}
