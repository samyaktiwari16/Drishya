import { useEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";

/**
 * Helper: Creates a stylized 3D kid character with head, backpack/torso, arms, legs,
 * and returns named sub-parts for procedural + GSAP animation.
 */
function createKidFigure({
  shirtColor = 0x10b981,
  pantsColor = 0x1e293b,
  skinColor = 0xf5cba7,
  hairColor = 0x2c1e16,
  sitting = false,
  hasBackpack = false,
}) {
  const kid = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.6 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.55 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.7 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.8 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.2), shirtMat);
  torso.position.y = sitting ? 0.42 : 0.58;
  torso.castShadow = true;
  kid.add(torso);

  if (hasBackpack) {
    const packMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 });
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.12), packMat);
    pack.position.set(0, torso.position.y + 0.02, -0.15);
    pack.castShadow = true;
    kid.add(pack);
  }

  // Head group (bob/nod pivot)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, torso.position.y + 0.3, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 18), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.168, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCap.position.y = 0.02;
  hairCap.rotation.x = -0.15;
  headGroup.add(hairCap);
  kid.add(headGroup);

  // Arms (pivoted at shoulders)
  const armGeo = new THREE.BoxGeometry(0.1, 0.28, 0.1);
  armGeo.translate(0, -0.12, 0);

  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-0.21, torso.position.y + 0.13, 0);
  leftArm.castShadow = true;
  kid.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0.21, torso.position.y + 0.13, 0);
  rightArm.castShadow = true;
  kid.add(rightArm);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.12, 0.34, 0.12);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);

  if (sitting) {
    leftLeg.rotation.x = -Math.PI / 2.2;
    rightLeg.rotation.x = -Math.PI / 2.2;
    leftLeg.position.set(-0.09, 0.24, 0.14);
    rightLeg.position.set(0.09, 0.24, 0.14);
  } else {
    leftLeg.position.set(-0.09, 0.2, 0);
    rightLeg.position.set(0.09, 0.2, 0);
  }
  leftLeg.castShadow = true;
  rightLeg.castShadow = true;
  kid.add(leftLeg, rightLeg);

  return { group: kid, headGroup, leftArm, rightArm, leftLeg, rightLeg, torso };
}

/**
 * Interactive Three.js + GSAP 3D School Campus Diorama shown on LogoutPage.
 * Features:
 * - School building with clock tower, portico & fluttering flag
 * - Kids studying over open books at a study table
 * - Kids working on glowing 3D laptops with rising digital particles
 * - Kids playing catch with a bouncing ball & playground slide/seesaw
 * - Smooth GSAP 3D camera/diorama tilt & dynamic spotlight tracking pointer movement
 */
export default function ThreeSchoolLogoutCanvas() {
  const mountRef = useRef(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 4.6, 11.8);
    camera.lookAt(0, 0.6, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
    sunLight.position.set(7, 11, 8);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 35;
    sunLight.shadow.camera.left = -9;
    sunLight.shadow.camera.right = 9;
    sunLight.shadow.camera.top = 9;
    sunLight.shadow.camera.bottom = -9;
    scene.add(sunLight);

    const fillLight = new THREE.PointLight(0x10b981, 1.8, 22);
    fillLight.position.set(-6, 4, 5);
    scene.add(fillLight);

    const pointerLight = new THREE.PointLight(0x38bdf8, 2.2, 16);
    pointerLight.position.set(0, 4.5, 4);
    scene.add(pointerLight);

    const applyThemeLighting = () => {
      const isDark = document.documentElement.classList.contains("dark");
      ambientLight.intensity = isDark ? 0.65 : 0.95;
      sunLight.intensity = isDark ? 1.45 : 1.95;
      fillLight.intensity = isDark ? 2.4 : 1.4;
      pointerLight.intensity = isDark ? 3.2 : 1.8;
    };
    applyThemeLighting();

    const themeObserver = new MutationObserver(applyThemeLighting);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    // Master diorama group rotated smoothly by GSAP on pointer movement
    const worldGroup = new THREE.Group();
    const getBaseOffsetX = (w) => (w >= 1024 ? 1.85 : 0);
    worldGroup.position.set(getBaseOffsetX(width), -0.35, 0);
    scene.add(worldGroup);

    // -------------------------------------------------------------------------
    // 1. CAMPUS GROUND ISLAND & WALKWAYS
    // -------------------------------------------------------------------------
    const baseEarth = new THREE.Mesh(
      new THREE.CylinderGeometry(6.3, 5.7, 0.5, 48),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
    );
    baseEarth.position.y = -0.35;
    baseEarth.receiveShadow = true;
    worldGroup.add(baseEarth);

    const campusLawn = new THREE.Mesh(
      new THREE.CylinderGeometry(6.35, 6.35, 0.22, 48),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 })
    );
    campusLawn.position.y = -0.02;
    campusLawn.receiveShadow = true;
    worldGroup.add(campusLawn);

    // Paved courtyard walkway
    const plaza = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.06, 3.8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 })
    );
    plaza.position.set(0, 0.1, 1.35);
    plaza.receiveShadow = true;
    worldGroup.add(plaza);

    // Trees around campus perimeter
    const treePositions = [
      [-4.9, -2.1, 1.05],
      [-5.2, 0.7, 0.9],
      [4.8, -2.2, 1.1],
      [5.1, 0.5, 0.88],
      [-3.5, -3.5, 0.95],
      [3.6, -3.4, 1.0],
    ];
    treePositions.forEach(([x, z, s]) => {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12 * s, 0.16 * s, 0.9 * s, 8),
        new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.9 })
      );
      trunk.position.y = 0.45 * s;
      trunk.castShadow = true;
      tree.add(trunk);

      const foliageMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75 });
      const crown1 = new THREE.Mesh(new THREE.ConeGeometry(0.62 * s, 1.05 * s, 10), foliageMat);
      crown1.position.y = 1.15 * s;
      crown1.castShadow = true;
      const crown2 = new THREE.Mesh(new THREE.ConeGeometry(0.46 * s, 0.85 * s, 10), foliageMat);
      crown2.position.y = 1.65 * s;
      crown2.castShadow = true;
      tree.add(crown1, crown2);
      tree.position.set(x, 0.08, z);
      worldGroup.add(tree);
    });

    // -------------------------------------------------------------------------
    // 2. SCHOOL BUILDING (Main facade, portico, clock tower, warm windows, flag)
    // -------------------------------------------------------------------------
    const schoolGroup = new THREE.Group();
    schoolGroup.position.set(0, 0.1, -1.75);
    worldGroup.add(schoolGroup);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.65 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.5 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55 });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });

    // Main two-story hall
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.1, 1.8), wallMat);
    mainBody.position.y = 1.05;
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    schoolGroup.add(mainBody);

    // Roof prism
    const mainRoof = new THREE.Mesh(new THREE.ConeGeometry(3.85, 0.95, 4), roofMat);
    mainRoof.position.y = 2.55;
    mainRoof.rotation.y = Math.PI / 4;
    mainRoof.scale.set(1.08, 1, 0.56);
    mainRoof.castShadow = true;
    schoolGroup.add(mainRoof);

    // Center entrance portico
    const portico = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.45, 0.48), wallMat);
    portico.position.set(0, 1.22, 0.92);
    portico.castShadow = true;
    schoolGroup.add(portico);

    // School doors
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 1.05, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.5 })
    );
    door.position.set(0, 0.52, 1.15);
    schoolGroup.add(door);

    // Clock Tower above portico
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, 0.95), wallMat);
    tower.position.set(0, 2.85, 0.25);
    tower.castShadow = true;
    schoolGroup.add(tower);

    const towerSpire = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.9, 4), trimMat);
    towerSpire.position.set(0, 3.85, 0.25);
    towerSpire.rotation.y = Math.PI / 4;
    towerSpire.castShadow = true;
    schoolGroup.add(towerSpire);

    // Clock dial
    const clockFace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.06, 20),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef9c3, emissiveIntensity: 0.35 })
    );
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.set(0, 2.95, 0.74);
    schoolGroup.add(clockFace);

    // Fluttering Flagpole
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.3 })
    );
    pole.position.set(0, 4.65, 0.25);
    schoolGroup.add(pole);

    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.3, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.25 })
    );
    flag.position.set(0.28, 4.92, 0.25);
    schoolGroup.add(flag);

    // Classroom windows (2 rows x 4 wings)
    [-2.0, -1.25, 1.25, 2.0].forEach((wx) => {
      [0.72, 1.52].forEach((wy) => {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.06), windowGlowMat);
        win.position.set(wx, wy, 0.91);
        schoolGroup.add(win);
      });
    });

    // -------------------------------------------------------------------------
    // 3. ZONE A (LEFT): KIDS STUDYING WITH OPEN BOOKS
    // -------------------------------------------------------------------------
    const studyGroup = new THREE.Group();
    studyGroup.position.set(-2.45, 0.12, 1.3);
    studyGroup.rotation.y = 0.28;
    worldGroup.add(studyGroup);

    const deskMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.6 });
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.8), deskMat);
    tableTop.position.y = 0.48;
    tableTop.castShadow = true;
    studyGroup.add(tableTop);

    [
      [-0.65, -0.32],
      [0.65, -0.32],
      [-0.65, 0.32],
      [0.65, 0.32],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.48, 8), deskMat);
      leg.position.set(lx, 0.24, lz);
      studyGroup.add(leg);
    });

    // Open books on desk
    const createOpenBook = (color) => {
      const book = new THREE.Group();
      const cover = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.03, 0.28),
        new THREE.MeshStandardMaterial({ color })
      );
      const pageL = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.035, 0.24),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc })
      );
      pageL.position.set(-0.095, 0.015, 0);
      pageL.rotation.z = 0.14;
      const pageR = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.035, 0.24),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc })
      );
      pageR.position.set(0.095, 0.015, 0);
      pageR.rotation.z = -0.14;
      book.add(cover, pageL, pageR);
      return book;
    };

    const book1 = createOpenBook(0x2563eb);
    book1.position.set(-0.36, 0.54, 0.06);
    const book2 = createOpenBook(0xe11d48);
    book2.position.set(0.36, 0.54, -0.06);
    book2.rotation.y = Math.PI;
    studyGroup.add(book1, book2);

    // Stacked books in middle
    const stackColors = [0x10b981, 0xf59e0b, 0x6366f1];
    stackColors.forEach((c, idx) => {
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.055, 0.18),
        new THREE.MeshStandardMaterial({ color: c })
      );
      b.position.set(0, 0.55 + idx * 0.058, 0);
      b.rotation.y = idx * 0.2;
      b.castShadow = true;
      studyGroup.add(b);
    });

    // Two sitting kids studying
    const studyKid1 = createKidFigure({
      shirtColor: 0x0ea5e9,
      pantsColor: 0x1e293b,
      hairColor: 0x271910,
      sitting: true,
    });
    studyKid1.group.position.set(-0.36, 0, -0.58);
    studyKid1.leftArm.rotation.x = -0.9;
    studyKid1.rightArm.rotation.x = -0.9;
    studyGroup.add(studyKid1.group);

    const studyKid2 = createKidFigure({
      shirtColor: 0xf43f5e,
      pantsColor: 0x334155,
      hairColor: 0x4a2c18,
      sitting: true,
    });
    studyKid2.group.position.set(0.36, 0, 0.58);
    studyKid2.group.rotation.y = Math.PI;
    studyKid2.leftArm.rotation.x = -0.9;
    studyKid2.rightArm.rotation.x = -0.9;
    studyGroup.add(studyKid2.group);

    // Floating holographic knowledge ring over study table
    const studyOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.6,
      })
    );
    studyOrb.position.set(0, 1.35, 0);
    studyGroup.add(studyOrb);

    // -------------------------------------------------------------------------
    // 4. ZONE B (CENTER-RIGHT): KIDS WORKING ON GLOWING LAPTOPS
    // -------------------------------------------------------------------------
    const laptopZone = new THREE.Group();
    laptopZone.position.set(0.25, 0.12, 2.25);
    laptopZone.rotation.y = -0.15;
    worldGroup.add(laptopZone);

    const techDeskMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.3 });

    const techTable = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.72), techDeskMat);
    techTable.position.y = 0.5;
    techTable.castShadow = true;
    laptopZone.add(techTable);

    [-0.78, 0.78].forEach((tx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.52), metalMat);
      leg.position.set(tx, 0.25, 0);
      laptopZone.add(leg);
    });

    const createLaptop = (glowColor) => {
      const laptop = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.025, 0.26),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.25 })
      );
      laptop.add(base);

      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.012, -0.125);
      lidPivot.rotation.x = -0.32;

      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.26, 0.02),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6 })
      );
      lid.position.set(0, 0.13, 0);
      lidPivot.add(lid);

      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.33, 0.21),
        new THREE.MeshStandardMaterial({
          color: glowColor,
          emissive: glowColor,
          emissiveIntensity: 1.0,
        })
      );
      screen.position.set(0, 0.13, 0.012);
      lidPivot.add(screen);

      laptop.add(lidPivot);
      return laptop;
    };

    const laptop1 = createLaptop(0x34d399);
    laptop1.position.set(-0.42, 0.55, 0.04);
    laptop1.rotation.y = Math.PI;
    laptopZone.add(laptop1);

    const laptop2 = createLaptop(0x38bdf8);
    laptop2.position.set(0.42, 0.55, 0.04);
    laptop2.rotation.y = Math.PI;
    laptopZone.add(laptop2);

    const laptopKid1 = createKidFigure({
      shirtColor: 0x10b981,
      pantsColor: 0x0f172a,
      hairColor: 0x1e1b4b,
      sitting: true,
    });
    laptopKid1.group.position.set(-0.42, 0, 0.55);
    laptopKid1.group.rotation.y = Math.PI;
    laptopKid1.leftArm.rotation.x = -1.05;
    laptopKid1.rightArm.rotation.x = -1.05;
    laptopZone.add(laptopKid1.group);

    const laptopKid2 = createKidFigure({
      shirtColor: 0x6366f1,
      pantsColor: 0x1e293b,
      hairColor: 0x3f2305,
      sitting: true,
    });
    laptopKid2.group.position.set(0.42, 0, 0.55);
    laptopKid2.group.rotation.y = Math.PI;
    laptopKid2.leftArm.rotation.x = -1.05;
    laptopKid2.rightArm.rotation.x = -1.05;
    laptopZone.add(laptopKid2.group);

    // Floating code cubes rising above laptop screens
    const codeParticles = [];
    for (let i = 0; i < 6; i++) {
      const cube = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, 0.075, 0.075),
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0x34d399 : 0x38bdf8,
          emissive: i % 2 === 0 ? 0x10b981 : 0x0284c7,
          emissiveIntensity: 0.7,
        })
      );
      cube.userData = {
        baseX: i < 3 ? -0.42 + (i - 1) * 0.14 : 0.42 + (i - 4) * 0.14,
        phase: i * 1.1,
      };
      cube.position.set(cube.userData.baseX, 0.9, -0.05);
      laptopZone.add(cube);
      codeParticles.push(cube);
    }

    // -------------------------------------------------------------------------
    // 5. ZONE C (RIGHT): KIDS PLAYING BALL & SLIDE IN PLAYGROUND
    // -------------------------------------------------------------------------
    const playGroup = new THREE.Group();
    playGroup.position.set(2.95, 0.09, 0.95);
    worldGroup.add(playGroup);

    // Playground slide structure
    const slideMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.4 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45 });
    const slidePlatform = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.07, 0.55), railMat);
    slidePlatform.position.set(0.8, 0.85, -0.8);
    playGroup.add(slidePlatform);

    [
      [0.56, -1.04],
      [1.04, -1.04],
      [0.56, -0.56],
      [1.04, -0.56],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.86, 8), railMat);
      post.position.set(px, 0.43, pz);
      playGroup.add(post);
    });

    const slideRamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 1.18), slideMat);
    slideRamp.position.set(0.8, 0.45, -0.15);
    slideRamp.rotation.x = 0.68;
    slideRamp.castShadow = true;
    playGroup.add(slideRamp);

    // Playing Kid 1 & Kid 2 tossing a bouncing ball
    const playKid1 = createKidFigure({
      shirtColor: 0xf59e0b,
      pantsColor: 0x0f766e,
      hairColor: 0x271910,
      hasBackpack: true,
    });
    playKid1.group.position.set(-0.7, 0, 0.35);
    playKid1.group.rotation.y = Math.PI / 2;
    playGroup.add(playKid1.group);

    const playKid2 = createKidFigure({
      shirtColor: 0x14b8a6,
      pantsColor: 0x334155,
      hairColor: 0x451a03,
    });
    playKid2.group.position.set(0.6, 0, 0.85);
    playKid2.group.rotation.y = -Math.PI / 2.2;
    playGroup.add(playKid2.group);

    // Kid joyfully cheering near the slide
    const playKid3 = createKidFigure({
      shirtColor: 0x8b5cf6,
      pantsColor: 0x1e293b,
      hairColor: 0x1c1917,
    });
    playKid3.group.position.set(-0.1, 0, -0.65);
    playKid3.group.rotation.y = 0.3;
    playGroup.add(playKid3.group);

    // Colorful Soccer / Playground Ball
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 })
    );
    ball.castShadow = true;
    ball.position.set(0, 0.5, 0.6);
    playGroup.add(ball);

    // Floating stars / sparkles around the campus
    const starGeo = new THREE.BufferGeometry();
    const starCount = 110;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const radius = 5.0 + Math.random() * 4.5;
      const angle = Math.random() * Math.PI * 2;
      starPositions[i * 3] = Math.cos(angle) * radius;
      starPositions[i * 3 + 1] = 0.4 + Math.random() * 5.2;
      starPositions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x34d399,
      size: 0.085,
      transparent: true,
      opacity: 0.72,
    });
    const ambientStars = new THREE.Points(starGeo, starMat);
    worldGroup.add(ambientStars);

    // -------------------------------------------------------------------------
    // 6. GSAP ENTRANCE & SMOOTH POINTER 3D TILT / PARALLAX
    // -------------------------------------------------------------------------
    if (!prefersReduced) {
      gsap.fromTo(
        worldGroup.scale,
        { x: 0.78, y: 0.78, z: 0.78 },
        { x: 1, y: 1, z: 1, duration: 1.25, ease: "power3.out" }
      );
      gsap.fromTo(
        worldGroup.position,
        { y: -1.1 },
        { y: -0.35, duration: 1.25, ease: "power3.out" }
      );
    }

    const rotYTo = gsap.quickTo(worldGroup.rotation, "y", { duration: 0.75, ease: "power3.out" });
    const rotXTo = gsap.quickTo(worldGroup.rotation, "x", { duration: 0.75, ease: "power3.out" });
    const camXTo = gsap.quickTo(camera.position, "x", { duration: 0.85, ease: "power2.out" });
    const camYTo = gsap.quickTo(camera.position, "y", { duration: 0.85, ease: "power2.out" });
    const lightXTo = gsap.quickTo(pointerLight.position, "x", { duration: 0.55, ease: "power2.out" });
    const lightYTo = gsap.quickTo(pointerLight.position, "y", { duration: 0.55, ease: "power2.out" });

    const pointer = { nx: 0, ny: 0 };
    const handlePointerMove = (e) => {
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      pointer.nx = (clientX / window.innerWidth) * 2 - 1;
      pointer.ny = -(clientY / window.innerHeight) * 2 + 1;

      rotYTo(pointer.nx * 0.42);
      rotXTo(-pointer.ny * 0.18 + 0.04);
      camXTo(pointer.nx * 1.45);
      camYTo(4.6 + pointer.ny * 0.85);
      lightXTo(pointer.nx * 5.2);
      lightYTo(4.5 + pointer.ny * 2.5);
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("touchmove", handlePointerMove, { passive: true });

    // Responsive camera adjustment
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.position.z = w < 640 ? 15.2 : w < 1024 ? 13.4 : 11.8;
      worldGroup.position.x = getBaseOffsetX(w);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    handleResize();
    window.addEventListener("resize", handleResize);

    // -------------------------------------------------------------------------
    // 7. ANIMATION LOOP (Studying, Laptop Typing, Ball Catch & Playing)
    // -------------------------------------------------------------------------
    const clock = new THREE.Clock();
    let rafId = null;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = prefersReduced ? 0 : clock.getElapsedTime();

      if (!prefersReduced) {
        // School flag flutter
        flag.rotation.y = Math.sin(t * 4.5) * 0.22;

        // Studying kids nodding slightly while reading
        studyKid1.headGroup.rotation.x = 0.22 + Math.sin(t * 1.6) * 0.08;
        studyKid2.headGroup.rotation.x = 0.2 + Math.cos(t * 1.5) * 0.08;
        studyOrb.rotation.y = t * 1.2;
        studyOrb.position.y = 1.35 + Math.sin(t * 2.2) * 0.09;

        // Laptop kids typing rhythmically + floating screen particles
        laptopKid1.leftArm.rotation.x = -1.05 + Math.sin(t * 9.5) * 0.14;
        laptopKid1.rightArm.rotation.x = -1.05 + Math.cos(t * 9.5) * 0.14;
        laptopKid1.headGroup.rotation.x = 0.18 + Math.sin(t * 2.1) * 0.05;

        laptopKid2.leftArm.rotation.x = -1.05 + Math.cos(t * 8.5) * 0.14;
        laptopKid2.rightArm.rotation.x = -1.05 + Math.sin(t * 8.5) * 0.14;
        laptopKid2.headGroup.rotation.x = 0.16 + Math.cos(t * 1.9) * 0.05;

        codeParticles.forEach((cube, idx) => {
          const cycle = ((t * 0.75 + cube.userData.phase) % 1);
          cube.position.y = 0.82 + cycle * 0.75;
          cube.position.x = cube.userData.baseX + Math.sin(t * 2 + idx) * 0.05;
          cube.rotation.x = t * 1.4 + idx;
          cube.rotation.y = t * 1.8;
          cube.scale.setScalar(Math.sin(cycle * Math.PI) * 0.95 + 0.15);
        });

        // Playground kids tossing bouncing ball back and forth
        const passPhase = (Math.sin(t * 2.2) + 1) / 2; // 0..1 smooth arc between kids
        ball.position.x = THREE.MathUtils.lerp(-0.35, 0.35, passPhase);
        ball.position.z = THREE.MathUtils.lerp(0.45, 0.75, passPhase);
        ball.position.y = 0.25 + Math.sin(passPhase * Math.PI) * 0.95;
        ball.rotation.x = t * 3.5;
        ball.rotation.z = t * 2.4;

        playKid1.group.position.y = Math.max(0, Math.sin(t * 4.4)) * 0.14;
        playKid1.leftArm.rotation.z = 0.35 + Math.sin(t * 4.4) * 0.45;
        playKid1.rightArm.rotation.z = -0.35 - Math.sin(t * 4.4) * 0.45;

        playKid2.group.position.y = Math.max(0, Math.cos(t * 4.4)) * 0.14;
        playKid2.leftArm.rotation.z = 0.35 + Math.cos(t * 4.4) * 0.45;
        playKid2.rightArm.rotation.z = -0.35 - Math.cos(t * 4.4) * 0.45;

        playKid3.group.position.y = Math.abs(Math.sin(t * 3.2)) * 0.16;
        playKid3.leftArm.rotation.x = -2.2 + Math.sin(t * 5) * 0.3;
        playKid3.rightArm.rotation.x = -2.2 - Math.sin(t * 5) * 0.3;

        ambientStars.rotation.y = t * 0.05;
      }

      camera.lookAt(0, 0.75, 0);
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("touchmove", handlePointerMove);
      window.removeEventListener("resize", handleResize);
      themeObserver.disconnect();
      gsap.killTweensOf(worldGroup.rotation);
      gsap.killTweensOf(worldGroup.scale);
      gsap.killTweensOf(worldGroup.position);
      gsap.killTweensOf(camera.position);
      gsap.killTweensOf(pointerLight.position);

      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
    />
  );
}
