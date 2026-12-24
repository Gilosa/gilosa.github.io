const header = document.querySelector<HTMLElement>('[data-header]');
const menu = document.querySelector<HTMLElement>('[data-menu]');

if (header && menu) {
  // Without this script the bar stays at the top of the page, on its dark panel.
  header.classList.add('follows');
  const update = () => header.classList.toggle('floating', scrollY > 80);
  addEventListener('scroll', update, { passive: true });
  update();

  // The browser opens and closes the menu by itself, except when one of its links stays on this page.
  const close = () => menu.matches(':popover-open') && menu.hidePopover();
  menu.addEventListener('click', (event) => {
    if ((event.target as Element).closest('a')) close();
  });
  matchMedia('(min-width: 1024px)').addEventListener('change', close);
}
