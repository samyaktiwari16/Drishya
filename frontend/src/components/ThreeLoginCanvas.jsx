import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Interactive Three.js 3D WebGL backdrop & orbital constellation for the Login page.
 * Responds smoothly to mouse movement and external scrollProgressRef (0..1) driven by GSAP ScrollTrigger + Lenis.
 */
export default function ThreeLoginCanvas({ scrollProgressRef }) {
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

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    camera.position.set(0, 0, 9.5);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch (err) {
      console.warn("WebGL unavailable on this device; skipping 3D login canvas.", err);
      return undefined;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambientLight);

    const emeraldLight = new THREE.PointLight(0x10b981, 3.5, 28);
    emeraldLight.position.set(4, 3, 5);
    scene.add(emeraldLight);

    const tealLight = new THREE.PointLight(0x14b8a6, 2.8, 25);
    tealLight.position.set(-5, -3, 4);
    scene.add(tealLight);

    const amberLight = new THREE.PointLight(0xf59e0b, 1.8, 20);
    amberLight.position.set(2, -4, 3);
    scene.add(amberLight);

    // Master 3D Cluster Group (offset slightly right on desktop for clean framing beside the Login Card)
    const clusterGroup = new THREE.Group();
    const getBaseOffsetX = (w) => (w >= 1024 ? 2.4 : 0);
    clusterGroup.position.set(getBaseOffsetX(width), 0.15, 0);
    scene.add(clusterGroup);

    // 1. Inner Iridescent Torus Knot Core
    const knotGeo = new THREE.TorusKnotGeometry(1.05, 0.28, 128, 24);
    const knotMat = new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      emissive: 0x064e3b,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
    });
    const knotMesh = new THREE.Mesh(knotGeo, knotMat);
    clusterGroup.add(knotMesh);

    // 2. Outer Translucent Glass / Wireframe Icosahedron Cage
    const cageGeo = new THREE.IcosahedronGeometry(2.1, 1);
    const cageWireMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
    });
    const cageWire = new THREE.Mesh(cageGeo, cageWireMat);
    clusterGroup.add(cageWire);

    // Glass shell inside wireframe
    const shellGeo = new THREE.IcosahedronGeometry(1.75, 2);
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.12,
      roughness: 0.08,
      metalness: 0.1,
      transmission: 0.4,
    });
    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    clusterGroup.add(shellMesh);

    // 3. Orbiting Gyroscopic Rings
    const ringGeo1 = new THREE.TorusGeometry(2.75, 0.028, 16, 100);
    const ringMat1 = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.65,
    });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.set(Math.PI / 3, 0.3, 0);
    clusterGroup.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(3.25, 0.02, 16, 100);
    const ringMat2 = new THREE.MeshStandardMaterial({
      color: 0x14b8a6,
      emissive: 0x0d9488,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.45,
    });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.set(-Math.PI / 4, -0.5, 0.4);
    clusterGroup.add(ring2);

    // 4. Orbiting Knowledge Satellites
    const satellites = [];
    const satGeo = new THREE.OctahedronGeometry(0.18, 0);
    const satColors = [0x34d399, 0x2dd4bf, 0xfbbf24, 0x60a5fa, 0xa78bfa];
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: satColors[i % satColors.length],
        emissive: satColors[i % satColors.length],
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.6,
      });
      const mesh = new THREE.Mesh(satGeo, mat);
      const radius = 2.6 + (i % 3) * 0.45;
      const angle = (i / 6) * Math.PI * 2;
      const speed = 0.35 + (i % 3) * 0.15;
      const yAmp = 0.6 + (i % 2) * 0.4;
      satellites.push({ mesh, radius, angle, speed, yAmp, phase: i * 1.1 });
      clusterGroup.add(mesh);
    }

    // 5. Ambient 3D Starfield / Particle Nebula
    const particleCount = 260;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);

    const colorPalette = [
      new THREE.Color(0x10b981),
      new THREE.Color(0x14b8a6),
      new THREE.Color(0x34d399),
      new THREE.Color(0xf59e0b),
    ];

    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 20;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 10 - 2;

      const c = colorPalette[i % colorPalette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    particleGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const particleMat = new THREE.PointsMaterial({
      size: 0.075,
      vertexColors: true,
      transparent: true,
      opacity: 0.65,
      sizeAttenuation: true,
    });
    const particlePoints = new THREE.Points(particleGeo, particleMat);
    scene.add(particlePoints);

    // Sync opacity for light vs dark mode cleanly
    const syncThemeColors = () => {
      const isDark = document.documentElement.classList.contains("dark");
      cageWireMat.opacity = isDark ? 0.3 : 0.42;
      particleMat.opacity = isDark ? 0.65 : 0.55;
    };
    syncThemeColors();

    const themeObserver = new MutationObserver(syncThemeColors);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    // Pointer tracking
    const mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
    const handlePointerMove = (e) => {
      mouse.targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.targetY = -(e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    // Resize handler
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    // Animation loop
    let animId = null;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const scrollP = scrollProgressRef?.current ?? 0;

      // Lerp pointer
      mouse.x += (mouse.targetX - mouse.x) * 0.05;
      mouse.y += (mouse.targetY - mouse.y) * 0.05;

      // Dynamic cluster position shifts gracefully on scroll toward center & depth
      const currentW = container.clientWidth || window.innerWidth;
      const baseX = getBaseOffsetX(currentW);
      clusterGroup.position.x = baseX * (1 - scrollP * 0.85) + mouse.x * 0.35;
      clusterGroup.position.y = 0.15 - scrollP * 0.65 + mouse.y * 0.25;
      clusterGroup.position.z = scrollP * 1.4;

      const scaleFactor = 1 + scrollP * 0.18;
      clusterGroup.scale.set(scaleFactor, scaleFactor, scaleFactor);

      if (!prefersReduced) {
        // Core rotation + scroll spin boost
        knotMesh.rotation.x = elapsed * 0.32 + scrollP * Math.PI * 1.4;
        knotMesh.rotation.y = elapsed * 0.48 + scrollP * Math.PI * 2.0;

        cageWire.rotation.x = -elapsed * 0.18 - scrollP * 1.1;
        cageWire.rotation.y = elapsed * 0.22 + scrollP * 1.5;

        shellMesh.rotation.y = -elapsed * 0.15;

        ring1.rotation.z = elapsed * 0.35 + scrollP * 2.2;
        ring1.rotation.x = Math.PI / 3 + Math.sin(elapsed * 0.5) * 0.2 + scrollP * 0.6;

        ring2.rotation.z = -elapsed * 0.25 - scrollP * 1.8;
        ring2.rotation.y = -0.5 + Math.cos(elapsed * 0.4) * 0.2;

        // Orbiting satellites
        satellites.forEach((sat) => {
          const theta = sat.angle + elapsed * sat.speed + scrollP * 2.5;
          sat.mesh.position.set(
            Math.cos(theta) * sat.radius,
            Math.sin(elapsed * 1.2 + sat.phase) * sat.yAmp,
            Math.sin(theta) * sat.radius
          );
          sat.mesh.rotation.x += 0.02;
          sat.mesh.rotation.y += 0.02;
        });

        // Subtle nebula drift
        particlePoints.rotation.y = elapsed * 0.03 + mouse.x * 0.08 + scrollP * 0.35;
        particlePoints.rotation.x = mouse.y * 0.05;
      }

      // Camera parallax
      camera.position.x = mouse.x * 0.45;
      camera.position.y = mouse.y * 0.35;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("resize", handleResize);
      themeObserver.disconnect();

      // Dispose Three.js resources cleanly
      knotGeo.dispose();
      knotMat.dispose();
      cageGeo.dispose();
      cageWireMat.dispose();
      shellGeo.dispose();
      shellMat.dispose();
      ringGeo1.dispose();
      ringMat1.dispose();
      ringGeo2.dispose();
      ringMat2.dispose();
      satGeo.dispose();
      satellites.forEach((s) => s.mesh.material.dispose());
      particleGeo.dispose();
      particleMat.dispose();
      renderer.dispose();

      if (renderer.domElement && renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [scrollProgressRef]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    />
  );
}
