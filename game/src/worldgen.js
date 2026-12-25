// Builds the deterministic playable vale from authored anchors: terrain queries, props, colliders and scatter.

import {
  WORLD, REGIONS, LAKE, RIVER, MARSH_POOLS, BRIDGES, BOARDWALKS, WHEAT_FIELDS, MOUNTAIN_PEAKS,
  BEACONS, LANDMARKS, VIEWPOINTS, SHARDS, CART_SPAWNS, NAV_NODES, NAV_EDGES, SIDE_TASKS, NPCS, LAKE as LAKE_DATA,
  getRegion, getLandmark,
} from './world-data.js';
import {
  makeRng, clamp, lerp, dist, segmentDistance, distanceToPolyline, fbm2D, hash2,
} from './rng.js';
import { COLORS } from './config.js';

const CELL_PROPS = 512;
const CELL_COLLIDERS = 256;
const keyOf = (cx, cy) => `${cx},${cy}`;

export function createWorld(seed = 1) {
  const width = WORLD.width;
  const height = WORLD.height;
  const rng = makeRng((seed * 7919 + 41) >>> 0);
  const props = [];
  const colliders = [];
  const reserves = [];
  const propGrid = new Map();
  const colliderGrid = new Map();
  let propCounter = 1;
  let colliderCounter = 1;

  const regionCenters = REGIONS.map((region) => ({ ...region, cx: region.center.x, cy: region.center.y }));

  function noise(x, y, salt = 0) {
    return fbm2D(x / 165, y / 165, (seed * 37 + 11 + salt) | 0, 3, 0.52);
  }

  function isSnowLand(x, y) {
    if (x < 1780 || x > 5130 || y > 1420) return false;
    const edge = 1148 - (x - 2200) * 0.018 + (noise(x, y, 4) - 0.5) * 92;
    // Wavy western snow line instead of a ruler-straight cut through the hills.
    const west = 2010 + (noise(x * 0.65 + 370, y * 0.5 + 90, 14) - 0.5) * 230;
    return y < edge && x > west;
  }

  function lakeNorm(x, y, grow = 0) {
    const dx = (x - LAKE.x) / (LAKE.rx + grow);
    const dy = (y - LAKE.y) / (LAKE.ry + grow);
    return dx * dx + dy * dy;
  }

  function roundedBoxDistance(x, y, cx, cy, halfW, halfH, radius) {
    const qx = Math.abs(x - cx) - (halfW - radius);
    const qy = Math.abs(y - cy) - (halfH - radius);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
  }

  function regionIdAt(x, y) {
    if (isSnowLand(x, y)) return 'frostcap';
    if (lakeNorm(x, y, 46) <= 1) return 'sunken';
    const harborEdge = roundedBoxDistance(x, y, 2380, 1668, 220, 342, 128) + (noise(x, y, 21) - 0.5) * 92;
    if (harborEdge <= 0) return 'sunken';
    const windmillEdge = roundedBoxDistance(x, y, 2635, 1305, 720, 232, 156) + (noise(x, y, 22) - 0.5) * 108;
    if (windmillEdge <= 0) return 'windmill';
    if (x < 1640 && y > 1300 && y < 2210) {
      const rightEdge = 1575 + (noise(y * 0.8, x * 0.4 + 120, 23) - 0.5) * 170 - Math.abs(y - 1755) * 0.1;
      const topEdge = 1370 + (noise(x * 0.62 + 50, y * 0.4, 24) - 0.5) * 110;
      const bottomEdge = 2140 + (noise(x * 0.62 + 90, y * 0.4, 25) - 0.5) * 120;
      if (x < rightEdge && y > topEdge && y < bottomEdge) return 'emberfall';
    }
    if (y > 2400 && x < 2410) {
      const northEdge = 2560 + (noise(x * 0.55, y * 0.3 + 40, 27) - 0.5) * 140 - Math.max(0, 1700 - x) * 0.03;
      const eastEdge = 2320 + (noise(x * 0.5 + 15, y * 0.5, 26) - 0.5) * 150;
      if (y >= northEdge && x <= eastEdge) return 'marsh';
    }
    let bestId = 'emberfall';
    let bestScore = Infinity;
    for (let i = 0; i < regionCenters.length; i++) {
      const region = regionCenters[i];
      let score = Math.hypot(x - region.cx, y - region.cy) / region.radius;
      score += (noise(x + i * 41, y - i * 29, 7) - 0.5) * 0.24;
      if (region.id === 'marsh' && y > 2500) score -= 0.08;
      if (region.id === 'windmill' && x > 2000 && y < 1550) score -= 0.16;
      if (score < bestScore) {
        bestScore = score;
        bestId = region.id;
      }
    }
    return bestId;
  }

  function regionAt(x, y) {
    return getRegion(regionIdAt(x, y));
  }

  function pointInLake(x, y, grow = 0) {
    return lakeNorm(x, y, grow) <= 1;
  }

  function inMarshPool(x, y, grow = 0) {
    for (let i = 0; i < MARSH_POOLS.length; i++) {
      const pool = MARSH_POOLS[i];
      const dx = (x - pool.x) / (pool.rx + grow);
      const dy = (y - pool.y) / (pool.ry + grow);
      if (dx * dx + dy * dy <= 1) return true;
    }
    return false;
  }

  function inWheatField(x, y, pad = 0) {
    for (let i = 0; i < WHEAT_FIELDS.length; i++) {
      const field = WHEAT_FIELDS[i];
      const dx = x - field.x;
      const dy = y - field.y;
      const c = Math.cos(-field.angle);
      const s = Math.sin(-field.angle);
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      if (Math.abs(lx) <= field.w / 2 + pad && Math.abs(ly) <= field.h / 2 + pad) return true;
    }
    return false;
  }

  function riverAt(x, y, grow = 0) {
    const hit = distanceToPolyline(x, y, RIVER.points);
    return { hit, wet: hit.distance <= RIVER.width / 2 + grow };
  }

  function onBridge(x, y, grow = 0) {
    for (let i = 0; i < BRIDGES.length; i++) {
      const bridge = BRIDGES[i];
      const dx = x - bridge.x;
      const dy = y - bridge.y;
      const c = Math.cos(-bridge.angle);
      const s = Math.sin(-bridge.angle);
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      if (Math.abs(lx) <= bridge.length / 2 + grow && Math.abs(ly) <= bridge.width / 2 + grow) return true;
    }
    return false;
  }

  function onBoardwalk(x, y, grow = 0) {
    for (let i = 0; i < BOARDWALKS.length; i++) {
      const walk = BOARDWALKS[i];
      const hit = distanceToPolyline(x, y, walk.points);
      if (hit.distance <= walk.width / 2 + grow) return true;
    }
    return false;
  }

  function waterAt(x, y, grow = 0) {
    if (pointInLake(x, y, grow)) return true;
    if (inMarshPool(x, y, grow)) return true;
    return riverAt(x, y, grow).wet;
  }

  function roadAt(x, y, extra = 0) {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < NAV_EDGES.length; i++) {
      const edge = NAV_EDGES[i];
      if (edge.kind === 'marsh') continue;
      const half = edge.kind === 'road' ? 24 : edge.kind === 'pass' ? 15 : 16;
      const hit = segmentDistance(x, y, edge.a.x, edge.a.y, edge.b.x, edge.b.y);
      if (hit.distance <= half + extra && hit.distance < bestDist) {
        bestDist = hit.distance;
        best = { id: edge.id, kind: edge.kind, name: edge.name, halfWidth: half, distance: hit.distance, x: hit.x, y: hit.y, index: edge.index };
      }
    }
    return best;
  }

  function mudAt(x, y) {
    return regionIdAt(x, y) === 'marsh' && !onBoardwalk(x, y, 5) && !onBridge(x, y, 2) && !waterAt(x, y);
  }

  function coldAt(x, y) {
    return regionIdAt(x, y) === 'frostcap' || isSnowLand(x, y);
  }

  function surfaceAt(x, y) {
    if (onBridge(x, y, 4)) return { kind: 'bridge', speed: 1.04, label: 'Bridge' };
    if (onBoardwalk(x, y, 5)) return { kind: 'marsh-boardwalk', speed: 1.0, label: 'Boardwalk' };
    const road = roadAt(x, y, 4);
    if (road) return { kind: road.kind, speed: road.kind === 'road' ? 1.06 : road.kind === 'pass' ? 0.94 : 0.96, label: road.name, road };
    if (mudAt(x, y)) return { kind: 'mud', speed: 0.57, label: 'Marsh mud' };
    const rid = regionIdAt(x, y);
    if (rid === 'frostcap') return { kind: 'snow', speed: 0.88, label: 'Snow' };
    if (rid === 'mistpine') return { kind: 'forest-floor', speed: 0.92, label: 'Forest floor' };
    if (rid === 'sunscar') return { kind: 'sand', speed: 0.94, label: 'Warm sand' };
    if (inWheatField(x, y)) return { kind: 'wheat', speed: 0.85, label: 'Wheat terrace' };
    if (rid === 'marsh') return { kind: 'mud', speed: 0.62, label: 'Marsh bank' };
    return { kind: 'grass', speed: 1.0, label: rid === 'emberfall' ? 'Town meadow' : 'Shore grass' };
  }

  // --------------------------------------------------------------- colliders + spatial grids

  function addCollider(descriptor) {
    const collider = { id: colliderCounter++, tag: descriptor.tag ?? 'prop', cart: descriptor.cart !== false, ...descriptor };
    colliders.push(collider);
    const cx = Math.floor(collider.x / CELL_COLLIDERS);
    const cy = Math.floor(collider.y / CELL_COLLIDERS);
    const key = keyOf(cx, cy);
    if (!colliderGrid.has(key)) colliderGrid.set(key, []);
    colliderGrid.get(key).push(collider);
    return collider;
  }

  function reserve(x, y, radius = 50) {
    reserves.push({ x, y, radius });
  }

  function isReserved(x, y, margin = 0) {
    if (x < 42 || y < 42 || x > width - 42 || y > height - 42) return true;
    for (let i = 0; i < reserves.length; i++) {
      const spot = reserves[i];
      const reach = spot.radius + margin;
      const dx = x - spot.x;
      const dy = y - spot.y;
      if (dx * dx + dy * dy < reach * reach) return true;
    }
    return false;
  }

  function addProp(type, x, y, extra = {}) {
    const prop = {
      id: `p${propCounter++}`,
      type, x, y,
      sortY: extra.sortY ?? y,
      scale: extra.scale ?? 1,
      rot: extra.rot ?? 0,
      variant: extra.variant ?? 0,
      seed: extra.seed ?? ((propCounter * 2654435761 + seed * 97) >>> 0),
      ...extra,
    };
    props.push(prop);

    const solid = extra.solid;
    if (solid) {
      if (solid.kind === 'circle') {
        addCollider({ type: 'circle', x: x + (solid.ox ?? 0), y: y + (solid.oy ?? 0), r: solid.r, tag: type, cart: solid.cart });
      } else if (solid.kind === 'rect') {
        const w = solid.w;
        const h = solid.h;
        addCollider({ type: 'rect', x: x + (solid.ox ?? 0), y: y - 10 + (solid.oy ?? 0), w, h, tag: type, cart: solid.cart });
      }
    }

    if (extra.reserve !== false) {
      let r = extra.reserveRadius;
      if (r === undefined) {
        if (solid?.kind === 'circle') r = solid.r + 42;
        else if (solid?.kind === 'rect') r = Math.max(solid.w, solid.h) * 0.62 + 48;
        else r = 34;
      }
      reserve(x, y, r * (extra.reserveScale ?? 1));
    }

    const cx = Math.floor(x / CELL_PROPS);
    const cy = Math.floor(y / CELL_PROPS);
    const key = keyOf(cx, cy);
    if (!propGrid.has(key)) propGrid.set(key, []);
    propGrid.get(key).push(prop);
    return prop;
  }

  function propBox(prop) {
    switch (prop.type) {
      case 'house': return { w: prop.w ?? 110, top: (prop.h ?? 90) + 66, bottom: 42 };
      case 'clockhouse': return { w: prop.w ?? 150, top: (prop.h ?? 120) + 140, bottom: 56 };
      case 'lighthouse': return { w: 102, top: 250, bottom: 66 };
      case 'windmill': return { w: 130 * prop.scale, top: 195 * prop.scale, bottom: 66 * prop.scale };
      case 'peak': return { w: 620 * prop.scale, top: 900 * prop.scale, bottom: 260 * prop.scale };
      case 'cliff': return { w: 220 * prop.scale, top: 150 * prop.scale, bottom: 85 * prop.scale };
      case 'aqueduct': return { w: (prop.w ?? 460) + 34, top: 150, bottom: 92 };
      case 'marsh_shrine': return { w: 170, top: 190, bottom: 70 };
      case 'frost_shrine': return { w: 160, top: 190, bottom: 74 };
      case 'ruin_brazier': return { w: 140, top: 150, bottom: 64 };
      case 'sign': return { w: 96, top: 96, bottom: 24 };
      case 'waystation': return { w: 100, top: 150, bottom: 42 };
      case 'beacon': return { w: 130, top: 160, bottom: 50 };
      default: return { w: 240 * prop.scale, top: 330 * prop.scale, bottom: 130 * prop.scale };
    }
  }

  function propsInView(left, top, right, bottom) {
    const out = [];
    const seen = new Set();
    const cx0 = Math.floor((left - 80) / CELL_PROPS);
    const cx1 = Math.floor((right + 80) / CELL_PROPS);
    const cy0 = Math.floor((top - 260) / CELL_PROPS);
    const cy1 = Math.floor((bottom + 110) / CELL_PROPS);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const bucket = propGrid.get(keyOf(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const prop = bucket[i];
          if (seen.has(prop.id)) continue;
          seen.add(prop.id);
          const box = propBox(prop);
          if (prop.x + box.w < left - 50 || prop.x - box.w > right + 50) continue;
          if (prop.sortY + box.bottom < top - 30 || prop.sortY - box.top > bottom + 60) continue;
          out.push(prop);
        }
      }
    }
    return out;
  }

  function nearbyColliders(x, y, radius) {
    const out = [];
    const seen = new Set();
    const cx0 = Math.floor((x - radius) / CELL_COLLIDERS) - 1;
    const cx1 = Math.floor((x + radius) / CELL_COLLIDERS) + 1;
    const cy0 = Math.floor((y - radius) / CELL_COLLIDERS) - 1;
    const cy1 = Math.floor((y + radius) / CELL_COLLIDERS) + 1;
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const bucket = colliderGrid.get(keyOf(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const collider = bucket[i];
          if (!seen.has(collider.id)) {
            seen.add(collider.id);
            out.push(collider);
          }
        }
      }
    }
    return out;
  }

  function collides(x, y, radius, options = {}) {
    const margin = radius + 16;
    if (x < margin || y < margin || x > width - margin || y > height - margin) return true;

    const allowWater = onBridge(x, y, 4) || (!options.cart && onBoardwalk(x, y, 6));
    if (!allowWater) {
      if (waterAt(x, y, radius * 0.12)) return true;
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        if (waterAt(x + Math.cos(angle) * radius * 0.72, y + Math.sin(angle) * radius * 0.72)) return true;
      }
    }

    const candidates = nearbyColliders(x, y, radius + 24);
    for (let i = 0; i < candidates.length; i++) {
      const collider = candidates[i];
      if (options.cart && collider.cart === false) continue;
      if (options.ignoreTag && collider.tag === options.ignoreTag) continue;
      if (collider.type === 'circle') {
        const dx = x - collider.x;
        const dy = y - collider.y;
        const rr = radius + collider.r;
        if (dx * dx + dy * dy < rr * rr) return true;
      } else if (collider.type === 'rect') {
        const hx = collider.w / 2;
        const hy = collider.h / 2;
        const nx = clamp(x, collider.x - hx, collider.x + hx);
        const ny = clamp(y, collider.y - hy, collider.y + hy);
        const dx = x - nx;
        const dy = y - ny;
        if (dx * dx + dy * dy < radius * radius) return true;
      }
    }
    return false;
  }

  function moveCircle(x, y, dx, dy, radius, options = {}) {
    let nx = x;
    let ny = y;
    if (dx !== 0 && !collides(x + dx, y, radius, options)) nx = x + dx;
    if (dy !== 0 && !collides(nx, y + dy, radius, options)) ny = y + dy;
    return { x: nx, y: ny, hitX: nx !== x + dx, hitY: ny !== y + dy };
  }

  // --------------------------------------------------------------- authored anchors

  function solidCircle(r, extra = {}) {
    return { kind: 'circle', r, ...extra };
  }

  function solidRect(w, h, extra = {}) {
    return { kind: 'rect', w, h, ...extra };
  }

  function addHouse(x, y, w, h, roof, variant, extra = {}) {
    return addProp(extra.clockhouse ? 'clockhouse' : 'house', x, y, {
      w, h, roof, variant, chimney: extra.chimney ?? true, stories: extra.stories ?? 1,
      shop: extra.shop ?? false, sign: extra.sign ?? null, awning: extra.awning ?? null,
      solid: solidRect(w * 0.76, Math.max(30, h * 0.44)),
      reserveRadius: Math.max(w, h) * 0.65 + 52,
      ...extra,
    });
  }

  function addLamp(x, y, variant = 0) {
    return addProp('lamp', x, y, { variant, reserveRadius: 24 });
  }

  function addSign(x, y, label, rot = 0, scale = 1.05) {
    return addProp('sign', x, y, { label, rot, scale, solid: solidCircle(8, { cart: false }), reserveRadius: 34 });
  }

  function addTree(type, x, y, variant, scale) {
    const trunk = variant === 2 || variant === 6 ? 13 : variant === 5 ? 11 : 16;
    return addProp(type, x, y, {
      variant, scale, solid: solidCircle(trunk * scale, { cart: true }), reserveRadius: 32 * scale,
    });
  }

  function addRock(x, y, scale = 1, variant = 0, solid = true) {
    return addProp('rock', x, y, {
      scale, variant, solid: solid ? solidCircle(18 * scale, { cart: true }) : null, reserveRadius: 28 * scale,
    });
  }

  // Town landmarks and homes.
  addHouse(1040, 1708, 154, 122, '#b9543c', 0, { clockhouse: true, stories: 2, chimney: true, reserveRadius: 155 });
  addHouse(950, 1840, 110, 88, '#c26042', 1, { stories: 2, chimney: true });
  addHouse(1050, 1920, 100, 84, '#3f7f83', 2, { chimney: true });
  addHouse(1160, 1605, 104, 86, '#cc8c48', 3, { chimney: false });
  addHouse(1372, 1655, 104, 86, '#805a75', 4, { chimney: true });
  addHouse(1375, 1872, 112, 90, '#c65d46', 5, { chimney: true, awning: '#f1c86c' });
  addHouse(1070, 2030, 112, 88, '#557888', 6, { chimney: true });
  addHouse(1340, 1960, 98, 82, '#637b4e', 7, { chimney: false });
  addHouse(878, 1832, 92, 80, '#b76559', 8, { chimney: true });
  addHouse(1192, 2082, 86, 74, '#bf8846', 9, { chimney: false });

  // Harbor buildings.
  addHouse(2438, 1728, 138, 102, '#3f7081', 2, { stories: 2, chimney: false, shop: true, sign: 'SALT & TIDE' });
  addHouse(2470, 1832, 114, 90, '#b75a42', 1, { chimney: true });
  addHouse(2388, 1876, 98, 82, '#c39348', 3, { chimney: true });
  addHouse(2488, 1608, 94, 82, '#66838e', 6, { chimney: true });

  // Gildermill and the terraces.
  addHouse(1995, 1272, 120, 94, '#bd6a45', 5, { chimney: true, shop: true, sign: 'HONEYCAKES' });
  addHouse(2032, 1156, 102, 84, '#4e7281', 2, { chimney: true });
  addHouse(3212, 1282, 108, 88, '#8d5b44', 0, { chimney: true });
  addHouse(2805, 1465, 98, 82, '#b66b4d', 8, { chimney: true });

  // Mistpine clearing and marsh hut.
  addHouse(3020, 2374, 106, 88, '#4d6a58', 7, { chimney: true, shop: false });
  addHouse(1192, 2702, 88, 76, '#4f5e47', 7, { chimney: true });
  addHouse(3830, 2870, 90, 78, '#a36a49', 9, { chimney: false });

  // Core landmark sprites.
  addProp('windmill', 2150, 1210, {
    scale: 1.06, variant: 0, beaconId: 'gildermill', solid: solidCircle(42), reserveRadius: 118, landmarkId: 'gildermill',
  });
  addProp('lighthouse', 2350, 1540, {
    scale: 1.0, variant: 0, beaconId: 'harbor', solid: solidCircle(34), reserveRadius: 118, landmarkId: 'bellwake-lighthouse',
  });
  addProp('windmill', 2870, 1110, {
    scale: 0.94, variant: 1, beaconId: null, solid: solidCircle(38), reserveRadius: 108, landmarkId: 'goldenwind',
  });
  addProp('windmill', 3120, 1380, {
    scale: 0.82, variant: 2, beaconId: null, solid: solidCircle(34), reserveRadius: 96,
  });
  addProp('chapel', 2240, 1018, {
    scale: 1.0, solid: solidRect(78, 46, { oy: -4 }), reserveRadius: 100, landmarkId: 'frostchapel',
  });
  addProp('marsh_shrine', 1510, 2852, {
    scale: 1.06, beaconId: 'marsh', solid: solidCircle(32), reserveRadius: 110, landmarkId: 'lantern-marsh',
  });
  addProp('frost_shrine', 4120, 744, {
    scale: 1.04, beaconId: 'frostcap', solid: solidCircle(38), reserveRadius: 110, landmarkId: 'frostcap-crown',
  });
  addProp('ruin_brazier', 3720, 2702, {
    scale: 1.04, beaconId: 'ruins', solid: solidCircle(34), reserveRadius: 105, landmarkId: 'sunscar-aqueduct',
  });
  addProp('mistpine_heart', 3070, 2222, {
    scale: 1.26, solid: solidCircle(42), reserveRadius: 120, landmarkId: 'mistpine-heart',
  });
  addProp('aqueduct', 3650, 2528, {
    scale: 1.0, w: 466, reserveRadius: 250, landmarkId: 'sunscar-aqueduct',
  });
  addProp('sunken_belfry', 1852, 1788, {
    scale: 1.0, reserve: false,
  });
  addProp('town_well', 1238, 1862, { solid: solidCircle(20), reserveRadius: 48 });
  addProp('bell_tower_ruin', 3788, 2748, {
    scale: 1.0, rot: -0.08, solid: solidRect(64, 44), reserveRadius: 100, landmarkId: 'sunscar-bell',
  });

  // Mountain silhouettes (sorted behind the foothill shrines and windmills).
  for (let i = 0; i < MOUNTAIN_PEAKS.length; i++) {
    const peak = MOUNTAIN_PEAKS[i];
    addProp('peak', peak.x, peak.y, {
      scale: peak.scale, variant: peak.variant, sortY: peak.sortY, reserve: false, seed: 9100 + i * 31,
    });
  }

  // Rock faces and strata along the snow line and desert shelf.
  const cliffAnchors = [
    [2602, 1102, 1.15, 0], [2910, 1000, 1.2, 1], [3330, 892, 1.25, 0], [3730, 832, 1.1, 1],
    [4400, 872, 1.22, 0], [4140, 1072, 0.92, 1], [3600, 1182, 0.86, 0],
    [3495, 2600, 1.0, 2], [3925, 2492, 1.08, 2], [4020, 2890, 1.12, 3],
    [3340, 2900, 0.9, 3], [4088, 2320, 0.82, 2], [3170, 2690, 0.86, 2],
  ];
  for (let i = 0; i < cliffAnchors.length; i++) {
    const [x, y, scale, variant] = cliffAnchors[i];
    addProp('cliff', x, y, { scale, variant, seed: 7700 + i * 19, solid: solidCircle(38 * scale), reserveRadius: 82 * scale });
  }

  // Market stalls, harbour bells and festival flourishes.
  const stallPalettes = [
    ['#c65f43', '#f6e6bd'], ['#3d7f82', '#f4d889'], ['#d9993f', '#f7e8c5'], ['#805b77', '#f3d092'],
  ];
  const stalls = [[1096, 1802], [1090, 1872], [1338, 1728], [1328, 1874], [2418, 1648]];
  for (let i = 0; i < stalls.length; i++) {
    const [x, y] = stalls[i];
    addProp('market_stall', x, y, {
      variant: i % 4, colors: stallPalettes[i % 4], solid: solidRect(62, 26, { oy: -2 }), reserveRadius: 54,
    });
  }

  const bells = SIDE_TASKS.bells.bells;
  for (let i = 0; i < bells.length; i++) {
    const bell = bells[i];
    addProp('harbor_bell', bell.x, bell.y, {
      bellId: bell.id, bellName: bell.name, order: i, variant: i,
      solid: solidCircle(11, { cart: false }), reserveRadius: 48,
    });
  }

  // Cart waystation pennants.
  const stationOffsets = [[34, 26], [-38, 26], [-26, 27]];
  for (let i = 0; i < CART_SPAWNS.length; i++) {
    const spawn = CART_SPAWNS[i];
    const [ox, oy] = stationOffsets[i];
    addProp('waystation', spawn.x + ox, spawn.y + oy, { label: spawn.name, reserveRadius: 32, variant: i });
  }

  // Boardwalk lantern posts and town lamps.
  const boardwalkLamps = [
    [1296, 2556, 1], [1424, 2688, 1], [1508, 2818, 1], [1664, 2902, 1], [1784, 2994, 1],
    [1934, 3132, 1], [2090, 3058, 1], [2244, 3006, 1], [1466, 2912, 1], [1640, 2968, 1],
  ];
  for (const [x, y, variant] of boardwalkLamps) addLamp(x, y, variant);

  const townLamps = [
    [1012, 1766, 0], [1118, 1748, 0], [1338, 1812, 0], [1132, 1900, 0], [1388, 1830, 0],
    [1272, 1598, 0], [1322, 1542, 0], [1176, 2088, 0], [1424, 1918, 0],
    [2368, 1684, 0], [2296, 1748, 0], [2410, 1592, 0], [2392, 1788, 0],
    [2066, 1296, 0], [2240, 1244, 0], [2862, 1160, 0], [3178, 1332, 0],
    [3038, 2336, 0], [2986, 2192, 0], [3692, 2666, 0], [3762, 2790, 0],
    [4058, 820, 2], [4148, 806, 2], [2266, 1074, 2],
  ];
  for (const [x, y, variant] of townLamps) addLamp(x, y, variant);

  // Signposts with readable names.
  addSign(1442, 1530, 'HARBOR →', 0.05, 1.08);
  addSign(1306, 1636, 'EMBERFALL', -0.06, 1.0);
  addSign(1418, 1812, 'HARBOR →', 0.22, 1.0);
  addSign(1468, 1956, 'TOWN ↑', 0.0, 0.94);
  addSign(2302, 1764, 'HARBOR', 0.1, 1.06);
  addSign(2074, 1238, 'GILDERMILL', 0.1, 1.0);
  addSign(2276, 1072, 'FROSTCAP ↑', -0.12, 1.0);
  addSign(3720, 2632, 'SUNSCAR', 0.08, 1.0);
  addSign(3054, 2208, 'MISTPINE', 0.08, 1.0);
  addSign(1546, 2844, 'MARSH SHRINE', 0.12, 0.98);
  addSign(1298, 2500, 'MARSH ↓', 0.3, 0.95);

  // Wheat-field fences, with gates left open.
  for (let fi = 0; fi < WHEAT_FIELDS.length; fi++) {
    const field = WHEAT_FIELDS[fi];
    const c = Math.cos(field.angle);
    const s = Math.sin(field.angle);
    const hw = field.w / 2;
    const hh = field.h / 2;
    const step = 46;
    const nx = Math.max(2, Math.round(field.w / step));
    const ny = Math.max(2, Math.round(field.h / step));
    for (let i = 0; i < nx; i++) {
      const t = (i + 0.5) / nx;
      const lx = -hw + t * field.w;
      const ly = -hh;
      if (!(fi % 2 === 0 && Math.abs(t - 0.5) < 0.16)) {
        addProp('fence', field.x + lx * c - ly * s, field.y + lx * s + ly * c, {
          rot: field.angle, scale: 1.0, reserve: false,
        });
      }
      const by = hh;
      if (!(fi % 2 === 1 && Math.abs(t - 0.5) < 0.16)) {
        addProp('fence', field.x + lx * c - by * s, field.y + lx * s + by * c, {
          rot: field.angle, scale: 1.0, reserve: false,
        });
      }
    }
    for (let i = 0; i < ny; i++) {
      const t = (i + 0.5) / ny;
      const ly = -hh + t * field.h;
      const lx1 = -hw;
      const lx2 = hw;
      addProp('fence', field.x + lx1 * c - ly * s, field.y + lx1 * s + ly * c, {
        rot: field.angle + Math.PI / 2, scale: 0.92, reserve: false,
      });
      addProp('fence', field.x + lx2 * c - ly * s, field.y + lx2 * s + ly * c, {
        rot: field.angle + Math.PI / 2, scale: 0.92, reserve: false,
      });
    }
  }

  // Cloverhive Meadow: hives, hay bales and flower beds.
  const hives = [[966, 1974], [1018, 2002], [1064, 1988], [994, 2034], [1082, 2042], [936, 2018]];
  for (let i = 0; i < hives.length; i++) {
    const [x, y] = hives[i];
    addProp('hive', x, y, { scale: 0.94 + (i % 3) * 0.08, solid: solidCircle(10, { cart: false }), reserveRadius: 34 });
  }

  // Ruin columns, fallen blocks and camp details.
  const ruinColumns = [
    [3538, 2712, 0.9], [3596, 2774, 1.1], [3662, 2862, 0.82], [3816, 2808, 1.14],
    [3884, 2720, 0.94], [3912, 2836, 0.74], [3492, 2862, 0.86], [3962, 2682, 0.82],
  ];
  for (let i = 0; i < ruinColumns.length; i++) {
    const [x, y, scale] = ruinColumns[i];
    addProp('ruin_column', x, y, {
      scale, variant: i % 3, seed: 8100 + i * 23, solid: solidCircle(15 * scale), reserveRadius: 40 * scale,
    });
  }
  addProp('tent', 3872, 2892, { scale: 1.0, colors: ['#c9714e', '#f1d49a'], solid: solidCircle(26), reserveRadius: 56 });

  // Reserve quest, discovery and route spaces before scattering nature.
  for (const shard of SHARDS) reserve(shard.x, shard.y, 52);
  for (const view of VIEWPOINTS) reserve(view.x, view.y, 68);
  for (const npc of NPCS) {
    reserve(npc.home.x, npc.home.y, 44);
    for (const point of npc.waypoints) reserve(point.x, point.y, 38);
  }
  for (const spawn of CART_SPAWNS) reserve(spawn.x, spawn.y, 62);
  for (const target of SIDE_TASKS.sheep.targets) reserve(target.x, target.y, 90);
  for (const landmark of LANDMARKS) {
    if (landmark.icon === 'hive' || landmark.icon === 'lake') reserve(landmark.x, landmark.y, 40);
  }

  // --------------------------------------------------------------- procedural nature scatter

  function canPlaceNature(x, y, margin = 12, allowSnow = false, allowSand = false) {
    if (isReserved(x, y, margin)) return false;
    if (waterAt(x, y, 17)) return false;
    if (onBridge(x, y, 28) || onBoardwalk(x, y, 24)) return false;
    const road = roadAt(x, y, 15 + margin * 0.6);
    if (road) return false;
    if (inWheatField(x, y, 12)) return false;
    const rid = regionIdAt(x, y);
    if (!allowSnow && rid === 'frostcap') return false;
    if (!allowSand && rid === 'sunscar') return false;
    return true;
  }

  function scatterTrees(regionId, count, mix, options = {}) {
    const region = getRegion(regionId);
    const placed = [];
    let attempts = 0;
    const maxAttempts = count * 18;
    while (placed.length < count && attempts < maxAttempts) {
      attempts++;
      const angle = rng.angle();
      const radius = Math.sqrt(rng()) * region.radius * (options.reach ?? 0.96);
      const x = region.center.x + Math.cos(angle) * radius;
      const y = region.center.y + Math.sin(angle) * radius * 0.9;
      if (regionIdAt(x, y) !== regionId) continue;
      if (!canPlaceNature(x, y, options.margin ?? 13, regionId === 'frostcap', regionId === 'sunscar')) continue;
      let tooClose = false;
      for (let i = 0; i < placed.length; i++) {
        const p = placed[i];
        if (Math.hypot(p.x - x, p.y - y) < (options.spacing ?? 44)) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      let pick = rng();
      let variant = mix[0][0];
      for (let i = 0; i < mix.length; i++) {
        if (pick < mix[i][1]) {
          variant = mix[i][0];
          break;
        }
        pick -= mix[i][1];
      }
      const scale = 0.82 + rng() * 0.44;
      placed.push({ x, y });
      addTree('tree', x, y, variant, scale);
    }
    return placed.length;
  }

  scatterTrees('mistpine', 385, [[2, 0.55], [0, 0.14], [3, 0.14], [4, 0.11], [5, 0.06]], { spacing: 39, margin: 12 });
  scatterTrees('marsh', 86, [[5, 0.42], [4, 0.36], [0, 0.16], [3, 0.06]], { spacing: 39, margin: 14 });
  scatterTrees('emberfall', 60, [[0, 0.43], [1, 0.28], [3, 0.29]], { spacing: 48, margin: 14 });
  scatterTrees('sunken', 40, [[4, 0.48], [3, 0.34], [0, 0.18]], { spacing: 48, margin: 16 });
  scatterTrees('windmill', 46, [[3, 0.43], [1, 0.27], [0, 0.3]], { spacing: 50, margin: 16 });
  scatterTrees('frostcap', 72, [[6, 0.84], [5, 0.16]], { spacing: 46, margin: 18 });
  scatterTrees('sunscar', 26, [[5, 0.74], [7, 0.26]], { spacing: 56, margin: 18 });

  function scatterRegion(type, regionId, count, variants, options = {}) {
    const region = getRegion(regionId);
    let placed = 0;
    let attempts = 0;
    const maxAttempts = count * 20;
    while (placed < count && attempts < maxAttempts) {
      attempts++;
      const angle = rng.angle();
      const radius = Math.sqrt(rng()) * region.radius * (options.reach ?? 0.95);
      const x = region.center.x + Math.cos(angle) * radius;
      const y = region.center.y + Math.sin(angle) * radius * 0.88;
      if (regionIdAt(x, y) !== regionId) continue;
      if (!canPlaceNature(x, y, options.margin ?? 10, options.allowSnow, options.allowSand)) continue;
      const variant = variants[Math.floor(rng() * variants.length)];
      const scale = (options.minScale ?? 0.7) + rng() * ((options.maxScale ?? 1.15) - (options.minScale ?? 0.7));
      if (type === 'rock') {
        addRock(x, y, scale, variant, scale > 0.78);
      } else if (type === 'reeds') {
        addProp('reeds', x, y, { variant, scale, reserve: false });
      } else if (type === 'bush') {
        addProp('bush', x, y, { variant, scale, reserveRadius: 14 });
      } else if (type === 'mushrooms') {
        addProp('mushrooms', x, y, { variant, scale, reserve: false });
      } else if (type === 'lily') {
        addProp('lily', x, y, { variant, scale, reserve: false });
      } else if (type === 'hay') {
        addProp('hay_bale', x, y, { variant, scale, solid: solidCircle(16 * scale), reserveRadius: 32 });
      } else {
        addProp(type, x, y, { variant, scale, reserveRadius: 20 * scale });
      }
      placed++;
    }
    return placed;
  }

  scatterRegion('rock', 'sunscar', 34, [2, 2, 3, 0], { minScale: 0.6, maxScale: 1.25, allowSand: true, spacing: 30 });
  scatterRegion('rock', 'frostcap', 28, [1, 1, 0], { minScale: 0.65, maxScale: 1.2, allowSnow: true });
  scatterRegion('rock', 'mistpine', 20, [0, 0, 1], { minScale: 0.62, maxScale: 1.0 });
  scatterRegion('rock', 'emberfall', 14, [0, 1], { minScale: 0.55, maxScale: 0.92 });
  scatterRegion('rock', 'marsh', 16, [3, 0], { minScale: 0.55, maxScale: 0.9 });
  scatterRegion('bush', 'emberfall', 34, [0, 1, 2], { minScale: 0.76, maxScale: 1.18 });
  scatterRegion('bush', 'mistpine', 52, [0, 0, 1], { minScale: 0.72, maxScale: 1.2 });
  scatterRegion('bush', 'windmill', 24, [1, 2], { minScale: 0.7, maxScale: 1.12 });
  scatterRegion('bush', 'marsh', 34, [2, 0], { minScale: 0.72, maxScale: 1.15 });
  scatterRegion('bush', 'sunscar', 18, [3, 3], { minScale: 0.68, maxScale: 1.0, allowSand: true });
  scatterRegion('mushrooms', 'mistpine', 68, [0, 1, 2], { minScale: 0.8, maxScale: 1.25, spacing: 20 });
  scatterRegion('mushrooms', 'marsh', 28, [1, 2], { minScale: 0.72, maxScale: 1.1 });
  scatterRegion('reeds', 'marsh', 150, [0, 1], { minScale: 0.75, maxScale: 1.25, margin: 3 });
  scatterRegion('lily', 'marsh', 46, [0, 1], { minScale: 0.7, maxScale: 1.1, margin: -8 });
  scatterRegion('hay_bale', 'windmill', 22, [0, 1], { minScale: 0.78, maxScale: 1.08 });
  scatterRegion('stump', 'mistpine', 28, [0, 1], { minScale: 0.7, maxScale: 1.05 });
  scatterRegion('log', 'mistpine', 18, [0, 1], { minScale: 0.8, maxScale: 1.1 });
  scatterRegion('stump', 'emberfall', 10, [0, 1], { minScale: 0.65, maxScale: 0.95 });
  scatterRegion('scarecrow', 'windmill', 4, [0, 1], { minScale: 0.94, maxScale: 1.06, margin: 0 });
  scatterRegion('cactus', 'sunscar', 16, [0, 1], { minScale: 0.72, maxScale: 1.16, allowSand: true });
  scatterRegion('trail_flag', 'frostcap', 12, [0, 1], { minScale: 0.9, maxScale: 1.05, allowSnow: true, margin: -2 });

  // A handful of willow trunks lean directly over lake and marsh edges.
  const extraWillows = [
    [1470, 1710, 1.12, 0], [1560, 1514, 1.04, 0], [2248, 1488, 0.95, 0],
    [2150, 1996, 1.06, 0], [1250, 2760, 1.0, 2], [1178, 3060, 0.96, 2],
    [1362, 3190, 0.92, 2], [2236, 2880, 0.9, 2],
  ];
  for (const [x, y, scale, variant] of extraWillows) {
    if (!waterAt(x, y, 0)) addTree('tree', x, y, variant === 2 ? 4 : 4, scale);
  }

  // North Meadow grove: a leafy hillside above Emberfall that frames the town road and fills the northern view.
  {
    const groveRng = makeRng((seed * 6131 + 219) >>> 0);
    const grove = [];
    const tryGrove = (x, y, minGap = 42) => {
      if (!canPlaceNature(x, y, 16)) return false;
      for (let i = 0; i < grove.length; i++) {
        if (Math.hypot(grove[i].x - x, grove[i].y - y) < minGap) return false;
      }
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (p.type === 'tree' && Math.hypot(p.x - x, p.y - y) < 38) return false;
      }
      grove.push({ x, y });
      return true;
    };
    for (let i = 0; i < 40; i++) {
      const angle = groveRng.angle();
      const radius = Math.sqrt(groveRng());
      const x = 1190 + Math.cos(angle) * radius * 315;
      const y = 1055 + Math.sin(angle) * radius * 220;
      if (!tryGrove(x, y, 46)) continue;
      const pick = groveRng();
      const variant = pick < 0.4 ? 0 : pick < 0.66 ? 1 : pick < 0.9 ? 3 : 4;
      addTree('tree', x, y, variant, 0.86 + groveRng() * 0.42);
    }
    for (let i = 0; i < 30; i++) {
      const angle = groveRng.angle();
      const radius = Math.sqrt(groveRng());
      const x = 1180 + Math.cos(angle) * radius * 350;
      const y = 1080 + Math.sin(angle) * radius * 245;
      if (!tryGrove(x, y, 28)) continue;
      addProp('bush', x, y, {
        variant: Math.floor(groveRng() * 3), scale: 0.76 + groveRng() * 0.36, solid: null, reserveRadius: 12, seed: 9400 + i * 17,
      });
    }
    for (let i = 0; i < 7; i++) {
      const x = 1070 + groveRng() * 240;
      const y = 1000 + groveRng() * 230;
      if (!tryGrove(x, y, 34)) continue;
      addRock(x, y, 0.58 + groveRng() * 0.32, i % 2, i === 2);
    }
    // A weathered rail fence follows the southern lip of the grove above the town road.
    for (let i = 0; i < 7; i++) {
      const x = 1010 + i * 55;
      const y = 1288 - i * 13;
      if (isReserved(x, y, 20) || waterAt(x, y, 8) || roadAt(x, y, 24)) continue;
      addProp('fence', x, y, { rot: -0.22, scale: 1.04, solid: null, reserve: false, seed: 9600 + i * 13 });
    }
  }

  // Harbor Bend Overlook: a low grassy pull-off between the coast road and the lake shore. Clearing the
  // shore trees here keeps the water, boats, harbor and lighthouse open from the bend.
  const overlook = { x0: 2070, x1: 2312, y0: 1920, y1: 2106 };
  const inOverlook = (item) => {
    return item.x > overlook.x0 && item.x < overlook.x1 && item.y > overlook.y0 && item.y < overlook.y1;
  };
  for (let i = props.length - 1; i >= 0; i--) {
    const prop = props[i];
    if ((prop.type === 'tree' || prop.type === 'bush') && inOverlook(prop)) props.splice(i, 1);
  }
  for (let i = colliders.length - 1; i >= 0; i--) {
    const collider = colliders[i];
    if ((collider.tag === 'tree' || collider.tag === 'bush') && inOverlook(collider)) colliders.splice(i, 1);
  }
  propGrid.clear();
  colliderGrid.clear();
  for (let i = 0; i < props.length; i++) {
    const prop = props[i];
    const key = keyOf(Math.floor(prop.x / CELL_PROPS), Math.floor(prop.y / CELL_PROPS));
    if (!propGrid.has(key)) propGrid.set(key, []);
    propGrid.get(key).push(prop);
  }
  for (let i = 0; i < colliders.length; i++) {
    const collider = colliders[i];
    const key = keyOf(Math.floor(collider.x / CELL_COLLIDERS), Math.floor(collider.y / CELL_COLLIDERS));
    if (!colliderGrid.has(key)) colliderGrid.set(key, []);
    colliderGrid.get(key).push(collider);
  }

  // Bridges and boardwalk posts are static terrain, but the lamps above remain y-sorted props.
  const knownLandmarks = new Set(LANDMARKS.map((landmark) => landmark.id));
  const knownBeacons = new Set(BEACONS.map((beacon) => beacon.id));

  return {
    width,
    height,
    seed,
    props,
    colliders,
    reserves,
    constants: { LAKE, RIVER, BRIDGES, BOARDWALKS, WHEAT_FIELDS, MARSH_POOLS, MOUNTAIN_PEAKS },
    knownLandmarks,
    knownBeacons,
    regionIdAt,
    regionAt,
    isSnowLand,
    noise,
    lakeNorm,
    pointInLake,
    inMarshPool,
    inWheatField,
    riverAt,
    onBridge,
    onBoardwalk,
    waterAt,
    roadAt,
    mudAt,
    coldAt,
    surfaceAt,
    collides,
    moveCircle,
    propsInView,
    nearbyColliders,
    propBox,
    isReserved,
    stats() {
      return {
        props: props.length,
        colliders: colliders.length,
        regions: REGIONS.length,
        landmarks: LANDMARKS.length,
      };
    },
  };
}
