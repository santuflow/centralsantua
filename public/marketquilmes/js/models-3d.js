import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import { CFG } from './config.js';

export function crearSpriteEmoji(emoji, size = 4.2, yOffset = 2.2) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.font = '88px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, 64, 68);

    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(size, size, 1);
    sprite.position.y = yOffset;
    return sprite;
}

export function crearCartelCalle(texto) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(16, 16, 480, 64);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, 480, 64);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(texto.slice(0, 26), 256, 48);

    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(16, 3, 1);
    sprite.position.y = 2.5;
    return sprite;
}

export function crearMallaConstruccion(tipo) {
    const group = new THREE.Group();
    const s = CFG.tileSize * 0.78;

    if (tipo === 'asfalto') {
        const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(CFG.tileSize, 0.22, CFG.tileSize),
            new THREE.MeshStandardMaterial({ color: 0x090b0f, roughness: 0.85 })
        );
        mesh.position.y = 0.12;
        group.add(mesh);
        return group;
    }

    if (tipo === 'casa') {
        const base = new THREE.Mesh(
            new THREE.BoxGeometry(s, 3.2, s),
            new THREE.MeshStandardMaterial({ color: 0xe2e8f0 })
        );
        base.position.y = 1.6;
        const techo = new THREE.Mesh(
            new THREE.ConeGeometry(s * 0.78, 2.2, 4),
            new THREE.MeshStandardMaterial({ color: 0xdc2626 })
        );
        techo.position.y = 4.3;
        techo.rotation.y = Math.PI / 4;
        group.add(base, techo);
        return group;
    }

    if (tipo === 'comercio') {
        const local = new THREE.Mesh(
            new THREE.BoxGeometry(s * 0.95, 3.8, s * 0.95),
            new THREE.MeshStandardMaterial({ color: 0x0284c7 })
        );
        local.position.y = 1.9;
        const cartel = new THREE.Mesh(
            new THREE.BoxGeometry(s * 1.02, 0.8, 0.4),
            new THREE.MeshStandardMaterial({ color: 0xf59e0b })
        );
        cartel.position.set(0, 3.4, s * 0.48);
        group.add(local, cartel);
        return group;
    }

    if (tipo === 'arbol') {
        const tronco = new THREE.Mesh(
            new THREE.CylinderGeometry(0.45, 0.6, 2.2, 8),
            new THREE.MeshStandardMaterial({ color: 0x78350f })
        );
        tronco.position.y = 1.1;
        const copa = new THREE.Mesh(
            new THREE.SphereGeometry(2.1, 10, 10),
            new THREE.MeshStandardMaterial({ color: 0x16a34a })
        );
        copa.position.y = 3.5;
        group.add(tronco, copa);
        return group;
    }

    if (tipo === 'venta') {
        const puesto = new THREE.Mesh(
            new THREE.BoxGeometry(s * 0.85, 2.2, s * 0.85),
            new THREE.MeshStandardMaterial({ color: 0x2563eb })
        );
        puesto.position.y = 1.1;
        const badge = crearSpriteEmoji('🤝', 3.4, 3.6);
        group.add(puesto, badge);
        return group;
    }

    return group;
}