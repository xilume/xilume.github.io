import { buildTorch } from '/stage/geo.mjs';

export const pose = { how: 'stand', turn: 0 };
export const build = (THREE, M) => buildTorch(M);
