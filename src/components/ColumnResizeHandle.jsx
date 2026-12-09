import { useRef } from 'react';

const MAX_COLUMN_WIDTH = 800;

export default function ColumnResizeHandle({ label, width, minimum = 60, readWidth = () => width, onResize }) {
  const activeDrag = useRef(null);
  const maximum = Math.max(MAX_COLUMN_WIDTH, width);
  const resize = (nextWidth) => onResize(Math.max(minimum, Math.min(maximum, nextWidth)));

  return <span className="column-resize-handle" role="separator" tabIndex={0} aria-orientation="vertical"
    aria-label={`Resize ${label} column`} aria-valuemin={minimum} aria-valuemax={maximum} aria-valuenow={width}
    onPointerDown={(event) => {
      if (event.button !== 0 || activeDrag.current) return;
      event.preventDefault();
      event.currentTarget.focus({ preventScroll: true });
      event.currentTarget.setPointerCapture(event.pointerId);
      activeDrag.current = { pointerId: event.pointerId, startX: event.clientX, width: readWidth() };
    }}
    onPointerMove={(event) => {
      const drag = activeDrag.current;
      if (drag?.pointerId === event.pointerId) resize(drag.width + Math.round(event.clientX - drag.startX));
    }}
    onLostPointerCapture={(event) => {
      if (activeDrag.current?.pointerId === event.pointerId) activeDrag.current = null;
    }}
    onKeyDown={(event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      resize(readWidth() + (event.key === 'ArrowRight' ? 12 : -12));
    }} />;
}
