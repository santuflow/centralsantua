window.MarketConfig = {
  scaleMetersToPx: 2.6,
  player: {
    radius: 14,
    speed: 230,
    emoji: '🧑‍💼',
    name: 'Vecino'
  },
  // Distancia mínima en metros desde el centro de una calle para considerar que es asfalto/calzada
  roadHalfWidthMeters: 6.5,
  // Margen mínimo extra de vereda antes de permitir construir una casa o tienda
  minSetbackFromRoadMeters: 10.5,
  // Radio mínimo entre construcciones para no superponerlas
  minSpacingBetweenBuildingsMeters: 14,
  zones: [
    {
      id: 'quilmes_centro',
      name: 'Quilmes Centro',
      file: './data/zonas/quilmes_centro.geojson',
      unlocked: true,
      center: { lat: -34.7206, lng: -58.2546 } // Plaza San Martín, Quilmes
    },
    {
      id: 'bernal',
      name: 'Bernal',
      file: './data/zonas/bernal.geojson',
      unlocked: false,
      metaLabel: 'Próximamente (expansión)',
      center: { lat: -34.7085, lng: -58.2804 }
    },
    {
      id: 'quilmes_oeste',
      name: 'Quilmes Oeste',
      file: './data/zonas/quilmes_oeste.geojson',
      unlocked: false,
      metaLabel: 'Próximamente (expansión)',
      center: { lat: -34.7320, lng: -58.2780 }
    },
    {
      id: 'berazategui',
      name: 'Berazategui',
      file: './data/zonas/berazategui.geojson',
      unlocked: false,
      metaLabel: 'Próximamente (expansión)',
      center: { lat: -34.7618, lng: -58.2125 }
    }
  ],
  colors: {
    ground: '#2d3b2e',
    parkFill: '#355e3b',
    parkBorder: '#4c8553',
    roadEdge: '#14171c',
    roadAsphalt: '#2c3038',
    roadLine: '#cbd5e1',
    sidewalk: '#525866',
    treeCrown: '#2f6f3e',
    treeTrunk: '#5c3a21',
    validBuild: 'rgba(34, 197, 94, 0.35)',
    invalidBuild: 'rgba(239, 68, 68, 0.38)'
  }
};