import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import { CFG, ZONA } from './config.js';
import { gridToWorld } from './map-loader.js';
import { crearMallaConstruccion, crearSpriteEmoji } from './models-3d.js';

export function crearEscena3D(canvas) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);

    const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 800);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(40, 80, 40);
    scene.add(dirLight);

    const baseGroup = new THREE.Group();
    const builtGroup = new THREE.Group();
    scene.add(baseGroup, builtGroup);

    const playerGroup = new THREE.Group();
    playerGroup.add(crearSpriteEmoji(CFG.playerEmoji, 4.4, 2.3));
    scene.add(playerGroup);

    const cursorMesh = new THREE.Mesh(
        new THREE.BoxGeometry(CFG.tileSize, 0.3, CFG.tileSize),
        new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.55 })
    );
    cursorMesh.position.y = 0.2;
    scene.add(cursorMesh);

    function construirPlantilla3D(grid) {
        baseGroup.clear();
        const geo = new THREE.BoxGeometry(CFG.tileSize - 0.1, 0.2, CFG.tileSize - 0.1);
        const matManzana = new THREE.MeshStandardMaterial({ color: 0x1e293b });
        const matCalle = new THREE.MeshStandardMaterial({ color: 0x3f3f46 });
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