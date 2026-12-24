import type { ImageMetadata } from 'astro';
import reloading from '../assets/photos/reloading.jpg';
import repair from '../assets/photos/repair.jpg';
import road from '../assets/photos/road.jpg';
import tarp from '../assets/photos/tarp.jpg';
import tyres from '../assets/photos/tyres.jpg';
import wheel from '../assets/photos/wheel.jpg';
import type { Lang } from '../i18n';

export type PhotoId = 'tyres' | 'repair' | 'tarp' | 'reloading' | 'road' | 'wheel';

interface Credit {
  author: string;
  /** The photo's own page, where the licence is stated. */
  source: string;
  licence: string;
  /** The licence's own page. */
  licenceUrl: string;
}

export interface Photo {
  src: ImageMetadata;
  alt: Record<Lang, string>;
  /** For stock photos only. The company's own photos have none, and the footer leaves them out. */
  credit?: Credit;
  /** CSS object-position, for crops much narrower or wider than the file. */
  position?: string;
}

const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
const CC_BY = 'https://creativecommons.org/licenses/by/2.0/';

/** Those with a credit are stock photos, cropped, colour-adjusted, some with brand names and plates blurred. Never present them as the company's own. */
export const photos: Record<PhotoId, Photo> = {
  tyres: {
    src: tyres,
    alt: { lt: 'Viena ant kitos sukrautos padangos', en: 'Tyres stacked on top of each other' },
    credit: {
      author: 'PheobeLongneck',
      source: 'https://commons.wikimedia.org/wiki/File:Dusty_tires_in_the_sun.jpg',
      licence: 'CC0 1.0',
      licenceUrl: CC0,
    },
  },
  repair: {
    src: repair,
    alt: {
      lt: 'Ranka laiko variklio detalę prie atidaryto variklio dangčio',
      en: 'A hand holding an engine part beside an open bonnet',
    },
    credit: {
      author: 'Shixart1985',
      source:
        'https://commons.wikimedia.org/wiki/File:Changing_a_fuel_injector_while_performing_maintenance_on_a_car_engine.jpg',
      licence: 'CC BY 2.0',
      licenceUrl: CC_BY,
    },
  },
  tarp: {
    src: tarp,
    alt: { lt: 'Mėlynas tentas ant puspriekabės šono', en: 'Blue tarpaulin along the side of a semi-trailer' },
    credit: {
      author: 'Lav Ulv',
      source:
        'https://commons.wikimedia.org/wiki/File:AZ38569_(18.02.14,_Motorvej_501,_Viby_J)DSC_1661_Balancer_(42755806471).jpg',
      licence: 'CC BY 2.0',
      licenceUrl: CC_BY,
    },
  },
  reloading: {
    src: reloading,
    alt: {
      lt: 'Krautuvas su apvyniotu padėklu prie atidaryto sunkvežimio',
      en: 'Forklift with a wrapped pallet at the open back of a truck',
    },
    credit: {
      author: 'Marc A. Hermann / MTA New York City Transit',
      source:
        'https://commons.wikimedia.org/wiki/File:MTA_Distributes_COVID-19_Supplies_to_Care_Facilities_(49910514197).jpg',
      licence: 'CC BY 2.0',
      licenceUrl: CC_BY,
    },
  },
  road: {
    src: road,
    alt: {
      lt: 'Baltas sunkvežimis su įjungtomis šviesomis kalnų kelyje prieblandoje',
      en: 'White truck with its headlights on, on a mountain road at dusk',
    },
    credit: {
      author: 'Seb Creativo',
      source: 'https://commons.wikimedia.org/wiki/File:Sky_Route_(Unsplash).jpg',
      licence: 'CC0 1.0',
      licenceUrl: CC0,
    },
    position: '28% 50%', // keeps the truck in narrow crops; the right side is calm
  },
  wheel: {
    src: wheel,
    alt: { lt: 'Juodo automobilio ratas iš arti', en: 'Close-up of a wheel on a black car' },
    credit: {
      author: 'Jiafeng Wang',
      source: 'https://commons.wikimedia.org/wiki/File:Chrome_rim_on_a_black_car_on_sunset_(Unsplash).jpg',
      licence: 'CC0 1.0',
      licenceUrl: CC0,
    },
    position: '70% 50%',
  },
};
