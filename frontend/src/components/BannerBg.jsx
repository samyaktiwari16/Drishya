import { useEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";


/**
 * Background3D
 * -------------------------------------------------------------
 * Reusable, low-opacity Three.js canvas meant to sit *behind* a
 * dashboard. It is purely decorative:
 *   - pointerEvents: none, so the UI above stays clickable
 *   - aria-hidden, so screen readers ignore it
 *
 * Pointer interaction (GSAP + uniforms):
 *   - camera + group parallax follow the cursor
 *   - a bulge of particles is pushed toward the pointer
 *   - rings spin faster / glow while the pointer moves, then settle
 *   - clicking fires a short pulse
 *
 * Props
 *   color         main color (default #5b8cff)
 *   accent        secondary color (default #a855f7)
 *   particleCount number of points (default 900)
 *   intensity     0..1 overall opacity multiplier (default 0.85)
 *   style         extra styles for the wrapper div
 */
export default function Background3D({
  color = "#5b8cff",
  accent = "#a855f7",
  particleCount = 900,
  intensity = 0.85,
  className = "",
  style,
}) {
  const hostRef = useRef(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    /* ---------------- renderer / scene / camera ---------------- */
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
    camera.position.set(0, 0, 26);

    /* ---------------- lights (for future lit meshes) ---------------- */
    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const key = new THREE.PointLight(color, 90, 120);
    key.position.set(14, 12, 22);
    scene.add(key);
    const rim = new THREE.PointLight(accent, 70, 120);
    rim.position.set(-16, -10, 12);
    scene.add(rim);

    const group = new THREE.Group();
    scene.add(group);

    /* ---------------- central wireframe icosahedron ---------------- */
    const coreGeo = new THREE.IcosahedronGeometry(6.4, 1);
    const core = new THREE.LineSegments(
      new THREE.WireframeGeometry(coreGeo),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.26 * intensity })
    );
    group.add(core);

    const shell = new THREE.Mesh(
      coreGeo,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.035,
        side: THREE.DoubleSide,
      })
    );
    shell.scale.setScalar(0.985);
    group.add(shell);

    const innerGlow = new THREE.Mesh(
      new THREE.SphereGeometry(3.1, 32, 32),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.075 })
    );
    group.add(innerGlow);

    /* ---------------- orbiting rings ---------------- */
    const rings = [];
    [9.2, 12.4, 15.6].forEach((r, i) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.018 + i * 0.008, 8, 220),
        new THREE.MeshBasicMaterial({
          color: i % 2 ? accent : color,
          transparent: true,
          opacity: (0.2 - i * 0.045) * intensity,
        })
      );
      ring.rotation.set(i * 0.7, i * 0.35, i * 0.22);
      rings.push(ring);
      group.add(ring);
    });

    /* ---------------- particle field ---------------- */
    const positions = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);
    const SPREAD = 46;
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * SPREAD;
      positions[i * 3 + 1] = (Math.random() - 0.5) * SPREAD * 0.75;
      positions[i * 3 + 2] = (Math.random() - 0.5) * SPREAD * 0.8;
      sizes[i] = 0.12 + Math.random() * 0.42;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

    const pMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color(color) },
        uColorB: { value: new THREE.Color(accent) },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uAlpha: { value: 0.62 * intensity },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        uniform float uTime;
        uniform vec2 uPointer;
        varying float vMix;
        varying float vPop;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.25 + position.y * 0.12) * 0.55;
          p.y += cos(uTime * 0.22 + position.x * 0.12) * 0.55;
          p.z += sin(uTime * 0.18 + position.z * 0.10) * 0.40;

          // pointer bulge: nearby particles lift toward the camera
          vec2 ptr = uPointer * 22.0;
          float d = distance(p.xy, ptr);
          vPop = smoothstep(9.0, 0.0, d);
          p.z += vPop * 6.5;
          p.xy += normalize(p.xy - ptr + 0.0001) * vPop * 1.1;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * (1.0 + vPop * 2.2) * (240.0 / -mv.z);
          vMix = clamp((position.y + 20.0) / 40.0, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uAlpha;
        varying float vMix;
        varying float vPop;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float soft = smoothstep(0.5, 0.0, d);
          vec3 col = mix(uColorA, uColorB, vMix);
          col = mix(col, vec3(1.0), vPop * 0.45);
          gl_FragColor = vec4(col, soft * uAlpha * (0.55 + vPop * 0.9));
        }
      `,
    });

    const points = new THREE.Points(pGeo, pMat);
    scene.add(points);

    /* ---------------- faint constellation links ---------------- */
    const NODES = 28;
    const nodePos = Array.from(
      { length: NODES },
      () =>
        new THREE.Vector3(
          (Math.random() - 0.5) * 34,
          (Math.random() - 0.5) * 22,
          (Math.random() - 0.5) * 18 - 4
        )
    );
    const linkPts = [];
    for (let i = 0; i < NODES; i++) {
      for (let j = i + 1; j < NODES; j++) {
        if (nodePos[i].distanceTo(nodePos[j]) < 9.5) {
          linkPts.push(nodePos[i].x, nodePos[i].y, nodePos[i].z);
          linkPts.push(nodePos[j].x, nodePos[j].y, nodePos[j].z);
        }
      }
    }
    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute("position", new THREE.Float32BufferAttribute(linkPts, 3));
    const links = new THREE.LineSegments(
      lGeo,
      new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.07 * intensity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    scene.add(links);

    /* ---------------- pointer state ---------------- */
    const pointer = new THREE.Vector2(0, 0);
    const target = new THREE.Vector2(0, 0);
    const parallax = { x: 0, y: 0 };
    let energy = 0;
    let energyTarget = 0;

    const onPointerMove = (e) => {
      const rect = host.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      target.set(x, y);
      energyTarget = 1;

      gsap.to(parallax, { x: x * 2.6, y: y * 1.9, duration: 1.1, ease: "power3.out", overwrite: true });
      gsap.to(camera.position, { x: x * 1.6, y: y * 1.2, duration: 1.4, ease: "power3.out", overwrite: true });
    };

    const onPointerLeave = () => {
      target.set(0, 0);
      energyTarget = 0;
      gsap.to(parallax, { x: 0, y: 0, duration: 1.6, ease: "power2.out", overwrite: true });
      gsap.to(camera.position, { x: 0, y: 0, duration: 1.6, ease: "power2.out", overwrite: true });
    };

    const onPointerDown = () => {
      gsap.fromTo(
        core.scale,
        { x: 1, y: 1, z: 1 },
        { x: 1.14, y: 1.14, z: 1.14, duration: 0.28, yoyo: true, repeat: 1, ease: "power2.out" }
      );
      gsap.to(rim, { intensity: 160, duration: 0.3, yoyo: true, repeat: 1, ease: "power2.inOut" });
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("pointerdown", onPointerDown);

    /* ---------------- resize ---------------- */
    const resize = () => {
      const w = host.clientWidth || window.innerWidth;
      const h = host.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    /* ---------------- GSAP intro ---------------- */
    gsap.from(group.scale, { x: 0.55, y: 0.55, z: 0.55, duration: 1.8, ease: "power3.out" });
    gsap.from(group.rotation, { y: Math.PI * 0.9, duration: 2.2, ease: "power3.out" });
    gsap.from(pMat.uniforms.uAlpha, { value: 0, duration: 2.4, ease: "power2.out" });
    gsap.from(links.material, { opacity: 0, duration: 2.6, ease: "power2.out" });

    /* ---------------- render loop ---------------- */
    const clock = new THREE.Clock();
    let raf = 0;
    let running = true;

    const tick = () => {
      if (!running) return;
      const t = clock.getElapsedTime();

      pointer.lerp(target, 0.06);
      energy += (energyTarget - energy) * 0.05;
      energyTarget *= 0.96; // settles when the pointer stops

      pMat.uniforms.uTime.value = t;
      pMat.uniforms.uPointer.value.copy(pointer);

      group.position.x += (parallax.x - group.position.x) * 0.08;
      group.position.y += (parallax.y - group.position.y) * 0.08;

      group.rotation.y = t * 0.06 + pointer.x * 0.35;
      group.rotation.x = Math.sin(t * 0.18) * 0.08 - pointer.y * 0.22;

      core.rotation.y = -t * 0.22;
      core.rotation.z = t * 0.09;
      shell.rotation.copy(core.rotation);
      innerGlow.scale.setScalar(1 + Math.sin(t * 1.4) * 0.05 + energy * 0.16);
      innerGlow.material.opacity = 0.075 * intensity + energy * 0.09;

      rings.forEach((ring, i) => {
        ring.rotation.z += 0.0022 * (i + 1) + energy * 0.012;
        ring.rotation.x += 0.0008 * (i + 1);
        ring.rotation.y = Math.sin(t * 0.2 + i) * 0.25 + pointer.x * 0.3 * (i + 1) * 0.4;
        ring.material.opacity = (0.2 - i * 0.045) * intensity * (0.7 + energy * 0.7);
      });

      points.rotation.y = t * 0.018 + pointer.x * 0.12;
      points.rotation.x = -pointer.y * 0.1;
      links.rotation.copy(points.rotation);
      links.material.opacity = 0.07 * intensity * (0.75 + energy * 1.1);

      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    /* ---------------- cleanup ---------------- */
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("pointerdown", onPointerDown);
      gsap.killTweensOf([parallax, camera.position, group.scale, core.scale, rim]);

      coreGeo.dispose();
      core.material.dispose();
      shell.material.dispose();
      innerGlow.geometry.dispose();
      innerGlow.material.dispose();
      rings.forEach((r) => {
        r.geometry.dispose();
        r.material.dispose();
      });
      pGeo.dispose();
      pMat.dispose();
      lGeo.dispose();
      links.material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    };
  }, [color, accent, particleCount, intensity]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={className}
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        pointerEvents: "none",
        background:
          "radial-gradient(1200px 800px at 20% 10%, #101c3d 0%, #080d20 45%, #03050d 100%)",
        ...style,
      }}
    />
  );
}
