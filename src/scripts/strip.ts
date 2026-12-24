// Arrow buttons for the sideways strip. Swiping, the wheel and the arrow keys are the browser's own.
const strip = document.querySelector<HTMLElement>('[data-strip]');
const prev = document.querySelector<HTMLButtonElement>('[data-strip-prev]');
const next = document.querySelector<HTMLButtonElement>('[data-strip-next]');

if (strip && prev && next) {
  const cards = [...strip.querySelectorAll('li')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // The card a running scroll is on its way to, so that a second quick click counts from there.
  let target: number | undefined;
  let timer = 0;
  const forget = () => {
    clearTimeout(timer);
    target = undefined;
  };
  // For browsers without scrollend: no movement for a moment means the scroll is over.
  const forgetSoon = () => {
    clearTimeout(timer);
    timer = window.setTimeout(forget, 300);
  };

  const update = () => {
    const end = strip.scrollWidth - strip.clientWidth;
    prev.disabled = strip.scrollLeft <= 2;
    next.disabled = strip.scrollLeft >= end - 2;
  };

  const move = (direction: 1 | -1) => {
    const [first, second] = cards;
    if (!first || !second) return;
    // offsetLeft, not the drawn position: cards may be mid-animation.
    const step = second.offsetLeft - first.offsetLeft;
    const from = strip.scrollLeft / step;
    const wanted =
      target !== undefined
        ? target + direction
        : direction === 1
          ? Math.floor(from + 0.05) + 1
          : Math.ceil(from - 0.05) - 1;
    // The strip can end before the last card reaches its left edge.
    const last = Math.ceil((strip.scrollWidth - strip.clientWidth) / step - 0.05);
    target = Math.max(0, Math.min(wanted, last));
    forgetSoon();
    strip.scrollTo({ left: target * step, behavior: reduced.matches ? 'auto' : 'smooth' });
  };

  prev.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  strip.addEventListener(
    'scroll',
    () => {
      update();
      if (target !== undefined) forgetSoon();
    },
    { passive: true },
  );
  // The visitor takes over: the next click counts from where they leave the strip.
  for (const type of ['scrollend', 'pointerdown', 'wheel', 'keydown']) {
    strip.addEventListener(type, forget, { passive: true });
  }
  new ResizeObserver(update).observe(strip);
  update();
  prev.parentElement!.hidden = false;
}
