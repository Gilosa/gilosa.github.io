// Fetches the animations after the first paint, and only for visitors who have not asked for less motion.
// The page is complete without them.
const allowed = matchMedia('(prefers-reduced-motion: no-preference)');
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** ScrollTrigger measures the page when it starts, which would stop a scroll on its way to an anchor. */
async function atRest(): Promise<void> {
  let last = NaN;
  while (scrollY !== last) {
    last = scrollY;
    await pause(100);
  }
}

async function load(): Promise<void> {
  if (!allowed.matches) return;
  allowed.removeEventListener('change', load);
  await document.fonts.ready; // the text has its final height
  const animations = await import('./animate').catch(() => undefined); // offline or blocked: everything is already visible
  await atRest();
  animations?.start();
}

allowed.addEventListener('change', load);
// The second frame starts once the first has been painted.
requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(load)));
