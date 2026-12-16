(() => {
  const THREE = window.THREE;
  const CFG = window.MarketConfig;
  const Models = window.MarketModels3D;

  const hintEl = document.getElementById('hint');
  function setHint(msg) {
    if (hintEl) hintEl.textContent = msg;
  }

  const sceneCanvas = document.getElementById('sceneCanvas');
  const renderer = new THREE.WebGLRenderer({ canvas: sceneCanvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(CFG.world.groundColor);
  scene.fog = new THREE.Fog(CFG.world.groundColor, 160, 460);

  const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.5, 650);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.3));
  const sun = new THREE.DirectionalLight(0xfffbeb, 1.3);
  sun.position.set(45, 75, 40);
  sun.castShadow = true;
  scene.add(sun);

  const groundMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(CFG.world.groundSizeMeters, CFG.world.groundSizeMeters),
    new THREE.MeshToonMaterial({ color: CFG.world.groundColor })
  );
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  const gridHelper = new THREE.GridHelper(
    CFG.world.groundSizeMeters,
    Math.round(CFG.world.groundSizeMeters / CFG.world.blockGridMeters),
    0xcbd5e1,
    CFG.world.gridLineColor
  );
  gridHelper.position.y = 0.02;
  scene.add(gridHelper);

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const playerGroup = Models.createPlayer();
  scene.add(playerGroup);

  let playerX = 0;
  let playerZ = 0;

  // Cada elemento: { modelKey, name, x, z, rotY, radius, mesh }
  const placedItems = [];

  let placing = false;
  let manualRot = 0;

  const modelList = Models.getList();
  let selectedKey = (CFG.customModels && CFG.customModels.defaultKey) || modelList[0] || 'Commercial_N1';

  let previewObj = null;
  let candidate = { x: 0, z: 0, rotY: 0, valid: false, reason: '' };

  const streetNameInput = document.getElementById('streetNameInput');
  const modelSelectEl = document.getElementById('modelSelect');
  const rotLeftBtn = document.getElementById('rotLeftBtn');
  const rotRightBtn = document.getElementById('rotRightBtn');
  const rotResetBtn = document.getElementById('rotResetBtn');
  const placeBtn = document.getElementById('placeToggleBtn');
  const undoBtn = document.getElementById('undoBtn');

  function populateModelSelect() {
    if (!modelSelectEl) return;
    modelSelectEl.innerHTML = '';
    for (const key of modelList) {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = key.replace(/_/g, ' ');
      if (key === selectedKey) opt.selected = true;
      modelSelectEl.appendChild(opt);
    }
  }
  populateModelSelect();

  const mmCanvas = document.getElementById('minimapCanvas');
  const mmCtx = mmCanvas.getContext('2d');

  function snapCoord(v) {
    const step = CFG.placement.gridMeters || 2;
    return Math.round(v / step) * step;
  }

  function saveWorld() {
    try {
      const data = {
        playerX,
        playerZ,
        items: placedItems.map(({ modelKey, name, x, z, rotY, radius }) => ({
          modelKey, name, x, z, rotY, radius
        }))
      };
      localStorage.setItem(CFG.storageKey, JSON.stringify(data));
    } catch (_) {}
  }

  function addItemToWorld(item) {
    const key = item.modelKey || item.kind || selectedKey;
    const mesh = Models.create(key);
    mesh.position.set(item.x, 0, item.z);
    mesh.rotation.y = item.rotY;
    worldGroup.add(mesh);

    placedItems.push({
      modelKey: key,
      name: (item.name || '').trim(),
      x: item.x,
      z: item.z,
      rotY: item.rotY,
      radius: typeof item.radius === 'number' ? item.radius : Models.getRadius(key),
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
          const key = it && (it.modelKey || it.kind);
          if (key && typeof it.x === 'number' && typeof it.z === 'number') {
            addItemToWorld({ ...it, modelKey: key });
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
    previewObj = Models.create(selectedKey);
    previewObj.traverse((c) => {
      if (c.isMesh) {
        c.material = c.material.clone();
        c.material.transparent = true;
        c.material.opacity = 0.72;
      }
    });
    scene.add(previewObj);
  }

  if (modelSelectEl) {
    modelSelectEl.onchange = (e) => {
      selectedKey = e.target.value;
      rebuildPreview();
      setHint(`Modelo seleccionado: ${selectedKey}`);
    };
  }

  function updateRotHint() {
    const deg = Math.round(((manualRot * 180) / Math.PI) % 360);
    setHint(`Rotación actual: ${deg}°`);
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
    setHint(
      placing
        ? `Colocando "${selectedKey}". Tocá o hacé clic para poner.`
        : 'Modo caminar activo.'
    );
  };

  undoBtn.onclick = () => {
    const removed = placedItems.pop();
    if (!removed) {
      setHint('No hay objetos para deshacer.');
      return;
    }
    if (removed.mesh) worldGroup.remove(removed.mesh);
    saveWorld();
    setHint(`Quitado el último objeto (${placedItems.length} restantes).`);
  };

  function evaluatePlacement(key, rawX, rawZ) {
    const sx = snapCoord(rawX);
    const sz = snapCoord(rawZ);
    const isRoad = Models.isRoadKind(key);
    const rNew = Models.getRadius(key);

    for (const it of placedItems) {
      const dist = Math.hypot(sx - it.x, sz - it.z);
      const otherIsRoad = Models.isRoadKind(it.modelKey);

      if (isRoad && otherIsRoad) {
        if (dist < CFG.placement.minRoadSpacing) {
          return { x: sx, z: sz, rotY: manualRot, valid: false, reason: 'Muy encimado con otra calle/tramo.' };
        }
      } else if (!isRoad && it.radius > 0) {
        if (dist < rNew + it.radius + 1.0) {
          return { x: sx, z: sz, rotY: manualRot, valid: false, reason: 'Encimado con otro objeto 3D.' };
        }
      }
    }

    return { x: sx, z: sz, rotY: manualRot, valid: true, reason: 'Listo para colocar.' };
  }

  const raycaster = new THREE.Raycaster();
  function hitGround(clientX, clientY) {
    const ndc = new THREE.Vector2(
      (clientX / window.innerWidth) * 2 - 1,
      -(clientY / window.innerHeight) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObject(groundMesh, false);
    return hits.length ? hits[0].point : null;
  }

  function updatePreview(clientX, clientY) {
    if (!placing || !previewObj) return;
    const pt = hitGround(clientX, clientY);
    if (!pt) return;

    const ev = evaluatePlacement(selectedKey, pt.x, pt.z);
    candidate = ev;

    previewObj.position.set(ev.x, 0, ev.z);
    previewObj.rotation.y = ev.rotY;
    previewObj.traverse((c) => {
      if (c.isMesh && c.material && c.material.color) {
        c.material.color.setHex(ev.valid ? 0x22c55e : 0xef4444);
      }
    });
  }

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

  sceneCanvas.addEventListener('pointermove', (e) => {
    if (!placing || e.pointerId === joyId) return;
    updatePreview(e.clientX, e.clientY);
  });

  sceneCanvas.addEventListener('pointerdown', (e) => {
    if (!placing || e.pointerId === joyId) return;
    updatePreview(e.clientX, e.clientY);
    if (!candidate.valid) {
      setHint(`❌ ${candidate.reason}`);
      return;
    }

    const customName = streetNameInput ? streetNameInput.value.trim() : '';
    addItemToWorld({
      modelKey: selectedKey,
      name: customName,
      x: candidate.x,
      z: candidate.z,
      rotY: candidate.rotY,
      radius: Models.getRadius(selectedKey)
    });
    saveWorld();

    setHint(
      customName
        ? `✅ ${selectedKey} ("${customName}") colocado.`
        : `✅ ${selectedKey} colocado (${placedItems.length} en total).`
    );
  });

  function canMoveTo(nx, nz) {
    const halfLimit = CFG.world.groundSizeMeters * 0.45;
    if (Math.abs(nx) > halfLimit || Math.abs(nz) > halfLimit) return false;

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

  function renderMinimap() {
    const w = mmCanvas.width;
    const h = mmCanvas.height;
    mmCtx.clearRect(0, 0, w, h);
    mmCtx.fillStyle = '#ffffff';
    mmCtx.fillRect(0, 0, w, h);

    const span = 340;
    const scale = (w - 16) / span;
    const toMM = (wx, wz) => ({
      x: w / 2 + (wx - playerX) * scale,
      y: h / 2 + (wz - playerZ) * scale
    });

    mmCtx.font = 'bold 9px sans-serif';
    mmCtx.textAlign = 'center';

    for (const it of placedItems) {
      const mp = toMM(it.x, it.z);
      if (Models.isRoadKind(it.modelKey)) {
        mmCtx.fillStyle = '#334155';
        mmCtx.fillRect(mp.x - 4, mp.y - 2, 8, 4);
      } else {
        mmCtx.fillStyle = it.modelKey.startsWith('Tree_') ? '#16a34a' : '#2563eb';
        mmCtx.fillRect(mp.x - 2.5, mp.y - 2.5, 5, 5);
      }

      if (it.name) {
        mmCtx.fillStyle = '#0f172a';
        mmCtx.fillText(it.name, mp.x, mp.y - 4);
      }
    }

    mmCtx.fillStyle = '#dc2626';
    mmCtx.beginPath();
    mmCtx.arc(w / 2, h / 2, 4, 0, Math.PI * 2);
    mmCtx.fill();
  }

  let last = performance.now();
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

    camera.position.set(playerX, CFG.player.cameraHeight, playerZ + CFG.player.cameraBack);
    camera.lookAt(playerX, 1, playerZ);

    renderer.render(scene, camera);
    renderMinimap();
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  loadWorld();
  setHint('Elegí un modelo del pack65 y tocá "Colocar 3D" para probar.');
  requestAnimationFrame(loop);
})();