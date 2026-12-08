"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Lightweight GPU-accelerated WebGL hero: a luminous icosahedron crystal core wrapped in
 * a torus-knot filament, three orbital rings and an ambient particle field.
 * Reacts smoothly to mouse & touch movement.
 */
export default function HeroScene3D({ className = "" }: { className?: string }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const reduced = useRef(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      reduced.current = true;
    }

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05070f, 0.055);

    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 100);
    camera.position.set(0, 0, 7.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";

    const group = new THREE.Group();
    scene.add(group);

    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.42, 0),
      new THREE.MeshPhysicalMaterial({
        color: 0x8b5cf6,
        emissive: 0x4338ca,
        emissiveIntensity: 0.55,
        metalness: 0.55,
        roughness: 0.16,
        transparent: true,
        opacity: 0.9,
        flatShading: true,
      }),
    );
    group.add(core);

    const innerShell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.78, 1),
      new THREE.MeshBasicMaterial({ color: 0x6366f1, wireframe: true, transparent: true, opacity: 0.16 }),
    );
    group.add(innerShell);

    const knot = new THREE.Mesh(
      new THREE.TorusKnotGeometry(2.15, 0.045, 200, 12, 2, 3),
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0891b2,
        emissiveIntensity: 1.4,
        metalness: 0.9,
        roughness: 0.22,
        transparent: true,
        opacity: 0.85,
      }),
    );
    group.add(knot);

    const ringColors = [0x6366f1, 0x8b5cf6, 0x06b6d4];
    const rings: THREE.Mesh[] = [];
    ringColors.forEach((color, index) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.85 + index * 0.42, 0.012, 8, 200),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5 - index * 0.1 }),
      );
      ring.rotation.x = Math.PI / 2.3 + index * 0.42;
      ring.rotation.y = index * 0.6;
      rings.push(ring);
      group.add(ring);
    });

    const particleCount = 900;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      const radius = 3.2 + Math.random() * 5.4;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta) * 0.62;
      positions[i * 3 + 2] = radius * Math.cos(phi) * 0.7 - 1.2;
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particles = new THREE.Points(
      particleGeometry,
      new THREE.PointsMaterial({
        color: 0xa9b6ff,
        size: 0.035,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    scene.add(particles);

    scene.add(new THREE.AmbientLight(0x93a4ff, 0.5));
    const keyLight = new THREE.PointLight(0x8b5cf6, 60, 30, 2);
    keyLight.position.set(4.5, 3.5, 4.5);
    scene.add(keyLight);
    const fillLight = new THREE.PointLight(0x06b6d4, 45, 30, 2);
    fillLight.position.set(-4.5, -2.5, 3.5);
    scene.add(fillLight);
    const rimLight = new THREE.PointLight(0x6366f1, 35, 26, 2);
    rimLight.position.set(0, 4, -5);
    scene.add(rimLight);

    const pointer = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };

    const handlePointer = (clientX: number, clientY: number) => {
      const rect = mount.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      target.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      target.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
    };
    const onMouse = (event: MouseEvent) => handlePointer(event.clientX, event.clientY);
    const onTouch = (event: TouchEvent) => {
      if (event.touches.length > 0) handlePointer(event.touches[0].clientX, event.touches[0].clientY);
    };
    window.addEventListener("mousemove", onMouse, { passive: true });
    window.addEventListener("touchmove", onTouch, { passive: true });

    const resize = () => {
      const width = mount.clientWidth || 1;
      const height = mount.clientHeight || 1;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    const clock = new THREE.Clock();
    let frame = 0;

    const animate = () => {
      frame = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      pointer.x += (target.x - pointer.x) * 0.055;
      pointer.y += (target.y - pointer.y) * 0.055;

      group.rotation.y = t * 0.16 + pointer.x * 0.55;
      group.rotation.x = Math.sin(t * 0.22) * 0.12 - pointer.y * 0.4;
      core.rotation.x = t * 0.32;
      core.rotation.z = t * 0.18;
      innerShell.rotation.y = -t * 0.24;
      innerShell.rotation.x = t * 0.14;
      knot.rotation.x = t * 0.42;
      knot.rotation.y = -t * 0.26;
      rings.forEach((ring, index) => {
        ring.rotation.z = t * (0.16 + index * 0.09) * (index % 2 === 0 ? 1 : -1);
      });
      particles.rotation.y = t * 0.035;
      const pulse = 1 + Math.sin(t * 1.6) * 0.035;
      group.scale.setScalar(pulse);
      camera.position.x += (pointer.x * 0.7 - camera.position.x) * 0.04;
      camera.position.y += (pointer.y * 0.5 - camera.position.y) * 0.04;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    };

    if (reduced.current) {
      renderer.render(scene, camera);
    } else {
      animate();
    }

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("mousemove", onMouse);
      window.removeEventListener("touchmove", onTouch);
      renderer.dispose();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else if (material) material.dispose();
      });
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 ${className}`}
    />
  );
}
