// Writes src/data/map.json, the dotted map behind the hero. Run with `npm run map`.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { geoMercator, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';

// Confirmed by the owner.
// Country code -> ISO 3166-1 numeric id used by world-atlas.
export const SERVED_COUNTRIES = {
  LT: '440',
  PL: '616',
  DE: '276',
  CZ: '203',
  SK: '703',
  AT: '040',
  HU: '348',
  SI: '705',
  FR: '250',
  LV: '428',
};

/** Alytus, [longitude, latitude]. */
export const ORIGIN = [24.05, 54.4];

const CITIES = {
  Warsaw: [21.01, 52.23],
  Poznań: [16.93, 52.41],
  Berlin: [13.4, 52.52],
  Prague: [14.42, 50.09],
  Vienna: [16.37, 48.21],
  Bratislava: [17.11, 48.15],
  Budapest: [19.04, 47.5],
  Ljubljana: [14.51, 46.05],
  Paris: [2.35, 48.86],
  Riga: [24.11, 56.95],
};

const WIDTH = 1200;
const HEIGHT = 900;
const GROUPS = 4;

// Whole numbers close to a true hexagonal grid (12 x 10.4) keep the file small and rows even.
const COLUMN = 12;
const ROW = 10;
const BOW = 0.2;

// The view, from Brittany to Belarus. Riga is near the top, Ljubljana leaves room below.
const WEST = -6.55;
const EAST = 29.45;
const NORTH = 58.7;

const projection = geoMercator()
  .scale(WIDTH / ((EAST - WEST) * (Math.PI / 180)))
  .translate([0, 0]);
const [left, top] = projection([WEST, NORTH]);
projection.translate([-left, -top]);

/**
 * @param {number[]} lonLat
 * @returns {[number, number]}
 */
export const project = (lonLat) => projection(lonLat);

const point = (lonLat) => {
  const [x, y] = project(lonLat);
  return { x: Math.round(x), y: Math.round(y) };
};

/** Outlines, in map units and cut to the view, of the countries that touch it. */
function loadCountries() {
  const atlas = JSON.parse(
    readFileSync(new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url), 'utf8'),
  );
  const servedIds = new Set(Object.values(SERVED_COUNTRIES));
  const outline = geoPath(geoMercator()
    .scale(projection.scale())
    .translate(projection.translate())
    .clipExtent([[0, 0], [WIDTH, HEIGHT]]));
  return feature(atlas, atlas.objects.countries).features.flatMap((shape) => {
    const path = outline(shape);
    if (!path) return [];
    const rings = path
      .split('M')
      .slice(1)
      .map((ring) => ring.replace('Z', '').split('L').map((pair) => pair.split(',').map(Number)));
    return [{ rings, served: servedIds.has(shape.id) }];
  });
}

/** Even-odd rule, so holes and islands work. */
function contains(rings, x, y) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[j];
      if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
    }
  }
  return inside;
}

function buildDots() {
  const countries = loadCountries();
  const served = Array(GROUPS).fill('');
  let other = '';
  let count = 0;
  for (let row = 0, y = ROW / 2; y < HEIGHT; row++, y += ROW) {
    for (let x = row % 2 ? COLUMN : COLUMN / 2; x < WIDTH; x += COLUMN) {
      const country = countries.find(({ rings }) => contains(rings, x, y));
      if (!country) continue;
      const dot = `M${x} ${y}h0`;
      if (country.served) served[count++ % GROUPS] += dot;
      else other += dot;
    }
  }
  return { served, other };
}

/**
 * A quadratic curve that bows to the right of the direction of travel:
 * upwards on the way west and south, slightly east on the way north to Riga.
 */
function buildRoute(origin, city, lonLat) {
  const { x, y } = point(lonLat);
  const cx = Math.round((origin.x + x) / 2 - (y - origin.y) * BOW);
  const cy = Math.round((origin.y + y) / 2 + (x - origin.x) * BOW);
  return { city, x, y, d: `M${origin.x} ${origin.y}Q${cx} ${cy} ${x} ${y}` };
}

export function buildMap() {
  const origin = point(ORIGIN);
  return {
    width: WIDTH,
    height: HEIGHT,
    dots: buildDots(),
    origin,
    routes: Object.entries(CITIES).map(([city, lonLat]) => buildRoute(origin, city, lonLat)),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL('../src/data/map.json', import.meta.url);
  const json = JSON.stringify(buildMap()) + '\n';
  writeFileSync(file, json);
  console.log(`map.json: ${(Buffer.byteLength(json) / 1024).toFixed(1)} KB`);
}
