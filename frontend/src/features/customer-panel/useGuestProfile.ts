import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import type { Notify } from '../../shared/ui/notice';
import { conversationPath } from '../inbox/queries';
import type { GuestProfile } from '../inbox/types';

const SAVE_DELAY_MS = 600;

/** Các ô nhân viên sửa được; cũng là thuộc tính `name` của ô nhập. */
const TEXT_FIELDS = ['full_name', 'phone', 'address'] as const;
type TextField = (typeof TEXT_FIELDS)[number];

export type ProfileValues = Record<TextField | 'country', string>;

const EMPTY_PROFILE: ProfileValues = { full_name: '', phone: '', address: '', country: 'VN' };

const isFocused = (field: TextField) => document.activeElement?.getAttribute('name') === field;

/**
 * Thông tin khách. Tự lưu sau khi nhân viên ngừng gõ.
 * Quy tắc của quán: phần AI điền hiện sau khi AI đọc chat (tự chạy khi khách nhắn, hoặc nhân viên bấm "✦ Tích hợp").
 */
export function useGuestProfile(conversationId: string | null, notify: Notify) {
  const [values, setValues] = useState(EMPTY_PROFILE);
  const [isIntegrated, setIsIntegrated] = useState(false);
  /** Tên máy chủ đang có, dùng để in bill. null là chưa tải xong. */
  const [savedName, setSavedName] = useState<string | null>(null);
  const latest = useRef(values);
  const unsavedFields = useRef(new Set<TextField>());
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const change = useCallback((changes: Partial<ProfileValues>) => {
    latest.current = { ...latest.current, ...changes };
    setValues(latest.current);
  }, []);

  const applyRemote = useCallback(
    (remote: GuestProfile, showsAiValues: boolean, force = false) => {
      const canShow = (field: keyof ProfileValues) => showsAiValues || remote.filled_by?.[field] === 'staff';
      const changes: Partial<ProfileValues> = {};
      for (const field of TEXT_FIELDS) {
        // force: vừa bấm "✦ Tích hợp" (phần đang gõ đã lưu trước) → điền cả ô đang trỏ chuột
        const isBeingEdited = !force && (isFocused(field) || unsavedFields.current.has(field));
        const value = remote[field];
        if (value != null && canShow(field) && !isBeingEdited) changes[field] = value;
      }
      if (remote.country && canShow('country')) changes.country = remote.country.toUpperCase();
      change(changes);
      setSavedName(remote.full_name ?? '');
      if (showsAiValues) setIsIntegrated(true);
    },
    [change],
  );

  /** Trả về hồ sơ đang hiện sau khi nhận phần AI vừa đọc. */
  const loadIntegrated = useCallback(
    async (force = true) => {
      applyRemote(await api<GuestProfile>(`${conversationPath(conversationId!)}/profile`), true, force);
      return latest.current;
    },
    [conversationId, applyRemote],
  );

  useEffect(() => {
    if (!conversationId) {
      // bỏ chọn hội thoại: không để lại thông tin của khách trước
      latest.current = EMPTY_PROFILE;
      setValues(EMPTY_PROFILE);
      setIsIntegrated(false);
      setSavedName(null);
      return;
    }
    let isCurrent = true;
    api<GuestProfile>(`${conversationPath(conversationId)}/profile`)
      .then((remote) => isCurrent && applyRemote(remote, Boolean(remote.integrated_at)))
      .catch((error) => isCurrent && notify(`Chưa tải được thông tin khách: ${errorMessage(error)}`, true));
    return () => {
      isCurrent = false;
    };
  }, [conversationId, applyRemote, notify]);

  /** Lưu ngay phần đang gõ dở, không chờ hẹn giờ. */
  const save = useCallback(
    async ({ keepalive = false } = {}) => {
      if (!conversationId) return;
      clearTimeout(saveTimer.current);
      saveTimer.current = undefined;
      unsavedFields.current.clear();
      await api(`${conversationPath(conversationId)}/profile`, {
        method: 'PUT',
        keepalive,
        json: latest.current,
      });
      setSavedName(latest.current.full_name);
    },
    [conversationId],
  );

  /** Còn chữ gõ dở chưa lưu thì lưu ngay (trước khi bấm "✦ Tích hợp"). */
  const flushPending = useCallback(async () => {
    if (saveTimer.current !== undefined) await save();
  }, [save]);

  const edit = useCallback(
    (field: TextField, value: string) => {
      change({ [field]: value });
      if (!conversationId) return;
      unsavedFields.current.add(field);
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        save().catch((error) => notify(`Chưa lưu được thông tin: ${errorMessage(error)}`, true));
      }, SAVE_DELAY_MS);
    },
    [conversationId, change, save, notify],
  );

  useEffect(() => {
    // Vừa gõ mà đổi chat, đóng tab hoặc tải lại trang: lưu ngay. keepalive để trình duyệt gửi nốt khi trang đã đóng.
    const flush = () => {
      if (saveTimer.current !== undefined) save({ keepalive: true }).catch(() => undefined);
    };
    const flushWhenHidden = () => document.visibilityState === 'hidden' && flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flushWhenHidden);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flushWhenHidden);
      flush();
    };
  }, [save]);

  return { values, isIntegrated, savedName, edit, change, save, flushPending, applyRemote, loadIntegrated };
}

export type GuestProfileState = ReturnType<typeof useGuestProfile>;
