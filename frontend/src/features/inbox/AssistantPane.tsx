import { useLayoutEffect, useRef } from 'react';

/** Khung đặt món của khách (widget.js) nằm sẵn trong index.html; chuyển nó vào khung giữa. */
export function AssistantPane({ hidden, onBack }: { hidden: boolean; onBack: () => void }) {
  const pane = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const widget = document.getElementById('hostia-chat');
    if (widget) pane.current?.append(widget);
  }, []);
  return (
    <div ref={pane} className="co-booking" hidden={hidden}>
      <button
        type="button"
        className="co-back co-booking-back"
        aria-label="Quay lại danh sách"
        onClick={onBack}
      >
        ‹ Danh sách
      </button>
    </div>
  );
}
