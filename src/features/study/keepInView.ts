import { scroller } from '../../app/scroller';

/**
 * Scrolls the screen's scrolling area just enough that `el` is fully visible in the part of the screen a person can actually see while studying: below
 * the top bar and above the pinned bottom bar (the word bank, the answer options, the buttons). An element that is already
 * comfortably in view is left alone, so the page never jumps for no reason; one that is taller than that space is lined up with its
 * top. Without any animation when the person has asked their device for reduced motion.
 */
export function keepInView(el: HTMLElement | null | undefined, margin = 16) {
  if (!el || typeof window === 'undefined') return;
  const headerBottom = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
  const barTop = document.querySelector('[data-action-bar]')?.getBoundingClientRect().top ?? scroller().getBoundingClientRect().bottom;
  const top = headerBottom + margin;
  const bottom = barTop - margin;
  const rect = el.getBoundingClientRect();
  if (rect.top >= top && rect.bottom <= bottom) return;
  const room = bottom - top;
  const target = rect.height >= room ? top : top + (room - rect.height) / 2; // taller than the space: show its start; else centre it
  const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  scroller().scrollBy({ top: rect.top - target, behavior: reduced ? 'auto' : 'smooth' });
}

/** How far down inside the box the line with the cursor starts, and how tall a line is: measured on a hidden copy, because a browser does not say. */
function caretLine(el: HTMLTextAreaElement) {
  const style = getComputedStyle(el);
  const copy = document.createElement('div');
  for (const p of ['boxSizing', 'width', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontOpticalSizing', 'letterSpacing', 'lineHeight', 'textAlign'] as const) copy.style[p] = style[p];
  Object.assign(copy.style, { position: 'fixed', top: '0', left: '0', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word' });
  copy.textContent = el.value.slice(0, el.selectionEnd);
  const mark = document.createElement('span');
  mark.textContent = '\u200b';
  copy.append(mark);
  document.body.append(copy);
  const box = mark.getBoundingClientRect();
  const line = { top: box.top - copy.getBoundingClientRect().top, height: box.height };
  copy.remove();
  return line;
}

/**
 * While writing in a box that is taller than the screen: scrolls the screen just enough that the line with the cursor is below the top bar and above
 * the pinned bottom bar. At once, not smoothly, so it never lags behind the typing. Does nothing unless the box is being written in.
 */
export function keepCaretInView(el: HTMLTextAreaElement | null, margin = 16) {
  if (!el || document.activeElement !== el) return;
  const line = caretLine(el);
  const top = el.getBoundingClientRect().top + line.top;
  const bottom = top + line.height;
  const highest = (document.querySelector('header')?.getBoundingClientRect().bottom ?? 0) + margin;
  const lowest = (document.querySelector('[data-action-bar]')?.getBoundingClientRect().top ?? scroller().getBoundingClientRect().bottom) - margin;
  if (bottom > lowest) scroller().scrollTop += Math.ceil(bottom - lowest);
  else if (top < highest) scroller().scrollTop -= Math.ceil(highest - top);
}
