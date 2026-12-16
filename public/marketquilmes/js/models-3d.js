(() => {
  const THREE = window.THREE;

  function toon(color) {
    return new THREE.MeshToonMaterial({ color });
  }

  function buildAsphalt() {
    const g = new THREE.Group();

    const road = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 0.24, 15.5),
      toon(0x1e293b)
    );
    road.position.y = 0.12;
    road.receiveShadow = true;
    g.add(road);

    const centerLine = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.27, 13.0),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    centerLine.position.y = 0.14;
    g.add(centerLine);

    return g;
  }

  function buildStreet() {
    const g = new THREE.Group();

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(12.0, 0.22, 15.5),
      toon(0x334155)
    );
    base.position.y = 0.11;
    base.receiveShadow = true;
    g.add(base);

    const curbLeft = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.34, 15.5),
      toon(0xcbd5e1)
    );
    curbLeft.position.set(-6.1, 0.17, 0);
    curbLeft.receiveShadow = true;
    g.add(curbLeft);

    const curbRight = curbLeft.clone();
    curbRight.position.x = 6.1;
    g.add(curbRight);

    return g;
  }

  function buildShop() {
    const g = new THREE.Group();

    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 4.4, 6.2),
      toon(0xfbbf24)
    );
    walls.position.y = 2.2;
    walls.castShadow = true;
    walls.receiveShadow = true;
    g.add(walls);

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(7.5, 0.65, 1.5),
      toon(0xdc2626)
    );
    awning.position.set(0, 3.1, 3.3);
    awning.rotation.x = 0.25;
    awning.castShadow = true;
    g.add(awning);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(5.3, 2.0, 4),
      toon(0x1d4ed8)
    );
    roof.position.y = 5.4;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    g.add(roof);

    return g;
  }

  function buildHouse() {
    const g = new THREE.Group();

    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 3.9, 6.0),
      toon(0xf8fafc)
    );
    walls.position.y = 1.95;
    walls.castShadow = true;
    walls.receiveShadow = true;
    g.add(walls);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(5.1, 2.3, 4),
      toon(0xea580c)
    );
    roof.position.y = 5.05;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    g.add(roof);

    return g;
  }

  function buildTree() {
    const g = new THREE.Group();

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.65, 2.5, 8),
      toon(0x78350f)
    );
    trunk.position.y = 1.25;
    trunk.castShadow = true;
    g.add(trunk);

    const crown = new THREE.Mesh(
      new THREE.DodecahedronGeometry(2.4, 0),
      toon(0x16a34a)
    );
    crown.position.y = 3.7;
    crown.castShadow = true;
    g.add(crown);

    return g;
  }

  function buildPlayer() {
    const g = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.78, 1.8, 12),
      toon(0xe11d48)
    );
    body.position.y = 1.2;
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 14, 14),
      toon(0xfde68a)
    );
    head.position.y = 2.55;
    head.castShadow = true;
    g.add(head);

    return g;
  }

  window.MarketModels3D = {
    create(kind) {
      if (kind === 'asfalto') return buildAsphalt();
      if (kind === 'calle') return buildStreet();
      if (kind === 'negocio') return buildShop();
      if (kind === 'casa') return buildHouse();
      if (kind === 'arbol') return buildTree();
      return buildShop();
    },
    getRadius(kind) {
      if (kind === 'asfalto' || kind === 'calle') return 0;
      if (kind === 'arbol') return 1.7;
      if (kind === 'casa') return 3.9;
      return 4.2;
    },
    createPlayer: buildPlayer
  };
})();