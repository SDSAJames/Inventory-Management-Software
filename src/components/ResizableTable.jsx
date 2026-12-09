import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ColumnResizeHandle from './ColumnResizeHandle';

const measureWidth = (cell) => Math.round(cell.getBoundingClientRect().width);

export default function ResizableTable({ children, style, calendarGrid = false, ...props }) {
  const root = useRef(null);
  const [headers, setHeaders] = useState([]);
  const [resized, setResized] = useState(null);

  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const cells = calendarGrid
      ? [...element.querySelectorAll(':scope > .day-modal-table-head > span')]
      : [...(element.tHead?.rows[0]?.cells || [])];
    const next = cells.map((cell, index) => {
      const control = cell.querySelector('button, input');
      const label = control?.getAttribute('aria-label')?.replace(/^Sort by /i, '')
        || (control?.textContent || cell.textContent).replace(/[▲▼↕↑↓⇅]/g, '').trim();
      return { cell, label: label || `Column ${index + 1}`, width: measureWidth(cell) };
    });
    setHeaders((previous) => previous.length === next.length && previous.every((header, index) => (
      header.cell === next[index].cell && header.label === next[index].label && header.width === next[index].width
    )) ? previous : next);
  }, [children, calendarGrid]);

  const layoutKey = JSON.stringify(headers.map(({ label }) => label));
  const widths = resized?.layoutKey === layoutKey ? resized.widths : null;
  const tableWidth = widths?.reduce((sum, width) => sum + width, 0);
  const handles = headers.map(({ cell, label, width }, index) => createPortal(
    <ColumnResizeHandle label={label} width={widths?.[index] ?? width} minimum={Math.min(width, 60)}
      readWidth={() => widths?.[index] ?? measureWidth(cell)}
      onResize={(nextWidth) => {
        const initialWidths = widths || headers.map((header) => measureWidth(header.cell));
        const gridSpacing = calendarGrid ? cell.parentElement.getBoundingClientRect().width - initialWidths.reduce((sum, value) => sum + value, 0) : 0;
        setResized((previous) => {
          const current = previous?.layoutKey === layoutKey ? previous : { layoutKey, widths: initialWidths, gridSpacing };
          if (current.widths[index] === nextWidth) return previous;
          return { ...current, widths: current.widths.map((value, column) => column === index ? nextWidth : value) };
        });
      }} />,
    cell, index,
  ));

  if (calendarGrid) return <div {...props} ref={root} style={widths ? {
    ...style,
    '--resized-columns': widths.map((width) => `${width}px`).join(' '),
    '--resized-grid-width': `${tableWidth + resized.gridSpacing}px`,
  } : style}>{children}{handles}</div>;

  return <table {...props} ref={root} data-compact-table="" style={widths ? { ...style, width: tableWidth, minWidth: 0, tableLayout: 'fixed' } : style}>
    {widths && <colgroup className="resized-columns">{widths.map((width, index) => <col key={index} style={{ width }} />)}</colgroup>}
    {children}{handles}
  </table>;
}
