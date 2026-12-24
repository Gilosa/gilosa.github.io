import { describe, expect, it } from 'vitest';
import { company, initials, people, tel } from '../../src/data/site';
import en from '../../src/i18n/en';
import lt from '../../src/i18n/lt';

/** Every leaf as [path, value]; array indexes are part of the path, so lengths are compared too. */
function leaves(value: unknown, path = ''): [string, unknown][] {
  if (typeof value !== 'object' || value === null) return [[path, value]];
  return Object.entries(value).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
}

describe('dictionaries', () => {
  it('have identical key paths and array lengths', () => {
    const paths = (dict: unknown) => leaves(dict).map(([path]) => path).sort();
    expect(paths(en)).toEqual(paths(lt));
  });

  it.each([
    ['lt', lt],
    ['en', en],
  ])('%s has no empty strings', (_lang, dict) => {
    const empty = leaves(dict).filter(([, value]) => typeof value !== 'string' || value.trim() === '');
    expect(empty).toEqual([]);
  });

  it.each([
    ['lt', lt],
    ['en', en],
  ])('%s has a role for every person', (_lang, dict) => {
    const roles: Record<string, string> = dict.team.roles;
    expect(people.filter(({ id }) => !roles[id])).toEqual([]);
  });
});

describe('site facts', () => {
  it('lists ten people with distinct emails', () => {
    expect(people).toHaveLength(10);
    expect(new Set(people.map(({ email }) => email)).size).toBe(10);
  });

  it('builds telephone links', () => {
    expect(tel('+370 611 49313')).toBe('tel:+37061149313');
  });

  it('builds initials', () => {
    expect(initials('Jurgita Bernatavičienė')).toBe('JB');
  });

  it('has the company details', () => {
    expect(company).toMatchObject({
      code: '150114356',
      vat: 'LT501143515',
      iban: 'LT514010040900475684',
      swift: 'AGBLLT2X',
    });
  });
});
