import { useEffect, useLayoutEffect, useRef } from 'react';
import { api } from '../../shared/api/client';
import { Icon } from '../../shared/ui/Icon';

/** index.html nạp khung bằng mã của quán mặc định; nạp lại bằng mã của chi nhánh đang đăng nhập nếu khác. */
async function loadBranchWidget() {
  const { public_api_key: key } = await api<{ public_api_key?: string | null }>('/api/v1/tenant/settings');
  // widget.js (defer) chạy xong trước DOMContentLoaded: chờ tới đó để không nạp hai khung
  if (document.readyState === 'loading')
    await new Promise((done) => document.addEventListener('DOMContentLoaded', done, { once: true }));
  const current = document.querySelector<HTMLScriptElement>(
    'script[src$="/widget.js"][data-target="#hostia-chat"]',
  );
  const target = document.getElementById('hostia-chat');
  if (!key || !current || !target || current.dataset.key === key) return;
  target.replaceChildren();
  const script = document.createElement('script');
  for (const [name, value] of Object.entries({ ...current.dataset, key })) script.dataset[name] = value!;
  script.src = current.src;
  current.remove();
  document.body.append(script);
}

/** Khung đặt món của khách (widget.js) nằm sẵn trong index.html; chuyển nó vào khung giữa. */
export function AssistantPane({ hidden, onBack }: { hidden: boolean; onBack: () => void }) {
  const pane = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const widget = document.getElementById('hostia-chat');
    if (widget) pane.current?.append(widget);
  }, []);
  useEffect(() => {
    loadBranchWidget().catch(() => undefined); // chưa tải được thì giữ khung đang có
  }, []);
  return (
    <div ref={pane} className="co-booking" hidden={hidden}>
      <button
        type="button"
        className="co-back co-booking-back"
        aria-label="Quay lại danh sách"
        onClick={onBack}
      >
        <Icon name="back" /> Danh sách
      </button>
    </div>
  );
}
