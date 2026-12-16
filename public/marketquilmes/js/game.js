(() => {
  const CFG = window.MarketConfig;
  const canvas = document.getElementById('gameCanvas');
  const mmCanvas = document.getElementById('minimapCanvas');

  const mapData = new window.MarketMapData();
  const renderer = new window.MarketRenderer(canvas, mmCanvas);

  const player = {
    x: 0,
    y: 0,
    radius: CFG.player.radius,
    speed: CFG.player.speed,
    emoji: CFG.player.emoji,
    name: CFG.player.name
  };

  let buildMode = false;
  let previewPos = null;
  let previewValid = false;
  let targetMarker = null;

  const statusEl = document.getElementById('statusBanner');
  const streetInput = document.getElementById('streetSearch');
  const streetResults = document.getElementById('streetResults');
  const buildToggleBtn = document.getElementById('buildToggleBtn');
  const buildTypeSelect = document.getElementById('buildTypeSelect');
  const buildNameInput = document.getElementById('buildNameInput');

  function setStatus(msg) {
    statusEl.textContent = msg;
  }

  // Controles de teclado
  const keys = {};
  window.addEventListener('keydown', (e) => {
    if (document.activeElement === streetInput || document.activeElement === buildNameInput) return;
    keys[e.key.toLowerCase()] = true;
  });
  window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
  });

  // Joystick analógico multi-touch a 2 manos
  const joyZone = document.getElementById('joystickZone');
  const joyBase = document.getElementById('joystickBase');
  const joyStick = document.getElementById('joystickStick');
  let joyPointerId = null;
  let joyCenter = { x: 0, y: 0 };
  let joyVec = { x: 0, y: 0 };
  const JOY_MAX = 42;

  function resetJoy() {
    joyPointerId = null;
    joyVec = { x: 0, y: 0 };
    joyStick.style.transform = 'translate(0px, 0px)';
    joyBase.style.transform = 'translate(0px, 0px)';
  }

  function updateJoy(cx, cy) {
    let dx = cx - joyCenter.x;
    let dy = cy - joyCenter.y;
    const dist = Math.hypot(dx, dy);
    if (dist > JOY_MAX) {
      dx = (dx / dist) * JOY_MAX;
      dy = (dy / dist) * JOY_MAX;
    }
    joyStick.style.transform = `translate(${dx}px, ${dy}px)`;
    joyVec.x = dist > 5 ? dx / JOY_MAX : 0;
    joyVec.y = dist > 5 ? dy / JOY_MAX : 0;
  }

  joyZone.addEventListener('pointerdown', (e) => {
    if (joyPointerId !== null) return;
    e.preventDefault();
    joyPointerId = e.pointerId;
    joyZone.setPointerCapture(e.pointerId);

    const rect = joyBase.getBoundingClientRect();
    const defX = rect.left + rect.width / 2;
    const defY = rect.top + rect.height / 2;
    joyCenter = { x: e.clientX, y: e.clientY };
    joyBase.style.transform = `translate(${joyCenter.x - defX}px, ${joyCenter.y - defY}px)`;
    updateJoy(e.clientX, e.clientY);
  });

  joyZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.preventDefault();
    updateJoy(e.clientX, e.clientY);
  });

  function onJoyEnd(e) {
    if (e.pointerId !== joyPointerId) return;
    e.preventDefault();
    resetJoy();
  }
  joyZone.addEventListener('pointerup', onJoyEnd);
  joyZone.addEventListener('pointercancel', onJoyEnd);
  joyZone.addEventListener('lostpointercapture', resetJoy);

  // Buscador de calles (filtra sobre las calles cargadas sin costo de API)
  streetInput.addEventListener('input', () => {
    const q = streetInput.value.trim().toLowerCase();
    streetResults.innerHTML = '';
    if (!q) {
      streetResults.classList.remove('open');
      return;
    }
    const matches = mapData.streetIndex.filter((s) => s.name.toLowerCase().includes(q)).slice(0, 6);
    if (!matches.length) {
      streetResults.classList.remove('open');
      return;
    }
    for (const m of matches) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'search-item';
      item.textContent = m.name;
      item.onclick = () => {
        targetMarker = { x: m.x, y: m.y, name: m.name };
        streetInput.value = m.name;
        streetResults.classList.remove('open');
        setStatus(`Calle marcada en minimapa y mapa: ${m.name}`);
      };
      streetResults.appendChild(item);
    }
    streetResults.classList.add('open');
  });

  // Modo colocar casa / tienda con validación anti-calle
  buildToggleBtn.onclick = () => {
    buildMode = !buildMode;
    buildToggleBtn.classList.toggle('active', buildMode);
    buildToggleBtn.textContent = buildMode ? 'Cancelar Colocación' : 'Proponer Casa / Tienda';
    previewPos = null;
    setStatus(
      buildMode
        ? 'Tocá o mové sobre el mapa para elegir un lote (verde = válido, rojo = calle/inválido).'
        : 'Modo exploración activo.'
    );
  };

  canvas.addEventListener('pointermove', (e) => {
    if (!buildMode || e.pointerId === joyPointerId) return;
    const wPos = renderer.screenToWorld(e.clientX, e.clientY, player.x, player.y);
    previewPos = wPos;
    const check = mapData.validatePlacement(wPos.x, wPos.y);
    previewValid = check.ok;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!buildMode || e.pointerId === joyPointerId) return;
    const wPos = renderer.screenToWorld(e.clientX, e.clientY, player.x, player.y);
    const check = mapData.validatePlacement(wPos.x, wPos.y);
    if (!check.ok) {
      setStatus(`❌ ${check.reason}`);
      return;
    }

    const nombre = (buildNameInput.value || '').trim() || `Local de ${player.name}`;
    const tipo = buildTypeSelect.value;

    // En Bloque 1 lo aprobamos local para probar rápido; en Bloque 2 irá a cola de aprobación comunitaria
    mapData.buildings.push({
      id: `b-${Date.now()}`,
      name: nombre,
      type: tipo,
      x: wPos.x,
      y: wPos.y,
      status: 'aprobado'
    });

    buildNameInput.value = '';
    setStatus(`✅ "${nombre}" colocado en terreno válido.`);
  });

  // Bucle principal
  let lastTime = performance.now();

  function update(dt) {
    let vx = joyVec.x;
    let vy = joyVec.y;
    if (keys['w'] || keys['arrowup']) vy -= 1;
    if (keys['s'] || keys['arrowdown']) vy += 1;
    if (keys['a'] || keys['arrowleft']) vx -= 1;
    if (keys['d'] || keys['arrowright']) vx += 1;

    const mag = Math.hypot(vx, vy);
    if (mag > 0.05) {
      vx /= mag;
      vy /= mag;
      const stepX = vx * player.speed * dt;
      const stepY = vy * player.speed * dt;
      if (mapData.canWalkAt(player.x + stepX, player.y)) player.x += stepX;
      if (mapData.canWalkAt(player.x, player.y + stepY)) player.y += stepY;
    }
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    renderer.render({
      mapData,
      player,
      buildMode,
      previewPos,
      previewValid,
      targetMarker
    });
    requestAnimationFrame(loop);
  }

  (async function init() {
    renderer.resize();
    window.addEventListener('resize', () => renderer.resize());
    await mapData.loadZone(CFG.zones[0]);
    setStatus('Quilmes Centro listo. Usá el joystick o teclado para caminar.');
    requestAnimationFrame(loop);
  })();
})();