import * as THREE from 'three';

// ==========================================
// 1. 場景、相機與渲染器初始化
// ==========================================
const canvas = document.getElementById('scene-canvas');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb); // 白天晴空藍背景
scene.fog = new THREE.Fog(0x87ceeb, 42, 95);

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  160
);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// 環境光與平行光（提供立體明暗與陰影）
const ambientLight = new THREE.AmbientLight(0xffffff, 0.75);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
sunLight.position.set(18, 28, 16);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 1024;
sunLight.shadow.mapSize.height = 1024;
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 85;
const shadowBound = 26;
sunLight.shadow.camera.left = -shadowBound;
sunLight.shadow.camera.right = shadowBound;
sunLight.shadow.camera.top = shadowBound;
sunLight.shadow.camera.bottom = -shadowBound;
scene.add(sunLight);

// 漫畫店室內補光，讓書牆與桌椅清晰明亮
const mangaInteriorLight = new THREE.PointLight(0xfff7ed, 1.4, 14);
mangaInteriorLight.position.set(11.5, 3.1, -11.5);
scene.add(mangaInteriorLight);

// ==========================================
// 2. 40×40 草地與十字道路
// ==========================================
const TOWN_HALF_SIZE = 20;

const grassMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.9 })
);
grassMesh.rotation.x = -Math.PI / 2;
grassMesh.receiveShadow = true;
scene.add(grassMesh);

const roadMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
const roadNS = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.04, 40), roadMat);
roadNS.position.set(0, 0.02, 0);
roadNS.receiveShadow = true;
scene.add(roadNS);

const roadEW = new THREE.Mesh(new THREE.BoxGeometry(40, 0.04, 5.2), roadMat);
roadEW.position.set(0, 0.02, 0);
roadEW.receiveShadow = true;
scene.add(roadEW);

const dashMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
for (let z = -17; z <= 17; z += 3.4) {
  if (Math.abs(z) < 2.8) continue;
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 1.5), dashMat);
  dash.position.set(0, 0.03, z);
  scene.add(dash);
}
for (let x = -17; x <= 17; x += 3.4) {
  if (Math.abs(x) < 2.8) continue;
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.18), dashMat);
  dash.position.set(x, 0.03, 0);
  scene.add(dash);
}

// ==========================================
// 3. 建築物（電玩店、藍色漫畫店、一般小屋）與碰撞箱
// ==========================================
const colliders = [];

function createHouse({ x, z, width, height, depth, wallColor, roofColor, hasDoor = false }) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const wallMesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.75 })
  );
  wallMesh.position.y = height / 2;
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  const roofHeight = Math.min(width, depth) * 0.55;
  const roofRadius = Math.hypot(width / 2, depth / 2) * 1.03;
  const roofMesh = new THREE.Mesh(
    new THREE.ConeGeometry(roofRadius, roofHeight, 4),
    new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.7 })
  );
  roofMesh.position.y = height + roofHeight / 2 - 0.05;
  roofMesh.rotation.y = Math.PI / 4;
  roofMesh.castShadow = true;
  group.add(roofMesh);

  let doorPivot = null;
  const doorWorldPos = new THREE.Vector3();

  if (hasDoor) {
    const doorWidth = 1.4;
    const doorHeight = 2.2;
    const doorThickness = 0.14;

    doorPivot = new THREE.Group();
    doorPivot.position.set(-doorWidth / 2, 0, depth / 2 + 0.04);

    const doorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(doorWidth, doorHeight, doorThickness),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 })
    );
    doorMesh.position.set(doorWidth / 2, doorHeight / 2, 0);
    doorMesh.castShadow = true;
    doorPivot.add(doorMesh);

    const handleMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.6, roughness: 0.2 })
    );
    handleMesh.position.set(doorWidth - 0.22, doorHeight * 0.45, doorThickness / 2 + 0.05);
    doorPivot.add(handleMesh);

    group.add(doorPivot);
    doorWorldPos.set(x, 0, z + depth / 2 + 0.04);
  }

  scene.add(group);

  colliders.push({
    minX: x - width / 2,
    maxX: x + width / 2,
    minZ: z - depth / 2,
    maxZ: z + depth / 2
  });

  return { group, roofHeight, doorPivot, doorWorldPos };
}

function createSignTexture(text, bgColor, textColor, borderColor) {
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 160;
  const ctx = signCanvas.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, signCanvas.width, signCanvas.height);

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, signCanvas.width - 20, signCanvas.height - 20);

  ctx.fillStyle = textColor;
  ctx.shadowColor = borderColor;
  ctx.shadowBlur = 18;
  ctx.font = 'bold 54px "Microsoft JhengHei", "PingFang TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, signCanvas.width / 2, signCanvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(signCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 1. 深藍色大房子：GAME 電玩店（西北側）
const arcadeHouse = createHouse({
  x: -11.5,
  z: -11.5,
  width: 6.8,
  height: 4.2,
  depth: 6.2,
  wallColor: 0x1d4ed8,
  roofColor: 0x1e1b4b,
  hasDoor: true
});

const arcadeSignTex = createSignTexture('GAME 電玩店', '#090d16', '#ff4da6', '#ff2a85');
const arcadeSignMesh = new THREE.Mesh(
  new THREE.BoxGeometry(5.2, 1.35, 0.24),
  new THREE.MeshStandardMaterial({
    map: arcadeSignTex,
    emissive: 0xff2a85,
    emissiveMap: arcadeSignTex,
    emissiveIntensity: 0.65,
    roughness: 0.3
  })
);
arcadeSignMesh.position.set(-11.5, 4.2 + arcadeHouse.roofHeight * 0.45, -11.5 + 1.9);
arcadeSignMesh.castShadow = true;
scene.add(arcadeSignMesh);

// 2. 藍色底建築物：漫畫店（東北側，有可開關的門、滿滿漫畫書牆與桌椅）
const mangaHouseGroup = new THREE.Group();
const mangaX = 11.5;
const mangaZ = -11.5;
const mangaW = 8.4;
const mangaH = 4.2;
const mangaD = 7.6;
mangaHouseGroup.position.set(mangaX, 0, mangaZ);

const blueWallMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.72 });
const mangaRoofH = Math.min(mangaW, mangaD) * 0.55;
const mangaRoofR = Math.hypot(mangaW / 2, mangaD / 2) * 1.03;
const mangaRoof = new THREE.Mesh(
  new THREE.ConeGeometry(mangaRoofR, mangaRoofH, 4),
  new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.7 })
);
mangaRoof.position.y = mangaH + mangaRoofH / 2 - 0.05;
mangaRoof.rotation.y = Math.PI / 4;
mangaRoof.castShadow = true;
mangaHouseGroup.add(mangaRoof);

// 四周牆壁（南牆留門洞）
const wallThick = 0.28;
const northWall = new THREE.Mesh(new THREE.BoxGeometry(mangaW, mangaH, wallThick), blueWallMat);
northWall.position.set(0, mangaH / 2, -mangaD / 2 + wallThick / 2);
northWall.castShadow = true;
northWall.receiveShadow = true;
mangaHouseGroup.add(northWall);

const westWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, mangaH, mangaD), blueWallMat);
westWall.position.set(-mangaW / 2 + wallThick / 2, mangaH / 2, 0);
westWall.castShadow = true;
westWall.receiveShadow = true;
mangaHouseGroup.add(westWall);

const eastWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, mangaH, mangaD), blueWallMat);
eastWall.position.set(mangaW / 2 - wallThick / 2, mangaH / 2, 0);
eastWall.castShadow = true;
eastWall.receiveShadow = true;
mangaHouseGroup.add(eastWall);

const doorGap = 2.0;
const sideWallW = (mangaW - doorGap) / 2;
const southLeftWall = new THREE.Mesh(new THREE.BoxGeometry(sideWallW, mangaH, wallThick), blueWallMat);
southLeftWall.position.set(-doorGap / 2 - sideWallW / 2, mangaH / 2, mangaD / 2 - wallThick / 2);
southLeftWall.castShadow = true;
southLeftWall.receiveShadow = true;
mangaHouseGroup.add(southLeftWall);

const southRightWall = new THREE.Mesh(new THREE.BoxGeometry(sideWallW, mangaH, wallThick), blueWallMat);
southRightWall.position.set(doorGap / 2 + sideWallW / 2, mangaH / 2, mangaD / 2 - wallThick / 2);
southRightWall.castShadow = true;
southRightWall.receiveShadow = true;
mangaHouseGroup.add(southRightWall);

const southLintleWall = new THREE.Mesh(new THREE.BoxGeometry(doorGap, mangaH - 2.35, wallThick), blueWallMat);
southLintleWall.position.set(0, 2.35 + (mangaH - 2.35) / 2, mangaD / 2 - wallThick / 2);
southLintleWall.castShadow = true;
mangaHouseGroup.add(southLintleWall);

// 漫畫店門軸與門板（按 E 時門會真的向外轉開）
const mangaDoorPivot = new THREE.Group();
mangaDoorPivot.position.set(-doorGap / 2, 0, mangaD / 2 + 0.05);
const mangaDoorMesh = new THREE.Mesh(
  new THREE.BoxGeometry(doorGap - 0.12, 2.3, 0.12),
  new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.45 })
);
mangaDoorMesh.position.set((doorGap - 0.12) / 2, 1.15, 0);
mangaDoorMesh.castShadow = true;
mangaDoorPivot.add(mangaDoorMesh);
mangaHouseGroup.add(mangaDoorPivot);

// 藍色底招牌寫「漫畫店」
const mangaSignTex = createSignTexture('漫畫店', '#1d4ed8', '#ffffff', '#93c5fd');
const mangaSignMesh = new THREE.Mesh(
  new THREE.BoxGeometry(5.2, 1.35, 0.24),
  new THREE.MeshStandardMaterial({ map: mangaSignTex, roughness: 0.35 })
);
mangaSignMesh.position.set(0, mangaH + mangaRoofH * 0.42, mangaD / 2 - 0.8);
mangaSignMesh.castShadow = true;
mangaHouseGroup.add(mangaSignMesh);

// 室內木質地板
const mangaFloor = new THREE.Mesh(
  new THREE.BoxGeometry(mangaW - 0.4, 0.06, mangaD - 0.4),
  new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.8 })
);
mangaFloor.position.y = 0.03;
mangaFloor.receiveShadow = true;
mangaHouseGroup.add(mangaFloor);

// 室內：滿滿的漫畫書牆
const shelfMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
const bookColors = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xec4899, 0x8b5cf6, 0x06b6d4];

function addBookshelf(localX, localZ, rotY, shelfW) {
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(localX, 0, localZ);
  shelfGroup.rotation.y = rotY;

  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(shelfW, 2.9, 0.12), shelfMat);
  backBoard.position.set(0, 1.45, -0.22);
  backBoard.castShadow = true;
  shelfGroup.add(backBoard);

  for (let tier = 0; tier < 4; tier++) {
    const yBase = 0.25 + tier * 0.68;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(shelfW, 0.08, 0.52), shelfMat);
    plank.position.set(0, yBase, 0);
    plank.castShadow = true;
    shelfGroup.add(plank);

    const bookCount = Math.floor((shelfW - 0.3) / 0.18);
    for (let b = 0; b < bookCount; b++) {
      const bx = -((bookCount - 1) * 0.18) / 2 + b * 0.18;
      const bh = 0.44 + ((b + tier) % 3) * 0.05;
      const bMat = new THREE.MeshStandardMaterial({
        color: bookColors[(b + tier * 2) % bookColors.length],
        roughness: 0.6
      });
      const book = new THREE.Mesh(new THREE.BoxGeometry(0.13, bh, 0.34), bMat);
      book.position.set(bx, yBase + 0.04 + bh / 2, 0.02);
      book.castShadow = true;
      shelfGroup.add(book);
    }
  }

  mangaHouseGroup.add(shelfGroup);
}

addBookshelf(-1.65, -mangaD / 2 + 0.65, 0, 2.8);
addBookshelf(1.65, -mangaD / 2 + 0.65, 0, 2.8);
addBookshelf(-mangaW / 2 + 0.65, -0.7, Math.PI / 2, 3.4);
addBookshelf(mangaW / 2 - 0.65, -0.7, -Math.PI / 2, 3.4);

// 室內：幾張桌子與椅子
const tableMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.65 });
const chairMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.6 });
const seatSpots = [];

function addTableAndChairs(localX, localZ) {
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.9), tableMat);
  table.position.set(localX, 0.78, localZ);
  table.castShadow = true;
  mangaHouseGroup.add(table);

  const legOffsets = [
    [-0.55, -0.36],
    [0.55, -0.36],
    [-0.55, 0.36],
    [0.55, 0.36]
  ];
  legOffsets.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.08), tableMat);
    leg.position.set(localX + lx, 0.39, localZ + lz);
    leg.castShadow = true;
    mangaHouseGroup.add(leg);
  });

  const chairOffsets = [
    { cx: localX, cz: localZ + 0.82, faceYaw: Math.PI },
    { cx: localX, cz: localZ - 0.82, faceYaw: 0 }
  ];
  chairOffsets.forEach(({ cx, cz, faceYaw }) => {
    const chairGroup = new THREE.Group();
    chairGroup.position.set(cx, 0, cz);
    chairGroup.rotation.y = faceYaw;

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.52), chairMat);
    seat.position.y = 0.48;
    seat.castShadow = true;
    chairGroup.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.45, 0.07), chairMat);
    back.position.set(0, 0.72, -0.23);
    back.castShadow = true;
    chairGroup.add(back);

    const cLegs = [
      [-0.21, -0.21],
      [0.21, -0.21],
      [-0.21, 0.21],
      [0.21, 0.21]
    ];
    cLegs.forEach(([lx, lz]) => {
      const cLeg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.06), chairMat);
      cLeg.position.set(lx, 0.24, lz);
      chairGroup.add(cLeg);
    });

    mangaHouseGroup.add(chairGroup);
    seatSpots.push({
      x: mangaX + cx,
      z: mangaZ + cz,
      yaw: faceYaw
    });
  });
}

addTableAndChairs(-1.45, 0.55);
addTableAndChairs(1.45, 0.55);

scene.add(mangaHouseGroup);

const mangaDoorWorldPos = new THREE.Vector3(mangaX, 0, mangaZ + mangaD / 2 + 0.05);

// 漫畫店外牆碰撞箱
colliders.push({ minX: mangaX - mangaW / 2, maxX: mangaX + mangaW / 2, minZ: mangaZ - mangaD / 2, maxZ: mangaZ - mangaD / 2 + 0.45 });
colliders.push({ minX: mangaX - mangaW / 2, maxX: mangaX - mangaW / 2 + 0.45, minZ: mangaZ - mangaD / 2, maxZ: mangaZ + mangaD / 2 });
colliders.push({ minX: mangaX + mangaW / 2 - 0.45, maxX: mangaX + mangaW / 2, minZ: mangaZ - mangaD / 2, maxZ: mangaZ + mangaD / 2 });
colliders.push({ minX: mangaX - mangaW / 2, maxX: mangaX - doorGap / 2, minZ: mangaZ + mangaD / 2 - 0.45, maxZ: mangaZ + mangaD / 2 });
colliders.push({ minX: mangaX + doorGap / 2, maxX: mangaX + mangaW / 2, minZ: mangaZ + mangaD / 2 - 0.45, maxZ: mangaZ + mangaD / 2 });

// 3. 第三棟房子（粉紅色小屋，西南側）
createHouse({
  x: -11.5,
  z: 11.5,
  width: 5.4,
  height: 3.2,
  depth: 5.2,
  wallColor: 0xf472b6,
  roofColor: 0xbe185d
});

// 4. 第四棟房子（青綠色小屋，東南側）
createHouse({
  x: 11.5,
  z: 11.5,
  width: 5.6,
  height: 3.4,
  depth: 5.4,
  wallColor: 0x2dd4bf,
  roofColor: 0x0f766e
});

// ==========================================
// 4. 多種樹木（蘋果樹、香蕉樹、櫻花樹、梅花樹）與碰撞箱
// ==========================================
function createVarietyTree(x, z, type) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.6, 10), trunkMat);
  trunk.position.y = 0.8;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  if (type === 'banana') {
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.75 });
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const leafPivot = new THREE.Group();
      leafPivot.position.set(0, 1.75, 0);
      leafPivot.rotation.y = angle;
      leafPivot.rotation.z = -0.55;

      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 1.55), leafMat);
      leaf.position.set(0, 0, 0.72);
      leaf.castShadow = true;
      leafPivot.add(leaf);
      tree.add(leafPivot);
    }

    const bananaMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI * 2;
      const banana = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.26, 0.09), bananaMat);
      banana.position.set(Math.cos(ang) * 0.16, 1.48, Math.sin(ang) * 0.16);
      banana.rotation.z = Math.cos(ang) * 0.25;
      banana.castShadow = true;
      tree.add(banana);
    }
  } else {
    let crownMainColor = 0x16a34a;
    let crownTopColor = 0x22c55e;
    if (type === 'sakura') {
      crownMainColor = 0xf9a8d4;
      crownTopColor = 0xfbcfe8;
    } else if (type === 'plum') {
      crownMainColor = 0xf43f5e;
      crownTopColor = 0xfb7185;
    }

    const c1 = new THREE.Mesh(
      new THREE.ConeGeometry(1.4, 2.0, 10),
      new THREE.MeshStandardMaterial({ color: crownMainColor, roughness: 0.8 })
    );
    c1.position.y = 2.35;
    c1.castShadow = true;
    tree.add(c1);

    const c2 = new THREE.Mesh(
      new THREE.ConeGeometry(1.05, 1.65, 10),
      new THREE.MeshStandardMaterial({ color: crownTopColor, roughness: 0.75 })
    );
    c2.position.y = 3.35;
    c2.castShadow = true;
    tree.add(c2);

    if (type === 'apple') {
      const appleMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
      const appleSpots = [
        [0.65, 2.0, 0.65],
        [-0.7, 2.2, 0.55],
        [0.2, 2.5, -0.75],
        [-0.45, 3.0, -0.45]
      ];
      appleSpots.forEach(([ax, ay, az]) => {
        const apple = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), appleMat);
        apple.position.set(ax, ay, az);
        tree.add(apple);
      });
    } else if (type === 'plum') {
      const plumBlossomMat = new THREE.MeshStandardMaterial({ color: 0xfff1f2, roughness: 0.5 });
      const plumSpots = [
        [0.6, 2.1, 0.6],
        [-0.65, 2.3, 0.5],
        [0.3, 2.8, -0.6]
      ];
      plumSpots.forEach(([px, py, pz]) => {
        const flower = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), plumBlossomMat);
        flower.position.set(px, py, pz);
        tree.add(flower);
      });
    }
  }

  scene.add(tree);

  colliders.push({
    minX: x - 0.42,
    maxX: x + 0.42,
    minZ: z - 0.42,
    maxZ: z + 0.42
  });
}

const treeList = [
  { x: -16.5, z: -16.5, type: 'sakura' },
  { x: -16.5, z: -4.2, type: 'apple' },
  { x: -4.2, z: -16.5, type: 'banana' },
  { x: 0.0, z: -12.0, type: 'plum' },
  { x: 4.2, z: -16.5, type: 'sakura' },
  { x: 16.5, z: -16.5, type: 'plum' },
  { x: 16.5, z: -4.2, type: 'apple' },
  { x: -16.5, z: 4.2, type: 'banana' },
  { x: -16.5, z: 16.5, type: 'apple' },
  { x: -4.2, z: 16.5, type: 'sakura' },
  { x: 4.2, z: 16.5, type: 'banana' },
  { x: 16.5, z: 4.2, type: 'plum' },
  { x: 16.5, z: 16.5, type: 'apple' }
];
treeList.forEach((t) => createVarietyTree(t.x, t.z, t.type));

// ==========================================
// 5. 正常人比例角色與 3D 動物建立
// ==========================================
function createCuteFaceTexture(blushColor = 'rgba(251, 113, 133, 0.55)') {
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 256;
  faceCanvas.height = 256;
  const ctx = faceCanvas.getContext('2d');

  ctx.fillStyle = '#fde68a';
  ctx.fillRect(0, 0, faceCanvas.width, faceCanvas.height);

  ctx.fillStyle = blushColor;
  ctx.beginPath();
  ctx.ellipse(62, 152, 22, 13, 0, 0, Math.PI * 2);
  ctx.ellipse(194, 152, 22, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(86, 124, 17, 0, Math.PI * 2);
  ctx.arc(170, 124, 17, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(81, 118, 6, 0, Math.PI * 2);
  ctx.arc(165, 118, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#9f1239';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(128, 145, 22, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(faceCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHumanCharacter({ x, z, shirtHex, pantsHex, hatHex, scale = 1 }) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  root.scale.setScalar(scale);
  scene.add(root);

  const visual = new THREE.Group();
  root.add(visual);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 });
  const faceMat = new THREE.MeshStandardMaterial({ map: createCuteFaceTexture(), roughness: 0.55 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.6 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.7 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x5c2d16, roughness: 0.7 });
  const hatMat = new THREE.MeshStandardMaterial({ color: hatHex, roughness: 0.5 });

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.56, 0.44), shirtMat);
  chest.position.y = 1.48;
  chest.castShadow = true;
  visual.add(chest);

  const waist = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.42, 0.38), shirtMat);
  waist.position.y = 1.02;
  waist.castShadow = true;
  visual.add(waist);

  const hip = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.4), pantsMat);
  hip.position.y = 0.76;
  hip.castShadow = true;
  visual.add(hip);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.24), skinMat);
  neck.position.y = 1.82;
  neck.castShadow = true;
  visual.add(neck);

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.68, 0.64),
    [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat]
  );
  head.position.y = 2.22;
  head.castShadow = true;
  visual.add(head);

  const hatTop = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.24, 0.68), hatMat);
  hatTop.position.set(0, 2.64, -0.02);
  hatTop.castShadow = true;
  visual.add(hatTop);

  const hatBrim = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.06, 0.26), hatMat);
  hatBrim.position.set(0, 2.53, 0.38);
  hatBrim.castShadow = true;
  visual.add(hatBrim);

  function makeArm(sideSign) {
    const pivot = new THREE.Group();
    pivot.position.set(sideSign * 0.54, 1.68, 0);

    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), shirtMat);
    shoulder.position.y = -0.06;
    shoulder.castShadow = true;
    pivot.add(shoulder);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.34, 0.2), shirtMat);
    upper.position.y = -0.28;
    upper.castShadow = true;
    pivot.add(upper);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.18), skinMat);
    forearm.position.y = -0.58;
    forearm.castShadow = true;
    pivot.add(forearm);

    visual.add(pivot);
    return pivot;
  }

  function makeLeg(sideSign) {
    const pivot = new THREE.Group();
    pivot.position.set(sideSign * 0.2, 0.66, 0);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.28), pantsMat);
    thigh.position.y = -0.17;
    thigh.castShadow = true;
    pivot.add(thigh);

    const calf = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.24), pantsMat);
    calf.position.y = -0.44;
    calf.castShadow = true;
    pivot.add(calf);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.1, 0.36), shoeMat);
    shoe.position.set(0, -0.61, 0.05);
    shoe.castShadow = true;
    pivot.add(shoe);

    visual.add(pivot);
    return pivot;
  }

  return {
    root,
    visual,
    leftArm: makeArm(-1),
    rightArm: makeArm(1),
    leftLeg: makeLeg(-1),
    rightLeg: makeLeg(1),
    phase: Math.random() * 10
  };
}

function createAnimal3D(kind, coatHex, x, z) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  scene.add(root);

  const visual = new THREE.Group();
  root.add(visual);

  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.7 });
  const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.55 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.62), coatMat);
  body.position.y = 0.28;
  body.castShadow = true;
  visual.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.4), coatMat);
  head.position.set(0, 0.54, 0.24);
  head.castShadow = true;
  visual.add(head);

  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), eyeMat);
  eyeL.position.set(-0.11, 0.58, 0.45);
  visual.add(eyeL);

  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), eyeMat);
  eyeR.position.set(0.11, 0.58, 0.45);
  visual.add(eyeR);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.05), pinkMat);
  nose.position.set(0, 0.51, 0.45);
  visual.add(nose);

  const earL = new THREE.Group();
  const earR = new THREE.Group();

  if (kind === 'rabbit') {
    [-1, 1].forEach((s, idx) => {
      const eg = idx === 0 ? earL : earR;
      eg.position.set(s * 0.11, 0.72, 0.22);
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.07), coatMat);
      ear.position.y = 0.18;
      ear.castShadow = true;
      eg.add(ear);
      visual.add(eg);
    });
  } else if (kind === 'cat') {
    [-1, 1].forEach((s, idx) => {
      const eg = idx === 0 ? earL : earR;
      eg.position.set(s * 0.14, 0.72, 0.22);
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 4), coatMat);
      ear.position.y = 0.1;
      ear.rotation.y = Math.PI / 4;
      ear.castShadow = true;
      eg.add(ear);
      visual.add(eg);
    });
  } else {
    [-1, 1].forEach((s, idx) => {
      const eg = idx === 0 ? earL : earR;
      eg.position.set(s * 0.23, 0.62, 0.22);
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.14), pinkMat);
      ear.position.y = -0.1;
      ear.castShadow = true;
      eg.add(ear);
      visual.add(eg);
    });
  }

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.22), coatMat);
  tail.position.set(0, 0.36, -0.38);
  tail.castShadow = true;
  visual.add(tail);

  return { root, visual, earL, earR, phase: Math.random() * 10 };
}

// 主角與腳邊小白兔
const playerChar = createHumanCharacter({
  x: 0,
  z: 6.5,
  shirtHex: 0xef4444,
  pantsHex: 0x1e40af,
  hatHex: 0xdc2626,
  scale: 1
});
const playerRoot = playerChar.root;
const playerVisual = playerChar.visual;
const playerBunny = createAnimal3D('rabbit', 0xffffff, playerRoot.position.x + 1.05, playerRoot.position.z + 0.6);

// 小鎮上的多位路人與各自腳邊的 3D 動物
const npcConfigs = [
  { x: -3.5, z: -2.5, shirt: 0x10b981, pants: 0x334155, hat: 0xf59e0b, animalKind: 'dog', animalColor: 0xd97706 },
  { x: 3.8, z: -3.5, shirt: 0xa855f7, pants: 0x1e293b, hat: 0xf472b6, animalKind: 'cat', animalColor: 0xfdba74 },
  { x: -4.2, z: 3.8, shirt: 0x06b6d4, pants: 0x1d4ed8, hat: 0x22c55e, animalKind: 'rabbit', animalColor: 0xfce7f3 },
  { x: 4.5, z: 4.2, shirt: 0xf97316, pants: 0x374151, hat: 0x3b82f6, animalKind: 'dog', animalColor: 0x92400e }
];

const townCompanions = npcConfigs.map((cfg) => {
  const person = createHumanCharacter({
    x: cfg.x,
    z: cfg.z,
    shirtHex: cfg.shirt,
    pantsHex: cfg.pants,
    hatHex: cfg.hat,
    scale: 0.95
  });
  const pet = createAnimal3D(cfg.animalKind, cfg.animalColor, cfg.x + 0.9, cfg.z + 0.6);
  return {
    person,
    pet,
    wanderTimer: 0.5 + Math.random() * 1.5,
    dirX: (Math.random() - 0.5) * 2,
    dirZ: (Math.random() - 0.5) * 2
  };
});

camera.position.set(playerRoot.position.x, 6.5, playerRoot.position.z + 9.5);
camera.lookAt(playerRoot.position.x, 1.4, playerRoot.position.z - 1.5);

// ==========================================
// 6. 輸入控制（鍵盤方向鍵 / WASD / E + 手機按鈕）
// ==========================================
const inputState = {
  up: false,
  down: false,
  left: false,
  right: false
};

// 狀態機：'roaming' | 'opening_door' | 'entering_shop' | 'playing_game' | 'exiting_shop' | 'entering_manga' | 'in_manga'
let mode = 'roaming';
let doorAngle = 0;
let mangaDoorAngle = 0;
let celebrateTimer = 0;
let enterShopTimer = 0;
let enterMangaTimer = 0;
let isSittingInManga = false;

const promptBanner = document.getElementById('prompt-banner');
const clearBanner = document.getElementById('clear-banner');
const blackoutOverlay = document.getElementById('blackout-overlay');
const gameIframe = document.getElementById('game-iframe');
const mangaHud = document.getElementById('manga-hud');
const mangaStatus = document.getElementById('manga-status');
const btnLeaveManga = document.getElementById('btn-leave-manga');

function getNearestSeat() {
  let best = null;
  let minDist = Infinity;
  for (const spot of seatSpots) {
    const d = Math.hypot(playerRoot.position.x - spot.x, playerRoot.position.z - spot.z);
    if (d < minDist) {
      minDist = d;
      best = { ...spot, dist: d };
    }
  }
  return best;
}

function startEnterMangaShop() {
  isSittingInManga = false;
  mangaDoorAngle = -Math.PI / 2 + 0.15;
  mangaDoorPivot.rotation.y = mangaDoorAngle;
  promptBanner.style.display = 'none';
  enterMangaTimer = 0;
  mode = 'entering_manga';
}

function exitMangaShop() {
  isSittingInManga = false;
  mangaHud.style.display = 'none';
  blackoutOverlay.classList.remove('active');
  // 回到漫畫店門外街道並面向南方
  playerRoot.position.set(mangaDoorWorldPos.x, 0, mangaDoorWorldPos.z + 1.25);
  playerRoot.rotation.y = 0;
  playerBunny.root.position.set(playerRoot.position.x + 1.0, 0, playerRoot.position.z + 0.6);
  mangaDoorAngle = 0;
  mangaDoorPivot.rotation.y = 0;
  mode = 'roaming';
}

btnLeaveManga.addEventListener('click', () => {
  if (mode === 'in_manga') exitMangaShop();
});

function triggerInteractE() {
  if (mode === 'in_manga') {
    if (isSittingInManga) {
      isSittingInManga = false;
      playerRoot.position.z += 0.55;
      mangaStatus.textContent = '你站起來了！靠近椅子按 E 坐下看漫畫／聊天，走到門口按 E 離開。';
      return;
    }
    const distToMangaDoor = playerRoot.position.distanceTo(mangaDoorWorldPos);
    if (distToMangaDoor <= 2.2) {
      exitMangaShop();
      return;
    }
    const seat = getNearestSeat();
    if (seat && seat.dist <= 1.85) {
      isSittingInManga = true;
      playerRoot.position.set(seat.x, 0, seat.z);
      playerRoot.rotation.y = seat.yaw;
      mangaStatus.textContent = '你正坐在漫畫店桌椅上悠閒看漫畫、聊天～（再按 E 站起來）';
    }
    return;
  }

  if (mode !== 'roaming') return;

  const distToArcadeDoor = playerRoot.position.distanceTo(arcadeHouse.doorWorldPos);
  if (distToArcadeDoor <= 2.2) {
    mode = 'opening_door';
    promptBanner.style.display = 'none';
    return;
  }

  const distToMangaDoor = playerRoot.position.distanceTo(mangaDoorWorldPos);
  if (distToMangaDoor <= 2.3) {
    startEnterMangaShop();
  }
}

window.addEventListener('keydown', (e) => {
  if (mode === 'playing_game') return;

  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
    e.preventDefault();
  }
  if (e.key === 'ArrowUp' || key === 'w') inputState.up = true;
  if (e.key === 'ArrowDown' || key === 's') inputState.down = true;
  if (e.key === 'ArrowLeft' || key === 'a') inputState.left = true;
  if (e.key === 'ArrowRight' || key === 'd') inputState.right = true;
  if (key === 'e') triggerInteractE();
});

window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  if (e.key === 'ArrowUp' || key === 'w') inputState.up = false;
  if (e.key === 'ArrowDown' || key === 's') inputState.down = false;
  if (e.key === 'ArrowLeft' || key === 'a') inputState.left = false;
  if (e.key === 'ArrowRight' || key === 'd') inputState.right = false;
});

function bindHoldButton(btnId, stateKey) {
  const btn = document.getElementById(btnId);
  const setPressed = (active) => {
    if (isSittingInManga && active) {
      isSittingInManga = false;
    }
    inputState[stateKey] = active;
    btn.classList.toggle('pressed', active);
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    setPressed(true);
  });
  btn.addEventListener('pointerup', () => setPressed(false));
  btn.addEventListener('pointercancel', () => setPressed(false));
  btn.addEventListener('pointerleave', () => setPressed(false));
}

bindHoldButton('btn-up', 'up');
bindHoldButton('btn-down', 'down');
bindHoldButton('btn-left', 'left');
bindHoldButton('btn-right', 'right');

const btnE = document.getElementById('btn-e');
btnE.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  btnE.classList.add('pressed');
  triggerInteractE();
});
btnE.addEventListener('pointerup', () => btnE.classList.remove('pressed'));
btnE.addEventListener('pointercancel', () => btnE.classList.remove('pressed'));
btnE.addEventListener('pointerleave', () => btnE.classList.remove('pressed'));

// ==========================================
// 7. 碰撞偵測與小鎮邊界限制
// ==========================================
const PLAYER_RADIUS = 0.45;
const TOWN_BOUND = TOWN_HALF_SIZE - PLAYER_RADIUS - 0.3;

function canMoveTo(x, z, insideManga = false) {
  if (insideManga) {
    return (
      x > mangaX - mangaW / 2 + 0.85 &&
      x < mangaX + mangaW / 2 - 0.85 &&
      z > mangaZ - mangaD / 2 + 1.15 &&
      z < mangaZ + mangaD / 2 - 0.65
    );
  }

  if (x < -TOWN_BOUND || x > TOWN_BOUND || z < -TOWN_BOUND || z > TOWN_BOUND) {
    return false;
  }
  for (let i = 0; i < colliders.length; i++) {
    const box = colliders[i];
    const closestX = Math.max(box.minX, Math.min(x, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
    const dx = x - closestX;
    const dz = z - closestZ;
    if (dx * dx + dz * dz < PLAYER_RADIUS * PLAYER_RADIUS) {
      return false;
    }
  }
  return true;
}

// ==========================================
// 8. 載入 game/index.html 與接收 postMessage
// ==========================================
let clearBannerTimeout = null;

function openArcadeGame() {
  mode = 'playing_game';
  gameIframe.style.display = 'block';
  gameIframe.src = 'game/index.html';

  gameIframe.onload = () => {
    try {
      gameIframe.contentWindow.focus();
    } catch (_) {
      gameIframe.focus();
    }
  };
}

window.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'game-cleared') return;

  const score = typeof data.score === 'number' ? data.score : 3;

  gameIframe.style.display = 'none';
  gameIframe.src = 'about:blank';
  blackoutOverlay.classList.remove('active');

  playerRoot.position.set(
    arcadeHouse.doorWorldPos.x,
    0,
    arcadeHouse.doorWorldPos.z + 0.3
  );
  playerRoot.rotation.y = 0;

  playerBunny.root.position.set(
    arcadeHouse.doorWorldPos.x + 1.05,
    0,
    arcadeHouse.doorWorldPos.z + 0.5
  );

  doorAngle = -Math.PI / 2 + 0.15;
  if (arcadeHouse.doorPivot) {
    arcadeHouse.doorPivot.rotation.y = doorAngle;
  }

  clearBanner.textContent = `闖關完成！得分 ${score} / 3`;
  clearBanner.style.display = 'block';
  if (clearBannerTimeout) clearTimeout(clearBannerTimeout);
  clearBannerTimeout = setTimeout(() => {
    clearBanner.style.display = 'none';
  }, 4500);

  celebrateTimer = 1.35;
  mode = 'exiting_shop';
});

// ==========================================
// 9. 手腳擺動、坐姿聊天、慶祝動作與動物動畫
// ==========================================
function applyCharacterPose(charObj, isMoving, isSitting, celebrating, dt) {
  if (celebrating) {
    charObj.leftArm.rotation.x = -Math.PI * 0.88;
    charObj.rightArm.rotation.x = -Math.PI * 0.88;
    charObj.leftLeg.rotation.x = 0.2;
    charObj.rightLeg.rotation.x = -0.2;
    charObj.visual.position.y = 0;
    return;
  }

  if (isSitting) {
    charObj.visual.position.y = -0.24;
    charObj.leftLeg.rotation.x = -Math.PI / 2;
    charObj.rightLeg.rotation.x = -Math.PI / 2;
    charObj.leftArm.rotation.x = -0.75 + Math.sin(performance.now() * 0.005) * 0.12;
    charObj.rightArm.rotation.x = -0.75 - Math.sin(performance.now() * 0.005) * 0.12;
    return;
  }

  charObj.visual.position.y = 0;
  if (isMoving) {
    charObj.phase += dt * 11;
    const swing = Math.sin(charObj.phase) * 0.72;
    charObj.leftArm.rotation.x = swing;
    charObj.rightArm.rotation.x = -swing;
    charObj.leftLeg.rotation.x = -swing;
    charObj.rightLeg.rotation.x = swing;
  } else {
    charObj.leftArm.rotation.x *= 0.8;
    charObj.rightArm.rotation.x *= 0.8;
    charObj.leftLeg.rotation.x *= 0.8;
    charObj.rightLeg.rotation.x *= 0.8;
  }
}

function updateAnimalFollower(animalObj, leaderRoot, offsetRight, offsetBack, dt) {
  const backX = -Math.sin(leaderRoot.rotation.y);
  const backZ = -Math.cos(leaderRoot.rotation.y);
  const rightX = Math.cos(leaderRoot.rotation.y);
  const rightZ = -Math.sin(leaderRoot.rotation.y);

  const targetX = leaderRoot.position.x + backX * offsetBack + rightX * offsetRight;
  const targetZ = leaderRoot.position.z + backZ * offsetBack + rightZ * offsetRight;

  const toX = targetX - animalObj.root.position.x;
  const toZ = targetZ - animalObj.root.position.z;
  const dist = Math.hypot(toX, toZ);

  if (dist > 0.15) {
    const speed = Math.min(7.5, Math.max(3.2, dist * 4.5));
    const nx = animalObj.root.position.x + (toX / dist) * speed * dt;
    const nz = animalObj.root.position.z + (toZ / dist) * speed * dt;
    if (canMoveTo(nx, animalObj.root.position.z, mode === 'in_manga')) {
      animalObj.root.position.x = nx;
    }
    if (canMoveTo(animalObj.root.position.x, nz, mode === 'in_manga')) {
      animalObj.root.position.z = nz;
    }

    const targetYaw = Math.atan2(toX, toZ);
    let diff = targetYaw - animalObj.root.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    animalObj.root.rotation.y += diff * Math.min(1, dt * 12);

    animalObj.phase += dt * 14;
    animalObj.visual.position.y = Math.abs(Math.sin(animalObj.phase)) * 0.24;
    animalObj.earL.rotation.x = -0.2 + Math.sin(animalObj.phase) * 0.2;
    animalObj.earR.rotation.x = -0.2 - Math.sin(animalObj.phase) * 0.2;
  } else {
    animalObj.phase += dt * 4;
    animalObj.visual.position.y = Math.abs(Math.sin(animalObj.phase)) * 0.04;
    animalObj.earL.rotation.x = Math.sin(animalObj.phase * 0.5) * 0.06;
    animalObj.earR.rotation.x = -Math.sin(animalObj.phase * 0.5) * 0.06;
  }
}

function updateTownCompanions(dt) {
  for (const comp of townCompanions) {
    comp.wanderTimer -= dt;
    if (comp.wanderTimer <= 0) {
      comp.wanderTimer = 1.4 + Math.random() * 2.2;
      const angle = Math.random() * Math.PI * 2;
      comp.dirX = Math.cos(angle);
      comp.dirZ = Math.sin(angle);
    }

    const speed = 2.1;
    const nx = comp.person.root.position.x + comp.dirX * speed * dt;
    const nz = comp.person.root.position.z + comp.dirZ * speed * dt;
    let moved = false;

    if (canMoveTo(nx, comp.person.root.position.z, false)) {
      comp.person.root.position.x = nx;
      moved = true;
    } else {
      comp.dirX *= -1;
    }

    if (canMoveTo(comp.person.root.position.x, nz, false)) {
      comp.person.root.position.z = nz;
      moved = true;
    } else {
      comp.dirZ *= -1;
    }

    if (comp.dirX !== 0 || comp.dirZ !== 0) {
      const targetYaw = Math.atan2(comp.dirX, comp.dirZ);
      let diff = targetYaw - comp.person.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      comp.person.root.rotation.y += diff * Math.min(1, dt * 8);
    }

    applyCharacterPose(comp.person, moved, false, false, dt);
    updateAnimalFollower(comp.pet, comp.person.root, 0.9, 0.85, dt);
  }
}

// ==========================================
// 10. 主動畫迴圈
// ==========================================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  const moveSpeed = 6.2;
  let moving = false;

  if (mode === 'roaming' || mode === 'in_manga') {
    let dx = 0;
    let dz = 0;
    if (inputState.up) dz -= 1;
    if (inputState.down) dz += 1;
    if (inputState.left) dx -= 1;
    if (inputState.right) dx += 1;

    if (dx !== 0 || dz !== 0) {
      isSittingInManga = false;
      const len = Math.hypot(dx, dz);
      dx /= len;
      dz /= len;

      const curSpeed = mode === 'in_manga' ? 4.2 : moveSpeed;
      const nextX = playerRoot.position.x + dx * curSpeed * dt;
      const nextZ = playerRoot.position.z + dz * curSpeed * dt;

      if (canMoveTo(nextX, playerRoot.position.z, mode === 'in_manga')) {
        playerRoot.position.x = nextX;
        moving = true;
      }
      if (canMoveTo(playerRoot.position.x, nextZ, mode === 'in_manga')) {
        playerRoot.position.z = nextZ;
        moving = true;
      }

      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - playerRoot.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      playerRoot.rotation.y += diff * Math.min(1, dt * 14);
    }

    if (mode === 'roaming') {
      const distToArcadeDoor = playerRoot.position.distanceTo(arcadeHouse.doorWorldPos);
      const distToMangaDoor = playerRoot.position.distanceTo(mangaDoorWorldPos);

      if (distToArcadeDoor <= 2.0) {
        promptBanner.textContent = '按 E 開門（GAME 電玩店）';
        promptBanner.style.display = 'block';
      } else if (distToMangaDoor <= 2.3) {
        promptBanner.textContent = '按 E 開門走進漫畫店';
        promptBanner.style.display = 'block';
      } else {
        promptBanner.style.display = 'none';
      }
      doorAngle += (0 - doorAngle) * Math.min(1, dt * 8);
    } else {
      promptBanner.style.display = 'none';
      const nearSeat = getNearestSeat();
      const distDoor = playerRoot.position.distanceTo(mangaDoorWorldPos);
      if (isSittingInManga) {
        mangaStatus.textContent = '你正坐在漫畫店桌椅上悠閒看漫畫、聊天～（按 E 站起來）';
      } else if (distDoor <= 2.0) {
        mangaStatus.textContent = '靠近漫畫店門口了！按 E 或點下方按鈕走回小鎮。';
      } else if (nearSeat && nearSeat.dist <= 1.75) {
        mangaStatus.textContent = '靠近椅子了！按 E 坐下看漫畫／聊天。';
      } else {
        mangaStatus.textContent = '漫畫店內：四周有漫畫書牆與桌椅，靠近椅子按 E 坐下看漫畫／聊天。';
      }
    }

    applyCharacterPose(playerChar, moving, isSittingInManga, false, dt);
  } else if (mode === 'opening_door') {
    const targetOpenAngle = -Math.PI / 2 + 0.15;
    doorAngle += (targetOpenAngle - doorAngle) * Math.min(1, dt * 9);
    if (Math.abs(doorAngle - targetOpenAngle) < 0.04) {
      doorAngle = targetOpenAngle;
      mode = 'entering_shop';
      enterShopTimer = 0;
    }
    applyCharacterPose(playerChar, false, false, false, dt);
  } else if (mode === 'entering_shop') {
    enterShopTimer += dt;
    playerRoot.rotation.y = Math.PI;
    playerRoot.position.z -= 3.2 * dt;
    moving = true;
    applyCharacterPose(playerChar, moving, false, false, dt);

    if (enterShopTimer >= 0.45) {
      blackoutOverlay.classList.add('active');
    }
    if (enterShopTimer >= 0.85) {
      openArcadeGame();
    }
  } else if (mode === 'entering_manga') {
    enterMangaTimer += dt;
    playerRoot.rotation.y = Math.PI;
    playerRoot.position.z -= 3.2 * dt;
    moving = true;
    applyCharacterPose(playerChar, moving, false, false, dt);

    if (enterMangaTimer >= 0.25) {
      blackoutOverlay.classList.add('active');
    }
    if (enterMangaTimer >= 0.55) {
      // 放到漫畫店中央偏前位置，讓玩家清楚看到書牆與桌椅
      playerRoot.position.set(mangaX, 0, mangaZ + 1.35);
      playerRoot.rotation.y = Math.PI;
      playerBunny.root.position.set(mangaX + 0.85, 0, mangaZ + 1.85);
      mangaHud.style.display = 'block';
      mangaStatus.textContent = '走進藍色漫畫店了！四周有滿滿漫畫書牆與桌椅，靠近椅子按 E 坐下看漫畫／聊天。';
      blackoutOverlay.classList.remove('active');
      mode = 'in_manga';
    }
  } else if (mode === 'exiting_shop') {
    celebrateTimer -= dt;

    if (celebrateTimer > 0.7) {
      playerRoot.position.z += 4.2 * dt;
      moving = true;
    }

    const isCelebrating = celebrateTimer <= 1.15 && celebrateTimer > 0.15;
    applyCharacterPose(playerChar, moving, false, isCelebrating, dt);

    if (celebrateTimer <= 1.15 && celebrateTimer > 0.55) {
      const jumpProgress = (1.15 - celebrateTimer) / 0.6;
      playerVisual.position.y = Math.sin(jumpProgress * Math.PI) * 1.15;
    } else {
      playerVisual.position.y = 0;
    }

    if (celebrateTimer <= 0) {
      doorAngle = 0;
      playerVisual.position.y = 0;
      applyCharacterPose(playerChar, false, false, false, dt);
      mode = 'roaming';
    }
  }

  if (arcadeHouse.doorPivot) {
    arcadeHouse.doorPivot.rotation.y = doorAngle;
  }

  updateAnimalFollower(playerBunny, playerRoot, 0.95, 1.05, dt);
  updateTownCompanions(dt);

  // 相機跟隨：在漫畫店內時將相機拉近到室內上方視角，不被外牆或屋頂遮擋
  if (mode === 'in_manga') {
    const insideCamX = THREE.MathUtils.clamp(playerRoot.position.x, mangaX - 1.6, mangaX + 1.6);
    const insideCamY = 3.65;
    const insideCamZ = THREE.MathUtils.clamp(playerRoot.position.z + 3.4, mangaZ - 0.8, mangaZ + 3.1);
    camera.position.x += (insideCamX - camera.position.x) * Math.min(1, dt * 8);
    camera.position.y += (insideCamY - camera.position.y) * Math.min(1, dt * 8);
    camera.position.z += (insideCamZ - camera.position.z) * Math.min(1, dt * 8);
    camera.lookAt(mangaX, 1.25, mangaZ - 1.2);
  } else {
    const desiredCamX = playerRoot.position.x;
    const desiredCamY = playerRoot.position.y + 6.5;
    const desiredCamZ = playerRoot.position.z + 9.5;
    camera.position.x += (desiredCamX - camera.position.x) * Math.min(1, dt * 7);
    camera.position.y += (desiredCamY - camera.position.y) * Math.min(1, dt * 7);
    camera.position.z += (desiredCamZ - camera.position.z) * Math.min(1, dt * 7);
    camera.lookAt(playerRoot.position.x, playerRoot.position.y + 1.35, playerRoot.position.z - 1.5);
  }

  renderer.render(scene, camera);
}

animate();

// ==========================================
// 11. 視窗大小改變時自動更新比例與畫布尺寸
// ==========================================
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});