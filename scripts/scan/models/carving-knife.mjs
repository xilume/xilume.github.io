import { buildKnife } from '/stage/geo.mjs';

export const pose = { how: 'lie', turn: 12, roll: 90 };
export const build = (THREE, M) => buildKnife(M);
