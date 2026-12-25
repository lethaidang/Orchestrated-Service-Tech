import { useLayoutEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../../shared/lib/media';
import type { Message } from '../inbox/types';

const NEAR_BOTTOM = 80;
const SHOW_BUTTON_FROM = 160;

const distanceFromBottom = (element: HTMLElement) =>
  element.scrollHeight - element.scrollTop - element.clientHeight;

/** Giữ khung tin nhắn ở cuối khi có tin mới, trừ khi nhân viên đang đọc tin cũ: lúc đó đếm tin khách chưa xem. */
export function useMessageScroll(items: Message[]) {
  const container = useRef<HTMLDivElement>(null);
  const isAtBottom = useRef(true);
  const lastSeenId = useRef<Message['id'] | undefined>(undefined);
  const heightBelowTop = useRef<number | null>(null);
  const [isFarFromBottom, setIsFarFromBottom] = useState(false);
  const [unseenCount, setUnseenCount] = useState(0);

  useLayoutEffect(() => {
    const element = container.current!;
    if (heightBelowTop.current !== null) {
      element.scrollTop = element.scrollHeight - heightBelowTop.current;
      heightBelowTop.current = null;
    } else if (isAtBottom.current) {
      element.scrollTop = element.scrollHeight;
    } else {
      const lastSeenIndex = items.findIndex((message) => message.id === lastSeenId.current);
      const newMessages = lastSeenIndex < 0 ? [] : items.slice(lastSeenIndex + 1);
      const fromGuest = newMessages.filter((message) => message.role === 'guest').length;
      if (fromGuest) setUnseenCount((count) => count + fromGuest);
    }
    lastSeenId.current = items.at(-1)?.id;
    setIsFarFromBottom(distanceFromBottom(element) > SHOW_BUTTON_FROM);
  }, [items]);

  return {
    container,
    isFarFromBottom,
    unseenCount,
    onScroll() {
      const distance = distanceFromBottom(container.current!);
      isAtBottom.current = distance < NEAR_BOTTOM;
      if (isAtBottom.current) setUnseenCount(0);
      setIsFarFromBottom(distance > SHOW_BUTTON_FROM);
    },
    scrollToBottom() {
      const element = container.current!;
      element.scrollTo({
        top: element.scrollHeight,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
      setUnseenCount(0);
    },
    /** Gọi ngay trước khi chèn tin cũ lên đầu, để dòng đang đọc không bị nhảy. */
    keepPosition() {
      const element = container.current;
      if (element) heightBelowTop.current = element.scrollHeight - element.scrollTop;
    },
  };
}
