import { buildDriver } from '/stage/geo.mjs';

export const pose = { how: 'stand', turn: 0 };
export const build = (THREE, M) => buildDriver(M);
