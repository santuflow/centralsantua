export const CFG = {
    tileSize: 6,
    gridSize: 96,
    playerSpeed: 15,
    playerEmoji: '😎',
    storageKey: 'marketquilmes_real_v1'
};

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
        error: 'El asfalto solo va sobre las calles reales.'
    },
    casa: {
        nombre: 'Casa',
        emoji: '🏠',
        permitido: [ZONA.MANZANA],
        solido: true,
        error: 'Las casas solo van en las manzanas (fuera de la calle).'
    },
    comercio: {
        nombre: 'Comercio',
        emoji: '🏪',
        permitido: [ZONA.MANZANA],
        solido: true,
        error: 'Los comercios solo van en las manzanas.'
    },
    arbol: {
        nombre: 'Árbol',
        emoji: '🌳',
        permitido: [ZONA.VEREDA, ZONA.SEGURA],
        solido: true,
        error: 'Los árboles van en veredas o zonas seguras.'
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
    { nombre: 'Estación Quilmes', x: -55, z: -25, radio: 2 },
    { nombre: 'Peatonal Rivadavia', x: 40, z: 15, radio: 2 }
];