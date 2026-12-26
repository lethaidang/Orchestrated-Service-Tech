import { useEffect, useRef } from 'react';

/** Hàng cuộn ngang: kéo bằng chuột, hoặc lăn chuột dọc để cuộn ngang. Vuốt trên điện thoại trình duyệt tự lo. */
export function useDragScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null);

  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    let startX = 0;
    let startScroll = 0;
    let isDragging = false;
    let hasMoved = false;

    const onWheel = (event: WheelEvent) => {
      if (row.scrollWidth <= row.clientWidth || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      event.preventDefault();
      row.scrollLeft += event.deltaY;
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      isDragging = true;
      hasMoved = false;
      startX = event.clientX;
      startScroll = row.scrollLeft;
    };
    const onMove = (event: PointerEvent) => {
      if (!isDragging) return;
      const distance = event.clientX - startX;
      if (!hasMoved && Math.abs(distance) < 5) return;
      if (!hasMoved) row.setPointerCapture(event.pointerId);
      hasMoved = true;
      row.classList.add('dragging');
      row.scrollLeft = startScroll - distance;
    };
    const onUp = () => {
      isDragging = false;
      row.classList.remove('dragging');
    };
    // Vừa kéo xong thì không tính là bấm vào nút lọc.
    const onClick = (event: MouseEvent) => {
      if (!hasMoved) return;
      event.preventDefault();
      event.stopPropagation();
      hasMoved = false;
    };

    row.addEventListener('wheel', onWheel, { passive: false });
    row.addEventListener('pointerdown', onDown);
    row.addEventListener('pointermove', onMove);
    row.addEventListener('pointerup', onUp);
    row.addEventListener('pointercancel', onUp);
    row.addEventListener('click', onClick, true);
    return () => {
      row.removeEventListener('wheel', onWheel);
      row.removeEventListener('pointerdown', onDown);
      row.removeEventListener('pointermove', onMove);
      row.removeEventListener('pointerup', onUp);
      row.removeEventListener('pointercancel', onUp);
      row.removeEventListener('click', onClick, true);
    };
  }, []);

  return ref;
}
