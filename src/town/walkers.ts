// The townsfolk who walk about with a name, drawn like the player (two heads tall, 16x16,
// four directions), each with something you can pick out from across the street: a flat
// cap and a dog, a ponytail and pink sweats, a yellow school hat, sunglasses and a camera.
// All original pixel art.

import type { Role } from './palette.ts';
import { KEY, NEIGHBOUR, type CharacterArt } from './sprites.ts';

export interface WalkerArt {
  art: CharacterArt;
  key: Record<string, Role>;
  /** The umbrella's colour when it rains. */
  brolly: Role;
}

const key = (over: Record<string, Role>): Record<string, Role> => ({ ...KEY, ...over });

// 田中さん, the neighbour: her grey bun now has a gold pin through it.
const TANAKA: CharacterArt = {
  front: ['......OOOO......', '.....OGGGGO.KO..', '....OOGggGOKO...', ...NEIGHBOUR.front.slice(3)],
  back: ['......OOOO......', '.....OGGGGO.KO..', '....OOGggGOKO...', ...NEIGHBOUR.back.slice(3)],
  side: ['......OOOO......', '.....OGGGGO.KO..', '....OOGggGOKO...', ...NEIGHBOUR.side.slice(3)],
};

// 大野さん: a flat cap, round glasses, a white moustache and a brown waistcoat.
const OONO: CharacterArt = {
  front: [
    '................',
    '.....OOOOOO.....',
    '...OOKKKKKKOO...',
    '..OKKkkKKKKKKO..',
    '.OKKKKKKKKKKKKO.',
    'OOKKKKKKKKKKKKOO',
    '.OGSSSSSSSSSSGO.',
    '.OSgggSSSSgggSO.',
    '.OSgEggggggEgSO.',
    '.OSgggSSSSgggSO.',
    '..OSWWWssWWWSO..',
    '...OOSSSSSSOO...',
    '..OVVVWWWWVVVO..',
    '.OSOVVVWWVVVOSO.',
    '..OOvVVVVVVvOO..',
    '...OFFO..OFFO...',
  ],
  back: [
    '................',
    '.....OOOOOO.....',
    '...OOKKKKKKOO...',
    '..OKKkkKKKKKKO..',
    '.OKKKKKKKKKKKKO.',
    'OOKKKKKKKKKKKKOO',
    '.OGGGGGGGGGGGGO.',
    '.OGGGGGgGGGGGGO.',
    '.OGGGGGGGGGGGGO.',
    '.OgGGGGGGGGGGgO.',
    '..OgGGGGGGGGgO..',
    '...OOSSSSSSOO...',
    '..OvVVVVVVVVvO..',
    '.OSOVVVVVVVVOSO.',
    '..OOvVVVVVVvOO..',
    '...OFFO..OFFO...',
  ],
  side: [
    '................',
    '.....OOOOOO.....',
    '...OOKKKKKKOO...',
    '..OKKkkKKKKKKO..',
    '.OKKKKKKKKKKKKO.',
    'OKKKKKKKKKKKKKO.',
    '.OSSSSGGGGGGGGO.',
    '.OgggSSGGGGGGGO.',
    '.OEgSSSSGGGGGGO.',
    '.OggSSSSSGGGGgO.',
    '.OWWSSSSSSGGgO..',
    '...OOSSSssOOO...',
    '....OVWVVVvO....',
    '....OVSSVVvO....',
    '....OvVVVVvO....',
    '....OFFOFFO.....',
  ],
};

// はるか: a high ponytail, a pink sweatband, a pink tracksuit and white trainers.
const HARUKA: CharacterArt = {
  front: [
    '..........OOO...',
    '.....OOOOOHHHO..',
    '...OOHHHHHHHO...',
    '..OHHhhHHHHHHO..',
    '.ORRRRRRRRRRRRO.',
    '.OHHHHHHHHHHHHO.',
    '.OHSSHHHHHHSSHO.',
    '.OHSSSSSSSSSSHO.',
    '.OHSSESSSSESSHO.',
    '.OSSSESSSSESSSO.',
    '..OSPSSSSSSPSO..',
    '...OOSSssSSOO...',
    '..OrRRRWWRRRrO..',
    '.OSORRRWWRRROSO.',
    '..OOrRRRRRRrOO..',
    '...OFFO..OFFO...',
  ],
  back: [
    '......OOO.......',
    '.....OHHHO......',
    '...OOOHHHOOO....',
    '..OHHhhHHHHHHO..',
    '.ORRRRRRRRRRRRO.',
    '.OHHHHHHHHHHHHO.',
    '.OHHHHHHHHHHHHO.',
    '.OHHHHHhHHHHHHO.',
    '.OHHHHHHHHHHHHO.',
    '.ODHHHHHHHHHHDO.',
    '..ODDHHHHHHDDO..',
    '...OOSSSSSSOO...',
    '..OrRRRRRRRRrO..',
    '.OSORRRRRRRROSO.',
    '..OOrRRRRRRrOO..',
    '...OFFO..OFFO...',
  ],
  side: [
    '......OOOO......',
    '....OOHHHHOO.OO.',
    '...OHHhhHHHHOHHO',
    '..OHHhHHHHHHHHHO',
    '.ORRRRRRRRRRRHO.',
    '.OHHHHHHHHHHHHO.',
    '.OSSHHHHHHHHHHO.',
    '.OSSSSSHHHHHHHO.',
    '.OSESSSSHHHHHHO.',
    '.OSESSSSSHHHHDO.',
    '..OPSSSSSSHHDO..',
    '...OOSSSssOOO...',
    '....OWRRRRrO....',
    '....ORSSRRrO....',
    '....OrRRRRrO....',
    '....OFFOFFO.....',
  ],
};

// しょうた: a first-year's yellow hat, a red school bag (ランドセル), navy shorts.
const SHOTA: CharacterArt = {
  front: [
    '................',
    '................',
    '......OOOO......',
    '....OOYYYYOO....',
    '...OYYyYYYYYO...',
    '..OOOOOOOOOOOO..',
    '..OHSSSSSSSSHO..',
    '..OSSESSSSESSO..',
    '..OSSESSSSESSO..',
    '..OSPSSSSSSPSO..',
    '...OOSSssSSOO...',
    '..ORWWWWWWWWRO..',
    '.OSORWWWWWWROSO.',
    '..OONNNNNNNNOO..',
    '...OSSO..OSSO...',
    '...OFFO..OFFO...',
  ],
  back: [
    '................',
    '................',
    '......OOOO......',
    '....OOYYYYOO....',
    '...OYYyYYYYYO...',
    '..OYYYYYYYYYYO..',
    '..OHHHHHHHHHHO..',
    '..OHHHHHHHHHHO..',
    '..OHHHHHHHHHHO..',
    '..ODHHHHHHHHDO..',
    '...OORRRRRROO...',
    '..ORRRRRRRRRRO..',
    '.OSORRrRRrRROSO.',
    '..OORRRRRRRROO..',
    '...OSSO..OSSO...',
    '...OFFO..OFFO...',
  ],
  side: [
    '................',
    '................',
    '......OOOO......',
    '....OOYYYYOO....',
    '...OYYyYYYYYO...',
    'OOOOYYYYYYYYYO..',
    '..OSSSHHHHHHHO..',
    '..OSESSHHHHHHO..',
    '..OSESSSHHHHHO..',
    '..OPSSSSSHHHDO..',
    '...OOSSSssOROO..',
    '....OWWWWWORRO..',
    '....OWWWWWORRO..',
    '....OWSSWWORRO..',
    '....ONNNNNOOO...',
    '....OFFOFFO.....',
  ],
};

// 黒田さん: a purple bob, sunglasses whatever the hour, a black turtleneck and a camera.
const KURODA: CharacterArt = {
  front: [
    '......OOOO......',
    '....OOHHHHOO....',
    '...OHHhhHHHHO...',
    '..OHHhHHHHHHHO..',
    '.OHHHHHHHHHHHHO.',
    '.OHHHHHHHHHHHHO.',
    '.OHHHHHHHHHHHHO.',
    '.OHOOOOSSOOOOHO.',
    '.OHOQQQOOQQQOHO.',
    '.OHSOOOSSOOOSHO.',
    '.OHHSSSssSSSHHO.',
    '..OHOOSSSSOOHO..',
    '..OKKKKKKKKKKO..',
    '.OSOKGGGGGGKOSO.',
    '..OOkGLLLLGkOO..',
    '...OFFO..OFFO...',
  ],
  back: [
    '......OOOO......',
    '....OOHHHHOO....',
    '...OHHhhHHHHO...',
    '..OHHhHHHHHHHO..',
    '.OHHHHHHHHHHHHO.',
    '.OHHHHHHHHHHHHO.',
    '.OHHHHHHHHHHHHO.',
    '.OHHHHHHHHHHHHO.',
    '.OHHHHHhHHHHHHO.',
    '.OHHHHHHHHHHHHO.',
    '.OHHHHHHHHHHHHO.',
    '..ODDHHHHHHDDO..',
    '..OKKKKKKKKKKO..',
    '.OSOKKKKKKKKOSO.',
    '..OOkKKKKKKkOO..',
    '...OFFO..OFFO...',
  ],
  side: [
    '......OOOO......',
    '....OOHHHHOO....',
    '...OHHhhHHHHO...',
    '..OHHhHHHHHHHO..',
    '.OHHHHHHHHHHHHO.',
    '.OHHHHHHHHHHHHO.',
    '.OHHHHHHHHHHHHO.',
    'OOOOOSHHHHHHHHO.',
    '.OQQOSSHHHHHHHO.',
    '.OOOSSSSHHHHHHO.',
    '..OPSSSSHHHHHDO.',
    '...OOSSSOHHHDO..',
    '...OGOKKKKkO....',
    '....OKSSKKkO....',
    '....OkKKKKkO....',
    '....OFFOFFO.....',
  ],
};

export const WALKERS: Record<string, WalkerArt> = {
  tanaka: { art: TANAKA, key: key({ K: 'gold' }), brolly: 'roofC' },
  oono: { art: OONO, key: key({ K: 'roofE', k: 'roofEHi', G: 'grey', g: 'roofEHi', V: 'trunk', v: 'trunkSh' }), brolly: 'navy' },
  haruka: { art: HARUKA, key: key({ H: 'hairK', h: 'hairKHi', D: 'hairKSh', R: 'flowerA', r: 'petalSh', F: 'white' }), brolly: 'flowerA' },
  shota: { art: SHOTA, key: key({ H: 'hairK', h: 'hairKHi', D: 'hairKSh', Y: 'gold', y: 'roofFHi', R: 'postRed', r: 'postRedSh', N: 'navy' }), brolly: 'flowerB' },
  kuroda: { art: KURODA, key: key({ H: 'roofD', h: 'roofDHi', D: 'roofDSh', Q: 'darkSh', K: 'dark', k: 'lamp', G: 'grey', L: 'glass' }), brolly: 'dark' },
};

// コロ, 大野さん's shiba: orange with a white chest and a curled tail. Smaller than a
// person, so it stands in the bottom of its 16x16 cell.
const BLANK = '................';
export const DOG = {
  front: [
    ...Array(7).fill(BLANK),
    '....O......O....',
    '...ORO....ORO...',
    '...ORROOOORRO...',
    '..ORRRRRRRRRRO..',
    '..ORRERRRRERRO..',
    '..OWWWWOOWWWWO..',
    '...OWWWWWWWWO...',
    '...ORRWWWWRRO...',
    '...OOO.OO.OOO...',
  ],
  back: [
    ...Array(7).fill(BLANK),
    '....O......O....',
    '...ORO....ORO...',
    '...ORROOOORRO...',
    '..ORRRRRRRRRRO..',
    '..ORRRRRRRRRRO..',
    '...ORRROORRRO...',
    '...ORROWWORRO...',
    '...ORRROORRRO...',
    '...OOO.OO.OOO...',
  ],
  side: [
    ...Array(6).fill(BLANK),
    '..O.O...........',
    '.ORORO..........',
    '.ORRRRO.....OO..',
    'OERRRRO....ORWO.',
    'OOWRRRROOOOORO..',
    '.OWWRRRRRRRRRO..',
    '..OORRRRRRRRRO..',
    '...ORWWWWWRRRO..',
    '...OWO....ORO...',
    '...OO.....OO....',
  ],
  step: [
    ...Array(6).fill(BLANK),
    '..O.O...........',
    '.ORORO..........',
    '.ORRRRO.....OO..',
    'OERRRRO....ORWO.',
    'OOWRRRROOOOORO..',
    '.OWWRRRRRRRRRO..',
    '..OORRRRRRRRRO..',
    '...ORWWWWWRRRO..',
    '..OWO......ORO..',
    '..OO........OO..',
  ],
};
export const DOG_KEY: Record<string, Role> = { O: 'out', R: 'roofF', r: 'roofFSh', W: 'white', E: 'eye' };

/** The dog's picture for a facing, and whether it's mid-trot. */
export function dogFrame(dir: 'down' | 'up' | 'left' | 'right', stepping: boolean): { rows: string[]; flip: boolean } {
  if (dir === 'down') return { rows: DOG.front, flip: false };
  if (dir === 'up') return { rows: DOG.back, flip: false };
  return { rows: stepping ? DOG.step : DOG.side, flip: dir === 'right' };
}
