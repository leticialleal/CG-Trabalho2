import { marchingCubes } from './marching-cubes.js';

export function tableField(x, y, z) {
    return Math.max(x * x + z * z - 0.36 - 2.5 * (y - 0.8) ** 2, -y, y - 1.6);
}

export function tableGradient(x, y, z) {
    const side = x * x + z * z - 0.36 - 2.5 * (y - 0.8) ** 2;
    const base = -y;
    const top = y - 1.6;
    if (side >= base && side >= top) {
        return [2 * x, -5 * (y - 0.8), 2 * z];
    }
    return base >= top ? [0, -1, 0] : [0, 1, 0];
}

export const TABLE_BOUNDS = { minX: -1.6, maxX: 1.6, minY: -0.2, maxY: 1.8, minZ: -1.6, maxZ: 1.6 };

export const TABLE_RESOLUTION = [160, 100, 160];

export function createTableMesh() {
    return marchingCubes(tableField, TABLE_BOUNDS, TABLE_RESOLUTION, tableGradient);
}
