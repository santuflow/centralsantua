(() => {
  const THREE = window.THREE;
  const CFG = window.MarketConfig;

  function toonMat(color) {
    return new THREE.MeshToonMaterial({ color });
  }

  function setShadows(group, cast = true, receive = true) {
    group.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = cast;
        obj.receiveShadow = receive;
      }
    });
    return group;
  }

  function isRoadOrGround(key) {
    return (
      key.startsWith('Road_') ||
      key.startsWith('Bridge_') ||
      key.startsWith('Ground_') ||
      key === 'River_Tile'
    );
  }

  function isTreeOrRock(key) {
    return key.startsWith('Tree_') || key.startsWith('Rock');
  }

  function buildFallback(key) {
    const g = new THREE.Group();

    if (isRoadOrGround(key)) {
      const road = new THREE.Mesh(
        new THREE.BoxGeometry(10.6, 0.24, 15.6),
        toonMat(0x334155)
      );
      road.position.y = 0.12;
      g.add(road);
      return setShadows(g, false, true);
    }

    if (isTreeOrRock(key)) {
      const crown = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.1, 0),
        toonMat(key.startsWith('Rock') ? 0x64748b : 0x16a34a)
      );
      crown.position.y = 2.2;
      g.add(crown);
      return setShadows(g, true, true);
    }

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(6.5, 4.0, 6.0),
      toonMat(0x3b82f6)
    );
    body.position.y = 2.0;
    g.add(body);
    return setShadows(g, true, true);
  }

  function buildPlayer() {
    const g = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.78, 1.8, 12),
      toonMat(0xe11d48)
    );
    body.position.y = 1.2;
    g.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 14, 14),
      toonMat(0xfde68a)
    );
    head.position.y = 2.55;
    g.add(head);

    return setShadows(g, true, false);
  }

  const gltfCache = new Map();
  let gltfLoader = null;

  function getLoader() {
    if (!gltfLoader && THREE.GLTFLoader) {
      gltfLoader = new THREE.GLTFLoader();
    }
    return gltfLoader;
  }

  function normalizeBaseToZero(obj) {
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    if (isFinite(box.min.y)) {
      obj.position.y -= box.min.y;
    }
  }

  function create(modelKey, onGlbLoaded) {
    const key = modelKey || (CFG.customModels && CFG.customModels.defaultKey) || 'Commercial_N1';
    const wrapper = new THREE.Group();
    wrapper.add(buildFallback(key));

    const useGlb = !!(CFG && CFG.customModels && CFG.customModels.useGlbModels);
    const url = useGlb && CFG.customModels.paths ? CFG.customModels.paths[key] : null;
    const loader = url ? getLoader() : null;

    if (!loader || !url) return wrapper;

    const applyScene = (loadedScene) => {
      const model = loadedScene.clone(true);
      const sc = (CFG.customModels.scales && CFG.customModels.scales[key]) || 1;
      model.scale.setScalar(sc);
      normalizeBaseToZero(model);
      setShadows(model, !isRoadOrGround(key), true);

      wrapper.clear();
      wrapper.add(model);
      if (typeof onGlbLoaded === 'function') onGlbLoaded(wrapper);
    };

    if (gltfCache.has(url)) {
      applyScene(gltfCache.get(url));
      return wrapper;
    }

    loader.load(
      url,
      (gltf) => {
        if (gltf && gltf.scene) {
          gltfCache.set(url, gltf.scene);
          applyScene(gltf.scene);
        }
      },
      undefined,
      () => {
        // Mantiene el fallback si falta o falla ese archivo
      }
    );

    return wrapper;
  }

  window.MarketModels3D = {
    create,
    getList() {
      return (CFG.customModels && CFG.customModels.list) || ['Commercial_N1'];
    },
    getRadius(modelKey) {
      if (CFG.customModels && CFG.customModels.radii && typeof CFG.customModels.radii[modelKey] === 'number') {
        return CFG.customModels.radii[modelKey];
      }
      return isRoadOrGround(modelKey) ? 0 : 3.8;
    },
    isRoadKind(modelKey) {
      return isRoadOrGround(modelKey);
    },
    createPlayer: buildPlayer
  };
})();