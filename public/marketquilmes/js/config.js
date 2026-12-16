(() => {
  window.MarketConfig = {
    start: {
      lat: -34.7206, // Plaza San Martín, Quilmes
      lng: -58.2546,
      zoomMain: 18,
      zoomMinimap: 16
    },
    playableZone: {
      enabled: true,
      maxRadiusMeters: 800
    },
    placement: {
      gridMeters: 2.0,               // Ajuste fino cada 2 metros para que quede alineado
      rotationStepRad: Math.PI / 12, // 15 grados
      minRoadSpacing: 14.0,
      minPropSpacing: 7.2
    },
    player: {
      speed: 17,
      radius: 1.0,
      cameraHeight: 25,
      cameraBack: 28
    },
    tiles: {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      maxZoom: 19
    },
    storageKey: 'marketquilmes_world_v1'
  };
})();