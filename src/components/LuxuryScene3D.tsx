import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface LuxuryScene3DProps {
  isGenerating?: boolean;
  accentIntensity?: number;
}

export const LuxuryScene3D: React.FC<LuxuryScene3DProps> = ({
  isGenerating = false,
  accentIntensity = 1,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const generatingRef = useRef(isGenerating);
  const intensityRef = useRef(accentIntensity);

  useEffect(() => {
    generatingRef.current = isGenerating;
  }, [isGenerating]);

  useEffect(() => {
    intensityRef.current = accentIntensity;
  }, [accentIntensity]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05070b, 0.045);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0, 14);

    // Lighting — electric neon cyan + deep cobalt rim light
    const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.45);
    scene.add(ambientLight);

    const neonLight1 = new THREE.PointLight(0x00e5ff, 42, 32);
    neonLight1.position.set(5, 4, 7);
    scene.add(neonLight1);

    const neonLight2 = new THREE.PointLight(0x2563eb, 30, 30);
    neonLight2.position.set(-6, -4, 5);
    scene.add(neonLight2);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.0);
    rimLight.position.set(-4, 6, -6);
    scene.add(rimLight);

    // Sculptural 3D Centerpiece Group
    const sculptureGroup = new THREE.Group();
    sculptureGroup.position.set(0, 0.2, -2);
    scene.add(sculptureGroup);

    // Inner obsidian faceted core
    const coreGeo = new THREE.IcosahedronGeometry(2.15, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x070b14,
      metalness: 0.92,
      roughness: 0.16,
      flatShading: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    sculptureGroup.add(coreMesh);

    // Outer neon cyan wireframe cage
    const cageGeo = new THREE.IcosahedronGeometry(2.35, 1);
    const cageMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      wireframe: true,
      transparent: true,
      opacity: 0.24,
    });
    const cageMesh = new THREE.Mesh(cageGeo, cageMat);
    sculptureGroup.add(cageMesh);

    // Gyroscopic Neon Blue Orbital Rings
    const ring1Geo = new THREE.TorusGeometry(3.65, 0.022, 16, 120);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x00e5ff,
      emissiveIntensity: 0.45,
      metalness: 0.9,
      roughness: 0.15,
      transparent: true,
      opacity: 0.65,
    });
    const ring1 = new THREE.Mesh(ring1Geo, ringMat);
    ring1.rotation.x = Math.PI / 3;
    ring1.rotation.y = Math.PI / 6;
    sculptureGroup.add(ring1);

    const ring2Geo = new THREE.TorusGeometry(4.4, 0.015, 16, 140);
    const ring2Mat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      metalness: 0.9,
      roughness: 0.2,
      transparent: true,
      opacity: 0.38,
    });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.x = -Math.PI / 4;
    ring2.rotation.z = Math.PI / 5;
    sculptureGroup.add(ring2);

    // Floating Neon Blue Dust Particles
    const particleCount = 320;
    const positions = new Float32Array(particleCount * 3);
    const speeds = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 28;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 18 - 2;
      speeds[i] = 0.2 + Math.random() * 0.6;
    }

    const particlesGeo = new THREE.BufferGeometry();
    particlesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const particlesMat = new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.055,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particles = new THREE.Points(particlesGeo, particlesMat);
    scene.add(particles);

    const targetMouse = { x: 0, y: 0 };
    const currentMouse = { x: 0, y: 0 };

    const handleMouseMove = (e: MouseEvent) => {
      targetMouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      targetMouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };

    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('resize', handleResize);

    let animId = 0;
    const clock = new THREE.Clock();
    let speedBoost = 1;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      currentMouse.x += (targetMouse.x - currentMouse.x) * 0.045;
      currentMouse.y += (targetMouse.y - currentMouse.y) * 0.045;

      const targetBoost = generatingRef.current ? 3.8 : 1.0 * intensityRef.current;
      speedBoost += (targetBoost - speedBoost) * 0.04;

      sculptureGroup.rotation.y = elapsed * 0.14 * speedBoost + currentMouse.x * 0.35;
      sculptureGroup.rotation.x = Math.sin(elapsed * 0.25) * 0.12 + currentMouse.y * 0.22;
      sculptureGroup.position.y = Math.sin(elapsed * 0.6) * 0.22;

      cageMesh.rotation.y = -elapsed * 0.08 * speedBoost;
      ring1.rotation.z += 0.003 * speedBoost;
      ring1.rotation.x += 0.0012 * speedBoost;
      ring2.rotation.z -= 0.0022 * speedBoost;
      ring2.rotation.y += 0.0015 * speedBoost;

      const pulse = generatingRef.current ? 0.45 + Math.sin(elapsed * 5) * 0.2 : 0.24;
      cageMat.opacity = pulse;

      const posAttr = particlesGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < particleCount; i++) {
        let y = posAttr.getY(i) + 0.004 * speeds[i] * speedBoost;
        if (y > 9) y = -9;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;

      particles.rotation.y = currentMouse.x * 0.08;
      particles.rotation.x = currentMouse.y * 0.06;

      camera.position.x = currentMouse.x * 0.85;
      camera.position.y = currentMouse.y * 0.55;
      camera.lookAt(0, 0, -2);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('resize', handleResize);
      coreGeo.dispose();
      coreMat.dispose();
      cageGeo.dispose();
      cageMat.dispose();
      ring1Geo.dispose();
      ringMat.dispose();
      ring2Geo.dispose();
      ring2Mat.dispose();
      particlesGeo.dispose();
      particlesMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    />
  );
};
