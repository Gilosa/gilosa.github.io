import { readFileSync } from 'node:fs';
import { parse, type HTMLElement } from 'node-html-parser';
import { describe, expect, it } from 'vitest';
import {
  BOOKING_URL,
  company,
  FREIGHT_EMAIL,
  FREIGHT_PHONE,
  initials,
  MAPS_URL,
  PAYMENT_EMAIL,
  people,
  SMALL_VEHICLES_PHONE,
  tel,
  TYRE_SHOPS,
} from '../../src/data/site';
import { getDict, PATHS } from '../../src/i18n';

const text = (node: HTMLElement | null | undefined) => (node?.text ?? '').replace(/\s+/g, ' ').trim();
const plain = (copy: string) => copy.replace(/\s+/g, ' '); // no-break spaces too, as text() does
const hrefs = (node: HTMLElement) => node.querySelectorAll('a').map((link) => link.getAttribute('href'));

describe.each(['lt', 'en'] as const)('%s sections', (lang) => {
  const dict = getDict(lang);
  const page = parse(readFileSync(new URL(`../../dist${PATHS.home[lang]}index.html`, import.meta.url), 'utf8'));

  const freightLink = `mailto:jurgita@vilktukas.lt?subject=${encodeURIComponent(dict.transport.subject)}`;

  function section(selector: string): HTMLElement {
    const found = page.querySelectorAll(selector);
    expect(found, selector).toHaveLength(1);
    return found[0]!;
  }

  it('shows four services in order, each with its own action', () => {
    const services = section('section#paslaugos');
    expect(text(services.querySelector('h2'))).toBe(dict.services.title);
    const cards = services.querySelectorAll('[data-service]');
    const links = [BOOKING_URL, 'tel:+37061149313', 'tel:+37069829888', 'tel:+37068530510'];
    expect(cards).toHaveLength(4);
    cards.forEach((card, i) => {
      const item = dict.services.items[i]!;
      expect(text(card.querySelector('h3'))).toBe(item.title);
      expect(text(card)).toContain(item.text);
      expect(hrefs(card)).toEqual([links[i]]);
      expect(text(card.querySelector('a'))).toContain(item.action);
      expect(card.querySelector('img')?.getAttribute('loading')).toBe('lazy');
      expect(card.querySelector('img')?.getAttribute('srcset')).toBeTruthy();
    });
    expect(text(cards[0]!.querySelector('a'))).toContain(dict.bookingNote);
    expect(text(cards[1])).toContain('+370 611 49313');
    expect(text(cards[2])).toContain('+370 698 29888');
    expect(text(cards[3])).toContain('+370 685 30510');
  });

  it('explains tyre fitting in four ordered steps', () => {
    const fitting = section('section#padangos');
    expect(text(fitting.querySelector('h2'))).toBe(dict.fitting.title);
    expect(text(fitting)).toContain(dict.fitting.lead);
    const steps = fitting.querySelectorAll('[data-strip] ol > li');
    expect(steps).toHaveLength(4);
    steps.forEach((step, i) => {
      expect(text(step.querySelector('h3'))).toBe(dict.fitting.steps[i]!.title);
      // Links are cut out of the sentence, so this also proves that no word or space got lost.
      expect(text(step.querySelector('p'))).toBe(dict.fitting.steps[i]!.text);
    });
    expect(hrefs(steps[0]!)).toEqual([TYRE_SHOPS.melga, TYRE_SHOPS.ic24]);
    expect(dict.fitting.steps[2]!.text).toContain(PAYMENT_EMAIL);
    expect(hrefs(steps[2]!)).toEqual(['mailto:marius@vilktukas.lt']);
  });

  it('labels the hours as booking times and ends with the booking button', () => {
    const fitting = section('section#padangos');
    const hours = fitting.querySelector('[data-hours]');
    expect(text(hours?.querySelector('h3'))).toBe(lang === 'lt' ? 'Rezervacijos laikai' : 'Booking times');
    expect(text(hours)).toContain('08:00–17:00');
    expect(text(hours)).toContain(dict.fitting.peak.replace(/\s+/g, ' '));
    expect(hrefs(fitting).at(-1)).toBe(BOOKING_URL);
    expect(text(fitting)).toContain(dict.bookingNote);
  });

  it('leads with transport: three equal points, an email and a call', () => {
    const transport = section('section#transportas');
    expect(text(transport.querySelector('h2'))).toBe(dict.transport.title);
    expect(text(transport)).toContain(dict.transport.text);
    const points = transport.querySelectorAll('ul > li');
    expect(points.map((point) => text(point.querySelector('h3')))).toEqual(dict.transport.points.map((p) => p.title));
    expect(points.map((point) => text(point.querySelector('p')))).toEqual(dict.transport.points.map((p) => plain(p.text)));
    expect(hrefs(transport)).toEqual([freightLink, 'tel:+37068676273', 'tel:+37061818011']);
    expect(text(transport)).toContain(`${dict.transport.call} ${FREIGHT_PHONE}`);
    expect(text(transport)).toContain(`${dict.transport.small} ${SMALL_VEHICLES_PHONE}`);
    expect(page.querySelectorAll('[data-count]')).toHaveLength(0);
  });

  it('puts the sections in order', () => {
    const order = page.querySelectorAll('main > section').map((node) => node.getAttribute('id'));
    expect(order.filter(Boolean)).toEqual(['transportas', 'paslaugos', 'padangos', 'kontaktai']);
    expect(page.querySelectorAll('main > section').at(-1)?.hasAttribute('data-closing')).toBe(true);
  });

  it('lists ten people, transport first', () => {
    const team = section('section#kontaktai');
    expect(text(team.querySelector('h2'))).toBe(dict.team.title);
    expect(team.querySelectorAll('h3').map(text)).toEqual([
      dict.team.groups.transport,
      dict.team.groups.service,
      dict.team.groups.admin,
    ]);
    const cards = team.querySelectorAll('[data-person]');
    expect(cards).toHaveLength(10);
    expect(team.querySelectorAll('img')).toHaveLength(0);
    cards.forEach((card, i) => {
      const person = people[i]!;
      expect(text(card.querySelector('h4'))).toBe(person.name);
      expect(text(card)).toContain(initials(person.name));
      expect(text(card)).toContain(dict.team.roles[person.id as keyof typeof dict.team.roles]);
      expect(text(card)).toContain(person.phone);
      expect(text(card)).toContain(person.email);
      expect(hrefs(card)).toEqual([tel(person.phone), `mailto:${person.email}`]);
    });
  });

  it('closes with the freight email, a call, the address and the map link', () => {
    const closing = section('section[data-closing]');
    expect(text(closing.querySelector('h2'))).toBe(dict.closing.title);
    expect(hrefs(closing)).toEqual([freightLink, 'tel:+37068676273', freightLink, MAPS_URL]);
    // Email buttons do nothing on a computer without a mail program, so the address can be read and copied.
    expect(closing.querySelectorAll('a').map(text)).toContain(FREIGHT_EMAIL);
    for (const words of [
      dict.closing.text,
      dict.transport.ask,
      `${dict.transport.call} ${FREIGHT_PHONE}`,
      company.address,
      dict.closing.maps,
    ]) {
      expect(text(closing)).toContain(words);
    }
  });

  it('uses the yellow button for the freight email and the tyre booking only', () => {
    const yellow = ['#transportas', '#paslaugos', '#padangos', '#kontaktai', '[data-closing]'].map((id) =>
      section(`section${id}`).querySelectorAll('.btn-accent').map((link) => link.getAttribute('href')),
    );
    expect(yellow).toEqual([[freightLink], [], [BOOKING_URL], [], [freightLink]]);
  });

  it('marks headings and cards for the entrance animation', () => {
    for (const id of ['paslaugos', 'padangos', 'transportas', 'kontaktai']) {
      expect(section(`section#${id}`).querySelectorAll('[data-reveal]').length, id).toBeGreaterThan(0);
    }
  });
});

it('leaves no Lithuanian on the English page', () => {
  const page = parse(readFileSync(new URL('../../dist/en/index.html', import.meta.url), 'utf8'));
  const body = page.querySelector('body')!;
  body.querySelectorAll('[lang="lt"], script, style').forEach((node) => node.remove());
  const attributes = body
    .querySelectorAll('[alt], [aria-label], [title]')
    .flatMap((node) => ['alt', 'aria-label', 'title'].map((name) => node.getAttribute(name) ?? ''));
  const names = [...people.map((person) => person.name), company.address, 'Butrimiškių Ranča'];
  const words = names.reduce((rest, name) => rest.replaceAll(name, ''), [text(body), ...attributes].join('\n'));
  expect(words.match(/.{0,30}[ąčęėįšųūž].{0,30}/gi) ?? []).toEqual([]);
});
