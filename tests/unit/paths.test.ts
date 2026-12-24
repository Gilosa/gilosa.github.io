import { describe, expect, it } from 'vitest';
import { otherLang, PATHS } from '../../src/i18n';

describe('paths', () => {
  it('maps each page in both languages', () => {
    expect(PATHS).toEqual({
      home: { lt: '/', en: '/en/' },
      privacy: { lt: '/privatumas/', en: '/en/privacy/' },
    });
  });

  it('switches language', () => {
    expect(otherLang('lt')).toBe('en');
    expect(otherLang('en')).toBe('lt');
  });
});
