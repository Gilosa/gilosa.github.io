export const BOOKING_URL: string = 'https://vilktukas.lt/padangu-montavimo-rezervacija/';

export const FREIGHT_PHONE = '+370 686 76273';
export const WORKSHOP_PHONE = '+370 611 49313';
export const MAIN_PHONE = '+370 698 29888';
export const RELOADING_PHONE = '+370 685 30510';
export const SMALL_VEHICLES_PHONE = '+370 618 18011';

export const FREIGHT_EMAIL = 'jurgita@vilktukas.lt';
export const PAYMENT_EMAIL = 'marius@vilktukas.lt';

export const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=Pramon%C4%97s+g.+16D%2C+Alytus';
export const RANCH_URL = 'http://butrimiskiuranca.lt/';
export const TYRE_SHOPS = {
  melga: 'https://melga.lt/3-padangos',
  ic24: 'https://ic24.lt/dalys/padangos-5010105',
};

/** Section ids, the same in both languages so the language link can keep your place. */
export const SECTION_IDS = {
  transport: 'transportas',
  services: 'paslaugos',
  tyres: 'padangos',
  contacts: 'kontaktai',
} as const;

export type Group = 'transport' | 'service' | 'admin';

interface Person {
  id: string;
  name: string;
  group: Group;
  phone: string;
  email: string;
}

function person(id: string, name: string, group: Group, phone: string): Person {
  return { id, name, group, phone, email: `${id}@vilktukas.lt` };
}

export const people: Person[] = [
  person('jurgita', 'Jurgita Bernatavičienė', 'transport', FREIGHT_PHONE),
  person('ovidija', 'Ovidija Stanevičienė', 'transport', '+370 628 58422'),
  person('tomas', 'Tomas Jasionis', 'transport', RELOADING_PHONE),
  person('mariukas', 'Marius Zubrickas', 'transport', '+370 682 42905'),
  person('neringa', 'Neringa Baliukonienė', 'transport', '+370 686 22123'),
  person('marius', 'Marius Janulis', 'service', WORKSHOP_PHONE),
  person('karolina', 'Karolina Skliutaitė', 'service', '+370 699 38300'),
  person('rimas', 'Rimantas Raščius', 'admin', MAIN_PHONE),
  person('raimondas', 'Raimondas Bernatavičius', 'admin', SMALL_VEHICLES_PHONE),
  person('laima', 'Laimutė Petraškienė', 'admin', '+370 616 23341'),
];

export const company = {
  name: 'UAB Vilktukas',
  code: '150114356',
  vat: 'LT501143515',
  address: 'Pramonės g. 16D, LT-62175 Alytus',
  bank: 'Luminor Bank AB Lietuvos skyrius',
  bankCode: '40100',
  iban: 'LT514010040900475684',
  swift: 'AGBLLT2X',
};

export function tel(phone: string): string {
  return `tel:${phone.replace(/\s/g, '')}`;
}

/** Email link for freight enquiries; pass `transport.subject` from the dictionary. */
export function freightHref(subject: string): string {
  return `mailto:${FREIGHT_EMAIL}?subject=${encodeURIComponent(subject)}`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => word.charAt(0))
    .join('');
}
