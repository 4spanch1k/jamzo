import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { cacheColorVenue } from "./color-venue-cache";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { ColorTeam, ColorWarState } from "../../../../games/color-war/src/index";

type Language = "ru" | "kk" | "en";
type Props = {
  room: { game?: { state?: unknown } | null };
  language: Language;
  seconds: number;
};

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

// Baked microstructure means the paint pass samples one immutable texture and
// the tiny live ownership texture. No frame-time trigonometry or readback.
function makeCourtFinish() {
  const w = 768,
    h = 512;
  const pixels = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    const y = (1 - (j + 0.5) / h) * 16,
      cy = y - 8;
    for (let i = 0; i < w; i++) {
      const x = ((i + 0.5) / w) * 24,
        cx = x - 12,
        id = (j * w + i) * 4;
      let hash = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) >>> 0;
      hash = Math.imul(hash ^ (hash >>> 13), 1274126177) >>> 0;
      const grain = ((hash ^ (hash >>> 16)) >>> 0) / 4294967295 - 0.5;
      const wx = Math.sin(y * 6.8 + Math.sin(x * 2.2)) * 0.09 + grain * 0.024;
      const wy = Math.cos(x * 6.1 + Math.cos(y * 3.1)) * 0.09 + grain * 0.024;
      // Soft varnish reflection, covered by the colour whenever a skater paints.
      const gloss = Math.sin(x * 2.1 + y * 0.95 + Math.sin(y * 3.5) * 0.65) * 0.5 + 0.5;
      const short = Math.abs(cx) - 11.5;
      let d = Math.min(
        Math.abs(short),
        Math.abs(Math.abs(cy) - 7.5),
        Math.abs(cx),
        Math.abs(Math.hypot(cx, cy) - 2.45),
        Math.abs(Math.hypot(short, cy) - 3.2),
      );
      if (Math.floor(x * 1.8) % 2 === 0) d = Math.min(d, Math.abs(Math.abs(cy) - 5.25));
      const mark = 1 - Math.min(1, Math.max(0, (d - 0.016) / 0.04));
      const seam =
        Math.abs(((y * 2) % 1) - 0.5) < 0.024 ||
        Math.abs(((x * 0.5 + Math.floor(y * 2) * 0.48) % 1) - 0.5) < 0.006
          ? 1
          : 0;
      // Tonal printwork stays underneath neutral tiles only. Coloured cells
      // keep their server-owned team hue and cover all decorative markings.
      const crest = Math.abs(cx) / 1.55 + Math.abs(cy) / 1.25;
      const inKey = Math.abs(cx) > 8.35 && Math.abs(cy) < 2.7;
      const floor = 0.19 + 0.018 * gloss + grain * 0.03 - seam * 0.02 + mark * 0.52
        + (inKey ? 0.055 : 0) + (crest < 1 ? 0.11 : 0) - (crest < 0.55 ? 0.09 : 0);
      pixels[id] = Math.round((0.5 + wx / 0.24) * 255);
      pixels[id + 1] = Math.round((0.5 + wy / 0.24) * 255);
      pixels[id + 2] = Math.round((0.2 + 0.52 * gloss + 0.23 * gloss ** 8 + grain * 0.09) * 255);
      pixels[id + 3] = Math.round(floor * 255);
    }
  }
  const t = new T.DataTexture(pixels, w, h);
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

function venueConcrete() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const data = ctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      // Warm aggregate marks and grouted slab joints, distinct from live paint.
      const noise = ((Math.imul(x + 17, 1812433253) ^ Math.imul(y + 11, 1103515245)) >>> 8) % 23;
      const n =
        72 + noise + Math.round(6 * Math.sin(x * 0.05 + Math.sin(y * 0.08))) - (x < 3 || y < 3 ? 23 : 0);
      data.data[i] = n - 3;
      data.data[i + 1] = n + 1;
      data.data[i + 2] = n + 8;
      data.data[i + 3] = 255;
    }
  ctx.putImageData(data, 0, 0);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(8, 4);
  return tex;
}

function makeScene(
  mount: HTMLElement,
  latest: { current: ColorWarState | undefined },
  showMap: (visible: boolean) => void,
) {
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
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
  const sphere = new T.SphereGeometry(1, 12, 8);
  const capsule = new T.CapsuleGeometry(0.5, 0.5, 3, 8);
  const standard = (color: string, metalness = 0.15, roughness = 0.54) =>
    new T.MeshStandardMaterial({ color, metalness, roughness });
  const glow = (color: string) => new T.MeshBasicMaterial({ color });
  const object = new T.Object3D();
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
    {
      x: 0,
      z: -10.88,
      color: "#ece3ff",
      width: 5.8,
      text: "JAMZO / LIVE ARENA",
    },
    { x: 6.55, z: -10.88, color: "#ffd75b", width: 2.7, text: "03 • GOLD" },
    { x: 11.2, z: -10.88, color: "#6bed8d", width: 2.7, text: "04 • LIME" },
  ];
  const signs: T.Texture[] = [];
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
  const spectatorHead = new T.SphereGeometry(1, 7, 5);
  const spectators = new T.InstancedMesh(spectatorHead, new T.MeshLambertMaterial({ color: "#ffffff" }), 192);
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
  // A real club venue sits around the playing surface: low concrete terraces,
  // billboard cladding and two cantilevered theatre-light racks.
  const aluminium = standard("#635d71", 0.46, 0.55);
  const concrete = standard("#a09ba7", 0.04, 0.88);
  const aggregate = venueConcrete();
  if (aggregate) {
    concrete.map = aggregate;
    signs.push(aggregate);
  }
  const apronMap = new T.TextureLoader().load("/color-war/concourse.webp", () => venueCache.invalidate());
  apronMap.colorSpace = T.SRGBColorSpace;
  signs.push(apronMap);
  const apron = part(arcade, new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: apronMap }),
    0, -1.775, -1, 65, 48, 1);
  apron.rotation.x = -Math.PI / 2;
  for (const x of [-19, 19]) {
    for (let row = 0; row < 3; row++)
      part(arcade, box, concrete, x + Math.sign(x) * row * 1.3, row * 0.37 - 1.32, -4, 5, 0.56, 27);
  }
  // Painted concourse lanes and embedded low step lights break up the side
  // terraces, guiding the eye back to the brighter inked surface.
  const lanePaint = standard("#c09860", 0.03, 0.82);
  const stepLight = glow("#71a0ad");
  for (const side of [-1, 1]) {
    for (let r = 0; r < 3; r++) {
      const sideX = side * (17.35 + r * 1.3),
        top = r * 0.37 - 1.028;
      part(arcade, box, edge, sideX, top, -4, 0.105, 0.025, 26.7);
      for (let j = 0; j < 11; j++) {
        part(
          arcade,
          box,
          j % 4 === 0 ? stepLight : lanePaint,
          sideX + side * 0.28,
          top + 0.004,
          -15.8 + j * 2.4,
          0.2,
          0.024,
          0.7,
        );
      }
    }
  }
  const mural = new T.TextureLoader().load("/color-war/mural.webp", () => venueCache.invalidate());
  mural.colorSpace = T.SRGBColorSpace;
  signs.push(mural);
  const muralFace = new T.MeshBasicMaterial({ map: mural, color: "#cdc4d0" });
  part(arcade, box, aluminium, 0, 2.05, -13.35, 30.1, 5.8, 0.25);
  part(arcade, new T.PlaneGeometry(1, 1), muralFace, 0, 2.05, -13.21, 29.8, 5.45, 1);
  for (const side of [-1, 1]) {
    const x = side * 15.1;
    for (const z of [-10, 5]) {
      for (const dx of [-0.27, 0.27]) part(arcade, box, aluminium, x + dx, 1.7, z, 0.11, 6.7, 0.13);
      for (let i = 0; i < 4; i++) {
        const strut = part(arcade, box, aluminium, x, -1.0 + i * 1.5, z, 0.08, 1.62, 0.1);
        strut.rotation.z = (i % 2 ? 1 : -1) * 0.34;
      }
    }
    part(arcade, box, aluminium, x, 5, -2.5, 0.3, 0.25, 16.6);
    for (let row = 0; row < 6; row++) {
      const z = -10 + row * 2.8;
      part(arcade, box, lower, x, 5.02, z, 0.74, 0.26, 1.05);
      part(arcade, box, deckLights[side < 0 ? 0 : 1], x - side * 0.38, 5.03, z, 0.02, 0.14, 0.82);
    }
  }
  // Bake immovable rails, posts, seating and light housings into a handful of
  // draws. Instance batches (spectators, skaters and paint) remain independent.
  arcade.updateMatrixWorld(true);
  const batches = new Map<T.Material, T.Mesh<T.BufferGeometry, T.Material>[]>();
  arcade.traverse((node) => {
    if (!(node instanceof T.Mesh) || node instanceof T.InstancedMesh || Array.isArray(node.material)) return;
    const list = batches.get(node.material) ?? [];
    list.push(node);
    batches.set(node.material, list);
  });
  for (const [material, list] of batches) {
    if (list.length < 2) continue;
    const chunks = list.map((mesh) => mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
    const combined = mergeGeometries(chunks);
    for (const geometry of chunks) geometry.dispose();
    if (!combined) continue;
    for (const mesh of list) mesh.removeFromParent();
    scene.add(new T.Mesh(combined, material));
  }

  const venueCache = cacheColorVenue(renderer, scene, camera);

  // 384 bytes encode the server-authoritative tiles. The fragment shader only
  // softens their edges; each cell center always shows its real owner.
  const owners = new Uint8Array(width * height);
  const ownershipMap = new T.DataTexture(owners, width, height, T.RedFormat);
  ownershipMap.needsUpdate = true;
  const finishMap = makeCourtFinish();
  const courtMaterial = new T.ShaderMaterial({
    uniforms: {
      owners: { value: ownershipMap },
      surface: { value: finishMap },
      teamInk: { value: ink.slice(1) },
    },
    vertexShader: `
      varying vec2 courtUv;
      void main() {courtUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform sampler2D owners;
      uniform sampler2D surface;
      uniform vec3 teamInk[4];
      varying vec2 courtUv;
      void main(){
        vec2 p=vec2(courtUv.x*24.,(1.-courtUv.y)*16.);
        vec4 finish=texture2D(surface,courtUv);
        vec2 cell=clamp(floor(p+(finish.rg-.5)*.24),vec2(0.),vec2(23.,15.));
        int own=int(texture2D(owners,(cell+.5)/vec2(24.,16.)).r*255.+.5);
        vec2 c=(p-vec2(12.,8.))*vec2(.061,.089);
        float falloff=1.-min(1.,dot(c,c));
        vec3 base=vec3(.22,.30,.48)*finish.a;
        // World-locked screenprinting: circles, slashes, bars and diamonds remain
        // distinguishable when projection washes out team colours. Derivatives are
        // evaluated before the owner branch so paint boundaries cannot shimmer.
        vec2 motif=fract(p*.80)-.5;
        vec2 px=fwidth(p)*.80;
        float aa=max(.014,max(px.x,px.y)*.55);
        if(own>0){
          float distanceToMark;
          if(own==1) distanceToMark=length(motif)-.115;
          else if(own==2) distanceToMark=max(abs(motif.x+motif.y)*.707-.058,abs(motif.x-motif.y)*.707-.25);
          else if(own==3) distanceToMark=max(abs(motif.x)-.235,abs(motif.y)-.063);
          else distanceToMark=abs(motif.x)+abs(motif.y)-.225;
          float stamp=1.-smoothstep(-aa,aa,distanceToMark);
          base=teamInk[clamp(own-1,0,3)]*(.73+.22*finish.b)+vec3(.040,.041,.052)*finish.b*finish.b;
          base*=1.-.55*stamp;
        }
        gl_FragColor=vec4(base*(.81+.19*falloff),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const floor = new T.Mesh(new T.PlaneGeometry(width, height), courtMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.072;
  // The opaque court covers several stacked decks. Populate depth first so
  // their textured PBR fragments under the court are rejected before shading.
  floor.renderOrder = -1;
  scene.add(floor);
  const neutral = "0".repeat(width * height);
  let oldTiles = "";
  const sparks = new T.InstancedMesh(new T.OctahedronGeometry(1), glow("#ffffff"), 112);
  sparks.count = 0;
  sparks.frustumCulled = false;
  scene.add(sparks);
  const particles: {
    x: number;
    z: number;
    color: number;
    born: number;
    spin: number;
  }[] = [];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function drawTiles(cells: string, now = 0) {
    if (cells === oldTiles) return;
    for (let i = 0; i < width * height; i++) {
      if (oldTiles && oldTiles[i] === cells[i]) continue;
      const color = Number(cells[i]) || 0;
      owners[i] = color;
      const x = (i % width) - width / 2 + 0.5,
        z = Math.floor(i / width) - height / 2 + 0.5;
      if (oldTiles && color && oldTiles[i] !== cells[i] && !reducedMotion && particles.length < 112) {
        particles.push({ x, z, color, born: now, spin: i % 9 });
      }
    }
    ownershipMap.needsUpdate = true;
    oldTiles = cells;
  }
  drawTiles(neutral);

  // A single batched contact decal, replacing (not overlaying) the old shadow.
  // Its dark keyline separates the skater from its own ink; its lit point shows
  // their smoothed heading, including with motion effects disabled.
  const shadowMaterial = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 markerUv;
      void main(){
        markerUv=vec2(uv.x,1.-uv.y)*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 markerUv;
      void main(){
        vec2 q=markerUv;
        float radius=length(q);
        float ring=abs(radius-.62)-.080;
        // Implicit isosceles triangle, pointing along local +Z.
        float tip=max(.37-q.y,abs(q.x)*1.78+q.y-.96);
        float symbol=min(ring,tip);
        float aa=clamp(max(fwidth(q.x),fwidth(q.y))*.65,.012,.15);
        float light=1.-smoothstep(-aa,aa,symbol);
        float key=1.-smoothstep(.025-aa,.11+aa,symbol);
        float contact=(1.-smoothstep(.07,.65,radius))*.40;
        float opacity=max(contact,key*.93);
        gl_FragColor=vec4(mix(vec3(.006,.013,.029),vec3(.86,.95,1.),light),opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const shadow = new T.InstancedMesh(new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2), shadowMaterial, capacity);
  shadow.frustumCulled = false;
  shadow.renderOrder = 1;
  scene.add(shadow);
  const actor = new T.Object3D();
  actor.scale.setScalar(1.16);
  // All skaters share model geometry; one GPU draw per piece, not per player.
  const armor = standard("#ffffff", 0.27, 0.3);
  const black = standard("#1c1634", 0.46, 0.28);
  const ivory = standard("#f4e7ff", 0.33, 0.31);
  const clear = new T.MeshBasicMaterial({ color: "#ffffff" });
  const modelParts = [
    {
      g: capsule,
      m: armor,
      x: 0,
      y: 0.46,
      z: 0,
      sx: 0.4,
      sy: 0.37,
      sz: 0.29,
      tint: true,
    },
    {
      g: sphere,
      m: armor,
      x: 0,
      y: 0.82,
      z: 0.018,
      sx: 0.32,
      sy: 0.25,
      sz: 0.3,
      tint: true,
    },
    {
      g: sphere,
      m: black,
      x: 0,
      y: 0.8,
      z: 0.223,
      sx: 0.265,
      sy: 0.132,
      sz: 0.112,
      tint: false,
    },
    {
      g: sphere,
      m: clear,
      x: -0.087,
      y: 0.813,
      z: 0.322,
      sx: 0.038,
      sy: 0.065,
      sz: 0.021,
      tint: true,
    },
    {
      g: sphere,
      m: clear,
      x: 0.087,
      y: 0.813,
      z: 0.322,
      sx: 0.038,
      sy: 0.065,
      sz: 0.021,
      tint: true,
    },
    {
      g: box,
      m: ivory,
      x: 0,
      y: 0.46,
      z: -0.16,
      sx: 0.32,
      sy: 0.38,
      sz: 0.12,
      tint: false,
    },
    {
      g: sphere,
      m: armor,
      x: -0.246,
      y: 0.42,
      z: 0.02,
      sx: 0.121,
      sy: 0.18,
      sz: 0.108,
      tint: true,
    },
    {
      g: sphere,
      m: armor,
      x: 0.246,
      y: 0.42,
      z: 0.02,
      sx: 0.121,
      sy: 0.18,
      sz: 0.108,
      tint: true,
    },
    {
      g: sphere,
      m: black,
      x: -0.132,
      y: 0.19,
      z: 0.022,
      sx: 0.123,
      sy: 0.086,
      sz: 0.203,
      tint: false,
    },
    {
      g: sphere,
      m: black,
      x: 0.132,
      y: 0.19,
      z: 0.022,
      sx: 0.123,
      sy: 0.086,
      sz: 0.203,
      tint: false,
    },
    {
      g: box,
      m: clear,
      x: -0.132,
      y: 0.095,
      z: -0.03,
      sx: 0.18,
      sy: 0.041,
      sz: 0.33,
      tint: true,
    },
    {
      g: box,
      m: clear,
      x: 0.132,
      y: 0.095,
      z: -0.03,
      sx: 0.18,
      sy: 0.041,
      sz: 0.33,
      tint: true,
    },
  ];
  // Build each skater as four material groups, instead of streaming twelve
  // matrices per player. The local part transforms never change during play.
  const distantSphere = new T.SphereGeometry(1, 8, 5);
  const distantEye = new T.SphereGeometry(1, 6, 3);
  const pieces = [armor, black, ivory, clear].map((material) => {
    const parts = modelParts.filter((part) => part.m === material);
    function skaterGeometry(distant: boolean) {
      const chunks = parts.map((part) => {
        const shape =
          distant && part.g === sphere ? (material === clear ? distantEye : distantSphere) : part.g;
        const geometry = shape
          .clone()
          .applyMatrix4(transform(part.x, part.y, part.z, part.sx, part.sy, part.sz));
        geometry.clearGroups();
        return geometry;
      });
      const model = mergeGeometries(chunks);
      for (const geometry of chunks) geometry.dispose();
      if (!model) throw new Error("Incomplete Color War skater model");
      return model;
    }
    const full = skaterGeometry(false);
    const distant = parts.some((part) => part.g === sphere) ? skaterGeometry(true) : full;
    const mesh = new T.InstancedMesh(full, material, capacity);
    const tint = material === armor || material === clear;
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, tint, full, distant };
  });
  distantSphere.dispose();
  distantEye.dispose();
  // The four material passes draw identical skater transforms. Share one GPU
  // buffer for their poses and one for the two passes that use team colours.
  const skaters = pieces[0].mesh;
  skaters.instanceMatrix.setUsage(T.DynamicDrawUsage);
  skaters.setColorAt(0, warmWhite);
  for (const { mesh, tint } of pieces) {
    mesh.instanceMatrix = skaters.instanceMatrix;
    if (tint) mesh.instanceColor = skaters.instanceColor;
  }
  const prevColor: (T.Color | undefined)[] = [];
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
  // Ink streaks lie on the court. A 12-sided unlit decal gives the same
  // elliptical footprint without drawing a full sphere for each of five dots.
  const trailDecal = new T.CircleGeometry(1, 12).rotateX(-Math.PI / 2);
  const trails = new T.InstancedMesh(trailDecal, trailMaterial, capacity * 5);
  trails.frustumCulled = false;
  trails.renderOrder = 2;
  scene.add(trails);
  type Skater = {
    x: number;
    z: number;
    angle: number;
    tail: { x: number; z: number }[];
  };
  const smooth = new Map<string, Skater>();
  const keep = new Set<string>();
  let pixelScale = Math.min(window.devicePixelRatio, 1.5),
    slowFrames = 0,
    fastFrames = 0;
  let time = performance.now(),
    trailTime = 0,
    frame = 0;

  function updateSkaterDetail() {
    // Bound the nearest skater's projected helmet diameter in actual pixels;
    // below 16px, an octagon differs from the round silhouette by <0.61px.
    const depth = Math.max(1, camera.position.length() - Math.hypot(width, height) * 0.5);
    const helmetPixels =
      (mount.clientHeight * pixelScale * 0.64 * actor.scale.x) /
      (2 * Math.tan(T.MathUtils.degToRad(camera.fov * 0.5)) * depth);
    for (const piece of pieces) piece.mesh.geometry = helmetPixels <= 16 ? piece.distant : piece.full;
  }
  function resize() {
    const w = mount.clientWidth,
      h = mount.clientHeight;
    camera.aspect = Math.max(1, w) / Math.max(1, h);
    const distance = Math.max(1, 1.42 / camera.aspect);
    camera.position.set(4.4 * distance, 26.9 * distance, 27.2 * distance);
    camera.lookAt(0, -0.6, 0.7);
    camera.updateProjectionMatrix();
    updateSkaterDetail();
    renderer.setSize(Math.max(1, w), Math.max(1, h), false);
    venueCache.invalidate();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(mount);
  resize();

  function animate(now: number) {
    const elapsed = now - time;
    // Change resolution only after sustained pressure, and recover slowly.
    if (document.visibilityState === "visible" && elapsed < 1000 && elapsed > 0) {
      slowFrames = elapsed > 21 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
      fastFrames = elapsed < 17.7 ? fastFrames + 1 : 0;
      if (
        (slowFrames >= 8 && pixelScale > 0.78) ||
        (fastFrames >= 175 && pixelScale < Math.min(window.devicePixelRatio, 1.5))
      ) {
        pixelScale = Math.min(
          Math.min(window.devicePixelRatio, 1.5),
          Math.max(0.78, pixelScale + (slowFrames >= 8 ? -0.12 : 0.08)),
        );
        renderer.setPixelRatio(pixelScale);
        venueCache.invalidate();
        updateSkaterDetail();
        slowFrames = 0;
        fastFrames = 0;
      }
    }
    const delta = Math.min(48, elapsed);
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
    if (sparkCount) {
      sparks.instanceMatrix.addUpdateRange(0, sparkCount * 16);
      sparks.instanceMatrix.needsUpdate = true;
      if (sparks.instanceColor) {
        sparks.instanceColor.addUpdateRange(0, sparkCount * 3);
        sparks.instanceColor.needsUpdate = true;
      }
    }
    const players = round?.players ?? [];
    const count = Math.min(capacity, players.length);
    // At the full 300-avatar capacity a one-tile badge per player hides the
    // very territory it identifies. Taper its physical footprint in a crowd.
    const badgeScale = 1 - .27 * Math.min(1, Math.max(0, (count - 24) / 120));
    const trailTick = now - trailTime > 54;
    if (trailTick) trailTime = now;
    let trailCount = 0;
    shadow.count = count;
    keep.clear();
    let recolor = false;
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
      const changed = prevColor[i] !== color;
      skaters.setMatrixAt(i, actor.matrix);
      if (changed) {
        skaters.setColorAt(i, color);
        prevColor[i] = color;
        recolor = true;
      }
      shadow.setMatrixAt(i, transform(draw.x, 0.084, draw.z, 0.82 * badgeScale, 1, 0.96 * badgeScale, 0, draw.angle));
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
    for (const { mesh } of pieces) mesh.count = count;
    if (count) {
      shadow.instanceMatrix.addUpdateRange(0, count * 16);
      shadow.instanceMatrix.needsUpdate = true;
      skaters.instanceMatrix.addUpdateRange(0, count * 16);
      skaters.instanceMatrix.needsUpdate = true;
    }
    if (recolor && skaters.instanceColor) {
      skaters.instanceColor.addUpdateRange(0, count * 3);
      skaters.instanceColor.needsUpdate = true;
    }
    trails.count = trailCount;
    if (trailCount) {
      trails.instanceMatrix.addUpdateRange(0, trailCount * 16);
      trails.instanceMatrix.needsUpdate = true;
      if (trails.instanceColor) {
        trails.instanceColor.addUpdateRange(0, trailCount * 3);
        trails.instanceColor.needsUpdate = true;
      }
    }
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
    venueCache.prepare();
    renderer.render(scene, camera);
    frame = requestAnimationFrame(animate);
  }
  frame = requestAnimationFrame(animate);
  // Three restores GPU resources; keep displaying the live round while they are unavailable.
  function lost(event: Event) {
    event.preventDefault();
    cancelAnimationFrame(frame);
    showMap(true);
  }
  function restored() {
    venueCache.invalidate();
    time = performance.now();
    slowFrames = fastFrames = 0;
    frame = requestAnimationFrame(animate);
    showMap(false);
  }
  renderer.domElement.addEventListener("webglcontextlost", lost);
  renderer.domElement.addEventListener("webglcontextrestored", restored);
  return () => {
    renderer.domElement.removeEventListener("webglcontextlost", lost);
    renderer.domElement.removeEventListener("webglcontextrestored", restored);
    cancelAnimationFrame(frame);
    resizeObserver.disconnect();
    venueCache.dispose();
    const geometries = new Set<T.BufferGeometry>(),
      materials = new Set<T.Material>();
    scene.traverse((node) => {
      if (!(node instanceof T.Mesh)) return;
      geometries.add(node.geometry);
      for (const material of Array.isArray(node.material) ? node.material : [node.material])
        materials.add(material);
      if (node instanceof T.InstancedMesh) node.dispose();
    });
    for (const { full, distant } of pieces) {
      geometries.add(full);
      geometries.add(distant);
    }
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const texture of signs) texture.dispose();
    ownershipMap.dispose();
    finishMap.dispose();
    box.dispose();
    sphere.dispose();
    capsule.dispose();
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
/* Same physical glyphs as the four court screenprints. */
.jam-color__team [data-ink="2"], .jam-color__map i[data-ink="2"]::before { border-radius:12%; transform:rotate(-45deg) scaleY(.46); }
.jam-color__team [data-ink="3"], .jam-color__map i[data-ink="3"]::before { border-radius:12%; transform:scaleY(.42); }
.jam-color__team [data-ink="4"], .jam-color__map i[data-ink="4"]::before { border-radius:4%; transform:rotate(45deg) scale(.85); }
.jam-color__team b { margin-left:auto; font-size:16px; font-variant-numeric:tabular-nums; font-weight:900; }
.jam-color__caption { position:absolute; z-index:1; bottom:57px; left:0; right:0; text-align:center; color:#d9c5f0; font-size:11px; font-weight:750; pointer-events:none; }
.jam-color__map { position:absolute; inset:118px 20px 75px; display:grid; grid-template-columns:repeat(24,1fr); grid-template-rows:repeat(16,1fr); gap:1px; background:#211a3b; border:2px solid #7d68a2; overflow:hidden; }
.jam-color__map i { border-radius:2px; display:grid; place-items:center; }
.jam-color__map i[data-ink]:not([data-ink="0"])::before { content:""; width:27%; aspect-ratio:1; background:#111628a8; }
.jam-color__map i[data-ink="1"]::before { border-radius:50%; }
.jam-color__map [data-skater],.jam-color__map [data-pickup] { position:absolute; width:clamp(5px,1.1vw,13px); aspect-ratio:1; box-sizing:border-box; pointer-events:none; transform:translate(-50%,-50%); border:2px solid white; border-radius:50%; box-shadow:0 1px 3px #181225; }
.jam-color__map [data-pickup] { background:#ffbf40; transform:translate(-50%,-50%) rotate(45deg); border-radius:2px; }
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
      return makeScene(arena.current, latest, setFallback);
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
      <div className="jam-color__canvas" ref={arena} style={{ visibility: fallback ? "hidden" : undefined }} />
      {fallback && (
        <div className="jam-color__map" role="img" aria-label={text.map} title={text.light}>
          {grid.map(({ x, y }) => (
            <i key={`${x},${y}`} data-ink={cells[y * width + x]} style={{ background: palette[Number(cells[y * width + x])] }} />
          ))}
          {state?.bonus.active && (
            <span
              data-pickup=""
              style={{
                left: `${(state.bonus.x / width) * 100}%`,
                top: `${(state.bonus.y / height) * 100}%`,
              }}
            />
          )}
          {state?.players.map((player) => (
            <span
              key={player.id}
              data-skater={player.id}
              style={{
                left: `${(player.x / width) * 100}%`,
                top: `${(player.y / height) * 100}%`,
                background: palette[teams.indexOf(player.team) + 1],
              }}
            />
          ))}
        </div>
      )}
      <div className="jam-color__caption">{result}</div>
      <div className="jam-color__score">
        {teams.map((team, i) => (
          <div className="jam-color__team" key={team}>
            <span data-ink={i + 1} style={{ color: palette[i + 1] }} aria-hidden="true" />
            {text.teams[i]}
            <b>{counts[i + 1]}</b>
          </div>
        ))}
      </div>
    </section>
  );
}
