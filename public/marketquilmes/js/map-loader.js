(() => {
  const CFG = window.MarketConfig;
  const EARTH_RADIUS = 6378137;

  // Convierte (lat, lng) a metros relativos al centro de Quilmes Centro
  function latLngToMeters(lat, lng, originLat, originLng) {
    const radLat = (originLat * Math.PI) / 180;
    const x = ((lng - originLng) * Math.PI / 180) * EARTH_RADIUS * Math.cos(radLat);
    const y = -((lat - originLat) * Math.PI / 180) * EARTH_RADIUS;
    return { x, y };
  }

  function distPointToSegment(px, py, ax, ay, bx, by) {
    const vx = bx - ax;
    const vy = by - ay;
    const wx = px - ax;
    const wy = py - ay;
    const lenSq = vx * vx + vy * vy;
    let t = lenSq > 0 ? (wx * vx + wy * vy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const projX = ax + t * vx;
    const projY = ay + t * vy;
    return Math.hypot(px - projX, py - projY);
  }

  // Respaldo de calles alrededor de Plaza San Martín por si aún no guardaste el .geojson
  function getFallbackGeoJSON() {
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { name: 'Av. Hipólito Yrigoyen' },
          geometry: {
            type: 'LineString',
            coordinates: [
              [-58.2625, -34.7245],
              [-58.2546, -34.7206],
              [-58.2465, -34.7166]
            ]
          }
        },
        {
          type: 'Feature',
          properties: { name: 'Bartolomé Mitre' },
          geometry: {
            type: 'LineString',
            coordinates: [
              [-58.2580, -34.7145],
              [-58.2546, -34.7206],
              [-58.2505, -34.7275]
            ]
          }
        },
        {
          type: 'Feature',
          properties: { name: 'Rivadavia' },
          geometry: {
            type: 'LineString',
            coordinates: [
              [-58.2610, -34.7180],
              [-58.2546, -34.7206],
              [-58.2475, -34.7235]
            ]
          }
        },
        {
          type: 'Feature',
          properties: { name: 'Sarmiento' },
          geometry: {
            type: 'LineString',
            coordinates: [
              [-58.2595, -34.7225],
              [-58.2515, -34.7185]
            ]
          }
        },
        {
          type: 'Feature',
          properties: { name: 'Alvear' },
          geometry: {
            type: 'LineString',
            coordinates: [
              [-58.2565, -34.7160],
              [-58.2525, -34.7255]
            ]
          }
        },
        {
          type: 'Feature',
          properties: { name: 'Plaza San Martín' },
          geometry: {
            type: 'Polygon',
            coordinates: [[
              [-58.2558, -34.7198],
              [-58.2535, -34.7198],
              [-58.2535, -34.7215],
              [-58.2558, -34.7215],
              [-58.2558, -34.7198]
            ]]
          }
        }
      ]
    };
  }

  class MarketMapData {
    constructor() {
      this.origin = CFG.zones[0].center;
      this.roads = [];       // { name, pointsMeters: [{x, y}], rawCoords: [[lng, lat]] }
      this.parks = [];       // { name, pointsMeters: [{x, y}] }
      this.trees = [];       // { x, y, r }
      this.buildings = [];   // { id, name, type, x, y, lat, lng, status }
      this.streetIndex = []; // { name, centerX, centerY }
      this.bounds = { minX: -900, maxX: 900, minY: -900, maxY: 900 };
    }

    async loadZone(zone) {
      let geojson = null;
      try {
        const res = await fetch(zone.file, { cache: 'no-store' });
        if (res.ok) {
          geojson = await res.json();
        }
      } catch (_) {
        geojson = null;
      }

      if (!geojson || !Array.isArray(geojson.features) || geojson.features.length === 0) {
        geojson = getFallbackGeoJSON();
      }

      this.parseGeoJSON(geojson);
      this.generateTrees();
      this.seedInitialPlazaSpots();
    }

    parseGeoJSON(geojson) {
      this.roads = [];
      this.parks = [];
      this.streetIndex = [];

      const byName = new Map();

      for (const feat of geojson.features) {
        if (!feat || !feat.geometry) continue;
        const props = feat.properties || {};
        const name = (props.name || '').trim();
        const geom = feat.geometry;

        if (geom.type === 'LineString' && Array.isArray(geom.coordinates)) {
          const pts = geom.coordinates.map(([lng, lat]) =>
            latLngToMeters(lat, lng, this.origin.lat, this.origin.lng)
          );
          if (pts.length >= 2) {
            this.roads.push({ name, points: pts, rawCoords: geom.coordinates });
            if (name) {
              const mid = pts[Math.floor(pts.length / 2)];
              if (!byName.has(name)) byName.set(name, { name, x: mid.x, y: mid.y });
            }
          }
        } else if (geom.type === 'MultiLineString' && Array.isArray(geom.coordinates)) {
          for (const line of geom.coordinates) {
            const pts = line.map(([lng, lat]) =>
              latLngToMeters(lat, lng, this.origin.lat, this.origin.lng)
            );
            if (pts.length >= 2) {
              this.roads.push({ name, points: pts, rawCoords: line });
              if (name) {
                const mid = pts[Math.floor(pts.length / 2)];
                if (!byName.has(name)) byName.set(name, { name, x: mid.x, y: mid.y });
              }
            }
          }
        } else if (geom.type === 'Polygon' && Array.isArray(geom.coordinates) && geom.coordinates[0]) {
          const pts = geom.coordinates[0].map(([lng, lat]) =>
            latLngToMeters(lat, lng, this.origin.lat, this.origin.lng)
          );
          if (pts.length >= 3) this.parks.push({ name, points: pts });
        } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
          for (const poly of geom.coordinates) {
            if (poly[0]) {
              const pts = poly[0].map(([lng, lat]) =>
                latLngToMeters(lat, lng, this.origin.lat, this.origin.lng)
              );
              if (pts.length >= 3) this.parks.push({ name, points: pts });
            }
          }
        }
      }

      this.streetIndex = Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name, 'es'));

      // Calcular límites del mapa
      let minX = -650, maxX = 650, minY = -650, maxY = 650;
      for (const r of this.roads) {
        for (const p of r.points) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
      }
      this.bounds = {
        minX: minX - 120,
        maxX: maxX + 120,
        minY: minY - 120,
        maxY: maxY + 120
      };
    }

    distanceToNearestRoadMeters(x, y) {
      let minDist = Infinity;
      for (const r of this.roads) {
        for (let i = 0; i < r.points.length - 1; i++) {
          const a = r.points[i];
          const b = r.points[i + 1];
          const d = distPointToSegment(x, y, a.x, a.y, b.x, b.y);
          if (d < minDist) minDist = d;
        }
      }
      return minDist;
    }

    isRoadAt(x, y) {
      return this.distanceToNearestRoadMeters(x, y) <= CFG.roadHalfWidthMeters;
    }

    canWalkAt(x, y) {
      if (x < this.bounds.minX || x > this.bounds.maxX || y < this.bounds.minY || y > this.bounds.maxY) {
        return false;
      }
      // Colisión contra edificios aprobados
      for (const b of this.buildings) {
        if (b.status !== 'aprobado') continue;
        if (Math.hypot(x - b.x, y - b.y) < 16) return false;
      }
      // Colisión contra troncos de árboles
      for (const t of this.trees) {
        if (Math.hypot(x - t.x, y - t.y) < 9) return false;
      }
      return true;
    }

    // Valida que NO se construya en la calle ni encima de otro local/casa
    validatePlacement(x, y) {
      const distRoad = this.distanceToNearestRoadMeters(x, y);
      if (distRoad <= CFG.roadHalfWidthMeters + 1.5) {
        return { ok: false, reason: 'No podés poner una casa o tienda en medio de la calle.' };
      }
      if (distRoad < CFG.minSetbackFromRoadMeters) {
        return { ok: false, reason: 'Dejá espacio de vereda/retiro respecto a la calle.' };
      }
      for (const b of this.buildings) {
        if (Math.hypot(x - b.x, y - b.y) < CFG.minSpacingBetweenBuildingsMeters) {
          return { ok: false, reason: 'Ya hay otra construcción muy cerca ahí.' };
        }
      }
      return { ok: true, reason: 'Terreno válido para construir.' };
    }

    generateTrees() {
      this.trees = [];
      let s = 1337;
      const rnd = () => {
        s = (s * 1664525 + 1013904223) % 4294967296;
        return s / 4294967296;
      };

      for (let i = 0; i < 140; i++) {
        const x = this.bounds.minX + 80 + rnd() * (this.bounds.maxX - this.bounds.minX - 160);
        const y = this.bounds.minY + 80 + rnd() * (this.bounds.maxY - this.bounds.minY - 160);
        const dRoad = this.distanceToNearestRoadMeters(x, y);
        // Árboles en veredas o zonas verdes, nunca en el asfalto
        if (dRoad > CFG.roadHalfWidthMeters + 2.2 && dRoad < 22) {
          this.trees.push({ x, y, r: 9 + rnd() * 5 });
        }
      }
    }

    seedInitialPlazaSpots() {
      this.buildings = [
        {
          id: 'hub-hoy',
          name: 'Feria / Punto de Venta Hoy',
          type: 'feria',
          x: 24,
          y: 22,
          status: 'aprobado'
        },
        {
          id: 'tienda-demo-1',
          name: 'Almacén La Plaza',
          type: 'tienda',
          x: -28,
          y: 24,
          status: 'aprobado'
        }
      ];
    }
  }

  window.MarketMapData = MarketMapData;
})();