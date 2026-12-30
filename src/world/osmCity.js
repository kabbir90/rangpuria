import * as THREE from 'three';

export const RANGPUR_MAP_ORIGIN = { lat: 25.757, lon: 89.2415 }; // Rangpur city centre

// Approximate city-scale extraction window. The boundary will be tightened when
// a verified Rangpur City Corporation polygon is added to the data package.
const BBOX = '25.69,89.19,25.82,89.34';
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

function project(lat, lon) {
  const x = (lon - RANGPUR_MAP_ORIGIN.lon) * 111320 * Math.cos(RANGPUR_MAP_ORIGIN.lat * Math.PI / 180);
  const z = -(lat - RANGPUR_MAP_ORIGIN.lat) * 110540;
  return [x, z];
}

function roadWidth(highway = '') {
  if (['motorway','trunk'].includes(highway)) return 12;
  if (['primary','primary_link'].includes(highway)) return 9;
  if (['secondary','secondary_link'].includes(highway)) return 8;
  if (['tertiary','tertiary_link'].includes(highway)) return 7;
  if (['residential','unclassified','living_street'].includes(highway)) return 6;
  if (['service','track'].includes(highway)) return 4.5;
  return 2.8;
}

function addRoads(group, ways) {
  const positions = [];
  const indices = [];
  let vertex = 0;
  for (const way of ways) {
    const coords = way.geometry || [];
    const width = roadWidth(way.tags?.highway) / 2;
    for (let i = 0; i < coords.length - 1; i++) {
      const a = project(coords[i].lat, coords[i].lon);
      const b = project(coords[i + 1].lat, coords[i + 1].lon);
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const length = Math.hypot(dx, dz);
      if (length < 0.5) continue;
      const nx = (-dz / length) * width;
      const nz = (dx / length) * width;
      positions.push(
        a[0] + nx, 0.035, a[1] + nz,
        a[0] - nx, 0.035, a[1] - nz,
        b[0] + nx, 0.035, b[1] + nz,
        b[0] - nx, 0.035, b[1] - nz
      );
      // Face road triangles upward so the road surface renders from above.
      indices.push(vertex, vertex + 2, vertex + 1, vertex + 2, vertex + 3, vertex + 1);
      vertex += 4;
    }
  }
  if (!positions.length) return 0;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#555b5b', roughness: 0.98, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  mesh.frustumCulled = true;
  group.add(mesh);
  return ways.length;
}

function addBuildings(group, ways, anchor = { x: 0, z: 0 }, limit = 3200) {
  const palette = ['#c7b99f','#d4c9b4','#b8c8bd','#c6c5b9','#d9d0bd','#aaa99e','#c8b4a2'];
  let added = 0;
  // Overpass does not guarantee geographic ordering. Build the nearest
  // footprints first so the playable spawn area is populated, not just the
  // first 2,200 ways returned by the server.
  const nearbyWays = [...ways].sort((a, b) => {
    const center = way => {
      const pts = way.geometry || [];
      if (!pts.length) return Infinity;
      let x = 0, z = 0;
      for (const p of pts) {
        const projected = project(p.lat, p.lon);
        x += projected[0]; z += projected[1];
      }
      x /= pts.length; z /= pts.length;
      return (x - anchor.x) ** 2 + (z - anchor.z) ** 2;
    };
    return center(a) - center(b);
  });
  for (const way of nearbyWays) {
    if (added >= limit) break;
    const coords = way.geometry || [];
    if (coords.length < 4) continue;
    const projected = coords.map(point => project(point.lat, point.lon));
    const xs = projected.map(point => point[0]);
    const zs = projected.map(point => point[1]);
    const spanX = Math.max(...xs) - Math.min(...xs);
    const spanZ = Math.max(...zs) - Math.min(...zs);
    if (spanX > 180 || spanZ > 180) continue;
    const shape = new THREE.Shape();
    let valid = true;
    coords.forEach((point, index) => {
      const [x, z] = project(point.lat, point.lon);
      if (!Number.isFinite(x) || !Number.isFinite(z)) valid = false;
      if (index === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    if (!valid) continue;
    const [firstX, firstZ] = project(coords[0].lat, coords[0].lon);
    const [lastX, lastZ] = project(coords[coords.length - 1].lat, coords[coords.length - 1].lon);
    if (Math.hypot(firstX - lastX, firstZ - lastZ) > 1) shape.lineTo(firstX, -firstZ);
    shape.closePath();
    const levels = Number.parseFloat(way.tags?.['building:levels']);
    const taggedHeight = Number.parseFloat(String(way.tags?.height || '').replace('m',''));
    const height = THREE.MathUtils.clamp(Number.isFinite(taggedHeight) ? taggedHeight : (Number.isFinite(levels) ? levels * 3 : 6), 3, 36);
    try {
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 1 });
      geometry.rotateX(-Math.PI / 2);
      const material = new THREE.MeshStandardMaterial({ color: palette[added % palette.length], roughness: 0.92, side: THREE.DoubleSide });
      const building = new THREE.Mesh(geometry, material);
      building.castShadow = false;
      building.receiveShadow = true;
      group.add(building);
      added++;
    } catch {
      // Ignore malformed or self-intersecting footprints; keep the rest of the city.
    }
  }
  return added;
}

function addWater(group, ways) {
  const material = new THREE.MeshStandardMaterial({ color: '#548f91', roughness: 0.35, metalness: 0.05 });
  let count = 0;
  for (const way of ways) {
    const coords = way.geometry || [];
    if (coords.length < 4) continue;
    const shape = new THREE.Shape();
    coords.forEach((p, i) => {
      const [x,z] = project(p.lat,p.lon);
      if (i === 0) shape.moveTo(x,-z);
      else shape.lineTo(x,-z);
    });
    const [fx,fz] = project(coords[0].lat,coords[0].lon);
    shape.lineTo(fx,-fz);
    try {
      const geometry = new THREE.ShapeGeometry(shape);
      geometry.rotateX(-Math.PI/2);
      const mesh = new THREE.Mesh(geometry,material);
      mesh.position.y = 0.025;
      group.add(mesh);
      count++;
    } catch {}
  }
  return count;
}

async function fetchOverpass() {
  const query = `[out:json][timeout:60];(way["highway"](${BBOX});way["building"](${BBOX});way["natural"="water"](${BBOX});way["waterway"="riverbank"](${BBOX}););out geom;`;
  let lastError;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: new URLSearchParams({ data: query })
      });
      if (!response.ok) throw new Error(`OpenStreetMap data service returned ${response.status}`);
      return await response.json();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('Could not load OpenStreetMap data');
}

export async function loadRangpurOSM(scene, onStatus = () => {}) {
  onStatus('Connecting to OpenStreetMap…');
  const data = await fetchOverpass();
  const ways = (data.elements || []).filter(item => item.type === 'way' && item.geometry);
  const roads = ways.filter(item => item.tags?.highway);
  const buildings = ways.filter(item => item.tags?.building);
  const water = ways.filter(item => item.tags?.natural === 'water' || item.tags?.waterway === 'riverbank');

  onStatus(`Building city geometry: ${roads.length.toLocaleString()} roads and ${buildings.length.toLocaleString()} building footprints…`);
  const group = new THREE.Group();
  group.name = 'Rangpur OpenStreetMap data';
  let spawn = null;
  let nearestDistance = Infinity;
  for (const way of roads) {
    for (const point of (way.geometry || [])) {
      const [x, z] = project(point.lat, point.lon);
      const distance = x * x + z * z;
      if (Number.isFinite(distance) && distance < nearestDistance) {
        nearestDistance = distance;
        spawn = { x, z, lat: point.lat, lon: point.lon };
      }
    }
  }

  const roadCount = addRoads(group, roads);
  const buildingCount = addBuildings(group, buildings, spawn || { x: 0, z: 0 });
  const waterCount = addWater(group, water);
  scene.add(group);

  return {
    group,
    roadWays: roadCount,
    buildingFootprints: buildingCount,
    waterFeatures: waterCount,
    spawn,
    source: '© OpenStreetMap contributors',
    note: 'City-scale bounding-box extract; not yet clipped to the verified City Corporation boundary.'
  };
}
