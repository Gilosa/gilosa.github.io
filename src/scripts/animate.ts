import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
// A refresh stops a smooth scroll on its way to an anchor. Late images do not call for one: they have fixed sizes.
ScrollTrigger.config({ autoRefreshEvents: 'visibilitychange,resize' });

const LEAST = 3; // lights in a round, also where the text leaves little room
const SVG = 'http://www.w3.org/2000/svg';

interface Trip {
  index: number;
  route: SVGPathElement;
  /** The part of the route that the light travels, 0 to 1. */
  end: number;
  /** How bright it is at each step on the way. */
  opacity: number[];
  /** How many pixels of the way it can be seen. */
  clear: number;
  arrives: boolean;
}

/** The lines of text and the buttons of the hero, in window pixels. */
function textBoxes(section: HTMLElement): DOMRect[] {
  return [...section.querySelectorAll('.line, .lead, .actions > *')].flatMap((node) => {
    if (node.matches('.actions > *')) return [node.getBoundingClientRect()];
    const range = document.createRange();
    range.selectNodeContents(node);
    // The headline may still be rising: what counts is where it comes to rest.
    const { m42: below } = new DOMMatrixReadOnly(getComputedStyle(node).transform);
    // The box of a line is taller than its letters.
    return [...range.getClientRects()].map(
      ({ x, y, width, height }) => new DOMRect(x, y - below + height * 0.12, width, height * 0.76),
    );
  });
}

/** Where a light can be seen on a route: it goes out before it reaches the text or the edge of the panel. */
function plan(route: SVGPathElement, index: number, texts: DOMRect[], panel: DOMRect): Trip {
  const toWindow = route.getScreenCTM()!;
  const length = route.getTotalLength() * toWindow.a;
  const margin = Math.max(9, 7.5 * toWindow.a + 3); // the glow of a light is 7.5 wide on each side
  const free = Array.from({ length: Math.ceil(length) + 1 }, (_, pixel) => {
    const { x, y } = route.getPointAtLength(pixel / toWindow.a).matrixTransform(toWindow);
    return (
      x > panel.left + margin &&
      texts.every(
        ({ left, right, top, bottom }) => Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom)) > margin,
      )
    );
  });

  // The light ends where it first goes out, unless it soon comes back for a good stretch and is seen to arrive.
  // It must not blink between two lines of text.
  const covered = free.includes(false);
  const out = covered ? free.indexOf(false) : length;
  const back = covered ? free.lastIndexOf(false) : 0;
  const arrives = !covered || (out > 100 && length - back > 60 && back - out < length * 0.45);
  const end = arrives ? 1 : out / length;

  // Short stretches get short fades, so that they still show a light setting off and not a flicker.
  const fade = gsap.utils.clamp(12, 40, out * 0.3);
  const steps = Math.max(24, Math.ceil((end * length) / 5));
  const opacity = Array.from({ length: steps + 1 }, (_, step) => {
    const pixel = (step / steps) * end * length;
    const inside = pixel < out ? Math.min(pixel, out - pixel) : Math.min(pixel - back, length - pixel);
    return gsap.utils.clamp(0, 1, inside / fade);
  });
  const clear = (opacity.filter((value) => value > 0.5).length / steps) * end * length;
  return { index, route, end, opacity, clear, arrives };
}

/** The routes that get a light: all with a good stretch in sight, or else the clearest few. */
function trips(section: HTMLElement, svg: SVGSVGElement): Trip[] {
  const routes = [...svg.querySelectorAll<SVGPathElement>('[data-map-route]')];
  const texts = textBoxes(section);
  const panel = section.getBoundingClientRect();
  const clearest = routes.map((route, i) => plan(route, i, texts, panel)).sort((a, b) => b.clear - a.clear);
  const chosen = clearest.filter(({ clear, arrives }, i) => clear > (arrives ? 40 : 70) || (i < LEAST && clear > 20));
  // Every third route, so that neighbours do not follow each other. Those that reach their city go first: the
  // pulse of the last one would hold up the next round.
  const turn = ({ index, arrives }: Trip) => ((index * 7) % routes.length) + (arrives ? 0 : routes.length);
  return chosen.sort((a, b) => turn(a) - turn(b));
}

/** Small yellow lights that leave Alytus one after another. Paused; play it once the routes are drawn. */
function lights(section: HTMLElement, svg: SVGSVGElement, layer: SVGSVGElement): gsap.core.Timeline {
  const cities = [...svg.querySelectorAll<SVGGElement>('[data-map-city]')];
  const timeline = gsap.timeline({ paused: true, repeat: -1 });

  // The layer lies over the shade behind the text, which would dull the lights. It follows the map from here.
  const { a: scale, e, f } = svg.getScreenCTM()!;
  const corner = layer.getBoundingClientRect();
  const map = document.createElementNS(SVG, 'g');
  map.setAttribute('transform', `translate(${e - corner.x} ${f - corner.y}) scale(${scale})`);
  layer.replaceChildren(map);

  trips(section, svg).forEach(({ index, route, end, opacity, arrives }, i) => {
    const light = document.createElementNS(SVG, 'g');
    light.setAttribute('class', 'light');
    light.dataset.mapLight = '';
    for (let copy = 0; copy < 2; copy++) {
      const path = document.createElementNS(SVG, 'path');
      path.setAttribute('d', route.getAttribute('d')!);
      path.setAttribute('pathLength', '100');
      light.append(path);
    }
    map.append(light);

    // About the same speed on every route.
    const duration = 2 + (route.getTotalLength() * end) / 110;
    const at = i * 1.7;
    gsap.set(light, { strokeDashoffset: 0, opacity: 0 });
    timeline.to(
      light,
      {
        keyframes: {
          strokeDashoffset: opacity.map((_, step) => (-100 * end * step) / (opacity.length - 1)),
          opacity,
          easeEach: 'none',
        },
        ease: 'sine.inOut',
        duration,
      },
      at,
    );

    // The city answers only if the light is seen to arrive. Only the ring: CSS moves the group around it.
    if (!arrives) return;
    const ring = cities[index]!.querySelector('.ring');
    timeline
      .to(ring, { scale: 1.5, transformOrigin: '50% 50%', duration: 0.5, ease: 'sine.out' }, at + duration * 0.93)
      .to(ring, { scale: 1, duration: 1.1, ease: 'sine.inOut' }, '>');
  });
  return timeline;
}

function hero(): (() => void) | undefined {
  const section = document.querySelector<HTMLElement>('[data-hero]');
  const svg = section?.querySelector<SVGSVGElement>('[data-map-routes]');
  const layer = section?.querySelector<SVGSVGElement>('[data-map-lights]');
  if (!section || !svg || !layer) return;

  const size = () => `${section.offsetWidth} ${section.offsetHeight}`;
  let measured = size();
  let travel = lights(section, svg, layer);
  const shimmer = gsap.to('[data-map-dots]', {
    opacity: 0.62,
    duration: 2.6,
    ease: 'sine.inOut',
    stagger: { each: 1.3, repeat: -1, yoyo: true },
    paused: true,
  });

  let drawn = false;
  let stopped = false;
  const update = () => {
    const rest = !drawn || document.hidden || !view.isActive;
    travel.paused(rest);
    shimmer.paused(rest);
  };
  const view = ScrollTrigger.create({ trigger: section, start: 'top bottom', end: 'bottom top', onToggle: update });

  const clear = () => {
    travel.revert();
    layer.replaceChildren();
  };
  // In a window of another size the text covers other parts of the routes.
  const measure = () => {
    if (size() === measured) return;
    measured = size();
    clear();
    travel = lights(section, svg, layer);
    update();
  };
  ScrollTrigger.addEventListener('refresh', measure);

  const drawing = [...svg.querySelectorAll('[data-map-route], [data-map-city]')].flatMap((node) => node.getAnimations());
  Promise.allSettled(drawing.map(({ finished }) => finished)).then(() => {
    if (stopped) return;
    drawn = true;
    update();
  });
  document.addEventListener('visibilitychange', update);

  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', update);
    ScrollTrigger.removeEventListener('refresh', measure);
    clear();
  };
}

/** Headings and cards below the fold rise as they come into view. */
function reveals(): () => void {
  const below = (node: Element) => node.getBoundingClientRect().top > innerHeight;
  const place = () => document.getElementById(decodeURIComponent(location.hash.slice(1)));
  // Up to the end of the section that a link leads to, everything is simply there.
  const skipped = (node: Element) => {
    const target = place();
    return !!target && (target.contains(node) || !!(node.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING));
  };

  let waiting = [...document.querySelectorAll<HTMLElement>('[data-reveal]')].filter((node) => below(node) && !skipped(node));
  gsap.set(waiting, { opacity: 0, y: 32 });

  const take = (nodes: HTMLElement[]) => {
    const taken = nodes.filter((node) => waiting.includes(node));
    waiting = waiting.filter((node) => !taken.includes(node));
    return taken;
  };
  const show = (nodes: HTMLElement[]) => gsap.set(take(nodes), { clearProps: 'opacity,transform' });
  const rising = new Set<gsap.core.Tween>();

  const rise = (nodes: HTMLElement[]) => {
    const tween: gsap.core.Tween = gsap.to(nodes, {
      opacity: 1,
      y: 0,
      duration: 0.7,
      ease: 'power3.out',
      stagger: { amount: Math.min(0.25, (nodes.length - 1) * 0.08) },
      clearProps: 'opacity,transform',
      onComplete: () => rising.delete(tween),
    });
    rising.add(tween);
  };

  ScrollTrigger.batch([...waiting], {
    start: 'clamp(top 94%)',
    once: true,
    onEnter: (batch) => {
      // After a jump the batch holds every block that was passed. Only those in the window rise.
      const [inView, passed] = [[], []] as HTMLElement[][];
      for (const node of take(batch as HTMLElement[])) {
        const { top, bottom } = node.getBoundingClientRect();
        (bottom > 0 && top < innerHeight ? inView : passed)!.push(node);
      }
      if (passed!.length) gsap.set(passed!, { clearProps: 'opacity,transform' });
      if (inView!.length) rise(inView!);
    },
  });

  const finish = () => rising.forEach((tween) => tween.progress(1));
  const jump = () => {
    finish();
    show(waiting.filter(skipped));
  };
  const all = () => {
    finish();
    show(waiting);
  };
  addEventListener('hashchange', jump);
  addEventListener('beforeprint', all);
  return () => {
    removeEventListener('hashchange', jump);
    removeEventListener('beforeprint', all);
  };
}

export function start(): void {
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    const cleanUp = [hero(), reveals()];
    return () => cleanUp.forEach((undo) => undo?.());
  });
}
