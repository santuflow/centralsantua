(() => {
  const L = window.L;
  const THREE = window.THREE;
  const CFG = window.MarketConfig;
  const Models = window.MarketModels3D;

  const DEG_LAT = 1 / 111320;
  const degLng = (lat) => 1 / (111320 * Math.cos((lat * Math.PI) / 180));

  const originLat = CFG.start.lat;
  const originLng = CFG.start.lng;
  let curLat = originLat;
  let curLng = originLng;

  const hintEl = document.getElementById('hint');
  function setHint(msg) {
    if (hintEl) hintEl.textContent = msg;
  }

  // Inicialización segura de mapas Leaflet (nunca rompe el juego si falla un tile)
  let realMap = null;
  let minimap = null;
  let tileErrorCount = 0;

  function createSafeTileLayer(mapInstance) {
    if (!mapInstance || !L || !L.tileLayer) return;
    const layer = L.tileLayer(CFG.tiles.url, {
      maxZoom: CFG.tiles.maxZoom,
      crossOrigin: true
    });
    layer.on('tileerror', () => {
      tileErrorCount += 1;
      if (tileErrorCount === 3) {
        setHint('Aviso: algún tile de OSM tardó o fue bloqueado; el 3D sigue funcionando normal.');
      }
    });
    layer.addTo(mapInstance);
  }

  try {
    if (L && L.map) {
      realMap = L.map('realMap', {
        center: [curLat, curLng],
        zoom: CFG.start.zoomMain,
        zoomControl: false,
        attributionControl: false,
        dragging: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        boxZoom: false,
        keyboard: false
      });
      createSafeTileLayer(realMap);

      minimap = L.map('minimapReal', {
        center: [curLat, curLng],
        zoom: CFG.start.zoomMinimap,
        zoomControl: false,
        attributionControl: false,
        dragging: false,
        scrollWheelZoom: false,
        doubleClickZoom: false
      });
      createSafeTileLayer(minimap);
    }
  } catch (_) {
    realMap = null;
    minimap = null;
  }

  // Escena 3D Three.js
  const threeCanvas = document.getElementById('threeCanvas');
  const renderer = new THREE.WebGLRenderer({ canvas: threeCanvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.5, 500);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x64748b, 1.2));
  const sun = new THREE.DirectionalLight(0xfffbeb, 1.25);
  sun.position.set(40, 70, 35);
  sun.castShadow = true;
  scene.add(sun);

  const groundPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3000, 3000),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  groundPlane.rotation.x = -Math.PI / 2;
  scene.add(groundPlane);

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const playerGroup = Models.createPlayer();
  scene.add(playerGroup);

  let playerX = 0;
  let playerZ = 0;
  const placedItems = []; // { kind, x, z, rotY, radius, mesh }

  let placing = false;
  let manualRot = 0;
  let selectedKind = 'asfalto';
  let previewObj = null;
  let candidate = { x: 0, z: 0, rotY: 0, valid: false, reason: '' };

  const modelKindEl = document.getElementById('modelKind');
  const rotLeftBtn = document.getElementById('rotLeftBtn');
  const rotRightBtn = document.getElementById('rotRightBtn');
  const rotResetBtn = document.getElementById('rotResetBtn');
  const placeBtn = document.getElementById('placeToggleBtn');
  const undoBtn = document.getElementById('undoBtn');
  const streetJumpInput = document.getElementById('streetJumpInput');
  const goStreetBtn = document.getElementById('goStreetBtn');

  function withinLimit(x, z) {
    if (!CFG.playableZone || !CFG.playableZone.enabled) return true;
    return Math.hypot(x, z) <= CFG.playableZone.maxRadiusMeters;
  }

  function snapCoord(val) {
    const g = CFG.placement.gridMeters || 1;
    return Math.round(val / g) * g;
  }

  function saveWorld() {
    try {
      const serializable = placedItems.map(({ kind, x, z, rotY, radius }) => ({
        kind, x, z, rotY, radius
      }));
      localStorage.setItem(CFG.storageKey, JSON.stringify({
        playerX,
        playerZ,
        items: serializable
      }));
    } catch (_) {}
  }

  function spawnItem(itemData) {
    const mesh = Models.create(itemData.kind);
    mesh.position.set(itemData.x, 0, itemData.z);
    mesh.rotation.y = itemData.rotY;
    worldGroup.add(mesh);
    placedItems.push({
      kind: itemData.kind,
      x: itemData.x,
      z: itemData.z,
      rotY: itemData.rotY,
      radius: itemData.radius != null ? itemData.radius : Models.getRadius(itemData.kind),
      mesh
    });
  }

  function loadWorld() {
    try {
      const raw = localStorage.getItem(CFG.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.playerX === 'number' && typeof parsed.playerZ === 'number') {
        playerX = parsed.playerX;
        playerZ = parsed.playerZ;
      }
      if (Array.isArray(parsed.items)) {
        for (const it of parsed.items) {
          if (it && it.kind && typeof it.x === 'number' && typeof it.z === 'number') {
            spawnItem(it);
          }
        }
      }
    } catch (_) {}
  }

  function rebuildPreview() {
    if (previewObj) {
      scene.remove(previewObj);
      previewObj = null;
    }
    if (!placing) return;
    previewObj = Models.create(selectedKind);
    previewObj.traverse((c) => {
      if (c.isMesh) {
        c.material = c.material.clone();
        c.material.transparent = true;
        c.material.opacity = 0.72;
      }
    });
    scene.add(previewObj);
  }

  modelKindEl.onchange = (e) => {
    selectedKind = e.target.value;
    rebuildPreview();
  };

  function updateRotHint() {
    const deg = Math.round(((manualRot * 180) / Math.PI) % 360);
    setHint(`Rotación: ${deg}°`);
  }

  rotLeftBtn.onclick = () => {
    manualRot -= CFG.placement.rotationStepRad;
    updateRotHint();
  };
  rotRightBtn.onclick = () => {
    manualRot += CFG.placement.rotationStepRad;
    updateRotHint();
  };
  rotResetBtn.onclick = () => {
    manualRot = 0;
    updateRotHint();
  };

  placeBtn.onclick = () => {
    placing = !placing;
    placeBtn.classList.toggle('active', placing);
    placeBtn.textContent = placing ? 'Salir Colocar' : 'Colocar 3D';
    rebuildPreview();
    setHint(placing ? 'Modo colocar activo: verde = encaja, rojo = encimado o fuera del límite.' : 'Modo caminar activo.');
  };

  undoBtn.onclick = () => {
    const last = placedItems.pop();
    if (!last) {
      setHint('No hay objetos para deshacer.');
      return;
    }
    if (last.mesh) worldGroup.remove(last.mesh);
    saveWorld();
    setHint(`Se quitó el último objeto (${placedItems.length} restantes).`);
  };

  function evaluatePlacement(kind, rawX, rawZ) {
    const sx = snapCoord(rawX);
    const sz = snapCoord(rawZ);

    if (!withinLimit(sx, sz)) {
      return { x: sx, z: sz, rotY: manualRot, valid: false, reason: `Fuera del límite (${CFG.playableZone.maxRadiusMeters}m).` };
    }

    const isRoad = kind === 'asfalto' || kind === 'calle';
    const rNew = Models.getRadius(kind);

    for (const it of placedItems) {
      const dist = Math.hypot(sx - it.x, sz - it.z);
      const otherIsRoad = it.kind === 'asfalto' || it.kind === 'calle';

      if (isRoad && otherIsRoad) {
        if (dist < CFG.placement.minRoadSpacing) {
          return { x: sx, z: sz, rotY: manualRot, valid: false, reason: 'Muy encimado con otro tramo de calle/asfalto.' };
        }
      } else if (!isRoad && it.radius > 0) {
        if (dist < rNew + it.radius + 1.0) {
          return { x: sx, z: sz, rotY: manualRot, valid: false, reason: 'Encimado con otro objeto 3D.' };
        }
      }
    }

    return { x: sx, z: sz, rotY: manualRot, valid: true, reason: 'Alineado y listo.' };
  }

  function updatePreview(clientX, clientY) {
    if (!placing || !previewObj) return;
    const ndc = new THREE.Vector2(
      (clientX / window.innerWidth) * 2 - 1,
      -(clientY / window.innerHeight) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObject(groundPlane, false);
    if (!hits.length) return;

    const pt = hits[0].point;
    const ev = evaluatePlacement(selectedKind, pt.x, pt.z);
    candidate = ev;

    previewObj.position.set(ev.x, 0, ev.z);
    previewObj.rotation.y = ev.rotY;
    previewObj.traverse((c) => {
      if (c.isMesh && c.material && c.material.color) {
        c.material.color.setHex(ev.valid ? 0x22c55e : 0xef4444);
      }
    });
  }

  async function jumpToPlace() {
    const q = streetJumpInput.value.trim();
    if (!q) return;
    setHint('Buscando dirección...');
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q + ', Quilmes, Buenos Aires')}`;
      const res = await fetch(url);
      const arr = await res.json();
      if (arr && arr.length) {
        const nx = (parseFloat(arr[0].lon) - originLng) / degLng(originLat);
        const nz = -(parseFloat(arr[0].lat) - originLat) / DEG_LAT;
        if (!withinLimit(nx, nz)) {
          setHint(`Ese punto supera el límite actual (${CFG.playableZone.maxRadiusMeters}m).`);
          return;
        }
        playerX = nx;
        playerZ = nz;
        saveWorld();
        setHint(`Ubicado en: ${arr[0].display_name.split(',')[0]}`);
      } else {
        setHint('No se encontró esa dirección.');
      }
    } catch (_) {
      setHint('No se pudo consultar el buscador ahora.');
    }
  }
  goStreetBtn.onclick = jumpToPlace;
  streetJumpInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') jumpToPlace();
  });

  // Joystick multi-touch izquierdo
  const joyZone = document.getElementById('joyZone');
  const joyBase = document.getElementById('joyBase');
  const joyStick = document.getElementById('joyStick');
  let joyId = null;
  let joyCenter = { x: 0, y: 0 };
  let joyVec = { x: 0, z: 0 };
  const JOY_MAX = 38;

  function resetJoy() {
    joyId = null;
    joyVec = { x: 0, z: 0 };
    joyStick.style.transform = 'translate(0px, 0px)';
    joyBase.style.transform = 'translate(0px, 0px)';
  }

  joyZone.addEventListener('pointerdown', (e) => {
    if (joyId !== null) return;
    e.preventDefault();
    joyId = e.pointerId;
    joyZone.setPointerCapture(e.pointerId);
    const r = joyBase.getBoundingClientRect();
    joyCenter = { x: e.clientX, y: e.clientY };
    joyBase.style.transform = `translate(${joyCenter.x - (r.left + r.width / 2)}px, ${joyCenter.y - (r.top + r.height / 2)}px)`;
  });

  joyZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyId) return;
    e.preventDefault();
    let dx = e.clientX - joyCenter.x;
    let dy = e.clientY - joyCenter.y;
    const d = Math.hypot(dx, dy);
    if (d > JOY_MAX) {
      dx = (dx / d) * JOY_MAX;
      dy = (dy / d) * JOY_MAX;
    }
    joyStick.style.transform = `translate(${dx}px, ${dy}px)`;
    joyVec.x = d > 5 ? dx / JOY_MAX : 0;
    joyVec.z = d > 5 ? dy / JOY_MAX : 0;
  });

  const endJoy = (e) => { if (e.pointerId === joyId) resetJoy(); };
  joyZone.addEventListener('pointerup', endJoy);
  joyZone.addEventListener('pointercancel', endJoy);
  joyZone.addEventListener('lostpointercapture', resetJoy);

  threeCanvas.addEventListener('pointermove', (e) => {
    if (!placing || e.pointerId === joyId) return;
    updatePreview(e.clientX, e.clientY);
  });

  threeCanvas.addEventListener('pointerdown', (e) => {
    if (!placing || e.pointerId === joyId) return;
    updatePreview(e.clientX, e.clientY);
    if (!candidate.valid) {
      setHint(`❌ ${candidate.reason}`);
      return;
    }

    spawnItem({
      kind: selectedKind,
      x: candidate.x,
      z: candidate.z,
      rotY: candidate.rotY,
      radius: Models.getRadius(selectedKind)
    });
    saveWorld();
    setHint(`✅ ${selectedKind} colocado (${placedItems.length} en total).`);
  });

  // Colisión sólida contra casas, negocios y árboles
  function canMoveTo(nx, nz) {
    if (!withinLimit(nx, nz)) return false;
    for (const it of placedItems) {
      if (it.radius <= 0) continue;
      if (Math.hypot(nx - it.x, nz - it.z) < CFG.player.radius + it.radius) {
        return false;
      }
    }
    return true;
  }

  const keys = {};
  window.addEventListener('keydown', (e) => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
    keys[e.key.toLowerCase()] = true;
  });
  window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
  });

  let last = performance.now();
  let lastSync = 0;

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    let vx = joyVec.x;
    let vz = joyVec.z;
    if (keys['w'] || keys['arrowup']) vz -= 1;
    if (keys['s'] || keys['arrowdown']) vz += 1;
    if (keys['a'] || keys['arrowleft']) vx -= 1;
    if (keys['d'] || keys['arrowright']) vx += 1;

    const mag = Math.hypot(vx, vz);
    if (mag > 0.05) {
      vx /= mag;
      vz /= mag;
      const nx = playerX + vx * CFG.player.speed * dt;
      const nz = playerZ + vz * CFG.player.speed * dt;
      if (canMoveTo(nx, playerZ)) playerX = nx;
      if (canMoveTo(playerX, nz)) playerZ = nz;
      playerGroup.rotation.y = Math.atan2(vx, vz);
    }

    playerGroup.position.set(playerX, 0, playerZ);
    groundPlane.position.set(playerX, 0, playerZ);

    camera.position.set(playerX, CFG.player.cameraHeight, playerZ + CFG.player.cameraBack);
    camera.lookAt(playerX, 1, playerZ);

    if (now - lastSync > 85) {
      lastSync = now;
      curLat = originLat - playerZ * DEG_LAT;
      curLng = originLng + playerX * degLng(originLat);
      if (realMap) realMap.setView([curLat, curLng], CFG.start.zoomMain, { animate: false });
      if (minimap) minimap.setView([curLat, curLng], CFG.start.zoomMinimap, { animate: false });
    }

    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (realMap) realMap.invalidateSize();
    if (minimap) minimap.invalidateSize();
  });

  loadWorld();
  setHint('Listo en el servidor. Usá Colocar 3D, rotá con 15° y caminá con joystick o WASD.');
  requestAnimationFrame(loop);
})();