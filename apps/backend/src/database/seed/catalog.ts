/**
 * Sample catalog for local development and tests.
 *
 * Every author and title here is fictional and written for this project
 * (the first three come from the BookVerse concept). Do not replace them
 * with real people or copyrighted works.
 */
export interface SeedAuthor {
  firstName: string;
  lastName: string;
}

export interface SeedBook {
  title: string;
  author: SeedAuthor;
  pageCount: number;
  /** YYYY-MM-DD */
  releaseDate: string;
  /** Rights allow readers to download it (see Book.offlineAllowed). */
  offlineAllowed?: boolean;
}

const elise = { firstName: 'Elise', lastName: 'Rowan' };
const marin = { firstName: 'Marin', lastName: 'Ellery' };
const lena = { firstName: 'Lena', lastName: 'Voss' };
const tomas = { firstName: 'Tomas', lastName: 'Aldren' };
const ines = { firstName: 'Ines', lastName: 'Calloway' };
const odile = { firstName: 'Odile', lastName: 'Marsh' };

export const seedAuthors: SeedAuthor[] = [
  elise,
  marin,
  lena,
  tomas,
  ines,
  odile,
];

export const seedBooks: SeedBook[] = [
  {
    title: 'The Quiet Grove',
    author: elise,
    pageCount: 312,
    releaseDate: '2023-04-18',
    offlineAllowed: true,
  },
  {
    title: 'The Cedar Letters',
    author: marin,
    pageCount: 248,
    releaseDate: '2022-09-06',
    offlineAllowed: true,
  },
  {
    title: 'A Map of Small Kindnesses',
    author: lena,
    pageCount: 204,
    releaseDate: '2021-03-02',
    offlineAllowed: true,
  },
  {
    title: "The Lantern Keeper's Almanac",
    author: elise,
    pageCount: 276,
    releaseDate: '2019-10-15',
  },
  {
    title: 'An Inventory of Rain',
    author: tomas,
    pageCount: 188,
    releaseDate: '2020-05-12',
  },
  {
    title: 'The Last Ferry to Ostry',
    author: ines,
    pageCount: 342,
    releaseDate: '2024-02-20',
  },
  {
    title: 'Notes from the Lower Field',
    author: odile,
    pageCount: 156,
    releaseDate: '2018-07-03',
  },
  {
    title: 'The Glass Cartographer',
    author: marin,
    pageCount: 398,
    releaseDate: '2024-08-27',
  },
  {
    title: 'Winter Hours at Hallow Pier',
    author: lena,
    pageCount: 264,
    releaseDate: '2023-11-07',
  },
  {
    title: 'The Orchard Ledger',
    author: tomas,
    pageCount: 230,
    releaseDate: '2022-03-29',
  },
  {
    title: 'Salt and Lantern Light',
    author: ines,
    pageCount: 214,
    releaseDate: '2021-09-14',
  },
  {
    title: 'Letters to the Tidewater',
    author: odile,
    pageCount: 290,
    releaseDate: '2020-12-01',
  },
];
