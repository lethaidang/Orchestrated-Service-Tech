import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { isUnauthorized, setUnauthorizedHandler } from '../../shared/api/client';
import { getToken } from '../../shared/api/session';
import { errorMessage } from '../../shared/lib/errors';
import { isDesktop } from '../../shared/lib/media';
import { LoginScreen } from '../auth/LoginScreen';
import type { ComposerHandle } from '../composer/Composer';
import { ConversationSidebar } from '../conversations/ConversationSidebar';
import { OwnerQuestionsDialog } from '../conversations/OwnerQuestionsDialog';
import { InfoPanel } from '../customer-panel/InfoPanel';
import { BookingsView } from '../desk/BookingsView';
import { DeskNav } from '../desk/DeskNav';
import { MenuView } from '../desk/MenuView';
import { OrdersView } from '../desk/OrdersView';
import { ReportView } from '../desk/ReportView';
import { sectionFromUrl, writeSectionToUrl, type DeskSection } from '../desk/sections';
import { useShopTheme } from '../desk/useShopTheme';
import { AssistantPane } from './AssistantPane';
import { ChatPane } from './ChatPane';
import { InboxContext } from './InboxContext';
import { ASSISTANT_ID } from './labels';
import { useInboxData } from './useInboxData';
import { useInboxEvents } from './useInboxEvents';
import { useInboxStream } from './useInboxStream';
import { useSendText } from './useSendText';
import { useStatusMessage } from './useStatusMessage';

export function InboxApp({ isDev }: { isDev: boolean }) {
  const [isSignedIn, setIsSignedIn] = useState(() => Boolean(getToken()));
  const [section, setSection] = useState<DeskSection>(() => sectionFromUrl());
  useShopTheme(isSignedIn);
  useEffect(() => {
    const onPop = () => setSection(sectionFromUrl());
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);
  const goToSection = useCallback((next: DeskSection) => {
    setSection(next);
    writeSectionToUrl(next);
  }, []);
  const [selectedId, setSelectedId] = useState(ASSISTANT_ID);
  // Điện thoại chỉ hiện một cột: danh sách, hoặc chat khi isChatOpen. Máy tính hiện cả hai.
  const [isChatOpen, setIsChatOpen] = useState(isDesktop);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [areQuestionsOpen, setAreQuestionsOpen] = useState(false);
  const [statusText, status] = useStatusMessage();
  const { data, lastRoles } = useInboxData();
  const sendText = useSendText(data, status);
  const composer = useRef<ComposerHandle>(null);
  const selectedIdRef = useRef(selectedId);

  const queryClient = useQueryClient();

  const showLogin = useCallback(() => setIsSignedIn(false), []);
  useEffect(() => setUnauthorizedHandler(showLogin), [showLogin]);

  const loadConversations = useCallback(async () => {
    try {
      await data.loadConversations();
      status.clear();
    } catch (error) {
      if (!isUnauthorized(error)) status.show(`Không tải được danh sách: ${errorMessage(error)}`);
    }
  }, [data, status]);

  useEffect(() => {
    if (isSignedIn) void loadConversations();
  }, [isSignedIn, loadConversations]);

  const startSession = () => {
    // Người đăng nhập có thể khác lần trước: không giữ dữ liệu cũ.
    void queryClient.resetQueries();
    selectedIdRef.current = ASSISTANT_ID;
    setSelectedId(ASSISTANT_ID);
    setIsSignedIn(true);
  };

  const selectConversation = useCallback(
    async (id: string, { keepFocus = false } = {}) => {
      composer.current?.leaveConversation();
      selectedIdRef.current = id;
      setSelectedId(id);
      setIsChatOpen(true);
      if (id === ASSISTANT_ID) return;
      // Lỗi tải nằm trong query, khung tin nhắn tự hiện.
      const isLoaded = await data.loadMessages(id).then(
        () => true,
        () => false,
      );
      if (selectedIdRef.current !== id) return;
      if (isLoaded) void data.markRead(id);
      if (isDesktop() && !keepFocus) composer.current?.focus();
    },
    [data],
  );

  const dropConversation = useCallback(
    (id: string) => {
      data.dropConversation(id);
      if (selectedIdRef.current === id) void selectConversation(ASSISTANT_ID);
    },
    [data, selectConversation],
  );

  const { handleEvent, subscribe } = useInboxEvents({
    data,
    selectedId,
    reloadConversations: loadConversations,
    onConversationDeleted: dropConversation,
    onMessageDeleted: (id) => composer.current?.cancelEdit(id),
  });

  // Đơn, thanh toán, giữ bàn làm trong panel Tích hợp (hay AI, hay khách) hiện ngay ở các khu Đơn hàng, Đặt bàn, Báo cáo.
  useEffect(
    () =>
      subscribe((event) => {
        if (event.name === 'order.updated' || event.name === 'booking.updated') {
          void queryClient.invalidateQueries({ queryKey: ['desk'] });
        }
      }),
    [subscribe, queryClient],
  );

  const isLive = useInboxStream({
    enabled: isSignedIn,
    onEvent: handleEvent,
    onConnected: status.clear,
    onDisconnected: () => status.show('Mất kết nối thời gian thực, đang kết nối lại…'),
    onReconnect: loadConversations,
    onUnauthorized: showLogin,
  });

  const context = useMemo(
    () => ({ data, status, composer, selectConversation, sendText, subscribe }),
    [data, status, selectConversation, sendText, subscribe],
  );

  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    if (isPanelOpen) setIsPanelOpen(false);
    else setIsChatOpen(false);
  };

  const openChat = (conversationId: string) => {
    goToSection('hop-thu');
    void selectConversation(conversationId);
  };
  const openSearch = () => {
    goToSection('hop-thu');
    if (!isDesktop()) setIsChatOpen(false);
    // Chờ hộp thư hiện ra rồi mới đặt con trỏ vào ô tìm được.
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.co-search input')?.focus());
  };
  const showsDesk = isSignedIn && section !== 'hop-thu';

  const showsAssistant = selectedId === ASSISTANT_ID || !isSignedIn;
  const className = ['co', isChatOpen && 'open', isPanelOpen && 'info-open'].filter(Boolean).join(' ');

  return (
    <InboxContext value={context}>
      {isSignedIn && <DeskNav section={section} onSelect={goToSection} onSearch={openSearch} />}
      {showsDesk && (
        <div className="co co-desk">
          {section === 'don-hang' && <OrdersView onOpenChat={openChat} />}
          {section === 'dat-ban' && <BookingsView onOpenChat={openChat} />}
          {section === 'thuc-don' && <MenuView />}
          {section === 'bao-cao' && <ReportView />}
        </div>
      )}
      <div className={className} onKeyDown={closeOnEscape} hidden={showsDesk}>
        <ConversationSidebar
          isDev={isDev}
          isSignedIn={isSignedIn}
          isLive={isLive}
          selectedId={selectedId}
          lastRoles={lastRoles}
          onReload={loadConversations}
          onShowQuestions={() => setAreQuestionsOpen(true)}
          onDropConversation={dropConversation}
        />
        <section className="co-main" inert={!isSignedIn}>
          <div className="co-status" role="status" hidden={!statusText}>
            {statusText}
          </div>
          <AssistantPane hidden={!showsAssistant} onBack={() => setIsChatOpen(false)} />
          <ChatPane hidden={showsAssistant} conversationId={selectedId} onBack={() => setIsChatOpen(false)} />
        </section>
        <InfoPanel
          key={selectedId}
          conversationId={selectedId === ASSISTANT_ID ? null : selectedId}
          isSignedIn={isSignedIn}
          onOpen={() => setIsPanelOpen(true)}
          onClose={() => setIsPanelOpen(false)}
        />
        {areQuestionsOpen && <OwnerQuestionsDialog onClose={() => setAreQuestionsOpen(false)} />}
        {!isSignedIn && <LoginScreen onSignedIn={startSession} />}
      </div>
    </InboxContext>
  );
}
