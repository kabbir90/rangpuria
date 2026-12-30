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


function addSidewalksAndMarkings(group, roads) {
  const sidewalkPositions = [], sidewalkIndices = [];
  const markingPositions = [], markingIndices = [];
  let sidewalkVertex = 0, markingVertex = 0;
  const pushQuad = (positions, indices, base, a, b, c, d, y) => {
    positions.push(a[0],y,a[1], b[0],y,b[1], c[0],y,c[1], d[0],y,d[1]);
    indices.push(base,base+1,base+2,base,base+2,base+3);
  };

  for (const way of roads) {
    const points = way.geometry || [];
    const highway = way.tags?.highway || '';
    const halfWidth = roadWidth(highway) * 0.5;
    const major = ['primary','primary_link','secondary','secondary_link','tertiary','tertiary_link'].includes(highway);
    for (let i=0;i<points.length-1;i++) {
      const a=project(points[i].lat,points[i].lon), b=project(points[i+1].lat,points[i+1].lon);
      const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
      if (length<8 || length>1200) continue;
      const nx=-dz/length, nz=dx/length;
      for (const side of [-1,1]) {
        const innerA=[a[0]+nx*halfWidth*side,a[1]+nz*halfWidth*side];
        const innerB=[b[0]+nx*halfWidth*side,b[1]+nz*halfWidth*side];
        const outerA=[a[0]+nx*(halfWidth+2.2)*side,a[1]+nz*(halfWidth+2.2)*side];
        const outerB=[b[0]+nx*(halfWidth+2.2)*side,b[1]+nz*(halfWidth+2.2)*side];
        pushQuad(sidewalkPositions,sidewalkIndices,sidewalkVertex,innerA,innerB,outerB,outerA,0.055);
        sidewalkVertex+=4;
      }
      if (major) {
        const dashLength=5.5, gap=5.5;
        for(let distance=length*0.12;distance<length*0.88;distance+=dashLength+gap) {
          const end=Math.min(distance+dashLength,length*0.88);
          const t1=distance/length,t2=end/length;
          const halfMark=0.11;
          const p1=[a[0]+dx*t1,a[1]+dz*t1], p2=[a[0]+dx*t2,a[1]+dz*t2];
          const left1=[p1[0]+nx*halfMark,p1[1]+nz*halfMark], right1=[p1[0]-nx*halfMark,p1[1]-nz*halfMark];
          const left2=[p2[0]+nx*halfMark,p2[1]+nz*halfMark], right2=[p2[0]-nx*halfMark,p2[1]-nz*halfMark];
          pushQuad(markingPositions,markingIndices,markingVertex,left1,left2,right2,right1,0.061);
          markingVertex+=4;
        }
      }
    }
  }
  if(sidewalkPositions.length) {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(sidewalkPositions,3));
    geometry.setIndex(sidewalkIndices); geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:'#aaa99d',roughness:1,side:THREE.DoubleSide}));
    mesh.receiveShadow=true; group.add(mesh);
  }
  if(markingPositions.length) {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(markingPositions,3));
    geometry.setIndex(markingIndices); geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:'#e9dfb5',roughness:0.9,side:THREE.DoubleSide}));
    group.add(mesh);
  }
  return { sidewalkSegments: sidewalkVertex/4, roadMarkingDashes: markingVertex/4 };
}

function addBuildings(group, ways, anchor = { x: 0, z: 0 }, limit = 3200) {
  const palette = ['#c7b99f','#d4c9b4','#b8c8bd','#c6c5b9','#d9d0bd','#aaa99e','#c8b4a2'];
  let added = 0;
  const windowTransforms = [];
  const windowGeometry = new THREE.BoxGeometry(1.35, 1.05, 0.12);
  const windowMaterial = new THREE.MeshStandardMaterial({ color: '#416b78', roughness: 0.32, metalness: 0.18, emissive: '#132b32', emissiveIntensity: 0.18 });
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

      // Add restrained facade windows to nearby buildings using one instanced draw.
      if (windowTransforms.length < 12000 && added <= 1400) {
        const floors = Math.max(1, Math.min(8, Math.floor(height / 3) - 1));
        for (let edge = 0; edge < projected.length && windowTransforms.length < 12000; edge++) {
          const p1 = projected[edge], p2 = projected[(edge + 1) % projected.length];
          const dx = p2[0] - p1[0], dz = p2[1] - p1[1];
          const length = Math.hypot(dx, dz);
          if (length < 7) continue;
          const columns = Math.max(1, Math.min(4, Math.floor(length / 5.5)));
          const angle = -Math.atan2(dz, dx);
          for (let floor = 0; floor < floors && windowTransforms.length < 12000; floor++) {
            for (let col = 0; col < columns && windowTransforms.length < 12000; col++) {
              const t = (col + 0.5) / columns;
              const x = p1[0] + dx * t;
              const z = p1[1] + dz * t;
              const y = 1.9 + floor * 3;
              const matrix = new THREE.Matrix4().compose(
                new THREE.Vector3(x, y, z),
                new THREE.Quaternion().setFromEuler(new THREE.Euler(0, angle, 0)),
                new THREE.Vector3(1, 1, 1)
              );
              windowTransforms.push(matrix);
            }
          }
        }
      }
    } catch {
      // Ignore malformed or self-intersecting footprints; keep the rest of the city.
    }
  }
  if (windowTransforms.length) {
    const windows = new THREE.InstancedMesh(windowGeometry, windowMaterial, windowTransforms.length);
    windowTransforms.forEach((matrix, index) => windows.setMatrixAt(index, matrix));
    windows.instanceMatrix.needsUpdate = true;
    windows.castShadow = false;
    group.add(windows);
  }
  group.userData.buildingWindows = windowTransforms.length;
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



function addGreenSpaces(group, ways) {
  const material = new THREE.MeshStandardMaterial({ color: '#547d59', roughness: 1, side: THREE.DoubleSide });
  let count = 0;
  for (const way of ways) {
    const coords = way.geometry || [];
    if (coords.length < 4) continue;
    const shape = new THREE.Shape();
    coords.forEach((point, i) => {
      const [x, z] = project(point.lat, point.lon);
      if (i === 0) shape.moveTo(x, -z); else shape.lineTo(x, -z);
    });
    shape.closePath();
    try {
      const geometry = new THREE.ShapeGeometry(shape);
      geometry.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.y = 0.012;
      mesh.receiveShadow = true;
      group.add(mesh);
      count++;
    } catch {}
  }
  return count;
}

function addStreetDetails(group, roads, anchor = { x: 0, z: 0 }) {
  const treeTrunk = new THREE.CylinderGeometry(0.22, 0.32, 2.5, 7);
  const treeCrown = new THREE.IcosahedronGeometry(1.55, 1);
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: '#70543b', roughness: 1 });
  const crownMaterial = new THREE.MeshStandardMaterial({ color: '#397d51', roughness: 1 });
  const lampPole = new THREE.CylinderGeometry(0.075, 0.11, 5.2, 6);
  const lampMaterial = new THREE.MeshStandardMaterial({ color: '#344a48', metalness: 0.55, roughness: 0.6 });
  const lampHead = new THREE.BoxGeometry(0.55, 0.16, 0.28);
  const lampHeadMaterial = new THREE.MeshStandardMaterial({ color: '#f5e7b5', emissive: '#d9c98e', emissiveIntensity: 0.25 });
  const treePositions = [];
  const lampPositions = [];
  const maxRadiusSq = 1800 * 1800;
  for (const way of roads) {
    const points = way.geometry || [];
    const highway = way.tags?.highway || '';
    const width = roadWidth(highway);
    const isMajor = ['primary','primary_link','secondary','secondary_link','tertiary','tertiary_link'].includes(highway);
    for (let i = 0; i < points.length - 1; i++) {
      const a = project(points[i].lat, points[i].lon);
      const b = project(points[i + 1].lat, points[i + 1].lon);
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const length = Math.hypot(dx, dz);
      if (length < 35) continue;
      const nx = -dz / length, nz = dx / length;
      const step = isMajor ? 115 : 155;
      for (let distance = 48; distance < length; distance += step) {
        const t = distance / length;
        const x = a[0] + dx * t, z = a[1] + dz * t;
        const side = (Math.floor((x + z) / 37) % 2) ? 1 : -1;
        const offset = width * 0.5 + 7.5;
        const tx = x + nx * offset * side, tz = z + nz * offset * side;
        if ((tx-anchor.x)**2 + (tz-anchor.z)**2 < maxRadiusSq && treePositions.length < 1800) treePositions.push([tx, tz]);
        if (isMajor && (x-anchor.x)**2 + (z-anchor.z)**2 < maxRadiusSq && lampPositions.length < 900) {
          lampPositions.push([x + nx * (width * 0.5 + 2.2) * side, z + nz * (width * 0.5 + 2.2) * side]);
        }
      }
    }
    if (treePositions.length >= 1800 && lampPositions.length >= 900) break;
  }
  if (treePositions.length) {
    const trunks = new THREE.InstancedMesh(treeTrunk, trunkMaterial, treePositions.length);
    const crowns = new THREE.InstancedMesh(treeCrown, crownMaterial, treePositions.length);
    const dummy = new THREE.Object3D();
    treePositions.forEach(([x,z], i) => {
      dummy.position.set(x, 1.25, z); dummy.scale.set(1,1,1); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, 3.2, z); dummy.scale.set(1.15,1.35,1.15); dummy.updateMatrix(); crowns.setMatrixAt(i, dummy.matrix);
    });
    trunks.instanceMatrix.needsUpdate = true; crowns.instanceMatrix.needsUpdate = true;
    group.add(trunks, crowns);
  }
  if (lampPositions.length) {
    const poles = new THREE.InstancedMesh(lampPole, lampMaterial, lampPositions.length);
    const heads = new THREE.InstancedMesh(lampHead, lampHeadMaterial, lampPositions.length);
    const dummy = new THREE.Object3D();
    lampPositions.forEach(([x,z], i) => {
      dummy.position.set(x, 2.6, z); dummy.updateMatrix(); poles.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, 5.2, z); dummy.updateMatrix(); heads.setMatrixAt(i, dummy.matrix);
    });
    poles.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true;
    group.add(poles, heads);
  }
  return { trees: treePositions.length, streetLights: lampPositions.length };
}

const LANDMARK_PATTERN = /rangpur|tajhat|jahaj company|shapla|payra|carmichael|begum rokeya|rokeya|town hall|zoo|chikli|ghaghat|collectorate|surabhi|medical college/i;

function elementCenter(element) {
  if (Number.isFinite(element.lat) && Number.isFinite(element.lon)) {
    return { lat: element.lat, lon: element.lon };
  }
  if (Number.isFinite(element.center?.lat) && Number.isFinite(element.center?.lon)) {
    return { lat: element.center.lat, lon: element.center.lon };
  }
  const points = element.geometry || [];
  if (!points.length) return null;
  return {
    lat: points.reduce((sum, p) => sum + p.lat, 0) / points.length,
    lon: points.reduce((sum, p) => sum + p.lon, 0) / points.length
  };
}

function makeLabelSprite(text) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return null;
  canvas.width = 512;
  canvas.height = 128;
  context.fillStyle = 'rgba(5, 25, 22, 0.88)';
  context.beginPath();
  context.roundRect(8, 12, 496, 104, 24);
  context.fill();
  context.font = 'bold 34px sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#eafff6';
  context.fillText(text.slice(0, 30), 256, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(22, 5.5, 1);
  return sprite;
}

function addLandmarks(group, elements) {
  const candidates = elements.filter(item => LANDMARK_PATTERN.test(item.tags?.name || ''));
  const seen = new Set();
  let count = 0;
  for (const item of candidates) {
    const name = item.tags?.name?.trim();
    const center = elementCenter(item);
    if (!name || !center) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const [x, z] = project(center.lat, center.lon);
    const marker = new THREE.Group();
    marker.position.set(x, 0, z);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.9, 0.35, 16),
      new THREE.MeshStandardMaterial({ color: '#24c7a0', emissive: '#08785f', emissiveIntensity: 0.45 })
    );
    base.position.y = 0.22;
    marker.add(base);
    const pin = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 16, 12),
      new THREE.MeshStandardMaterial({ color: '#f5d58b', emissive: '#9a6821', emissiveIntensity: 0.35 })
    );
    pin.position.y = 1.1;
    marker.add(pin);
    const label = makeLabelSprite(name);
    if (label) {
      label.position.set(0, 5.2, 0);
      marker.add(label);
    }
    group.add(marker);
    count++;
  }
  return count;
}

async function fetchOverpass() {
  const query = `[out:json][timeout:60];(way["highway"](${BBOX});way["building"](${BBOX});way["natural"="water"](${BBOX});way["waterway"="riverbank"](${BBOX});way["leisure"="park"](${BBOX});way["landuse"~"grass|forest|recreation_ground"](${BBOX});nwr["name"~"Rangpur|Tajhat|Jahaj Company|Shapla|Payra|Carmichael|Begum Rokeya|Town Hall|Zoo|Chikli|Ghaghat|Collectorate|Surabhi|Medical College",i](${BBOX}););out center geom;`;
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
  const greenSpaces = ways.filter(item => item.tags?.leisure === 'park' || ['grass','forest','recreation_ground'].includes(item.tags?.landuse));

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
  const roadDetails = addSidewalksAndMarkings(group, roads);
  const buildingCount = addBuildings(group, buildings, spawn || { x: 0, z: 0 });
  const waterCount = addWater(group, water);
  const greenSpaceCount = addGreenSpaces(group, greenSpaces);
  const streetDetails = addStreetDetails(group, roads, spawn || { x: 0, z: 0 });
  const landmarkCount = addLandmarks(group, data.elements || []);
  scene.add(group);

  return {
    group,
    roadWays: roadCount,
    sidewalkSegments: roadDetails.sidewalkSegments,
    roadMarkingDashes: roadDetails.roadMarkingDashes,
    buildingFootprints: buildingCount,
    buildingWindows: group.userData.buildingWindows || 0,
    waterFeatures: waterCount,
    greenSpaces: greenSpaceCount,
    trees: streetDetails.trees,
    streetLights: streetDetails.streetLights,
    landmarks: landmarkCount,
    spawn,
    source: '© OpenStreetMap contributors',
    note: 'City-scale bounding-box extract; not yet clipped to the verified City Corporation boundary.'
  };
}
