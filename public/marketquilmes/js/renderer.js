import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import { CFG, ZONA } from './config.js';
import { gridToWorld } from './map-loader.js';
import { crearMallaConstruccion, crearSpriteEmoji, crearCartelCalle } from './models-3d.js';

export function crearEscena3D(canvas) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1120);

    const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 900);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
    dirLight.position.set(50, 90, 50);
    scene.add(dirLight);

    const baseGroup = new THREE.Group();
    const labelsGroup = new THREE.Group();
    const builtGroup = new THREE.Group();
    scene.add(baseGroup, labelsGroup, builtGroup);

    const playerGroup = new THREE.Group();
    playerGroup.add(crearSpriteEmoji(CFG.playerEmoji, 4.4, 2.3));
    scene.add(playerGroup);

    const cursorMesh = new THREE.Mesh(
        new THREE.BoxGeometry(CFG.tileSize, 0.35, CFG.tileSize),
        new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.6 })
    );
    cursorMesh.position.y = 0.25;
    scene.add(cursorMesh);

    function construirPlantilla3D(grid, callesReales = []) {
        baseGroup.clear();
        labelsGroup.clear();

        const geo = new THREE.BoxGeometry(CFG.tileSize - 0.08, 0.2, CFG.tileSize - 0.08);
        const matManzana = new THREE.MeshStandardMaterial({ color: 0x1e293b });
        const matCalle = new THREE.MeshStandardMaterial({ color: 0x334155 });
        const matVereda = new THREE.MeshStandardMaterial({ color: 0x64748b });
        const matSegura = new THREE.MeshStandardMaterial({ color: 0x1d4ed8 });

        for (let r = 0; r < CFG.gridSize; r++) {
            for (let c = 0; c < CFG.gridSize; c++) {
                const z = grid[r][c];
                const mat =
                    z === ZONA.CALLE ? matCalle :
                    z === ZONA.VEREDA ? matVereda :
                    z === ZONA.SEGURA ? matSegura : matManzana;
                const tile = new THREE.Mesh(geo, mat);
                const pos = gridToWorld(r, c);
                tile.position.set(pos.x, 0, pos.z);
                baseGroup.add(tile);
            }
        }

        // Carteles de nombres reales de calles (hasta 45 más visibles para mantener buen FPS)
        const vistos = new Set();
        let agregados = 0;
        for (const calle of callesReales) {
            if (!calle.nombre || vistos.has(calle.nombre) || !calle.puntos.length) continue;
            vistos.add(calle.nombre);
            const mid = calle.puntos[Math.floor(calle.puntos.length / 2)];
            const cartel = crearCartelCalle(calle.nombre);
            cartel.position.set(mid.x, 2.2, mid.z);
            labelsGroup.add(cartel);
            agregados++;
            if (agregados >= 45) break;
        }
    }

    function sincronizarConstrucciones3D(construcciones) {
        builtGroup.clear();
        for (const [key, item] of Object.entries(construcciones)) {
            const [r, c] = key.split(',').map(Number);
            const pos = gridToWorld(r, c);
            const mesh = crearMallaConstruccion(item.tipo);
            mesh.position.set(pos.x, 0, pos.z);
            builtGroup.add(mesh);
        }
    }

    return {
        scene,
        camera,
        renderer,
        playerGroup,
        cursorMesh,
        construirPlantilla3D,
        sincronizarConstrucciones3D
    };
}