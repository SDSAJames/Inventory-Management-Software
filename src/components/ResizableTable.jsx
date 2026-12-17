import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ColumnResizeHandle from './ColumnResizeHandle';

const measureWidth = (cell) => Math.round(cell.getBoundingClientRect().width);

export default function ResizableTable({ children, style, fillWidth = false, ...props }) {
  const root = useRef(null);
  const [headers, setHeaders] = useState([]);
  const [resized, setResized] = useState(null);

  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const cells = [...(element.tHead?.rows[0]?.cells || [])];
    const contentWidths = new Map();
    if (fillWidth) {
      // Measure natural widths before paint, then use one width for all rows of each column.
      element.setAttribute('data-measuring-fit', '');
      for (const cell of element.querySelectorAll('[data-fit-content]')) {
        const width = Math.ceil(cell.getBoundingClientRect().width);
        contentWidths.set(cell.cellIndex, Math.max(contentWidths.get(cell.cellIndex) || 0, width));
      }
      element.removeAttribute('data-measuring-fit');
    }
    const next = cells.map((cell, index) => {
      const control = cell.querySelector('button, input');
      const label = control?.getAttribute('aria-label')?.replace(/^Sort by /i, '')
        || (control?.textContent || cell.textContent).replace(/[▲▼↕↑↓⇅]/g, '').trim();
      const measuredContentWidth = contentWidths.get(index);
      const contentWidth = measuredContentWidth ? Math.min(measuredContentWidth, 220) : undefined;
      return { cell, label: label || `Column ${index + 1}`, width: measureWidth(cell), contentWidth };
    });
    setHeaders((previous) => previous.length === next.length && previous.every((header, index) => (
      header.cell === next[index].cell && header.label === next[index].label && header.width === next[index].width
      && header.contentWidth === next[index].contentWidth
    )) ? previous : next);
  }, [children, fillWidth]);

  const layoutKey = JSON.stringify(headers.map(({ label }) => label));
  const widths = resized?.layoutKey === layoutKey ? resized.widths : null;
  const tableStyle = { ...style };
  if (fillWidth) {
    headers.forEach(({ contentWidth }, index) => {
      const width = widths?.[index] ?? contentWidth;
      if (width !== undefined) tableStyle[`--column-from-end-${headers.length - index}`] = `${width}px`;
    });
  } else if (widths) {
    Object.assign(tableStyle, { width: widths.reduce((sum, width) => sum + width, 0), minWidth: 0, tableLayout: 'fixed' });
  }
  const handles = headers.map(({ cell, label, width, contentWidth }, index) => createPortal(
    <ColumnResizeHandle label={label} width={widths?.[index] ?? contentWidth ?? width} minimum={Math.min(contentWidth ?? width, 60)}
      readWidth={() => fillWidth ? measureWidth(cell) : widths?.[index] ?? measureWidth(cell)}
      onResize={(nextWidth) => {
        const initialWidths = fillWidth ? [] : headers.map((header) => measureWidth(header.cell));
        setResized((previous) => {
          const current = previous?.layoutKey === layoutKey ? previous.widths : initialWidths;
          if (current[index] === nextWidth) return previous;
          const next = [...current];
          next[index] = nextWidth;
          return { layoutKey, widths: next };
        });
      }} />,
    cell, index,
  ));

  return <table {...props} ref={root} data-compact-table="" style={tableStyle}>
    {widths && !fillWidth && <colgroup className="resized-columns">{widths.map((width, index) => <col key={index} style={{ width }} />)}</colgroup>}
    {children}{handles}
  </table>;
}
