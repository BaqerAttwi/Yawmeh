import React, { useLayoutEffect, useRef } from 'react';

function showSelectedTab(row) {
  const selected = row.querySelector('.selected');
  if (!selected) return;
  const viewport = row.getBoundingClientRect();
  const tab = selected.getBoundingClientRect();
  const inset = 4;
  const before = tab.left - viewport.left - inset;
  const after = tab.right - viewport.right + inset;
  if (before < 0 || after > 0)
    row.scrollBy({ left: before < 0 ? before : after, behavior: 'instant' });
}

function updateOverflow(row) {
  const bounds = row.getBoundingClientRect();
  const first = row.firstElementChild?.getBoundingClientRect();
  const last = row.lastElementChild?.getBoundingClientRect();
  const rtl = getComputedStyle(row).direction === 'rtl';
  row.toggleAttribute(
    'data-fade-start',
    !!first && (rtl ? first.right > bounds.right + 1 : first.left < bounds.left - 1)
  );
  row.toggleAttribute(
    'data-fade-end',
    !!last && (rtl ? last.left < bounds.left - 1 : last.right > bounds.right + 1)
  );
}

export function WorkspaceTabs({
  as: Row = 'div',
  label,
  className = '',
  selected,
  language,
  children,
}) {
  const bar = useRef(null),
    row = useRef(null);
  useLayoutEffect(() => {
    const container = bar.current,
      strip = row.current;
    const root = document.documentElement;
    const scroll = () => updateOverflow(strip);
    function resize() {
      root.style.setProperty(
        '--workspace-tabs-height',
        container.getBoundingClientRect().height + 'px'
      );
      showSelectedTab(strip);
      scroll();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    for (const child of strip.children) observer.observe(child);
    strip.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('resize', resize);
    let active = true;
    void document.fonts.ready.then(() => {
      if (active) resize();
    });
    resize();
    return () => {
      active = false;
      observer.disconnect();
      strip.removeEventListener('scroll', scroll);
      window.removeEventListener('resize', resize);
      root.style.removeProperty('--workspace-tabs-height');
    };
  }, []);
  useLayoutEffect(() => {
    showSelectedTab(row.current);
    updateOverflow(row.current);
  }, [selected, language]);
  return (
    <div className="workspace-tab-bar" ref={bar}>
      <Row
        className={`workspace-tabs ${className}`}
        role={Row === 'nav' ? undefined : 'group'}
        aria-label={label}
        ref={row}
      >
        {children}
      </Row>
    </div>
  );
}
