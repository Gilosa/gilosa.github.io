import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ORIGIN, SERVED_COUNTRIES, buildMap, project } from '../../scripts/build-map.mjs';

const file = new URL('../../src/data/map.json', import.meta.url);
const map = JSON.parse(readFileSync(file, 'utf8'));

const parse = (d: string) =>
  [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+)h0/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
const served = map.dots.served.flatMap(parse);
const other = parse(map.dots.other);

const inside = ({ x, y }: { x: number; y: number }) =>
  x >= 0 && x <= map.width && y >= 0 && y <= map.height;

/** Distance in map units from a place to the closest dot. */
const nearest = (dots: { x: number; y: number }[], lon: number, lat: number) => {
  const [x, y] = project([lon, lat]);
  return Math.min(...dots.map((dot) => Math.hypot(dot.x - x, dot.y - y)));
};

describe('map data', () => {
  it('serves exactly the ten countries', () => {
    expect(Object.keys(SERVED_COUNTRIES).sort()).toEqual([
      'AT', 'CZ', 'DE', 'FR', 'HU', 'LT', 'LV', 'PL', 'SI', 'SK',
    ]);
  });

  it('is 1200 by 900 and under 80 KB', () => {
    expect([map.width, map.height]).toEqual([1200, 900]);
    expect(statSync(file).size).toBeLessThan(80 * 1024);
  });

  it('starts in Alytus, inside the view', () => {
    expect(ORIGIN).toEqual([24.05, 54.4]);
    const [x, y] = project([24.05, 54.4]);
    expect(Math.abs(map.origin.x - x)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(map.origin.y - y)).toBeLessThanOrEqual(0.5);
    expect(inside(map.origin)).toBe(true);
  });

  it('ends each route at the real position of its city', () => {
    // Written out here on purpose, not imported, so a wrong place in the script is caught.
    const cities: Record<string, [number, number]> = {
      Warsaw: [21.01, 52.23], Poznań: [16.93, 52.41], Berlin: [13.4, 52.52], Prague: [14.42, 50.09],
      Vienna: [16.37, 48.21], Bratislava: [17.11, 48.15], Budapest: [19.04, 47.5],
      Ljubljana: [14.51, 46.05], Paris: [2.35, 48.86], Riga: [24.11, 56.95],
    };
    expect(map.routes).toHaveLength(10);
    for (const route of map.routes) {
      const [x, y] = project(cities[route.city]);
      expect(Math.abs(route.x - x), route.city).toBeLessThanOrEqual(0.5);
      expect(Math.abs(route.y - y), route.city).toBeLessThanOrEqual(0.5);
    }
  });

  it('has ten gently bowed routes from the origin to the cities', () => {
    expect(map.routes.map((r: { city: string }) => r.city)).toEqual([
      'Warsaw', 'Poznań', 'Berlin', 'Prague', 'Vienna', 'Bratislava', 'Budapest', 'Ljubljana', 'Paris', 'Riga',
    ]);
    for (const route of map.routes) {
      const [x0, y0, cx, cy, x, y] = route.d
        .match(/^M(\S+) (\S+)Q(\S+) (\S+) (\S+) (\S+)$/)
        .slice(1)
        .map(Number);
      expect({ x: x0, y: y0 }).toEqual(map.origin);
      expect({ x, y }).toEqual({ x: route.x, y: route.y });
      // Markers and their rings stay clear of the edges.
      expect(Math.min(x, map.width - x, y, map.height - y), route.city).toBeGreaterThan(60);
      expect(inside({ x: cx, y: cy })).toBe(true);
      // Upwards on the way west, eastwards on the way north to Riga.
      if (route.city === 'Riga') {
        expect(cx).toBeGreaterThan(Math.max(x0, x));
        expect(cy).toBeLessThan(y0);
        expect(cy).toBeGreaterThan(y);
      } else expect(cy).toBeLessThan((y0 + y) / 2);
    }
  });

  it('keeps every dot inside the view, in four even served groups', () => {
    expect(map.dots.served).toHaveLength(4);
    for (const d of [...map.dots.served, map.dots.other]) {
      expect(d).toMatch(/^(M\d+(\.\d+)? \d+(\.\d+)?h0)+$/);
      expect(parse(d).every(inside)).toBe(true);
    }
    const sizes = map.dots.served.map((d: string) => parse(d).length);
    expect(Math.min(...sizes)).toBeGreaterThan(100);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });

  it('puts dots in the right group and none at sea', () => {
    const places: Record<string, [number, number]> = {
      LT: [23.9, 55.3], PL: [19.4, 52], DE: [10, 51], CZ: [15.5, 49.7],
      SK: [19.5, 48.7], AT: [14.5, 47.5], HU: [19.5, 47],
      SI: [14.8, 46.1], FR: [2.5, 47], LV: [25, 56.8],
    };
    for (const [lon, lat] of Object.values(places)) {
      expect(nearest(served, lon, lat)).toBeLessThan(9);
      expect(nearest(other, lon, lat)).toBeGreaterThan(12);
    }
    // Kaliningrad region, Belarus, Estonia
    for (const [lon, lat] of [[21.3, 54.7], [27.5, 53.5], [25.8, 58.7]]) {
      expect(nearest(other, lon, lat)).toBeLessThan(9);
      expect(nearest(served, lon, lat)).toBeGreaterThan(12);
    }
    // Baltic Sea
    expect(nearest([...served, ...other], 18.8, 55.8)).toBeGreaterThan(20);
  });

  it('is what the build script writes today', () => {
    expect(buildMap()).toEqual(map);
  });
});
