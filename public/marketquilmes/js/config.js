export const CFG = {
    tileSize: 6,
    gridSize: 64,          // 64x64 celdas centradas en (0, 0)
    playerSpeed: 14,
    playerEmoji: '😎',
    storageKey: 'marketquilmes_simple_v1'
};

// 0 = Manzana (casas y comercios)
// 1 = Calle (solo asfalto)
// 2 = Vereda (árboles)
// 3 = Zona segura (puestos de venta / encuentro)
export const ZONA = {
    MANZANA: 0,
    CALLE: 1,
    VEREDA: 2,
    SEGURA: 3
};

export const ITEMS = {
    asfalto: {
        nombre: 'Asfalto',
        emoji: '🛣️',
        permitido: [ZONA.CALLE],
        solido: false,
        error: 'El asfalto solo va en las calles.'
    },
    casa: {
        nombre: 'Casa',
        emoji: '🏠',
        permitido: [ZONA.MANZANA],
        solido: true,
        error: 'Las casas solo van dentro de las manzanas.'
    },
    comercio: {
        nombre: 'Comercio',
        emoji: '🏪',
        permitido: [ZONA.MANZANA],
        solido: true,
        error: 'Los comercios solo van dentro de las manzanas.'
    },
    arbol: {
        nombre: 'Árbol',
        emoji: '🌳',
        permitido: [ZONA.VEREDA, ZONA.SEGURA],
        solido: true,
        error: 'Los árboles solo van en vereda o zona segura.'
    },
    venta: {
        nombre: 'Venta / Encuentro',
        emoji: '🤝',
        permitido: [ZONA.SEGURA],
        solido: false,
        error: 'Las ventas solo se publican en Zonas Seguras.'
    }
};

export const ZONAS_SEGURAS = [
    { nombre: 'Plaza San Martín', x: 0, z: 0, radio: 2 },
    { nombre: 'Estación Quilmes', x: -48, z: -24, radio: 2 },
    { nombre: 'Peatonal Rivadavia', x: 36, z: 12, radio: 2 }
];