import { CFG, ZONA, ZONAS_SEGURAS } from './config.js';

export function worldToGrid(x, z) {
    const half = Math.floor(CFG.gridSize / 2);
    return {
        c: Math.floor(x / CFG.tileSize) + half,
        r: Math.floor(z / CFG.tileSize) + half
    };
}

export function gridToWorld(r, c) {
    const half = Math.floor(CFG.gridSize / 2);
    return {
        x: (c - half) * CFG.tileSize + CFG.tileSize / 2,
        z: (r - half) * CFG.tileSize + CFG.tileSize / 2
    };
}

export async function cargarPlantillaMapa() {
    const size = CFG.gridSize;
    const grid = Array.from({ length: size }, () => Array(size).fill(ZONA.MANZANA));
    const callesReales = []; // { nombre, tipo, puntos: [{x, z}] }

    const pintarSegmento = (x1, z1, x2, z2, radioCeldas = 1) => {
        const pasos = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / (CFG.tileSize * 0.35)));
        for (let i = 0; i <= pasos; i++) {
            const t = i / pasos;
            const wx = x1 + (x2 - x1) * t;
            const wz = z1 + (z2 - z1) * t;
            const { c, r } = worldToGrid(wx, wz);

            for (let dr = -radioCeldas - 1; dr <= radioCeldas + 1; dr++) {
                for (let dc = -radioCeldas - 1; dc <= radioCeldas + 1; dc++) {
                    const nr = r + dr, nc = c + dc;
                    if (nr >= 0 && nr < size && nc >= 0 && nc < size && grid[nr][nc] === ZONA.MANZANA) {
                        grid[nr][nc] = ZONA.VEREDA;
                    }
                }
            }
            for (let dr = -radioCeldas; dr <= radioCeldas; dr++) {
                for (let dc = -radioCeldas; dc <= radioCeldas; dc++) {
                    const nr = r + dr, nc = c + dc;
                    if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
                        grid[nr][nc] = ZONA.CALLE;
                    }
                }
            }
        }
    };

    let desdeOsm = false;
    try {
        const res = await fetch('./map.osm', { cache: 'no-store' });
        if (res.ok) {
            const xmlText = await res.text();
            const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
            const nodes = new Map();
            let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;

            for (const nd of doc.querySelectorAll('node')) {
                const id = nd.getAttribute('id');
                const lat = parseFloat(nd.getAttribute('lat'));
                const lon = parseFloat(nd.getAttribute('lon'));
                if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
                nodes.set(id, { lat, lon });
                if (lat < minLat) minLat = lat;
                if (lat > maxLat) maxLat = lat;
                if (lon < minLon) minLon = lon;
                if (lon > maxLon) maxLon = lon;
            }

            const centerLat = (minLat + maxLat) / 2;
            const centerLon = (minLon + maxLon) / 2;
            const halfWorld = (size * CFG.tileSize) * 0.44;
            const latSpan = Math.max(0.003, maxLat - minLat);
            const lonSpan = Math.max(0.003, maxLon - minLon);

            for (const way of doc.querySelectorAll('way')) {
                const hwTag = way.querySelector('tag[k="highway"]');
                if (!hwTag) continue;
                const tipo = hwTag.getAttribute('v');
                const nameTag = way.querySelector('tag[k="name"]');
                const nombre = nameTag ? nameTag.getAttribute('v') : '';

                const pts = [];
                for (const ndRef of way.querySelectorAll('nd')) {
                    const n = nodes.get(ndRef.getAttribute('ref'));
                    if (n) {
                        const x = ((n.lon - centerLon) / lonSpan) * halfWorld;
                        const z = -((n.lat - centerLat) / latSpan) * halfWorld;
                        pts.push({ x, z });
                    }
                }

                if (pts.length >= 2) {
                    const esAvenida = tipo === 'primary' || tipo === 'secondary' || tipo === 'trunk';
                    const radio = esAvenida ? 2 : 1;
                    for (let i = 0; i < pts.length - 1; i++) {
                        pintarSegmento(pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z, radio);
                    }
                    callesReales.push({ nombre, tipo, puntos: pts });
                    desdeOsm = true;
                }
            }
        }
    } catch (_) {}

    if (!desdeOsm) {
        const halfWorld = (size * CFG.tileSize) / 2;
        const callesBase = ['Rivadavia', 'Mitre', 'H. Yrigoyen', 'Brown', 'Lavalle', 'Alsina'];
        callesBase.forEach((nombre, idx) => {
            const pos = -halfWorld + 36 + idx * 72;
            pintarSegmento(-halfWorld, pos, halfWorld, pos, 1);
            callesReales.push({ nombre, tipo: 'secondary', puntos: [{ x: -halfWorld, z: pos }, { x: halfWorld, z: pos }] });
            pintarSegmento(pos, -halfWorld, pos, halfWorld, 1);
            callesReales.push({ nombre: `Calle ${idx + 1}`, tipo: 'residential', puntos: [{ x: pos, z: -halfWorld }, { x: pos, z: halfWorld }] });
        });
    }

    for (const zs of ZONAS_SEGURAS) {
        const { c, r } = worldToGrid(zs.x, zs.z);
        for (let dr = -zs.radio; dr <= zs.radio; dr++) {
            for (let dc = -zs.radio; dc <= zs.radio; dc++) {
                const nr = r + dr, nc = c + dc;
                if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
                    grid[nr][nc] = ZONA.SEGURA;
                }
            }
        }
    }

    return { grid, callesReales, desdeOsm };
}