/** Hiện ảnh nhúng sẵn, tệp /media/ của chính ChatOS, và tệp https của kênh ngoài (CDN Messenger / Instagram / Zalo).
 *  Link khác (javascript:, http:, đường dẫn lạ trong ChatOS) trả về chuỗi rỗng. */
export function safeMediaUrl(value: string | null | undefined) {
  if (!value) return '';
  if (/^data:image\/(png|jpeg|webp|gif);base64,/.test(value)) return value;
  try {
    const url = new URL(value, location.origin);
    if (url.origin === location.origin && url.pathname.startsWith('/media/'))
      return url.pathname + url.search;
    if (url.origin !== location.origin && url.protocol === 'https:' && /^https:\/\//i.test(value))
      return url.href;
  } catch {
    /* link sai định dạng */
  }
  return '';
}
