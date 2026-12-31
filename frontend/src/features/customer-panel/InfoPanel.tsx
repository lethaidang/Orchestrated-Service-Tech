import { useQuery } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Icon, type IconName } from '../../shared/ui/Icon';
import { useInbox } from '../inbox/InboxContext';
import { messagesQuery } from '../inbox/queries';
import type { InboxEvent } from '../inbox/types';
import { GuestBar } from './GuestBar';
import { PanelContext } from './PanelContext';
import { PanelSection } from './PanelSection';
import { QuickReplies } from './QuickReplies';
import { BookingTab } from './booking/BookingTab';
import { DeliveryTab } from './delivery/DeliveryTab';
import { deliveryAddressOf } from './delivery/deliveryAddress';
import { useAutoLocate } from './delivery/useAutoLocate';
import { GuestTab } from './guest/GuestTab';
import { OrderTab } from './order/OrderTab';
import { bookingChip, deliveryChip, guestChip, orderChip, type StatusChip } from './statusChips';
import { useAnalyze } from './useAnalyze';
import { useGuestProfile } from './useGuestProfile';
import { useOrderAndBooking } from './useOrderAndBooking';
import { usePanelDraft, type PanelTab } from './usePanelDraft';
import { usePanelNotice } from './usePanelNotice';

const TABS: { id: PanelTab; icon: IconName; label: string }[] = [
  { id: 'guest', icon: 'user', label: 'Khách' },
  { id: 'order', icon: 'dish', label: 'Món' },
  { id: 'ship', icon: 'truck', label: 'Giao hàng' },
  { id: 'book', icon: 'calendar', label: 'Đặt bàn' },
];

interface InfoPanelProps {
  /** null khi đang mở khung "Trợ lý AI": panel vẫn xem được nhưng chưa gắn với khách nào. */
  conversationId: string | null;
  isSignedIn: boolean;
  onOpen: () => void;
  onClose: () => void;
}

/** Panel "Tích hợp ChatOS". Nơi dùng đặt key theo chat, nên mọi trạng thái ở đây chỉ thuộc về một khách. */
export function InfoPanel({ conversationId: selectedId, isSignedIn, onOpen, onClose }: InfoPanelProps) {
  const conversationId = isSignedIn ? selectedId : null;
  const { composer, subscribe } = useInbox();
  const { notice, notify, notifyAfter } = usePanelNotice();
  const [areRepliesOpen, setAreRepliesOpen] = useState(false);
  const profile = useGuestProfile(conversationId, notify);
  const { applyEvent, ...records } = useOrderAndBooking(conversationId);
  const { order, booking } = records;
  const { draft, updateDraft } = usePanelDraft(conversationId);
  // Khung chat đã tải tin nhắn: chỉ đọc lại từ cache, không gọi thêm máy chủ.
  const { data: lastGuestAt = null } = useQuery({
    ...messagesQuery(conversationId ?? ''),
    select: ({ items }) => items.findLast((item) => item.role === 'guest')?.created_at ?? null,
  });
  const { isSpinning, analyze, showActivity } = useAnalyze({
    conversationId,
    order,
    booking,
    setOrder: records.setOrder,
    setBooking: records.setBooking,
    draft,
    updateDraft,
    profile,
    notify,
    lastGuestAt,
  });
  // Khách thanh toán đơn giao xong → địa chỉ khách tự chuyển sang tab Giao hàng
  useAutoLocate({
    address: profile.values.address,
    order,
    setOrder: records.setOrder,
    draft,
    updateDraft,
    notify: notifyAfter,
  });
  const form = useRef<HTMLFormElement>(null);
  const handle = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  const onEvent = useEffectEvent((event: InboxEvent) => {
    if (!('conversation_id' in event.data) || event.data.conversation_id !== conversationId) return;
    applyEvent(event);
    if (event.name === 'summary.updated') showActivity();
    if (event.name === 'profile.updated' && (profile.isIntegrated || event.data.integrated_at))
      profile.applyRemote(event.data, true);
  });
  useEffect(() => subscribe((event) => onEvent(event)), [subscribe]);

  const deliveryAddress = deliveryAddressOf(draft.delivery, order);
  const chips: Record<PanelTab, StatusChip> = {
    guest: guestChip(profile.values),
    order: orderChip(order),
    ship: deliveryChip(order, deliveryAddress !== null),
    book: bookingChip(booking),
  };
  const activeTab = draft.tab || (conversationId ? 'order' : 'guest');
  const selectTab = (tab: PanelTab) => {
    updateDraft({ tab });
    form.current!.scrollTop = 0;
  };

  // Vẽ xong mới chuyển focus: trước đó nút cần focus còn đang ẩn.
  const open = () => {
    flushSync(onOpen);
    closeButton.current?.focus({ preventScroll: true }); // để Esc đóng được panel ngay
  };
  const close = () => {
    flushSync(onClose);
    handle.current?.focus({ preventScroll: true });
  };
  const insertReply = (text: string) => {
    setAreRepliesOpen(false);
    onClose(); // điện thoại: đóng ngăn kéo để thấy ô soạn
    composer.current?.compose(text);
  };

  const renderTab = (tab: PanelTab, title: string, prompt: string, content: ReactNode) => (
    <PanelSection
      tab={tab}
      title={title}
      chip={conversationId ? chips[tab] : null}
      isActive={activeTab === tab}
    >
      {conversationId ? (
        content
      ) : (
        <div className="co-fnb">
          <p className="co-fnb-hint">Chọn một cuộc chat khách ở danh sách bên trái để {prompt}.</p>
        </div>
      )}
    </PanelSection>
  );

  return (
    <>
      <aside className="co-info" aria-label="Tích hợp ChatOS" inert={!isSignedIn}>
        <header className="co-info-head">
          <h3>Tích hợp ChatOS</h3>
          <button
            type="button"
            className={`co-ai${isSpinning ? ' spinning' : ''}`}
            title="AI đọc lại đoạn chat, tóm tắt và tự điền thông tin"
            aria-label="Tích hợp: AI phân tích đoạn chat"
            aria-busy={isSpinning}
            disabled={!conversationId}
            onClick={analyze}
          >
            <span className="co-ai-icon">✦</span>
            <span>Tích hợp</span>
          </button>
          <button
            type="button"
            className="co-more"
            title="Câu trả lời mẫu của bạn"
            aria-label="Câu trả lời mẫu của bạn"
            aria-expanded={areRepliesOpen}
            disabled={!conversationId}
            onClick={() => setAreRepliesOpen((isOpen) => !isOpen)}
          >
            ⋯
          </button>
          <button
            ref={closeButton}
            type="button"
            className="co-info-close"
            aria-label="Đóng bảng Tích hợp ChatOS"
            onClick={close}
          >
            ✕
          </button>
        </header>
        {areRepliesOpen && (
          <QuickReplies notify={notify} onClose={() => setAreRepliesOpen(false)} onUse={insertReply} />
        )}
        <GuestBar conversationId={conversationId} values={profile.values} chip={chips.guest} />
        <div className="co-tabs" role="tablist" aria-label="Các phần của bảng Tích hợp">
          {TABS.map(({ id, icon, label }) => {
            const chip = chips[id];
            const dot = conversationId && chip.tone !== 'none' ? ` ${chip.tone}` : '';
            return (
              <button
                key={id}
                type="button"
                role="tab"
                data-k={id}
                className={`co-tab${id === activeTab ? ' on' : ''}`}
                aria-selected={id === activeTab}
                title={conversationId ? `${label}: ${chip.text}` : label}
                onClick={() => selectTab(id)}
              >
                <span className="co-tab-icon">
                  <Icon name={icon} />
                </span>
                <span className="co-tab-label">{label}</span>
                <i className={`co-tab-dot${dot}`} />
              </button>
            );
          })}
        </div>
        <p className="co-info-note" hidden={conversationId !== null && profile.isIntegrated}>
          {conversationId
            ? '✦ AI tự điền khi khách nhắn. Bấm “Tích hợp” để đọc lại ngay.'
            : 'Chọn một cuộc chat ở danh sách để bắt đầu.'}
        </p>
        <form ref={form} className="co-info-form" noValidate onSubmit={(event) => event.preventDefault()}>
          <section className="co-sec guest" hidden={activeTab !== 'guest'}>
            <GuestTab profile={profile} />
          </section>
          <PanelContext
            value={
              conversationId ? { conversationId, profile, notify, draft, updateDraft, ...records } : null
            }
          >
            {renderTab('order', 'Đặt món ăn', 'lên món', <OrderTab />)}
            {renderTab(
              'ship',
              'Giao hàng',
              'tìm địa chỉ giao hàng',
              <DeliveryTab deliveryAddress={deliveryAddress} />,
            )}
            {renderTab('book', 'Đặt bàn', 'đặt bàn', <BookingTab />)}
          </PanelContext>
        </form>
        <p className={`co-info-msg${notice.isError ? ' bad' : ''}`} role="status">
          {notice.message}
        </p>
      </aside>
      <button
        ref={handle}
        type="button"
        className="co-info-handle"
        aria-label="Mở bảng Tích hợp ChatOS"
        onClick={open}
      >
        <span className="co-info-handle-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path
              className="bubble"
              d="M4.5 3.5h15A2.5 2.5 0 0 1 22 6v10a2.5 2.5 0 0 1-2.5 2.5H10l-5.5 3v-3A2.5 2.5 0 0 1 2 16V6a2.5 2.5 0 0 1 2.5-2.5Z"
            />
            <path className="spark" d="m12 6 1.4 4.6L18 12l-4.6 1.4L12 18l-1.4-4.6L6 12l4.6-1.4Z" />
          </svg>
        </span>
        <span className="co-info-handle-label">ChatOS</span>
      </button>
    </>
  );
}
