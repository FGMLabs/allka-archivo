"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import type { AvatarLook } from "@/catalog";

/**
 * A base 3D doll that wears the chosen piece. It is a stand-in made of simple shapes until allka's characters exist:
 * then each character and each garment comes as its own 3D model. Turn it with a finger; it turns slowly on its own.
 */
export default function AvatarStage({
  look,
  hint,
  unsupported,
}: {
  look: AvatarLook | null;
  hint: string;
  /** Shown instead of the doll when this phone or browser cannot draw 3D. */
  unsupported: string;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const outfit = useRef<THREE.Group | null>(null);
  // Set when something changed and the next frame must be drawn.
  const dirty = useRef(true);
  const [failed, setFailed] = useState(false);

  // The scene, built once.
  useEffect(() => {
    const element = holder.current;
    if (!element) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      // Old phones, blocked WebGL or a lost graphics context: the rest of the page keeps working.
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    element.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(0, 1.35, 5.2);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x222222, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2.5, 4, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffffff, 1.2);
    rim.position.set(-3, 2, -3);
    scene.add(rim);

    const doll = buildDoll();
    scene.add(doll);
    const clothes = new THREE.Group();
    doll.add(clothes);
    outfit.current = clothes;

    // A soft shadow under the feet.
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.75, 40),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    scene.add(shadow);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.15, 0);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableDamping = true;
    // It only turns around: an up or down swipe scrolls the page instead.
    controls.minPolarAngle = Math.PI * 0.46;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.2;
    const stopSpinning = () => {
      controls.autoRotate = false;
    };
    controls.addEventListener("start", stopSpinning);
    renderer.domElement.style.touchAction = "pan-y";

    const resize = () => {
      const { clientWidth, clientHeight } = element;
      if (clientWidth === 0 || clientHeight === 0) return;
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      dirty.current = true;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);

    // Draws only while the doll is on screen, and only frames where something moved or changed.
    let visible = true;
    const sight = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
    });
    sight.observe(element);

    let frame = 0;
    const loop = () => {
      if (visible) {
        const moved = controls.update();
        if (moved || dirty.current) {
          renderer.render(scene, camera);
          dirty.current = false;
        }
      }
      frame = requestAnimationFrame(loop);
    };
    loop();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      sight.disconnect();
      controls.removeEventListener("start", stopSpinning);
      controls.dispose();
      disposeTree(scene);
      renderer.dispose();
      // Browsers allow only a few 3D contexts at once: give this one back now.
      renderer.forceContextLoss();
      renderer.domElement.remove();
      outfit.current = null;
    };
  }, []);

  // The clothes, every time the worn piece changes.
  useEffect(() => {
    const clothes = outfit.current;
    if (!clothes) return;
    disposeTree(clothes);
    clothes.clear();
    if (look) clothes.add(buildGarment(look, () => (dirty.current = true)));
    dirty.current = true;
  }, [look]);

  return (
    <div ref={holder} className="avatar-stage">
      {failed ? (
        <span className="avatar-hint" style={{ top: 12, bottom: "auto" }}>
          {unsupported}
        </span>
      ) : (
        <span className="avatar-hint">{hint}</span>
      )}
    </div>
  );
}

const SKIN = new THREE.Color("#d9d4cc");

function part(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, roughness = 0.7): THREE.Mesh {
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 }));
}

/** The base doll: big head, button eyes, short body. Neutral, so any character can replace it later. */
function buildDoll(): THREE.Group {
  const doll = new THREE.Group();

  const head = part(new THREE.SphereGeometry(0.5, 48, 32), SKIN, 0.55);
  head.position.y = 1.95;
  head.scale.set(1, 0.95, 0.95);
  doll.add(head);

  for (const side of [-1, 1]) {
    const eye = part(new THREE.SphereGeometry(0.075, 24, 16), "#0a0a0a", 0.15);
    eye.position.set(side * 0.17, 1.98, 0.44);
    eye.scale.set(1, 1, 0.5);
    doll.add(eye);
    const shine = part(new THREE.SphereGeometry(0.018, 12, 8), "#ffffff", 0.1);
    shine.position.set(side * 0.17 + 0.025, 2.01, 0.475);
    doll.add(shine);
  }

  const neck = part(new THREE.CylinderGeometry(0.1, 0.12, 0.16, 24), SKIN);
  neck.position.y = 1.47;
  doll.add(neck);

  const torso = part(new THREE.CapsuleGeometry(0.3, 0.42, 8, 24), SKIN);
  torso.position.y = 1.08;
  doll.add(torso);

  for (const side of [-1, 1]) {
    const arm = part(new THREE.CapsuleGeometry(0.085, 0.52, 6, 16), SKIN);
    arm.position.set(side * 0.42, 1.08, 0);
    arm.rotation.z = side * 0.12;
    doll.add(arm);
    const hand = part(new THREE.SphereGeometry(0.1, 20, 14), SKIN);
    hand.position.set(side * 0.46, 0.73, 0);
    doll.add(hand);

    const leg = part(new THREE.CapsuleGeometry(0.11, 0.5, 6, 16), "#bdb7ae");
    leg.position.set(side * 0.15, 0.42, 0);
    doll.add(leg);
    const shoe = part(new THREE.BoxGeometry(0.2, 0.1, 0.3), "#151515", 0.4);
    shoe.position.set(side * 0.15, 0.06, 0.04);
    doll.add(shoe);
  }
  return doll;
}

/** One garment over the doll's body: a body, sleeves and the details of its kind, with an "allka" print. */
function buildGarment(look: AvatarLook, redraw: () => void): THREE.Group {
  const garment = new THREE.Group();
  const fabric = look.color;

  const body = part(new THREE.CapsuleGeometry(0.325, 0.4, 8, 24), fabric, 0.9);
  body.position.y = 1.07;
  garment.add(body);

  const longSleeves = look.kind !== "tee";
  for (const side of [-1, 1]) {
    const length = longSleeves ? 0.5 : 0.16;
    const sleeve = part(new THREE.CapsuleGeometry(0.105, length, 6, 16), fabric, 0.9);
    sleeve.position.set(side * (longSleeves ? 0.42 : 0.4), longSleeves ? 1.09 : 1.27, 0);
    sleeve.rotation.z = side * 0.12;
    garment.add(sleeve);
    if (longSleeves) {
      const cuff = part(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 16), look.accent, 0.8);
      cuff.position.set(side * 0.455, 0.8, 0);
      cuff.rotation.z = side * 0.12;
      garment.add(cuff);
    }
  }

  if (look.kind === "hoodie") {
    const hood = part(new THREE.TorusGeometry(0.26, 0.09, 12, 32, Math.PI * 1.4), fabric, 0.9);
    hood.position.set(0, 1.5, -0.08);
    hood.rotation.set(Math.PI / 2.3, 0, Math.PI * 1.2);
    garment.add(hood);
    const pocket = part(new THREE.BoxGeometry(0.36, 0.14, 0.04), fabric, 0.95);
    pocket.position.set(0, 0.86, 0.31);
    garment.add(pocket);
  }

  if (look.kind === "jacket") {
    const collar = part(new THREE.TorusGeometry(0.16, 0.05, 10, 28), fabric, 0.85);
    collar.position.y = 1.46;
    collar.rotation.x = Math.PI / 2;
    garment.add(collar);
    const zip = part(new THREE.BoxGeometry(0.018, 0.68, 0.02), look.accent, 0.3);
    zip.position.set(0, 1.07, 0.33);
    garment.add(zip);
  }

  // The print on the chest (on the jacket, to one side of the zip).
  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.12),
    new THREE.MeshBasicMaterial({ map: printTexture(look.accent, redraw), transparent: true }),
  );
  print.position.set(look.kind === "jacket" ? 0.14 : 0, 1.22, 0.33);
  print.scale.setScalar(look.kind === "jacket" ? 0.55 : 1);
  garment.add(print);

  return garment;
}

const PRINT_FONT = '800 150px "Archivo Variable", "Arial Narrow", Arial, sans-serif';

/** The "allka" print. Drawn at once, and again when the brand font finishes loading. */
function printTexture(color: string, redraw: () => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 180;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const draw = () => {
    const context = canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = color;
    context.font = PRINT_FONT;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("allka", 256, 96);
  };
  draw();

  let disposed = false;
  texture.addEventListener("dispose", () => {
    disposed = true;
  });
  if (!document.fonts.check(PRINT_FONT)) {
    document.fonts
      .load(PRINT_FONT)
      .then(() => {
        if (disposed) return;
        draw();
        texture.needsUpdate = true;
        redraw();
      })
      .catch(() => {});
  }
  return texture;
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if ("map" in material && material.map instanceof THREE.Texture) material.map.dispose();
      material.dispose();
    }
  });
}
