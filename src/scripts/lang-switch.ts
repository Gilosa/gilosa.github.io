/** Keeps the visitor's place: adds the section in view to the language link just before it is used. */
const link = document.querySelector<HTMLAnchorElement>('[data-lang-switch]');
const sections = [...document.querySelectorAll<HTMLElement>('main section[id]')];

function keepPlace(): void {
  if (!link) return;
  const line = innerHeight * 0.4;
  const current = sections.findLast((section) => section.getBoundingClientRect().top <= line);
  link.hash = current?.id ?? '';
}

// Hovering and focusing also count, for "open in new tab" and copying the address.
for (const event of ['pointerover', 'focus', 'click']) link?.addEventListener(event, keepPlace);
