// The authored vale: regions, landmarks, roads, beacons, quests, shards, viewpoints and villagers.
// Pure data and pure lookups only, so Node's self-test can import this module without a DOM.

export const WORLD = {
  name: 'Lantern Vale',
  subtitle: 'The Sunken Bell Road',
  width: 5200,
  height: 3800,
  metersPerUnit: 0.21,
  cycleSeconds: 360,
  startDayT: 0.34,
  startPlayer: { x: 1290, y: 1698, facing: 0.35 },
  startRegion: 'emberfall',
  ferryLine: 'Where the five beacons burn, the Long Night turns into a lantern festival.',
};

export const REGIONS = [
  {
    id: 'emberfall', name: 'Emberfall Town', shortName: 'Emberfall',
    center: { x: 1210, y: 1790 }, radius: 570, terrain: 'meadow',
    color: '#8fab58', deep: '#5d8148', light: '#b7c775', mapColor: '#d9bb72', mapEdge: '#a9874e',
    icon: 'town', blurb: 'Warm tile roofs, market bells and lantern smoke at the valley gate.',
    labelAt: { x: 972, y: 2337 },
  },
  {
    id: 'sunken', name: 'Sunken Bell Lake', shortName: 'Sunken Lake',
    center: { x: 1890, y: 1690 }, radius: 570, terrain: 'shore',
    color: '#4a9690', deep: '#2c6c73', light: '#89c4b4', mapColor: '#79b7b6', mapEdge: '#467e86',
    icon: 'lake', blurb: 'A drowned belfry sleeps beneath the harbor water; gulls keep its time.',
    labelAt: { x: 1870, y: 1906 },
  },
  {
    id: 'windmill', name: 'Windmill Terraces', shortName: 'Windmills',
    center: { x: 2800, y: 1250 }, radius: 620, terrain: 'terrace',
    color: '#c0a957', deep: '#8e7e40', light: '#e0ce7b', mapColor: '#e2c56d', mapEdge: '#ae8e45',
    icon: 'windmill', blurb: 'Terraced wheat, turning sails and honey-sweet afternoon wind.',
    labelAt: { x: 3064, y: 1611 },
  },
  {
    id: 'mistpine', name: 'Mistpine Forest', shortName: 'Mistpine',
    center: { x: 3090, y: 2270 }, radius: 760, terrain: 'forest',
    color: '#3f7258', deep: '#254b43', light: '#6f9d68', mapColor: '#5d9070', mapEdge: '#3b6654',
    icon: 'forest', blurb: 'Blue pines, drifting cloud-shadow and a silver-green hush after rain.',
    labelAt: { x: 3199, y: 2718 },
  },
  {
    id: 'sunscar', name: 'Sunscar Ruins', shortName: 'Sunscar',
    center: { x: 3750, y: 2720 }, radius: 690, terrain: 'desert',
    color: '#c28d58', deep: '#91613f', light: '#e1b477', mapColor: '#d9a064', mapEdge: '#9d6b45',
    icon: 'ruin', blurb: 'Broken aqueduct arches cross the amber waste where the old bell tower fell.',
    labelAt: { x: 4454, y: 3284 },
  },
  {
    id: 'frostcap', name: 'Frostcap Mountain', shortName: 'Frostcap',
    center: { x: 3400, y: 580 }, radius: 1040, terrain: 'snow',
    color: '#c6d9dc', deep: '#7fa1af', light: '#edf4ef', mapColor: '#bfd3d7', mapEdge: '#7e9da8',
    icon: 'mountain', blurb: 'Wind-carved ridges and the frozen crown that catches the first and last sun.',
    labelAt: { x: 3064, y: 306 },
  },
  {
    id: 'marsh', name: 'Lantern Marsh', shortName: 'Lantern Marsh',
    center: { x: 1480, y: 2960 }, radius: 630, terrain: 'marsh',
    color: '#527c61', deep: '#2d514b', light: '#84a278', mapColor: '#6d9278', mapEdge: '#486755',
    icon: 'lantern', blurb: 'Plank paths stitch dark pools together; at dusk the reeds fill with fireflies.',
    labelAt: { x: 1157, y: 3296 },
  },
];

export const LAKE = { x: 1870, y: 1690, rx: 420, ry: 270, name: 'Sunken Bell Lake', deep: 0.72 };

// The main river leaves the lake at Bellwash Bridge, curls through the marsh, then breaks the desert.
export const RIVER = {
  width: 31,
  name: 'The Bellwash',
  points: [
    { x: 1580, y: 1935 }, { x: 1510, y: 2005 }, { x: 1400, y: 2088 }, { x: 1260, y: 2190 },
    { x: 1200, y: 2315 }, { x: 1232, y: 2445 }, { x: 1335, y: 2578 }, { x: 1425, y: 2695 },
    { x: 1485, y: 2828 }, { x: 1565, y: 2978 }, { x: 1750, y: 3112 }, { x: 1920, y: 3150 },
    { x: 2070, y: 3165 }, { x: 2300, y: 3100 }, { x: 2570, y: 3200 }, { x: 2900, y: 3220 },
    { x: 3200, y: 3140 }, { x: 3420, y: 3020 }, { x: 3560, y: 2850 }, { x: 3610, y: 2660 },
    { x: 3800, y: 2590 }, { x: 3940, y: 2630 }, { x: 4070, y: 2760 }, { x: 4300, y: 2880 }, { x: 4560, y: 2800 },
  ],
};

export const MARSH_POOLS = [
  { x: 1325, y: 2790, rx: 95, ry: 58 }, { x: 1630, y: 2795, rx: 130, ry: 68 },
  { x: 1785, y: 2950, rx: 120, ry: 72 }, { x: 1600, y: 3000, rx: 135, ry: 72 },
  { x: 1390, y: 3040, rx: 105, ry: 64 }, { x: 2120, y: 2890, rx: 95, ry: 55 },
  { x: 1850, y: 3220, rx: 120, ry: 68 }, { x: 1170, y: 2900, rx: 80, ry: 50 },
  { x: 1980, y: 2860, rx: 72, ry: 42 }, { x: 1280, y: 3110, rx: 88, ry: 52 },
];

export const BRIDGES = [
  { id: 'bellwash', name: 'Bellwash Bridge', x: 1588, y: 1938, angle: 0.556, length: 150, width: 82, kind: 'stone', road: true },
  { id: 'fen-road', name: 'Fen Gate Bridge', x: 1208, y: 2324, angle: 1.273, length: 132, width: 80, kind: 'timber', road: true },
  { id: 'marsh-cross', name: 'Reedlight Span', x: 1908, y: 3134, angle: 0.636, length: 146, width: 86, kind: 'timber', road: false },
  { id: 'mistpine-span', name: 'Mistpine Span', x: 3670, y: 2638, angle: 0.644, length: 140, width: 84, kind: 'stone', road: false },
  { id: 'sunscar-cross', name: 'Sunscar Span', x: 3796, y: 2602, angle: 0.983, length: 148, width: 90, kind: 'stone', road: false },
];

export const BOARDWALKS = [
  {
    id: 'lantern-boardwalk', name: 'Lantern Boardwalk', width: 28,
    points: [
      { x: 1260, y: 2520 }, { x: 1420, y: 2690 }, { x: 1510, y: 2820 }, { x: 1660, y: 2900 },
      { x: 1780, y: 2990 }, { x: 1930, y: 3130 }, { x: 2090, y: 3060 }, { x: 2240, y: 3010 },
    ],
  },
  {
    id: 'firefly-loop', name: 'Firefly Loop', width: 24,
    points: [
      { x: 1510, y: 2820 }, { x: 1450, y: 2920 }, { x: 1530, y: 2990 },
      { x: 1660, y: 2960 }, { x: 1730, y: 2890 }, { x: 1660, y: 2900 },
    ],
  },
];

export const WHEAT_FIELDS = [
  { x: 2350, y: 1325, w: 300, h: 126, angle: 0.10, tone: 0 },
  { x: 2770, y: 1205, w: 390, h: 150, angle: -0.06, tone: 1 },
  { x: 2970, y: 1390, w: 300, h: 135, angle: 0.05, tone: 0 },
  { x: 2530, y: 1495, w: 230, h: 110, angle: 0.08, tone: 2 },
  { x: 3170, y: 1190, w: 280, h: 120, angle: 0.02, tone: 1 },
];

export const MOUNTAIN_PEAKS = [
  { x: 2388, y: 1084, scale: 1.08, variant: 1, sortY: 842 },
  { x: 2505, y: 1112, scale: 1.32, variant: 0, sortY: 880 },
  { x: 2780, y: 1000, scale: 1.66, variant: 1, sortY: 820 },
  { x: 3080, y: 930, scale: 1.95, variant: 2, sortY: 760 },
  { x: 3440, y: 840, scale: 2.05, variant: 0, sortY: 700 },
  { x: 3800, y: 790, scale: 1.92, variant: 1, sortY: 660 },
  { x: 4150, y: 770, scale: 1.86, variant: 2, sortY: 640 },
  { x: 4480, y: 850, scale: 1.72, variant: 0, sortY: 700 },
  { x: 4770, y: 980, scale: 1.48, variant: 1, sortY: 800 },
];

export const BEACONS = [
  {
    id: 'harbor', name: 'Harbor Beacon', shortName: 'Harbor', x: 2350, y: 1534,
    landmarkId: 'bellwake-lighthouse', npcId: 'maren', region: 'sunken', icon: 'lighthouse',
    glow: '#ffd777', ink: '#c95d3e', order: 0,
  },
  {
    id: 'gildermill', name: 'Mill Beacon', shortName: 'Mill', x: 2150, y: 1196,
    landmarkId: 'gildermill', npcId: 'bram', region: 'windmill', icon: 'windmill',
    glow: '#ffd36b', ink: '#c07d38', order: 1,
  },
  {
    id: 'marsh', name: 'Marsh Beacon', shortName: 'Marsh', x: 1510, y: 2850,
    landmarkId: 'lantern-marsh', npcId: 'nia', region: 'marsh', icon: 'lantern',
    glow: '#ffdc75', ink: '#4e8d72', order: 2,
  },
  {
    id: 'frostcap', name: 'Frost Beacon', shortName: 'Frost', x: 4120, y: 742,
    landmarkId: 'frostcap-crown', npcId: 'elska', region: 'frostcap', icon: 'mountain',
    glow: '#ffe09a', ink: '#5b8fa6', order: 3,
  },
  {
    id: 'ruins', name: 'Ruin Beacon', shortName: 'Ruin', x: 3720, y: 2700,
    landmarkId: 'sunscar-aqueduct', npcId: 'tavi', region: 'sunscar', icon: 'ruin',
    glow: '#ffc86a', ink: '#a2603d', order: 4,
  },
];

export const LANDMARKS = [
  { id: 'emberfall-market', name: 'Emberfall Market', shortName: 'Market', icon: 'market', region: 'emberfall', x: 1230, y: 1798, labelAt: { x: 1243, y: 2066 }, major: true, blurb: 'Copper awnings, cider steam and the town bell.' },
  { id: 'starwatch-overlook', name: 'Starwatch Overlook', shortName: 'Starwatch', icon: 'view', region: 'emberfall', x: 1318, y: 1492, labelAt: { x: 1218, y: 1328 }, major: false, blurb: 'The whole southern vale opens from this windy hill.' },
  { id: 'sunken-bell-lake', name: 'Sunken Bell Lake', shortName: 'The Lake', icon: 'lake', region: 'sunken', x: 1870, y: 1690, labelAt: { x: 1575, y: 1709 }, major: true, blurb: 'Its drowned bell is said to ring when five fires wake.' },
  { id: 'sunken-harbor', name: 'Bellwake Harbor', shortName: 'Harbor', icon: 'anchor', region: 'sunken', x: 2338, y: 1717, labelAt: { x: 2609, y: 1980 }, major: true, blurb: 'Fishing boats, salt crates and the three festival bells.' },
  { id: 'bellwake-lighthouse', name: 'Bellwake Lighthouse', shortName: 'Lighthouse', icon: 'lighthouse', region: 'sunken', x: 2350, y: 1538, labelAt: { x: 2559, y: 1365 }, major: true, blurb: 'A cream-and-coral tower watching over the harbor mouth.' },
  { id: 'gildermill', name: 'Gildermill', shortName: 'Gildermill', icon: 'windmill', region: 'windmill', x: 2150, y: 1206, labelAt: { x: 1809, y: 1131 }, major: true, blurb: 'The great mill above the terraces; its beacon waits in the hub.' },
  { id: 'goldenwind', name: 'Goldenwind Mill', shortName: 'Goldenwind', icon: 'windmill', region: 'windmill', x: 2870, y: 1110, labelAt: { x: 3236, y: 1069 }, major: false, blurb: 'A newer mill that turns with the mountain wind.' },
  { id: 'frostchapel', name: 'Chapel of First Frost', shortName: 'Frost Chapel', icon: 'shrine', region: 'frostcap', x: 2240, y: 1015, labelAt: { x: 2467, y: 885 }, major: true, blurb: 'A snowbound waychapel at the western stairs of Frostcap.' },
  { id: 'frostcap-crown', name: 'Frostcap Crown', shortName: 'Frost Crown', icon: 'mountain', region: 'frostcap', x: 4124, y: 742, labelAt: { x: 4122, y: 959 }, major: true, blurb: 'The high shrine where winter wind is kept in stone lanterns.' },
  { id: 'mistpine-heart', name: 'Mistpine Heart', shortName: 'Mistpine Heart', icon: 'tree', region: 'mistpine', x: 3070, y: 2210, labelAt: { x: 3064, y: 2004 }, major: true, blurb: 'An elder mistpine older than any road in the vale.' },
  { id: 'sunscar-aqueduct', name: 'Broken Aqueduct', shortName: 'Aqueduct', icon: 'arch', region: 'sunscar', x: 3650, y: 2528, labelAt: { x: 3999, y: 2558 }, major: true, blurb: 'Sun-scorched arches that once carried snowmelt to the city.' },
  { id: 'sunscar-bell', name: 'Sunscar Bell Tower', shortName: 'Bell Tower', icon: 'bell', region: 'sunscar', x: 3726, y: 2734, labelAt: { x: 3999, y: 2927 }, major: false, blurb: 'The leaning bell tower of the old desert city.' },
  { id: 'lantern-marsh', name: 'Lantern Marsh Shrine', shortName: 'Marsh Shrine', icon: 'lantern', region: 'marsh', x: 1510, y: 2852, labelAt: { x: 1095, y: 2780 }, major: true, blurb: 'A ring of hanging lanterns above the black marsh water.' },
  { id: 'bee-meadow', name: 'Cloverhive Meadow', shortName: 'Cloverhive', icon: 'hive', region: 'emberfall', x: 1020, y: 1982, labelAt: { x: 621, y: 2054 }, major: false, blurb: 'Golden hives tucked into a meadow of clover and poppies.' },
];

export const VIEWPOINTS = [
  { id: 'starwatch', name: 'Starwatch Overlook', region: 'emberfall', x: 1310, y: 1480, blurb: 'Emberfall Town and the lake open below like a lantern-lit map.' },
  { id: 'bellwake', name: 'Bellwake Terrace', region: 'sunken', x: 2370, y: 1486, blurb: 'The lighthouse keeps its long watch over the sunken bells.' },
  { id: 'gildermill', name: 'Gildermill Rise', region: 'windmill', x: 2110, y: 1160, blurb: 'Wheat terraces roll eastward like combed gold.' },
  { id: 'froststeps', name: 'Frostcap Steps', region: 'frostcap', x: 2196, y: 946, blurb: 'Snow wind pours through the chapel arch, cold and clean.' },
  { id: 'mistpine', name: 'Mistpine Cathedral', region: 'mistpine', x: 3092, y: 2150, blurb: 'Light falls in green columns between the ancient pines.' },
  { id: 'sunscar', name: 'Sunscar Arch', region: 'sunscar', x: 3592, y: 2448, blurb: 'The broken aqueduct throws long ribs across the sand.' },
  { id: 'marsh', name: 'Lantern Boardwalk', region: 'marsh', x: 1580, y: 2898, blurb: 'Fireflies stitch gold threads between the reeds.' },
  { id: 'honeydown', name: 'Honeydown Ridge', region: 'windmill', x: 2800, y: 1048, blurb: 'Five terraces, three mills and the snow line beyond.' },
];

export const SHARDS = [
  { id: 'dawnshard', name: 'Dawnshard', x: 1830, y: 1370, region: 'sunken', hint: 'On the grassy rise north of the lake.' },
  { id: 'lakeshimmer', name: 'Lakeshimmer', x: 1452, y: 1595, region: 'emberfall', hint: 'Beside the western lake path.' },
  { id: 'harbor-spark', name: 'Harbor Spark', x: 2475, y: 1515, region: 'sunken', hint: 'Behind the lighthouse on the eastern rock.' },
  { id: 'milltide', name: 'Milltide', x: 2245, y: 1140, region: 'windmill', hint: 'In the first wheat terrace.' },
  { id: 'frostprism', name: 'Frostprism', x: 2305, y: 955, region: 'frostcap', hint: 'Behind the Chapel of First Frost.' },
  { id: 'highfire', name: 'Highfire', x: 3215, y: 735, region: 'frostcap', hint: 'Above the high mountain pass.' },
  { id: 'crownstar', name: 'Crownstar', x: 4200, y: 690, region: 'frostcap', hint: 'East of Frostcap Crown.' },
  { id: 'mossshade', name: 'Mossshade', x: 3150, y: 2160, region: 'mistpine', hint: 'Near the elder mistpine.' },
  { id: 'fenlight', name: 'Fenlight', x: 1260, y: 2980, region: 'marsh', hint: 'On the far western edge of the marsh.' },
  { id: 'reedflutter', name: 'Reedflutter', x: 2270, y: 2935, region: 'marsh', hint: 'Among the reeds east of the boardwalk.' },
  { id: 'aqueduct-tear', name: 'Aqueduct Tear', x: 3420, y: 2445, region: 'forest', hint: 'In the pines below the broken arches.' },
  { id: 'sunscar-relic', name: 'Sunscar Relic', x: 3950, y: 2855, region: 'sunscar', hint: 'South of the leaning bell tower.' },
];

export const NAV_NODES = {
  town_steps: { x: 1330, y: 1510, name: 'Starwatch Steps', region: 'emberfall' },
  town_north: { x: 1295, y: 1630, name: 'North Gate', region: 'emberfall' },
  town: { x: 1220, y: 1760, name: 'Emberfall', region: 'emberfall' },
  town_east: { x: 1440, y: 1840, name: 'Lantern Row', region: 'emberfall' },
  town_south: { x: 1140, y: 2130, name: 'Marsh Gate', region: 'emberfall' },
  coast_1: { x: 1730, y: 2020, name: 'Bellwash Bridge', region: 'sunken' },
  coast_s: { x: 1680, y: 2175, name: 'Woodcutter\'s Cut', region: 'emberfall' },
  coast_2: { x: 2050, y: 2035, name: 'Willow Bend', region: 'sunken' },
  harbor_south: { x: 2280, y: 1885, name: 'Harbor South', region: 'sunken' },
  harbor: { x: 2335, y: 1718, name: 'Bellwake Harbor', region: 'sunken' },
  lighthouse: { x: 2340, y: 1570, name: 'Lighthouse Steps', region: 'sunken' },
  hill_east: { x: 1710, y: 1430, name: 'Terrace Road', region: 'emberfall' },
  gildermill: { x: 2130, y: 1260, name: 'Gildermill', region: 'windmill' },
  mill_north: { x: 2430, y: 1150, name: 'Miller\'s Rise', region: 'windmill' },
  frost_chapel: { x: 2260, y: 1040, name: 'First Frost Chapel', region: 'frostcap' },
  frost_ridge: { x: 2700, y: 960, name: 'Frost Ridge', region: 'frostcap' },
  frost_high: { x: 3190, y: 840, name: 'Frostcap High Pass', region: 'frostcap' },
  frost_pass: { x: 3660, y: 760, name: 'Windward Pass', region: 'frostcap' },
  frost_crown: { x: 4090, y: 790, name: 'Frostcap Crown', region: 'frostcap' },
  frost_south: { x: 4020, y: 1230, name: 'Windward Descent', region: 'frostcap' },
  ridge_mid: { x: 3940, y: 1760, name: 'Sunscar Ridge', region: 'frostcap' },
  sunscar_way: { x: 3890, y: 2350, name: 'Aqueduct Overlook', region: 'sunscar' },
  forest_north: { x: 3460, y: 1950, name: 'Mistpine Gate', region: 'mistpine' },
  forest_center: { x: 3070, y: 2240, name: 'Mistpine Heart', region: 'mistpine' },
  forest_east: { x: 3490, y: 2500, name: 'Old Pines', region: 'mistpine' },
  ruins_north: { x: 3690, y: 2650, name: 'Aqueduct Foot', region: 'sunscar' },
  ruins: { x: 3730, y: 2740, name: 'Sunscar Ruins', region: 'sunscar' },
  woodcut: { x: 2170, y: 2260, name: 'Woodcutter\'s Clearing', region: 'mistpine' },
  marsh_w: { x: 1260, y: 2520, name: 'Fen Approach', region: 'marsh' },
  marsh_north: { x: 1420, y: 2690, name: 'Lantern Boardwalk', region: 'marsh' },
  marsh: { x: 1510, y: 2820, name: 'Marsh Shrine', region: 'marsh' },
  marsh_east_bridge: { x: 1930, y: 3130, name: 'Reedlight Span', region: 'marsh' },
  marsh_east: { x: 2240, y: 3010, name: 'Fen East', region: 'marsh' },
  ruins_south: { x: 2800, y: 2900, name: 'Aqueduct Road', region: 'sunscar' },
  ruins_w: { x: 3450, y: 2810, name: 'Broken Mile', region: 'sunscar' },
};

export const NAV_EDGE_ROWS = [
  ['town_steps', 'town_north', 'road', 'Hill Road'],
  ['town_north', 'town', 'road', 'High Street'],
  ['town', 'town_east', 'road', 'Lantern Row'],
  ['town', 'town_south', 'road', 'Fen Gate'],
  ['town_east', 'coast_1', 'road', 'Coast Road', 'bellwash'],
  ['coast_1', 'coast_2', 'road', 'Coast Road'],
  ['coast_2', 'harbor_south', 'road', 'Harbor Bend'],
  ['harbor_south', 'harbor', 'road', 'Harbor Lane'],
  ['harbor', 'lighthouse', 'road', 'Lighthouse Steps'],
  ['coast_1', 'coast_s', 'forest', 'Woodcutter\'s Cut'],
  ['coast_s', 'woodcut', 'forest', 'Mistpine Shortcut'],
  ['woodcut', 'forest_center', 'forest', 'Mistpine Shortcut'],
  ['harbor_south', 'woodcut', 'forest', 'Gull\'s Trail'],
  ['town_steps', 'hill_east', 'road', 'Terrace Road'],
  ['hill_east', 'gildermill', 'road', 'Gildermill Road'],
  ['gildermill', 'mill_north', 'road', 'Miller\'s Rise'],
  ['mill_north', 'frost_chapel', 'pass', 'Chapel Steps'],
  ['frost_chapel', 'frost_ridge', 'pass', 'High Pass'],
  ['frost_ridge', 'frost_high', 'pass', 'High Pass'],
  ['frost_high', 'frost_pass', 'pass', 'High Pass'],
  ['frost_pass', 'frost_crown', 'pass', 'Crown Trail'],
  ['frost_pass', 'frost_south', 'pass', 'Windward Descent'],
  ['frost_south', 'ridge_mid', 'pass', 'Ridge Road'],
  ['ridge_mid', 'sunscar_way', 'pass', 'Sunscar Ascent'],
  ['sunscar_way', 'ruins_north', 'pass', 'Aqueduct Descent', 'sunscar-cross'],
  ['ruins_north', 'ruins', 'road', 'Aqueduct Road'],
  ['ridge_mid', 'forest_north', 'forest', 'Mistpine Track'],
  ['forest_north', 'forest_center', 'forest', 'Mistpine Track'],
  ['forest_center', 'forest_east', 'forest', 'Mistpine Track'],
  ['forest_east', 'ruins_north', 'forest', 'Ruin Approach', 'mistpine-span'],
  ['town_south', 'marsh_w', 'road', 'Fen Road', 'fen-road'],
  ['marsh_w', 'marsh_north', 'marsh', 'Reed Way'],
  ['marsh_north', 'marsh', 'marsh', 'Lantern Boardwalk'],
  ['marsh', 'marsh_east_bridge', 'marsh', 'Lantern Boardwalk', 'marsh-cross'],
  ['marsh_east_bridge', 'marsh_east', 'marsh', 'Old Fen Causeway'],
  ['marsh_east', 'ruins_south', 'marsh', 'Reed Trail'],
  ['ruins_south', 'ruins_w', 'road', 'Aqueduct Road'],
  ['ruins_w', 'ruins', 'road', 'Aqueduct Road'],
];

export const NAV_EDGES = NAV_EDGE_ROWS.map(([from, to, kind, name, bridge = null], index) => {
  const a = NAV_NODES[from];
  const b = NAV_NODES[to];
  return {
    id: `edge-${index}`, index, from, to, a, b, kind, name, bridge,
    length: Math.hypot(b.x - a.x, b.y - a.y),
    shortcut: kind === 'forest' || name.includes('Shortcut'),
  };
});

export const BIRD_FLOCKS = [
  { x: 1740, y: 1460, count: 9, spread: 120, speed: 26, dir: 0.25 },
  { x: 2960, y: 1810, count: 7, spread: 90, speed: 22, dir: -0.4 },
];

function person(id, name, role, region, home, waypoints, palette, extra = {}) {
  return {
    id, name, role, region, home, waypoints, palette,
    walkSpeed: extra.walkSpeed ?? 28,
    pauseMin: extra.pauseMin ?? 1.8,
    pauseMax: extra.pauseMax ?? 4.5,
    questRole: extra.questRole ?? null,
    hat: extra.hat ?? palette.hat ?? 'none',
    accessory: extra.accessory ?? palette.accessory ?? 'none',
    lines: extra.lines ?? ['The lanterns look hopeful tonight, keeper.'],
    questLines: extra.questLines ?? {},
    build: extra.build ?? palette.build ?? 'normal',
  };
}

export const NPCS = [
  person('maren', 'Maren', 'Harbor Keeper', 'sunken', { x: 2345, y: 1660 },
    [{ x: 2345, y: 1660 }, { x: 2368, y: 1752 }, { x: 2330, y: 1760 }],
    { skin: '#d99d72', hair: '#d8d2c0', outfit: '#2c6674', accent: '#e7c267', hat: 'kerchief', accessory: 'scarf', build: 'stout' },
    {
      questRole: 'harbor', walkSpeed: 20, pauseMin: 3, pauseMax: 6,
      lines: ['The lake keeps every lantern we ever floated on it.', 'Watch the gulls when the wind turns — they know a storm before we do.'],
      questLines: {
        talk: ['The Long Night is nearly here, Wren. Bellwake\'s flame has slept for a whole year.', 'Climb the lighthouse stair and wake it. The harbor will answer with every lamp on the water.'],
        after: ['Look at that gold on the lake. One lantern down, four to go.'],
      },
    }),
  person('bram', 'Bram', 'Miller of Gildermill', 'windmill', { x: 2062, y: 1322 },
    [{ x: 2062, y: 1322 }, { x: 2008, y: 1346 }, { x: 2088, y: 1304 }],
    { skin: '#c88f68', hair: '#7a4c32', outfit: '#8b5d36', accent: '#f0cc72', hat: 'cap', accessory: 'apron', build: 'stout' },
    {
      questRole: 'gildermill', walkSpeed: 23, pauseMin: 2.4, pauseMax: 5,
      lines: ['A good wind is worth two strong oxen, and kinder to the wheat.', 'If you see Mira, tell her the festival ovens are lit.'],
      questLines: {
        talk: ['Gildermill\'s sails turn, but the mill beacon is cold as a stone.', 'Say the word and I\'ll open the brazier. Touch your lantern to it when you are ready.'],
        after: ['Hear that? The whole terrace hums when the mill fire is up.'],
      },
    }),
  person('nia', 'Nia', 'Marsh Warden', 'marsh', { x: 1552, y: 2878 },
    [{ x: 1552, y: 2878 }, { x: 1610, y: 2860 }, { x: 1488, y: 2808 }],
    { skin: '#8e6148', hair: '#263d35', outfit: '#355d4e', accent: '#f1bc62', hat: 'hood', accessory: 'satchel', build: 'slim' },
    {
      questRole: 'marsh', walkSpeed: 18, pauseMin: 2.5, pauseMax: 5.5,
      lines: ['The boards sing under your boots. That is how the marsh says hello.', 'Do not chase fireflies into the water. They always come back.'],
      questLines: {
        talk: ['The marsh answers a steady lantern. Walk the boards, keeper.', 'Wake our shrine and the fireflies will follow you all the way home.'],
        after: ['Three flames now. The reeds are brighter already.'],
      },
    }),
  person('elska', 'Elska', 'Frost Warden', 'frostcap', { x: 4090, y: 824 },
    [{ x: 4090, y: 824 }, { x: 4052, y: 870 }, { x: 4132, y: 852 }],
    { skin: '#e7b895', hair: '#f2ead9', outfit: '#4f7d93', accent: '#ffe2a0', hat: 'beanie', accessory: 'scarf', build: 'normal' },
    {
      questRole: 'frostcap', walkSpeed: 18, pauseMin: 3, pauseMax: 6,
      lines: ['Frostcap wind can steal the breath from a runner. Keep to the pass.', 'Snow remembers footsteps until the thaw. Tread kindly.'],
      questLines: {
        talk: ['You came up through the cold. Good. The crown shrine must not stay dark.', 'Give the frost beacon your flame, and I will keep watch until dawn.'],
        after: ['The high snows glow like a second sunrise.'],
      },
    }),
  person('tavi', 'Tavi', 'Ruin Scholar', 'sunscar', { x: 3690, y: 2792 },
    [{ x: 3690, y: 2792 }, { x: 3645, y: 2820 }, { x: 3730, y: 2840 }],
    { skin: '#b47b55', hair: '#362932', outfit: '#a86442', accent: '#f3ca76', hat: 'wide', accessory: 'satchel', build: 'slim' },
    {
      questRole: 'ruins', walkSpeed: 21, pauseMin: 2.6, pauseMax: 5.2,
      lines: ['These arches carried snowmelt once. Now they carry shadows.', 'The old bell only rings when the aqueduct flame wakes.'],
      questLines: {
        talk: ['Sunscar\'s bell tower has waited under the broken arches for a hundred summers.', 'Light the aqueduct flame. Let the old stones remember morning.'],
        after: ['Every arch is ruddy with firelight. Thank you, keeper.'],
      },
    }),
  person('orla', 'Orla', 'Beekeeper', 'emberfall', { x: 1030, y: 1962 },
    [{ x: 1030, y: 1962 }, { x: 1092, y: 1988 }, { x: 980, y: 2010 }],
    { skin: '#f0c29d', hair: '#b96a38', outfit: '#d3a446', accent: '#fff0ba', hat: 'straw', accessory: 'apron', build: 'normal' },
    {
      questRole: 'honey', walkSpeed: 24, pauseMin: 2.2, pauseMax: 4.2,
      lines: ['Cloverhive bees are gentle today. They like your lantern.', 'A spoonful of star-honey keeps a keeper warm through the longest night.'],
      questLines: {
        pickup: ['Oh, perfect timing! Carry this jar of star-honey to Mira at Gildermill.', 'Mind the bumps — it is still warm from the hive.'],
        deliver: ['The honey is still warm. Straight to Mira at Gildermill, please!'],
        done: ['The bees are humming your name, Wren.'],
      },
    }),
  person('mira', 'Mira', 'Baker of Gildermill', 'windmill', { x: 1988, y: 1310 },
    [{ x: 1988, y: 1310 }, { x: 2022, y: 1334 }, { x: 2078, y: 1300 }],
    { skin: '#e2ab84', hair: '#5a352e', outfit: '#b65d4e', accent: '#ffe4ad', hat: 'kerchief', accessory: 'apron', build: 'normal' },
    {
      walkSpeed: 24, pauseMin: 2.2, pauseMax: 4.2,
      lines: ['Honeycakes for the festival! I need a dozen eggs and twice the patience.', 'Smell that? Cinnamon, wheat and a little woodsmoke.'],
      questLines: {
        deliver: ['Star-honey! I will have honeycakes on every festival table.', 'Thank you, Wren. Take this warm bun for the road!'],
        done: ['The first tray is almost ready. You can smell it from the road.'],
      },
    }),
  person('pim', 'Pim', 'Bellkeeper', 'sunken', { x: 2355, y: 1808 },
    [{ x: 2355, y: 1808 }, { x: 2405, y: 1764 }, { x: 2318, y: 1804 }],
    { skin: '#d6a17d', hair: '#353735', outfit: '#5c6577', accent: '#efb95c', hat: 'cap', accessory: 'scarf', build: 'slim' },
    {
      questRole: 'bells', walkSpeed: 22, pauseMin: 2.4, pauseMax: 5,
      lines: ['The harbor bells have a strict order: Dawn, then Gullsong, then Longtide.', 'A bell rung out of turn just sounds lonely.'],
      questLines: {
        start: ['The harbor bells have a strict order: Dawn Bell first, then Gullsong, then Longtide.', 'Ring them in that order and the whole harbor will join the festival.'],
        progress: ['Dawn, then Gullsong, then Longtide. Keep the round steady!'],
        done: ['A perfect round! Every boat in the harbor knows the festival has begun.'],
      },
    }),
  person('tosco', 'Tosco', 'Town Crier', 'emberfall', { x: 1228, y: 1818 },
    [{ x: 1228, y: 1818 }, { x: 1164, y: 1802 }, { x: 1270, y: 1856 }, { x: 1196, y: 1888 }],
    { skin: '#c98d64', hair: '#6b3b2c', outfit: '#b64f3f', accent: '#ffe3a2', hat: 'wide', accessory: 'satchel', build: 'stout' },
    {
      walkSpeed: 31, pauseMin: 1.4, pauseMax: 3.2,
      lines: ['Hear ye! The Long Night festival begins when five beacons burn!', 'Fresh cider by the clockhouse! Warm buns by the market stalls!', 'Have you met the keeper? Lantern swinging, boots ready — that is our Wren!'],
    }),
  person('linde', 'Linde', 'Clockhouse Innkeeper', 'emberfall', { x: 1112, y: 1748 },
    [{ x: 1112, y: 1748 }, { x: 1116, y: 1820 }, { x: 1020, y: 1878 }],
    { skin: '#e5b18b', hair: '#7f4835', outfit: '#6f4c70', accent: '#f7d27f', hat: 'kerchief', accessory: 'apron', build: 'normal' },
    {
      walkSpeed: 25, pauseMin: 2, pauseMax: 4.5,
      lines: ['Beds are full, soup is hot, and the kettle is singing.', 'You can see the whole vale from the Starwatch steps, you know.'],
    }),
  person('jory', 'Jory', 'Fisher', 'sunken', { x: 2318, y: 1700 },
    [{ x: 2318, y: 1700 }, { x: 2224, y: 1698 }, { x: 2300, y: 1660 }],
    { skin: '#b37b56', hair: '#4c4a45', outfit: '#3f7b72', accent: '#f1ce83', hat: 'straw', accessory: 'scarf', build: 'slim' },
    {
      walkSpeed: 23, pauseMin: 2.5, pauseMax: 6,
      lines: ['The fish are quiet today. They can feel the festival coming.', 'If you hear a bell under the water, that is only the old lake keeping time.'],
    }),
  person('sena', 'Sena', 'Cartwright', 'emberfall', { x: 1455, y: 1902 },
    [{ x: 1455, y: 1902 }, { x: 1490, y: 1962 }, { x: 1395, y: 1942 }],
    { skin: '#9b6a4a', hair: '#252323', outfit: '#4c6a7d', accent: '#f0b75a', hat: 'cap', accessory: 'satchel', build: 'normal' },
    {
      walkSpeed: 26, pauseMin: 2, pauseMax: 4.2,
      lines: ['The sail-cart loves a good road. Off the road she wallows like a boat in porridge.', 'Press F by a cart to hop aboard. Lean into the turns and let her drift a little!'],
    }),
  person('hollis', 'Hollis', 'Shepherd', 'emberfall', { x: 1530, y: 2210 },
    [{ x: 1530, y: 2210 }, { x: 1580, y: 2240 }, { x: 1500, y: 2250 }],
    { skin: '#d39c75', hair: '#9a6e45', outfit: '#6e7f5a', accent: '#f6e1a6', hat: 'wide', accessory: 'satchel', build: 'stout' },
    {
      questRole: 'sheep', walkSpeed: 22, pauseMin: 2.4, pauseMax: 5,
      lines: ['The flock knows my whistle, but three woolly wanderers have ignored it today.', 'Lambs are all grass and curiosity — check near Starwatch, Mistpine and the wheat.'],
      questLines: {
        start: ['Three lambs wandered off — Clover near Starwatch, Pebble in Mistpine, Biscuit down in the wheat.', 'Find each one and give a gentle word. They will follow you home.'],
        progress: ['Check the hill above town, the forest clearing and the wheat terraces.'],
        done: ['All three safe! You have a shepherd\'s patience, Wren.'],
      },
    }),
  person('fen', 'Fen', 'Mushroom Forager', 'mistpine', { x: 2970, y: 2160 },
    [{ x: 2970, y: 2160 }, { x: 3002, y: 2238 }, { x: 2916, y: 2246 }],
    { skin: '#b98662', hair: '#4a392d', outfit: '#55734c', accent: '#e7c77c', hat: 'hood', accessory: 'satchel', build: 'slim' },
    {
      walkSpeed: 20, pauseMin: 2.8, pauseMax: 6,
      lines: ['Rain makes the mistcaps pop up overnight. Mind the puddles.', 'The elder mistpine at the forest heart is older than the town bell.'],
    }),
  person('pip', 'Pip', 'Lighthouse Apprentice', 'sunken', { x: 2372, y: 1588 },
    [{ x: 2372, y: 1588 }, { x: 2320, y: 1608 }, { x: 2358, y: 1618 }],
    { skin: '#edc09b', hair: '#c06e3f', outfit: '#cc7653', accent: '#ffe8ae', hat: 'beanie', accessory: 'scarf', build: 'slim' },
    {
      walkSpeed: 33, pauseMin: 1.1, pauseMax: 2.8,
      lines: ['I polished every pane on the lighthouse today! Well... almost every pane.', 'Maren says the beacon can be seen from Frostcap when the air is clear.'],
    }),
];

export const MAIN_QUESTS = [
  {
    id: 'harbor', beaconId: 'harbor', npcId: 'maren', landmarkId: 'bellwake-lighthouse', region: 'sunken',
    title: 'Light the Harbor Beacon', shortTitle: 'Harbor Beacon', icon: 'lighthouse',
    reward: 'Tide Charm — lantern glow reaches a little farther',
    arrival: 'Bellwake Lighthouse blazes over the lake.',
  },
  {
    id: 'gildermill', beaconId: 'gildermill', npcId: 'bram', landmarkId: 'gildermill', region: 'windmill',
    title: 'Light the Mill Beacon', shortTitle: 'Mill Beacon', icon: 'windmill',
    reward: 'Harvest Ribbon — cart roads feel a little quicker',
    arrival: 'Gildermill\'s sails catch the new firelight.',
  },
  {
    id: 'marsh', beaconId: 'marsh', npcId: 'nia', landmarkId: 'lantern-marsh', region: 'marsh',
    title: 'Light the Marsh Beacon', shortTitle: 'Marsh Beacon', icon: 'lantern',
    reward: 'Firefly Charm — marsh fireflies dance closer',
    arrival: 'The marsh lanterns wake in a ring of gold.',
  },
  {
    id: 'frostcap', beaconId: 'frostcap', npcId: 'elska', landmarkId: 'frostcap-crown', region: 'frostcap',
    title: 'Light the Frost Beacon', shortTitle: 'Frost Beacon', icon: 'mountain',
    reward: 'Wool Camp Cloak — cold drains stamina more slowly',
    arrival: 'A warm rose of fire blooms on the frozen crown.',
  },
  {
    id: 'ruins', beaconId: 'ruins', npcId: 'tavi', landmarkId: 'sunscar-aqueduct', region: 'sunscar',
    title: 'Light the Ruin Beacon', shortTitle: 'Ruin Beacon', icon: 'arch',
    reward: 'Sunscar Medal — the vale is ready for the Long Night',
    arrival: 'Every broken arch remembers morning.',
  },
];

export const SIDE_TASKS = {
  honey: {
    id: 'honey', title: 'Honey for the Hearth', icon: 'hive', pickupNpc: 'orla', deliverNpc: 'mira',
    pickupText: 'Collect star-honey from Orla in Cloverhive Meadow',
    carryText: 'Carry the honey jar to Mira at Gildermill',
    doneText: 'Honeycakes for every festival table',
    reward: 'A warm honey bun and a grateful town',
  },
  sheep: {
    id: 'sheep', title: 'Three Lost Lambs', icon: 'sheep', giverNpc: 'hollis', total: 3,
    targets: [
      { id: 'lamb-clover', name: 'Clover', x: 1540, y: 1432, region: 'emberfall', blurb: 'A woolly wanderer on Starwatch\'s eastern slope.' },
      { id: 'lamb-pebble', name: 'Pebble', x: 2855, y: 2372, region: 'mistpine', blurb: 'A small lamb lost in a Mistpine clearing.' },
      { id: 'lamb-biscuit', name: 'Biscuit', x: 2678, y: 1404, region: 'windmill', blurb: 'A wheat-hugging lamb in the terraces.' },
    ],
    doneText: 'All three lambs safely home',
    reward: 'A tuft of wool and a shepherd\'s thanks',
  },
  bells: {
    id: 'bells', title: 'Bellkeeper\'s Round', icon: 'bell', giverNpc: 'pim',
    startText: 'Ring the harbor bells: Dawn, Gullsong, then Longtide',
    progressText: 'Keep the round: Dawn, Gullsong, then Longtide',
    doneText: 'A perfect harbor bell round',
    reward: 'The harbor joins the festival chorus',
    bells: [
      { id: 'dawn', name: 'Dawn Bell', x: 2320, y: 1630, tone: 392 },
      { id: 'gullsong', name: 'Gullsong Bell', x: 2425, y: 1605, tone: 494 },
      { id: 'longtide', name: 'Longtide Bell', x: 2360, y: 1830, tone: 330 },
    ],
  },
};

export const CART_SPAWNS = [
  { id: 'cart-town', name: 'Town Waystation', x: 1458, y: 1978, heading: -0.55, region: 'emberfall', sail: '#f2d287', trim: '#c85e42' },
  { id: 'cart-harbor', name: 'Harbor Waystation', x: 2210, y: 1918, heading: -1.15, region: 'sunken', sail: '#d9ede6', trim: '#3b7d86' },
  { id: 'cart-mill', name: 'Mill Waystation', x: 1940, y: 1352, heading: -0.42, region: 'windmill', sail: '#f4c86c', trim: '#7f5039' },
];

export const HARBOR_BOATS = [
  { id: 'boat-1', x: 2050, y: 1715, heading: 0.28, sail: '#ef825d', trim: '#fff0c2', scale: 1.0 },
  { id: 'boat-2', x: 2180, y: 1806, heading: -0.25, sail: '#82c9bc', trim: '#fff0c2', scale: 0.9 },
  { id: 'boat-3', x: 1960, y: 1842, heading: 0.55, sail: '#f2c86e', trim: '#b85e42', scale: 1.08 },
  { id: 'boat-4', x: 1756, y: 1778, heading: -0.55, sail: '#f6e1ac', trim: '#5f7d8f', scale: 0.86 },
  { id: 'boat-5', x: 2142, y: 1590, heading: 0.1, sail: '#e6755f', trim: '#f9e3aa', scale: 0.94 },
];

export const DUCK_POINTS = [
  { x: 1800, y: 1590 }, { x: 1870, y: 1560 }, { x: 1935, y: 1615 }, { x: 2010, y: 1638 },
  { x: 2075, y: 1788 }, { x: 1990, y: 1900 }, { x: 1830, y: 1908 }, { x: 1702, y: 1850 },
  { x: 1668, y: 1720 }, { x: 1760, y: 1640 },
];

export const PEOPLES = NPCS;

export function getRegion(id) {
  return REGIONS.find((region) => region.id === id) ?? REGIONS[0];
}

export function getLandmark(id) {
  return LANDMARKS.find((landmark) => landmark.id === id) ?? LANDMARKS[0];
}

export function getBeacon(id) {
  return BEACONS.find((beacon) => beacon.id === id) ?? BEACONS[0];
}

export function getNpc(id) {
  return NPCS.find((npc) => npc.id === id) ?? NPCS[0];
}

export function getMainQuest(index) {
  return MAIN_QUESTS[Math.max(0, Math.min(MAIN_QUESTS.length - 1, index))];
}

export function getViewpoint(id) {
  return VIEWPOINTS.find((viewpoint) => viewpoint.id === id) ?? null;
}

export function getShard(id) {
  return SHARDS.find((shard) => shard.id === id) ?? null;
}

export function getBridge(id) {
  return BRIDGES.find((bridge) => bridge.id === id) ?? null;
}

export function getNavNode(id) {
  return NAV_NODES[id] ?? null;
}

export function areaLabelAt(x, y) {
  for (const region of REGIONS) {
    if (Math.hypot(x - region.center.x, y - region.center.y) < 280) return region.shortName;
  }
  return 'Lantern Vale';
}

export function ghostTrailForRoute(routeId) {
  const route = ROUTE_PROFILE_LOOKUP[routeId];
  return route ? route.name : 'Fastest';
}

export const ROUTE_PROFILE_LOOKUP = {
  fastest: { name: 'Fastest' },
  safest: { name: 'Safest' },
  scenic: { name: 'Scenic' },
};
