import { buildGlue } from '/stage/geo.mjs';

export const pose = { how: 'stand', turn: 20 };
export const build = (THREE, M) => buildGlue(M);
