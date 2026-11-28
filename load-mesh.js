export function parseMesh(text) {
    const data = text.trim().split(/\s+/).map(Number);
    const [nv, nt] = data;

    if (!Number.isInteger(nv) || !Number.isInteger(nt) || nv <= 0 || nt <= 0
        || data.length !== 2 + 5 * nv + 4 * nt || !data.every(Number.isFinite)) {
        throw new Error('Invalid mesh counts or coordinates.');
    }

    const coords = [];
    const indices = [];

    for (let i = 2; i < 2 + 5 * nv; i += 5) {
        coords.push(data[i], data[i + 1], data[i + 2], 1);
    }

    for (let i = 2 + 5 * nv; i < data.length; i += 4) {
        indices.push(data[i + 1], data[i + 2], data[i + 3]);
    }

    if (!indices.every((index) => Number.isInteger(index) && index >= 0 && index < nv)) {
        throw new Error('Invalid mesh triangle index.');
    }

    return { coords, indices };
}

export async function loadMesh(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Could not load mesh: HTTP ${response.status}.`);
    }
    return parseMesh(await response.text());
}
