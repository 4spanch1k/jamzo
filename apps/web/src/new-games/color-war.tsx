import { useEffect, useRef, useState } from "react";
import * as T from "three";
import type { ColorTeam, ColorWarState } from "../../../../games/color-war/src/index";

type Language = "ru" | "kk" | "en";
type Props = { room: { game?: { state?: unknown } | null }; language: Language; seconds: number };

const teams = ["blue", "red", "yellow", "green"] as const;
const palette = ["#332c5d", "#2cc9ff", "#ff4d8e", "#ffd75b", "#6bed8d"];
const ink = palette.map((color) => new T.Color(color));
const teamsColor = Object.fromEntries(teams.map((team, index) => [team, ink[index + 1]])) as Record<
  ColorTeam,
  T.Color
>;
const width = 24;
const height = 16;
const capacity = 300;
const grid = Array.from({ length: width * height }, (_, index) => ({
  x: index % width,
  y: Math.floor(index / width),
}));

const copy = {
  ru: {
    round: "ТЕРРИТОРИАЛЬНАЯ АРЕНА",
    claim: "Захватывайте клетки · Подбирайте усилители",
    area: "АРЕНА ЗАХВАЧЕНА",
    teams: ["Синие", "Красные", "Жёлтые", "Зелёные"],
    end: "РАУНД ЗАВЕРШЁН",
    winners: "Победа",
    tie: "Ничья",
    noWinner: "Нет победителя",
    map: "Карта захваченной территории",
    light: "ВИД СВЕРХУ",
  },
  kk: {
    round: "АУМАҚ АРЕНАСЫ",
    claim: "Ұяшықтарды бояңыз · Күшейткіштерді жинаңыз",
    area: "АРЕНА БОЯЛДЫ",
    teams: ["Көктер", "Қызылдар", "Сарылар", "Жасылдар"],
    end: "РАУНД АЯҚТАЛДЫ",
    winners: "Жеңіс",
    tie: "Тең ойын",
    noWinner: "Жеңімпаз жоқ",
    map: "Боялған аумақ картасы",
    light: "ҮСТІНЕН КӨРІНІС",
  },
  en: {
    round: "TERRITORY ARENA",
    claim: "Paint new ground · Collect power-ups",
    area: "ARENA PAINTED",
    teams: ["Blue", "Red", "Yellow", "Green"],
    end: "ROUND COMPLETE",
    winners: "Winner",
    tie: "Draw",
    noWinner: "No winner",
    map: "Territory map",
    light: "TOP VIEW",
  },
};

function readState(value: unknown): ColorWarState | undefined {
  if (!value || typeof value !== "object" || !("kind" in value) || value.kind !== "color-war") return;
  return value as ColorWarState;
}

function makeScene(mount: HTMLElement, latest: { current: ColorWarState | undefined }) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%;";
  renderer.domElement.setAttribute("aria-hidden", "true");
  mount.append(renderer.domElement);

  const camera = new T.PerspectiveCamera(36, 1, 0.1, 130);
  const scene = new T.Scene();
  scene.add(new T.HemisphereLight("#c3ceff", "#4b2352", 1.8));
  const light = new T.DirectionalLight("#fff4cf", 3.2);
  light.position.set(-7, 10, 5);
  const rim = new T.DirectionalLight("#6c5cff", 1.25);
  rim.position.set(8, 6, -9);
  scene.add(light, rim);

  const box = new T.BoxGeometry(1, 1, 1);
  const sphere = new T.SphereGeometry(1, 10, 7);
  const capsule = new T.CapsuleGeometry(0.5, 0.5, 3, 8);
  const standard = (color: string, metalness = 0.15, roughness = 0.54) =>
    new T.MeshStandardMaterial({ color, metalness, roughness });
  const glow = (color: string) => new T.MeshBasicMaterial({ color });
  const object = new T.Object3D();
  const matrices = new T.Matrix4();
  const warmWhite = new T.Color("#e9e4ff");

  function part(
    parent: T.Object3D,
    geometry: T.BufferGeometry,
    material: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const model = new T.Mesh(geometry, material);
    model.position.set(x, y, z);
    model.scale.set(w, h, d);
    parent.add(model);
    return model;
  }
  function transform(x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0) {
    object.position.set(x, y, z);
    object.scale.set(sx, sy, sz);
    object.rotation.set(rx, ry, 0);
    object.updateMatrix();
    return object.matrix;
  }

  const outer = standard("#3e275f", 0.58);
  const edge = standard("#634f96", 0.6);
  const lower = standard("#1b173c", 0.35);
  const arcade = new T.Group();
  scene.add(arcade);
  part(arcade, box, lower, 0, -1.07, 0, 28.5, 1.45, 20.7);
  part(arcade, box, outer, 0, -0.5, 0, 28.15, 0.6, 20.25);
  part(arcade, box, edge, 0, -0.18, 0, 27.65, 0.23, 19.85);
  part(arcade, box, lower, 0, -0.055, 0, 24.24, 0.13, 16.24);

  // Raised seating and four hand-coloured launch pads frame the board, never obscure it.
  const deckLights = ["#49dcff", "#ff71ac", "#ffcc50", "#60ffd7"].map(glow);
  const deck = standard("#3c335a", 0.4);
  for (const z of [-8.53, 8.53]) {
    part(arcade, box, edge, 0, 0.12, z, 24.9, 0.31, 0.28);
    part(arcade, box, deckLights[z < 0 ? 0 : 1], 0, 0.3, z, 24.55, 0.055, 0.06);
    part(arcade, box, deck, 0, 0.09, z * 1.055, 25.6, 0.27, 0.62);
  }
  for (const x of [-12.52, 12.52]) {
    part(arcade, box, edge, x, 0.12, 0, 0.29, 0.31, 17.25);
    part(arcade, box, deckLights[x < 0 ? 3 : 2], x, 0.3, 0, 0.06, 0.055, 17.14);
    part(arcade, box, deck, x * 1.037, 0.09, 0, 0.62, 0.27, 17.5);
  }

  const banks = new T.Group();
  arcade.add(banks);
  for (let row = 0; row < 4; row++) {
    for (const x of [-8.65, 0, 8.65]) {
      const level = row * 0.25;
      part(
        banks,
        box,
        row % 2 ? edge : deck,
        x,
        level - 0.1,
        -9.35 - row * 0.47,
        7.92,
        0.26 + row * 0.31,
        0.48,
      );
    }
  }
  const pennants = [
    { x: -11.2, z: -10.88, color: "#2cc9ff", width: 2.7, text: "01 • BLUE" },
    { x: -6.55, z: -10.88, color: "#ff4d8e", width: 2.7, text: "02 • PINK" },
    { x: 0, z: -10.88, color: "#ece3ff", width: 5.8, text: "JAMZO / LIVE ARENA" },
    { x: 6.55, z: -10.88, color: "#ffd75b", width: 2.7, text: "03 • GOLD" },
    { x: 11.2, z: -10.88, color: "#6bed8d", width: 2.7, text: "04 • LIME" },
  ];
  const signs: T.CanvasTexture[] = [];
  for (const sign of pennants) {
    part(banks, box, lower, sign.x, 1.44, sign.z, sign.width + 0.18, 0.85, 0.34);
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 86;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    ctx.fillStyle = "#211538";
    ctx.fillRect(0, 0, 512, 86);
    ctx.fillStyle = sign.color;
    ctx.fillRect(0, 0, 512, 3);
    ctx.fillRect(0, 83, 512, 3);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "900 italic 39px system-ui";
    ctx.fillText(sign.text, 256, 44);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    signs.push(texture);
    part(
      banks,
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ map: texture }),
      sign.x,
      1.44,
      sign.z + 0.178,
      sign.width,
      0.67,
      1,
    );
  }
  const spectators = new T.InstancedMesh(sphere, new T.MeshLambertMaterial({ color: "#ffffff" }), 192);
  let seat = 0;
  for (let row = 0; row < 4; row++) {
    for (const bank of [-8.65, 0, 8.65]) {
      for (let i = 0; i < 16; i++) {
        const s = 0.12 + 0.05 * (0.5 + 0.5 * Math.sin(i * 45 + bank));
        const x = bank + (i - 7.5) * 0.45,
          z = -9.33 - row * 0.47;
        spectators.setMatrixAt(seat, transform(x, 0.34 + row * 0.4, z, s, s * 1.38, s));
        spectators.setColorAt(seat, ink[1 + ((seat * 7 + row) % 4)].clone().lerp(warmWhite, 0.28));
        seat++;
      }
    }
  }
  banks.add(spectators);
  for (const [x, z, i] of [
    [-13.15, -9.25, 0],
    [13.15, -9.25, 1],
    [13.15, 9.22, 2],
    [-13.15, 9.22, 3],
  ]) {
    part(arcade, box, outer, x, 0.54, z, 0.78, 1.2, 0.78);
    part(arcade, box, deckLights[i], x, 0.91, z, 0.81, 0.13, 0.81);
    part(arcade, box, edge, x, 1.08, z, 0.95, 0.23, 0.95);
    part(arcade, box, deckLights[i], x, 1.21, z, 0.59, 0.075, 0.59);
  }

  const dimDecal = glow("#554b80");
  for (const side of [-1, 1]) {
    for (let partNo = 0; partNo < 12; partNo++) {
      const x = (partNo - 5.5) * 1.88;
      part(arcade, box, dimDecal, x, 0.24, 8.98 * side, 0.84, 0.015, 0.1);
    }
  }
  const floor = new T.InstancedMesh(
    box,
    new T.MeshLambertMaterial({ color: "#ffffff", emissive: "#392665", emissiveIntensity: 0.16 }),
    width * height,
  );
  scene.add(floor);
  const tileVec = (i: number) => [(i % width) - width / 2 + 0.5, Math.floor(i / width) - height / 2 + 0.5];
  const shades = ink.map((value, index) => [
    value.clone().multiplyScalar(index ? 0.75 : 0.6),
    value.clone().multiplyScalar(index ? 0.91 : 0.74),
  ]);
  // The neutral court is an inlaid violet pitch, not an empty black grid.
  // Any real paint replaces its inlay completely, so it cannot imply ownership.
  const neutralBase = new T.Color("#35294e");
  const neutralInlay = new T.Color("#584665");
  const neutralCourt = Array.from({ length: width * height }, (_, i) => {
    const [x, z] = tileVec(i);
    const ax = Math.abs(x), az = Math.abs(z);
    const centerDiamond = ax + az === 4;
    const cornerTicks = (ax === 9.5 && az >= 5.5) || (az === 5.5 && ax >= 9.5);
    const face = centerDiamond || cornerTicks ? neutralInlay : neutralBase;
    return face.clone().multiplyScalar((Math.floor(i / width) + i) % 2 ? 0.86 : 1);
  });
  const neutral = "0".repeat(width * height);
  let oldTiles = "";
  const sparks = new T.InstancedMesh(new T.OctahedronGeometry(1), glow("#ffffff"), 112);
  sparks.count = 0;
  sparks.frustumCulled = false;
  scene.add(sparks);
  const particles: { x: number; z: number; color: number; born: number; spin: number }[] = [];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function drawTiles(cells: string, now = 0) {
    if (cells === oldTiles) return;
    for (let i = 0; i < width * height; i++) {
      const [x, z] = tileVec(i);
      const color = Number(cells[i]) || 0;
      if (!oldTiles) floor.setMatrixAt(i, transform(x, 0, z, 0.954, 0.14, 0.954));
      if (oldTiles && oldTiles[i] === cells[i]) continue;
      floor.setColorAt(i, color && shades[color] ? shades[color][(Math.floor(i / width) + i) % 2] : neutralCourt[i]);
      if (oldTiles && color && oldTiles[i] !== cells[i] && !reducedMotion && particles.length < 112) {
        particles.push({ x, z, color, born: now, spin: i % 9 });
      }
    }
    if (!oldTiles) floor.instanceMatrix.needsUpdate = true;
    if (floor.instanceColor) floor.instanceColor.needsUpdate = true;
    oldTiles = cells;
  }
  drawTiles(neutral);

  const shadowMaterial = new T.MeshBasicMaterial({
    color: "#181123",
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const shadow = new T.InstancedMesh(new T.CircleGeometry(1, 16), shadowMaterial, capacity);
  shadow.frustumCulled = false;
  shadow.renderOrder = 1;
  scene.add(shadow);
  const actor = new T.Object3D();
  // All skaters share model geometry; one GPU draw per piece, not per player.
  const armor = standard("#ffffff", 0.27, 0.3);
  const black = standard("#1c1634", 0.46, 0.28);
  const ivory = standard("#f4e7ff", 0.33, 0.31);
  const clear = new T.MeshBasicMaterial({ color: "#ffffff" });
  const pieces = [
    { g: capsule, m: armor, x: 0, y: 0.46, z: 0, sx: 0.4, sy: 0.37, sz: 0.29, tint: true },
    { g: sphere, m: armor, x: 0, y: 0.82, z: 0.018, sx: 0.32, sy: 0.25, sz: 0.3, tint: true },
    { g: sphere, m: black, x: 0, y: 0.8, z: 0.223, sx: 0.265, sy: 0.132, sz: 0.112, tint: false },
    { g: sphere, m: clear, x: -0.087, y: 0.813, z: 0.322, sx: 0.038, sy: 0.065, sz: 0.021, tint: true },
    { g: sphere, m: clear, x: 0.087, y: 0.813, z: 0.322, sx: 0.038, sy: 0.065, sz: 0.021, tint: true },
    { g: box, m: ivory, x: 0, y: 0.46, z: -0.16, sx: 0.32, sy: 0.38, sz: 0.12, tint: false },
    { g: sphere, m: armor, x: -0.246, y: 0.42, z: 0.02, sx: 0.121, sy: 0.18, sz: 0.108, tint: true },
    { g: sphere, m: armor, x: 0.246, y: 0.42, z: 0.02, sx: 0.121, sy: 0.18, sz: 0.108, tint: true },
    { g: sphere, m: black, x: -0.132, y: 0.19, z: 0.022, sx: 0.123, sy: 0.086, sz: 0.203, tint: false },
    { g: sphere, m: black, x: 0.132, y: 0.19, z: 0.022, sx: 0.123, sy: 0.086, sz: 0.203, tint: false },
    { g: box, m: clear, x: -0.132, y: 0.095, z: -0.03, sx: 0.18, sy: 0.041, sz: 0.33, tint: true },
    { g: box, m: clear, x: 0.132, y: 0.095, z: -0.03, sx: 0.18, sy: 0.041, sz: 0.33, tint: true },
  ].map(({ g, m, x, y, z, sx, sy, sz, tint }) => {
    const mesh = new T.InstancedMesh(g, m, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false;
    const matrix = transform(x, y, z, sx, sy, sz).clone();
    if (tint) mesh.setColorAt(0, warmWhite);
    scene.add(mesh);
    return { mesh, matrix, tint };
  });

  const orb = new T.Group();
  scene.add(orb);
  const core = part(
    orb,
    new T.OctahedronGeometry(0.44, 0),
    standard("#ffdc7a", 0.48, 0.21),
    0,
    0.73,
    0,
    1,
    1,
    1,
  );
  const halo = new T.Mesh(new T.TorusGeometry(0.61, 0.035, 7, 32), glow("#ffcf77"));
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.15;
  orb.add(halo);
  const orbital = new T.Mesh(new T.TorusGeometry(0.6, 0.026, 6, 32), glow("#ffe7a6"));
  orbital.position.y = 0.72;
  orb.add(orbital);

  const trailMaterial = new T.MeshBasicMaterial({
    color: "#ffffff",
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const trails = new T.InstancedMesh(sphere, trailMaterial, capacity * 5);
  trails.frustumCulled = false;
  trails.renderOrder = 2;
  scene.add(trails);
  type Skater = { x: number; z: number; angle: number; tail: { x: number; z: number }[] };
  const smooth = new Map<string, Skater>();
  const keep = new Set<string>();
  let time = performance.now(),
    trailTime = 0,
    frame = 0;

  function resize() {
    const w = mount.clientWidth,
      h = mount.clientHeight;
    camera.aspect = Math.max(1, w) / Math.max(1, h);
    const distance = Math.max(1, 1.42 / camera.aspect);
    camera.position.set(9.5 * distance, 27.5 * distance, 27.8 * distance);
    camera.lookAt(0, -0.6, 0.7);
    camera.updateProjectionMatrix();
    renderer.setSize(Math.max(1, w), Math.max(1, h), false);
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(mount);
  resize();

  function animate(now: number) {
    const delta = Math.min(48, now - time);
    time = now;
    const round = latest.current;
    drawTiles(round?.tiles ?? neutral, now);
    let sparkCount = 0;
    for (let i = particles.length - 1; i >= 0; i--) {
      const { x, z, color, born, spin } = particles[i];
      const t = (now - born) / 390;
      if (t >= 1) {
        particles.splice(i, 1);
        continue;
      }
      const size = 0.13 * (1 - t);
      sparks.setMatrixAt(
        sparkCount,
        transform(
          x + t * 0.3 * Math.cos(spin),
          0.12 + 1.7 * t * (1 - t),
          z + t * 0.3 * Math.sin(spin),
          size,
          size * 1.8,
          size,
          t * 9,
          t * 6,
        ),
      );
      sparks.setColorAt(sparkCount++, ink[color]);
    }
    sparks.count = sparkCount;
    sparks.instanceMatrix.needsUpdate = true;
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
    const players = round?.players ?? [];
    const count = Math.min(capacity, players.length);
    const trailTick = now - trailTime > 54;
    if (trailTick) trailTime = now;
    let trailCount = 0;
    shadow.count = count;
    keep.clear();
    for (let i = 0; i < count; i++) {
      const player = players[i];
      keep.add(player.id);
      const x = player.x - width / 2,
        z = player.y - height / 2;
      let draw = smooth.get(player.id);
      if (!draw) {
        draw = { x, z, angle: 0, tail: [] };
        smooth.set(player.id, draw);
      }
      const dx = x - draw.x,
        dz = z - draw.z;
      const travel = Math.hypot(dx, dz);
      const lerp = reducedMotion ? 1 : 1 - Math.exp(-delta * 0.019);
      if (travel > 0.045) {
        const to = Math.atan2(dx, dz);
        draw.angle += Math.atan2(Math.sin(to - draw.angle), Math.cos(to - draw.angle)) * lerp;
      }
      draw.x += dx * lerp;
      draw.z += dz * lerp;
      actor.position.set(draw.x, 0.08 + (reducedMotion ? 0 : Math.sin(now * 0.013 + i) * 0.04), draw.z);
      actor.rotation.set(-Math.min(travel, 0.5) * 0.23, draw.angle, 0);
      actor.updateMatrix();
      const color = teamsColor[player.team];
      for (const { mesh, matrix, tint } of pieces) {
        mesh.setMatrixAt(i, matrices.multiplyMatrices(actor.matrix, matrix));
        if (tint) mesh.setColorAt(i, color);
      }
      shadow.setMatrixAt(i, transform(draw.x, 0.075, draw.z, 0.37, 0.29, 1, -Math.PI * 0.5));
      if (!reducedMotion && trailTick) {
        if (travel > 0.036) draw.tail.unshift({ x: draw.x, z: draw.z });
        else draw.tail.shift();
        draw.tail.length = Math.min(5, draw.tail.length);
      }
      if (!reducedMotion)
        for (let j = 0; j < draw.tail.length; j++) {
          const dot = draw.tail[j];
          const radius = (player.boosted ? 0.46 : 0.25) * (1 - j * 0.16);
          trails.setMatrixAt(
            trailCount,
            transform(dot.x, 0.11 + j * 0.002, dot.z, radius, 0.05, radius * 0.65),
          );
          trails.setColorAt(trailCount++, color);
        }
    }
    for (const id of smooth.keys()) if (!keep.has(id)) smooth.delete(id);
    shadow.instanceMatrix.needsUpdate = true;
    for (const { mesh } of pieces) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    trails.count = trailCount;
    trails.instanceMatrix.needsUpdate = true;
    if (trails.instanceColor) trails.instanceColor.needsUpdate = true;
    const bonus = round?.bonus;
    orb.visible = !!bonus?.active;
    if (bonus?.active) {
      orb.position.set(bonus.x - width / 2, 0, bonus.y - height / 2);
      if (!reducedMotion) {
        core.position.y = 0.8 + Math.sin(now * 0.004) * 0.13;
        core.rotation.set(now * 0.0014, now * 0.0021, 0.3);
        orbital.rotation.set(0.52, now * 0.0016, 0.46);
        halo.scale.setScalar(1 + Math.sin(now * 0.005) * 0.1);
      }
    }
    renderer.render(scene, camera);
    frame = requestAnimationFrame(animate);
  }
  frame = requestAnimationFrame(animate);

  return () => {
    cancelAnimationFrame(frame);
    resizeObserver.disconnect();
    const geometries = new Set<T.BufferGeometry>(),
      materials = new Set<T.Material>();
    scene.traverse((node) => {
      if (!(node instanceof T.Mesh)) return;
      geometries.add(node.geometry);
      for (const material of Array.isArray(node.material) ? node.material : [node.material])
        materials.add(material);
      if (node instanceof T.InstancedMesh) node.dispose();
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const texture of signs) texture.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}

const css = `
.jam-color { position:relative; overflow:hidden; isolation:isolate; border-radius:30px; min-height:520px; color:#f9f4ff;
  background:radial-gradient(ellipse at 62% 6%,#67479879 0,transparent 49%), radial-gradient(ellipse at 7% 90%,#3a568e90 0,transparent 43%),#19112e; }
.jam-color__canvas { position:absolute; inset:66px -1px 41px; }
.jam-color__header { position:relative; z-index:1; display:flex; padding:23px 25px 0; align-items:center; justify-content:space-between; gap:10px; }
.jam-color__label { display:block; font-size:10px; color:#c9aff7; letter-spacing:.24em; font-weight:800; }
.jam-color__title { display:block; margin:3px 0 0; line-height:.98; font-size:clamp(27px,4vw,49px); letter-spacing:-.065em; font-weight:950; font-style:italic; }
.jam-color__timer { text-align:center; border:1px solid #f5daff4c; padding:8px 12px; min-width:64px; border-radius:15px; background:#180e2dd2; box-shadow:0 0 26px #a477ff35; }
.jam-color__timer strong { display:block; font-size:23px; font-variant-numeric:tabular-nums; letter-spacing:-.06em; line-height:1; }
.jam-color__timer[data-last="true"] { color:#ffb47d; }
.jam-color__score { position:absolute; z-index:1; inset:auto 24px 16px; display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:7px; }
.jam-color__team { display:flex; align-items:center; gap:8px; padding:8px 11px; background:#160e2bcf; border:1px solid #ecdfff34;
  border-radius:11px; overflow:hidden; min-width:0; box-shadow:0 4px 11px #160c22a0; font-weight:750; font-size:12px; }
.jam-color__team span { display:block; width:8px; height:8px; border-radius:999px; flex:none; box-shadow:0 0 9px currentColor; background:currentColor; }
.jam-color__team b { margin-left:auto; font-size:16px; font-variant-numeric:tabular-nums; font-weight:900; }
.jam-color__caption { position:absolute; z-index:1; bottom:57px; left:0; right:0; text-align:center; color:#d9c5f0; font-size:11px; font-weight:750; pointer-events:none; }
.jam-color__map { position:absolute; inset:118px 20px 75px; display:grid; grid-template-columns:repeat(24,1fr); gap:2px; }
.jam-color__map i { border-radius:2px; }
@media (min-width:1100px) { .jam-color { min-height:650px; } }
@media (max-width:560px) {
  .jam-color { min-height:390px; border-radius:20px; }
  .jam-color__canvas { inset:64px 4px 41px; }
  .jam-color__score { inset:auto 8px 10px; gap:3px; }
  .jam-color__team { padding:5px; gap:4px; font-size:10px; }
  .jam-color__team span { width:6px;height:6px; }
  .jam-color__team b { font-size:11px; }
  .jam-color__header { padding:14px 13px 0; }
  .jam-color__caption { bottom:45px;padding:0 8px; }
}
`;

export default function ColorWar({ room, language, seconds }: Props) {
  const arena = useRef<HTMLDivElement>(null);
  const state = readState(room.game?.state);
  const latest = useRef(state);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    latest.current = state;
  }, [state]);
  useEffect(() => {
    if (!arena.current) return;
    try {
      return makeScene(arena.current, latest);
    } catch {
      setFallback(true);
    }
  }, []);
  const text = copy[language];
  const cells = state?.tiles ?? "0".repeat(width * height);
  const counts = [0, 0, 0, 0, 0];
  for (const cell of cells) counts[Number(cell)]++;
  const remaining = Math.max(0, Math.ceil(seconds));
  const minute = Math.floor(remaining / 60);
  const second = String(remaining % 60).padStart(2, "0");
  const result = !state?.finished
    ? text.claim
    : state.winners.length === 1
      ? `${text.winners} · ${text.teams[teams.indexOf(state.winners[0])]}`
      : state.winners.length > 1
        ? `${text.tie} · ${state.winners.map((t) => text.teams[teams.indexOf(t)]).join(" / ")}`
        : text.noWinner;
  return (
    <section className="jam-color" aria-label="Color War">
      <style>{css}</style>
      <header className="jam-color__header">
        <div>
          <span className="jam-color__label">{state?.finished ? text.end : text.round}</span>
          <strong className="jam-color__title">COLOR WAR</strong>
        </div>
        <div className="jam-color__timer" data-last={seconds <= 10}>
          <strong>
            {minute}:{second}
          </strong>
          <span className="jam-color__label">{100 - Math.round((counts[0] / (width * height)) * 100)}%</span>
          <span style={{ fontSize: 9, color: "#c9aff7" }}>{text.area}</span>
        </div>
      </header>
      <div className="jam-color__canvas" ref={arena} />
      {fallback && (
        <div className="jam-color__map" role="img" aria-label={text.map} title={text.light}>
          {grid.map(({ x, y }) => (
            <i key={`${x},${y}`} style={{ background: palette[Number(cells[y * width + x])] }} />
          ))}
        </div>
      )}
      <div className="jam-color__caption">{result}</div>
      <div className="jam-color__score">
        {teams.map((team, i) => (
          <div className="jam-color__team" key={team}>
            <span style={{ color: palette[i + 1] }} aria-hidden="true" />
            {text.teams[i]}
            <b>{counts[i + 1]}</b>
          </div>
        ))}
      </div>
    </section>
  );
}
