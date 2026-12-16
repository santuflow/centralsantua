(() => {
  const PACK_MODELS = [
    'Bridge_N4',
    'Clinic_N1',
    'Clinic_N2',
    'Commercial_N1',
    'Commercial_N2',
    'Commercial_N3',
    'Fire_N1',
    'Fire_N2',
    'Ground_Locked_A',
    'Ground_Urban_A',
    'Light_Industry_N1',
    'Light_Industry_N2',
    'Light_Industry_N3',
    'Monument_Arch',
    'Monument_Tree',
    'Office_N1',
    'Office_N2',
    'Park_N1',
    'Park_N2',
    'Park_N3',
    'Park_N4',
    'Police_N1',
    'Police_N2',
    'Recycling_N1',
    'Recycling_N2',
    'Recycling_N3',
    'Residential_Block_N1',
    'Residential_Block_N2',
    'Residential_Block_N3',
    'Residential_N1',
    'Residential_N2',
    'Residential_N3',
    'Residential_N4',
    'School_N1',
    'School_N2',
    'Solar_N1',
    'Solar_N2',
    'Town_Hall_N1',
    'Town_Hall_N2',
    'Town_Hall_N3',
    'Transit_Station_N1',
    'Transit_Station_N2',
    'Water_Tower_N1',
    'Water_Tower_N2',
    'Wind_Turbine_N1',
    'Wind_Turbine_N2',
    'Road_Corner_N4',
    'Road_Cross_N4',
    'Road_End_N4',
    'Road_Straight_N4',
    'Road_T_N4',
    'River_Tile',
    'Rock',
    'Rock_B',
    'Tree_Dark',
    'Tree_Fresh',
    'Tree_Light',
    'Ambulance',
    'Bus',
    'Car_Blue',
    'Car_Coral',
    'Fire_Truck',
    'Freight_Truck_Blue',
    'Police_Car',
    'Recycling_Truck'
  ];

  const paths = {};
  const scales = {};
  const radii = {};

  for (const key of PACK_MODELS) {
    paths[key] = `./models/pack65/${key}.glb`;

    const isRoadOrGround =
      key.startsWith('Road_') ||
      key.startsWith('Bridge_') ||
      key.startsWith('Ground_') ||
      key === 'River_Tile';

    const isTreeOrRock =
      key.startsWith('Tree_') ||
      key.startsWith('Rock');

    // Escala inicial para probar en escena; se puede ajustar modelo por modelo
    scales[key] = isRoadOrGround ? 1.5 : isTreeOrRock ? 1.4 : 1.35;
    radii[key] = isRoadOrGround ? 0 : isTreeOrRock ? 1.8 : 4.2;
  }

  window.MarketConfig = {
    world: {
      groundSizeMeters: 2400,
      blockGridMeters: 110,
      groundColor: 0xf8fafc,
      gridLineColor: 0xe2e8f0
    },
    placement: {
      gridMeters: 2.0,
      rotationStepRad: Math.PI / 12,
      minRoadSpacing: 12.0,
      minPropSpacing: 7.0
    },
    player: {
      speed: 18,
      radius: 1.0,
      cameraHeight: 26,
      cameraBack: 30
    },
    customModels: {
      useGlbModels: true,
      list: PACK_MODELS,
      defaultKey: 'Commercial_N1',
      paths,
      scales,
      radii
    },
    storageKey: 'marketquilmes_pack65_test_v1'
  };
})();