import { useEffect } from 'react';
import { scroller } from './scroller';

/** Marks the scrolling area (`data-scrolls`) while the screen is longer than it, that is, while it has a scrollbar. CSS cannot tell; tokens.css uses it. */
export function useScrollableMark() {
  useEffect(() => {
    const area = scroller();
    const update = () => area.toggleAttribute('data-scrolls', area.scrollHeight > area.clientHeight);
    const sizes = new ResizeObserver(update);
    sizes.observe(area);
    if (area.firstElementChild) sizes.observe(area.firstElementChild); // the screen inside it, whichever it is
    update();
    return () => sizes.disconnect();
  }, []);
}
