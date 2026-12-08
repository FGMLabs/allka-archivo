"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import type { OutfitLook, PieceLook } from "@/catalog/fittingRoom";

export type AvatarMove = "wave" | "spin" | "jump";

/** What the page can ask the avatar to do. */
export interface AvatarController {
  play: (move: AvatarMove) => void;
  /** The avatar as it looks now, copied to a 2D canvas. */
  snapshot: () => HTMLCanvasElement;
}

/**
 * A base 3D doll that wears an outfit: a top, a bottom and an accessory. It is a stand-in made of simple shapes until
 * allka's characters and the 3D model of each piece exist. It turns with a finger, waves, spins and jumps.
 */
export default function AvatarStage({
  outfit,
  hint,
  unsupported,
  controller,
  onReady,
}: {
  outfit: OutfitLook;
  hint: string;
  /** Shown instead of the doll when this phone or browser cannot draw 3D. */
  unsupported: string;
  /** Filled with the avatar's actions once it is drawn; emptied when it goes away or cannot be drawn. */
  controller?: MutableRefObject<AvatarController | null>;
  /** Told when the avatar can (true) or can no longer (false) move and take photos. */
  onReady?: (ready: boolean) => void;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const rig = useRef<Rig | null>(null);
  const dirty = useRef(true);
  const redraw = useRef(() => {
    dirty.current = true;
  });
  const [failed, setFailed] = useState(false);
  const latestOutfit = useRef(outfit);
  latestOutfit.current = outfit;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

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
    // Three quarters, so the side and the back (a backpack) show from the start.
    camera.position.set(2.1, 1.35, 4.75);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x222222, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2.5, 4, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffffff, 1.2);
    rim.position.set(-3, 2, -3);
    scene.add(rim);

    const doll = buildRig();
    scene.add(doll.root);
    rig.current = doll;
    // Whatever the outfit was when the doll appeared.
    dress(doll, latestOutfit.current, redraw.current);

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
        const animating = animate(doll, performance.now());
        if (moved || animating || dirty.current) {
          renderer.render(scene, camera);
          dirty.current = false;
        }
      }
      frame = requestAnimationFrame(loop);
    };
    loop();

    const holderRef = controller;
    const ready = onReadyRef.current;
    if (holderRef) {
      holderRef.current = {
        play: (move) => {
          if (doll.move?.kind === move) return;
          doll.move = { kind: move, start: performance.now() };
          controls.autoRotate = false;
        },
        snapshot: () => {
          // Drawn sharper for the photo, copied in the same moment (while the 3D picture is still there), then
          // drawn back at the screen's size before the browser shows anything.
          const ratio = renderer.getPixelRatio();
          const size = renderer.getSize(new THREE.Vector2());
          renderer.setPixelRatio(Math.max(ratio, 2.5));
          renderer.setSize(size.x, size.y, false);
          renderer.render(scene, camera);
          const copy = document.createElement("canvas");
          copy.width = renderer.domElement.width;
          copy.height = renderer.domElement.height;
          copy.getContext("2d")?.drawImage(renderer.domElement, 0, 0);
          renderer.setPixelRatio(ratio);
          renderer.setSize(size.x, size.y, false);
          dirty.current = true;
          return copy;
        },
      };
      ready?.(true);
    }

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
      rig.current = null;
      if (holderRef) holderRef.current = null;
      ready?.(false);
    };
  }, [controller]);

  // The clothes, every time the outfit changes.
  const outfitKey = JSON.stringify(outfit);
  useEffect(() => {
    const doll = rig.current;
    if (!doll) return;
    dress(doll, latestOutfit.current, redraw.current);
    dirty.current = true;
  }, [outfitKey]);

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

/** The doll's parts that move, and what it is wearing and doing. */
interface Rig {
  root: THREE.Group;
  armLeft: THREE.Group;
  armRight: THREE.Group;
  /** Clothes, each attached to the part it moves with. */
  worn: THREE.Object3D[];
  /** Arm angles at rest, which depend on the top it wears. */
  rest: { left: number; right: number; leftX: number; rightX: number };
  move: { kind: AvatarMove; start: number } | null;
}

const SKIN = new THREE.Color("#d9d4cc");
const SHOULDER_Y = 1.36;
const SHOULDER_X = 0.39;

function part(
  geometry: THREE.BufferGeometry,
  color: THREE.ColorRepresentation,
  roughness = 0.7,
  map?: THREE.Texture,
): THREE.Mesh {
  const material = map
    ? new THREE.MeshStandardMaterial({ color: "#ffffff", roughness, metalness: 0, map })
    : new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  return new THREE.Mesh(geometry, material);
}

/** The base doll: big head, button eyes, short body, arms that hang from the shoulders. */
function buildRig(): Rig {
  const root = new THREE.Group();

  const head = part(new THREE.SphereGeometry(0.5, 48, 32), SKIN, 0.55);
  head.position.y = 1.95;
  head.scale.set(1, 0.95, 0.95);
  root.add(head);

  for (const side of [-1, 1]) {
    const eye = part(new THREE.SphereGeometry(0.075, 24, 16), "#0a0a0a", 0.15);
    eye.position.set(side * 0.17, 1.98, 0.44);
    eye.scale.set(1, 1, 0.5);
    root.add(eye);
    const shine = part(new THREE.SphereGeometry(0.018, 12, 8), "#ffffff", 0.1);
    shine.position.set(side * 0.17 + 0.025, 2.01, 0.475);
    root.add(shine);
  }

  const neck = part(new THREE.CylinderGeometry(0.1, 0.12, 0.16, 24), SKIN);
  neck.position.y = 1.47;
  root.add(neck);

  const torso = part(new THREE.CapsuleGeometry(0.3, 0.42, 8, 24), SKIN);
  torso.position.y = 1.08;
  root.add(torso);

  const arms: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * SHOULDER_X, SHOULDER_Y, 0);
    const arm = part(new THREE.CapsuleGeometry(0.085, 0.52, 6, 16), SKIN);
    arm.position.y = -0.3;
    pivot.add(arm);
    const hand = part(new THREE.SphereGeometry(0.1, 20, 14), SKIN);
    hand.position.y = -0.64;
    pivot.add(hand);
    root.add(pivot);
    arms.push(pivot);

    const leg = part(new THREE.CapsuleGeometry(0.11, 0.5, 6, 16), "#bdb7ae");
    leg.position.set(side * 0.15, 0.42, 0);
    root.add(leg);
    const shoe = part(new THREE.BoxGeometry(0.2, 0.1, 0.3), "#151515", 0.4);
    shoe.position.set(side * 0.15, 0.06, 0.04);
    root.add(shoe);
  }

  const rig: Rig = {
    root,
    armLeft: arms[0],
    armRight: arms[1],
    worn: [],
    rest: { left: -0.12, right: 0.12, leftX: 0, rightX: 0 },
    move: null,
  };
  applyRest(rig);
  return rig;
}

function applyRest(rig: Rig) {
  rig.armLeft.rotation.set(rig.rest.leftX, 0, rig.rest.left);
  rig.armRight.rotation.set(rig.rest.rightX, 0, rig.rest.right);
  rig.root.rotation.y = 0;
  rig.root.position.y = 0;
}

const DURATIONS: Record<AvatarMove, number> = { wave: 1800, spin: 1100, jump: 700 };

/** Moves the doll for the current gesture. Returns whether something moved this frame. */
function animate(rig: Rig, now: number): boolean {
  const move = rig.move;
  if (!move) return false;
  const t = Math.min((now - move.start) / DURATIONS[move.kind], 1);
  applyRest(rig);
  if (move.kind === "wave") {
    // The right arm goes up, waves three times and comes down.
    const up = Math.sin((Math.min(t * 4, 1) * Math.PI) / 2) * (t > 0.85 ? (1 - t) / 0.15 : 1);
    rig.armRight.rotation.x = 0;
    rig.armRight.rotation.z = rig.rest.right + up * (2.5 - rig.rest.right + Math.sin(t * Math.PI * 6) * 0.35);
  } else if (move.kind === "spin") {
    const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    rig.root.rotation.y = eased * Math.PI * 2;
  } else {
    const lift = Math.sin(t * Math.PI);
    rig.root.position.y = lift * 0.45;
    rig.armLeft.rotation.z = rig.rest.left - lift * 0.9;
    rig.armRight.rotation.z = rig.rest.right + lift * 0.9;
  }
  if (t >= 1) {
    rig.move = null;
    applyRest(rig);
  }
  return true;
}

type Wear = (parent: THREE.Object3D, object: THREE.Object3D) => void;

/** Takes off what the doll wears and puts on the outfit, each piece on the part it moves with. */
function dress(rig: Rig, outfit: OutfitLook, redraw: () => void) {
  for (const object of rig.worn) {
    object.removeFromParent();
    disposeTree(object);
  }
  rig.worn = [];
  const wear: Wear = (parent, object) => {
    parent.add(object);
    rig.worn.push(object);
  };

  // How the arms rest depends on the top: hands in the pocket, one hand out, or hanging.
  rig.rest = { left: -0.12, right: 0.12, leftX: 0, rightX: 0 };
  if (outfit.top?.kind === "hoodie") rig.rest = { left: -0.05, right: 0.05, leftX: -0.35, rightX: -0.35 };
  if (outfit.top?.kind === "tank") rig.rest = { left: -0.12, right: 0.55, leftX: 0, rightX: 0 };
  if (!rig.move) applyRest(rig);

  if (outfit.top) dressTop(rig, outfit.top, wear, redraw);
  if (outfit.bottom) dressBottom(rig, outfit.bottom, wear);
  if (outfit.accessory) dressAccessory(rig, outfit.accessory, wear);
}

function dressTop(rig: Rig, look: PieceLook, wear: Wear, redraw: () => void) {
  const fabric = (geometry: THREE.BufferGeometry) =>
    part(geometry, look.color, 0.9, look.pattern === "rib" ? ribTexture(look.color) : undefined);

  const body = fabric(new THREE.CapsuleGeometry(0.325, 0.4, 8, 24));
  body.position.y = 1.07;
  wear(rig.root, body);

  if (look.kind === "tank") {
    for (const side of [-1, 1]) {
      const strap = fabric(new THREE.BoxGeometry(0.07, 0.04, 0.42));
      strap.position.set(side * 0.17, 1.42, 0);
      wear(rig.root, strap);
    }
  } else {
    const long = look.kind !== "tee";
    for (const pivot of [rig.armLeft, rig.armRight]) {
      const sleeve = fabric(new THREE.CapsuleGeometry(0.105, long ? 0.5 : 0.14, 6, 16));
      sleeve.position.y = long ? -0.3 : -0.1;
      wear(pivot, sleeve);
      if (long) {
        const cuff = part(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 16), look.accent, 0.8);
        cuff.position.y = -0.58;
        wear(pivot, cuff);
      }
    }
  }

  if (look.kind === "hoodie") {
    const hood = fabric(new THREE.TorusGeometry(0.26, 0.09, 12, 32, Math.PI * 1.4));
    hood.position.set(0, 1.5, -0.08);
    hood.rotation.set(Math.PI / 2.3, 0, Math.PI * 1.2);
    wear(rig.root, hood);
    const pocket = fabric(new THREE.BoxGeometry(0.36, 0.14, 0.04));
    pocket.position.set(0, 0.86, 0.31);
    wear(rig.root, pocket);
  }

  if (look.kind === "jacket") {
    const collar = fabric(new THREE.TorusGeometry(0.16, 0.05, 10, 28));
    collar.position.y = 1.46;
    collar.rotation.x = Math.PI / 2;
    wear(rig.root, collar);
    const zip = part(new THREE.BoxGeometry(0.018, 0.68, 0.02), look.accent, 0.3);
    zip.position.set(0, 1.07, 0.33);
    wear(rig.root, zip);
  }

  // The print on the chest (on the jacket, to one side of the zip; smaller on the tank top).
  const kind = look.details?.print ?? "allka";
  if (kind === "none") return;
  // The allka word is wide and short; the skull and the emblem are drawn in a square, bigger and centred.
  const graphic = kind !== "allka";
  const print = new THREE.Mesh(
    graphic ? new THREE.PlaneGeometry(0.4, 0.3) : new THREE.PlaneGeometry(0.34, 0.12),
    new THREE.MeshBasicMaterial({
      map: graphic ? graphicTexture(kind, look.accent) : printTexture(look.accent, redraw),
      transparent: true,
    }),
  );
  print.position.set(look.kind === "jacket" ? 0.14 : 0, graphic ? 1.17 : 1.22, graphic ? 0.335 : 0.33);
  print.scale.setScalar(look.kind === "jacket" ? 0.55 : look.kind === "tank" ? 0.7 : 1);
  wear(rig.root, print);
}

function dressBottom(rig: Rig, look: PieceLook, wear: Wear) {
  // Shorts: a waistband and two wide legs down to the knees, or past them.
  const details = look.details ?? {};
  const waist = part(new THREE.CylinderGeometry(0.31, 0.3, 0.16, 24), details.waistband ?? look.color, 0.9);
  waist.position.y = 0.7;
  wear(rig.root, waist);
  const length = details.long ? 0.44 : 0.3;
  const middle = 0.68 - length / 2;
  for (const side of [-1, 1]) {
    const leg = part(new THREE.CylinderGeometry(0.14, details.long ? 0.155 : 0.15, length, 18), look.color, 0.9);
    leg.position.set(side * 0.15, middle, 0);
    wear(rig.root, leg);
    if (details.sideStripes) {
      const stripe = part(new THREE.BoxGeometry(0.02, length - 0.02, 0.05), look.accent, 0.7);
      stripe.position.set(side * 0.295, middle, 0);
      wear(rig.root, stripe);
    }
  }
}

function dressAccessory(rig: Rig, look: PieceLook, wear: Wear) {
  if (look.kind !== "backpack") return;
  const camo = look.pattern === "camo";
  const bag = part(new RoundedBoxGeometry(0.5, 0.58, 0.22, 4, 0.07), look.color, 0.85, camo ? camoTexture() : undefined);
  bag.position.set(0, 1.08, -0.42);
  wear(rig.root, bag);
  const pocket = part(new RoundedBoxGeometry(0.34, 0.2, 0.08, 3, 0.04), look.color, 0.85, camo ? camoTexture() : undefined);
  pocket.position.set(0, 0.92, -0.55);
  wear(rig.root, pocket);
  if (look.details?.spikes) {
    // Studs: a row on top of the bag and a column on each side.
    const spike = () => part(new THREE.ConeGeometry(0.03, 0.08, 10), "#9a9a9a", 0.25);
    for (let i = -2; i <= 2; i++) {
      const top = spike();
      top.position.set(i * 0.1, 1.41, -0.42);
      wear(rig.root, top);
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const stud = spike();
        stud.rotation.z = -side * (Math.PI / 2);
        stud.position.set(side * 0.29, 0.92 + i * 0.16, -0.42);
        wear(rig.root, stud);
      }
    }
  }
  for (const side of [-1, 1]) {
    // Straps: over the shoulder and down the chest, with a buckle.
    const over = part(new THREE.BoxGeometry(0.07, 0.05, 0.5), look.accent, 0.6);
    over.position.set(side * 0.18, 1.41, -0.06);
    wear(rig.root, over);
    const front = part(new THREE.BoxGeometry(0.07, 0.42, 0.04), look.accent, 0.6);
    front.position.set(side * 0.18, 1.2, 0.31);
    wear(rig.root, front);
    const buckle = part(new THREE.BoxGeometry(0.09, 0.05, 0.05), "#8c8c8c", 0.3);
    buckle.position.set(side * 0.18, 1.06, 0.33);
    wear(rig.root, buckle);
  }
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

/**
 * The prints of the store's tees, drawn as simple shapes: the skull and crossbones of BRB and the emblem of MYDAWG.
 * They are a nod to the real prints, not copies of them.
 */
function graphicTexture(kind: "skull" | "emblem", color: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 192;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = color;
    context.strokeStyle = color;
    context.lineCap = "round";
    if (kind === "skull") {
      // Crossbones behind, then the skull with its eyes and nose cut out.
      context.lineWidth = 22;
      for (const [x1, y1, x2, y2] of [
        [52, 40, 204, 160],
        [204, 40, 52, 160],
      ]) {
        context.beginPath();
        context.moveTo(x1, y1);
        context.lineTo(x2, y2);
        context.stroke();
      }
      for (const [x, y] of [
        [46, 34],
        [210, 34],
        [46, 166],
        [210, 166],
      ]) {
        context.beginPath();
        context.arc(x, y, 18, 0, Math.PI * 2);
        context.fill();
      }
      context.beginPath();
      context.arc(128, 86, 54, 0, Math.PI * 2);
      context.fill();
      context.fillRect(98, 110, 60, 44);
      context.globalCompositeOperation = "destination-out";
      for (const x of [106, 150]) {
        context.beginPath();
        context.arc(x, 88, 16, 0, Math.PI * 2);
        context.fill();
      }
      context.beginPath();
      context.moveTo(128, 104);
      context.lineTo(120, 120);
      context.lineTo(136, 120);
      context.closePath();
      context.fill();
      context.fillRect(110, 136, 6, 18);
      context.fillRect(125, 136, 6, 18);
      context.fillRect(140, 136, 6, 18);
    } else {
      // A hexagon with four pointed arms and a ring inside: the emblem of MYDAWG, simplified.
      context.lineWidth = 10;
      const hexagon = (radius: number) => {
        context.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = (Math.PI / 3) * i + Math.PI / 6;
          const x = 128 + radius * Math.cos(angle);
          const y = 96 + radius * Math.sin(angle);
          if (i === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.closePath();
      };
      hexagon(34);
      context.stroke();
      hexagon(16);
      context.fill();
      for (const [dx, dy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        context.beginPath();
        context.moveTo(128 + dx * 26, 96 + dy * 20);
        context.lineTo(128 + dx * 104, 96 + dy * 66);
        context.lineTo(128 + dx * 70, 96 + dy * 14);
        context.closePath();
        context.fill();
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Rib knit: fine vertical lines over the fabric's color. */
function ribTexture(color: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 8;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = color;
    context.fillRect(0, 0, 128, 8);
    context.fillStyle = "rgba(255, 255, 255, 0.08)";
    for (let x = 0; x < 128; x += 8) context.fillRect(x, 0, 3, 8);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 1);
  return texture;
}

/** Woodland camo: the same blotches every time, from a fixed seed. */
function camoTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#6b6a45";
    context.fillRect(0, 0, 256, 256);
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (const color of ["#4b4f2f", "#8a7d55", "#2c3020", "#1b1d14"]) {
      context.fillStyle = color;
      for (let i = 0; i < 14; i++) {
        context.beginPath();
        context.ellipse(random() * 256, random() * 256, 10 + random() * 26, 6 + random() * 16, random() * Math.PI, 0, Math.PI * 2);
        context.fill();
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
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
