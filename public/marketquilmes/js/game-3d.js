import { CFG, ZONA, ITEMS } from './config.js';
import { cargarPlantillaMapa, worldToGrid, gridToWorld } from './map-loader.js';
import { crearEscena3D } from './renderer.js';

const canvas = document.getElementById('game-canvas');
const {
    camera,
    renderer,
    playerGroup,
    cursorMesh,
    construirPlantilla3D,
    sincronizarConstrucciones3D
} = crearEscena3D(canvas);

let grid = [];
let construcciones = {};
let herramienta = 'asfalto';
let celdaVenta = null;

let playerX = 0;
let playerZ = 0;
let dirX = 0;
let dirZ = 1;

const keys = {};
const joy = { active: false, dx: 0, dz: 0 };

function guardarLocal() {
    localStorage.setItem(CFG.storageKey, JSON.stringify(construcciones));
}

function cargarLocal() {
    try {
        const raw = localStorage.getItem(CFG.storageKey);
        if (raw) construcciones = JSON.parse(raw);
    } catch (_) {}
}

function avisar(msg, ok = false) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.style.background = ok ? '#15803d' : '#b91c1c';
    el.style.opacity = '1';
    clearTimeout(avisar._t);
    avisar._t = setTimeout(() => { el.style.opacity = '0'; }, 2200);
}

function celdaObjetivo() {
    return worldToGrid(playerX + dirX * CFG.tileSize, playerZ + dirZ * CFG.tileSize);
}

function esValido(r, c, tool) {
    if (r < 0 || r >= CFG.gridSize || c < 0 || c >= CFG.gridSize) return false;
    if (tool === 'borrar') return Boolean(construcciones[`${r},${c}`]);
    const regla = ITEMS[tool];
    return regla ? regla.permitido.includes(grid[r][c]) : false;
}

function puedeMoverse(nx, nz) {
    const { r, c } = worldToGrid(nx, nz);
    if (r < 0 || r >= CFG.gridSize || c < 0 || c >= CFG.gridSize) return false;
    const item = construcciones[`${r},${c}`];
    return !(item && ITEMS[item.tipo]?.solido);
}

function ejecutarAccion() {
    const { r, c } = celdaObjetivo();
    if (r < 0 || r >= CFG.gridSize || c < 0 || c >= CFG.gridSize) return;
    const key = `${r},${c}`;

    if (herramienta === 'borrar') {
        if (construcciones[key]) {
            delete construcciones[key];
            guardarLocal();
            sincronizarConstrucciones3D(construcciones);
            avisar('Quitado', true);
        }
        return;
    }

    const regla = ITEMS[herramienta];
    if (!esValido(r, c, herramienta)) {
        avisar(regla.error, false);
        return;
    }

    if (herramienta === 'venta') {
        const existente = construcciones[key];
        if (existente && existente.tipo === 'venta') {
            avisar(`Venta: ${existente.titulo} ($${existente.precio}) - ${existente.contacto}`, true);
            return;
        }
        celdaVenta = { r, c };
        document.getElementById('venta-modal').style.display = 'flex';
        return;
    }

    construcciones[key] = { tipo: herramienta };
    guardarLocal();
    sincronizarConstrucciones3D(construcciones);
    avisar(`${regla.nombre} puesto`, true);
}

document.getElementById('btn-confirmar-venta').addEventListener('click', () => {
    const titulo = document.getElementById('venta-titulo').value.trim();
    const precio = document.getElementById('venta-precio').value.trim();
    const contacto = document.getElementById('venta-contacto').value.trim();
    if (!titulo || !precio || !celdaVenta) return;

    construcciones[`${celdaVenta.r},${celdaVenta.c}`] = {
        tipo: 'venta',
        titulo,
        precio,
        contacto
    };
    guardarLocal();
    sincronizarConstrucciones3D(construcciones);
    document.getElementById('venta-titulo').value = '';
    document.getElementById('venta-precio').value = '';
    document.getElementById('venta-contacto').value = '';
    document.getElementById('venta-modal').style.display = 'none';
    avisar('Venta publicada en Zona Segura', true);
});

document.getElementById('btn-cancelar-venta').addEventListener('click', () => {
    document.getElementById('venta-modal').style.display = 'none';
});

document.querySelectorAll('.tool').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tool').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        herramienta = btn.dataset.tool;
    });
});

document.getElementById('btn-accion').addEventListener('click', ejecutarAccion);

window.addEventListener('keydown', e => {
    keys[e.key.toLowerCase()] = true;
    if (e.code === 'Space') ejecutarAccion();
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

const joyZone = document.getElementById('joy-zone');
const joyKnob = document.getElementById('joy-knob');

function moverJoy(cx, cy) {
    const rect = joyZone.getBoundingClientRect();
    let dx = cx - (rect.left + rect.width / 2);
    let dz = cy - (rect.top + rect.height / 2);
    const max = 34;
    const d = Math.hypot(dx, dz);
    if (d > max) {
        dx = (dx / d) * max;
        dz = (dz / d) * max;
    }
    joyKnob.style.transform = `translate(${dx}px, ${dz}px)`;
    joy.dx = dx / max;
    joy.dz = dz / max;
}

joyZone.addEventListener('pointerdown', e => {
    joy.active = true;
    joyZone.setPointerCapture(e.pointerId);
    moverJoy(e.clientX, e.clientY);
});
joyZone.addEventListener('pointermove', e => { if (joy.active) moverJoy(e.clientX, e.clientY); });
joyZone.addEventListener('pointerup', () => {
    joy.active = false;
    joy.dx = 0;
    joy.dz = 0;
    joyKnob.style.transform = 'translate(0, 0)';
});

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

function update(dt) {
    let vx = 0, vz = 0;
    if (keys['w'] || keys['arrowup']) vz -= 1;
    if (keys['s'] || keys['arrowdown']) vz += 1;
    if (keys['a'] || keys['arrowleft']) vx -= 1;
    if (keys['d'] || keys['arrowright']) vx += 1;
    if (joy.active) { vx = joy.dx; vz = joy.dz; }

    const mag = Math.hypot(vx, vz);
    if (mag > 0.05) {
        vx /= Math.max(1, mag);
        vz /= Math.max(1, mag);
        dirX = vx;
        dirZ = vz;
        const nx = playerX + vx * CFG.playerSpeed * dt;
        const nz = playerZ + vz * CFG.playerSpeed * dt;
        if (puedeMoverse(nx, playerZ)) playerX = nx;
        if (puedeMoverse(playerX, nz)) playerZ = nz;
    }

    playerGroup.position.set(playerX, 0, playerZ);
    camera.position.set(playerX, 22, playerZ + 22);
    camera.lookAt(playerX, 0, playerZ);

    const target = celdaObjetivo();
    if (target.r >= 0 && target.r < CFG.gridSize && target.c >= 0 && target.c < CFG.gridSize) {
        const wpos = gridToWorld(target.r, target.c);
        cursorMesh.position.set(wpos.x, 0.2, wpos.z);
        cursorMesh.material.color.setHex(esValido(target.r, target.c, herramienta) ? 0x22c55e : 0xef4444);
    }

    const posActual = worldToGrid(playerX, playerZ);
    const z = grid[posActual.r]?.[posActual.c];
    const lblZona =
        z === ZONA.CALLE ? 'Calle' :
        z === ZONA.VEREDA ? 'Vereda' :
        z === ZONA.SEGURA ? 'Zona Segura' : 'Manzana';
    document.getElementById('hud-zona').textContent = `Zona: ${lblZona}`;
}

(async function init() {
    cargarLocal();
    const res = await cargarPlantillaMapa();
    grid = res.grid;
    construirPlantilla3D(grid);
    sincronizarConstrucciones3D(construcciones);
    if (res.desdeOsm) avisar('map.osm cargado', true);

    let last = performance.now();
    function loop(now) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        update(dt);
        renderer.render(sceneOrCamera(), camera);
        requestAnimationFrame(loop);
    }
    function sceneOrCamera() { return renderer.info.render ? playerGroup.parent : null; }
    requestAnimationFrame(loop);
})();