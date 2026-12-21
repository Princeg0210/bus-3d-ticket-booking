import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Text } from 'troika-three-text';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import gsap from 'gsap';
import { COACHES, ROUTES, SEAT_COLORS, seatMapFor } from './data.js';

const L = 14.9;      // coach length
const W = 2.55;      // coach width
const FLOOR = 1.12;  // cabin floor height
const ROOF = 3.28;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));

/* ------------------------------------------------------------------ */
/* textures                                                            */
/* ------------------------------------------------------------------ */

function canvas2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function liveryTexture(coach) {
  const [c, g] = canvas2d(2048, 256);
  const t = coach.theme;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, t.bg2);
  grad.addColorStop(0.55, t.bg2);
  grad.addColorStop(1, t.deep);
  g.fillStyle = grad;
  g.fillRect(0, 0, 2048, 256);

  // rising sweep of the deeper tone
  g.fillStyle = t.deep;
  g.beginPath();
  g.moveTo(0, 256);
  g.lineTo(0, 196);
  g.bezierCurveTo(520, 150, 1180, 208, 2048, 120);
  g.lineTo(2048, 256);
  g.closePath();
  g.fill();

  // pinstripe
  g.strokeStyle = t.accent;
  g.globalAlpha = 0.9;
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(0, 190);
  g.bezierCurveTo(520, 144, 1180, 202, 2048, 114);
  g.stroke();
  g.globalAlpha = 1;

  // name plate
  g.fillStyle = 'rgba(255,255,255,0.94)';
  g.font = '400 96px Anton, Impact, sans-serif';
  g.textBaseline = 'middle';
  const label = 'JAIPUR ROADWAYS';
  const lw = g.measureText(label).width;
  const x0 = 560;
  g.fillText(label, x0, 128);
  g.strokeStyle = t.accent;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x0 + lw + 22, 92);
  g.lineTo(x0 + lw + 22, 168);
  g.stroke();
  g.fillStyle = t.accent;
  g.font = '400 84px Anton, Impact, sans-serif';
  g.fillText(coach.name, x0 + lw + 42, 132);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function boardTexture(coach, route) {
  const [c, g] = canvas2d(512, 128);
  g.fillStyle = '#0a0a0a';
  g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#ffb340';
  g.font = '600 46px "Geist Mono", monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(`${route.fromCode} ${route.toCode}`, 256, 50);
  g.font = '500 26px "Geist Mono", monospace';
  g.fillStyle = '#ff9a1f';
  g.fillText(coach.departs, 256, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function asphaltTexture() {
  const [c, g] = canvas2d(512, 512);
  g.fillStyle = '#2b2e33';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = 30 + Math.random() * 40;
    g.fillStyle = `rgba(${v},${v},${v + 3},${Math.random() * 0.5})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(40, 40);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function kerbTexture() {
  const [c, g] = canvas2d(256, 64);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#d9d3c6' : '#c0392b';
    g.fillRect(i * 32, 0, 32, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(60, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function envTexture() {
  const [c, g] = canvas2d(1024, 512);
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#93a7bb');
  grad.addColorStop(0.42, '#dfe4e6');
  grad.addColorStop(0.52, '#f7dcb4');
  grad.addColorStop(0.62, '#8a8073');
  grad.addColorStop(1, '#2a2724');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 512);
  // sun
  const rg = g.createRadialGradient(700, 262, 4, 700, 262, 150);
  rg.addColorStop(0, 'rgba(255,240,214,1)');
  rg.addColorStop(0.25, 'rgba(255,205,140,0.75)');
  rg.addColorStop(1, 'rgba(255,190,120,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 1024, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ------------------------------------------------------------------ */
/* layout                                                              */
/* ------------------------------------------------------------------ */

// Where each seat sits in coach space, plus where the camera goes to sit in it.
export function layoutSeats(coach) {
  const out = [];
  const map = seatMapFor(coach);
  for (const deck of coach.decks) {
    const seats = map[deck.id];
    if (deck.type === 'recliner') {
      const rows = deck.rows;
      const pitch = 0.88;
      const x0 = 2.6;
      seats.forEach((s) => {
        const x = x0 - s.row * pitch;
        const cols = s.cols;
        const half = cols / 2;
        let z;
        if (s.col < half) z = -1.02 + s.col * 0.52;
        else z = 0.5 + (s.col - half) * 0.52;
        const y = FLOOR + 0.46;
        const side = z < 0 ? 1 : -1;
        out.push({
          seat: s, x, y, z,
          eye: { x: x + 1.15, y: FLOOR + 1.32, z: z * 0.22 },
          look: { x: x - 0.1, y: FLOOR + 0.42, z: z },
          deck: deck.id, kind: 'recliner',
        });
      });
    } else if (deck.type === 'berth') {
      const pitch = 0.98;
      const x0 = 2.9;
      const deckY = deck.id === 'upper' ? FLOOR + 1.42 : FLOOR + 0.12;
      seats.forEach((s) => {
        const x = x0 - s.row * pitch;
        const z = s.col === 0 ? -0.62 : s.col === 1 ? 0.06 : 0.78;
        out.push({
          seat: s, x, y: deckY, z,
          eye: { x: x + 1.15, y: deckY + 0.9, z: z * 0.22 },
          look: { x: x - 0.1, y: deckY + 0.3, z: z },
          deck: deck.id, kind: 'berth',
        });
      });
    } else {
      const pitch = 1.95;
      const x0 = 2.5;
      seats.forEach((s) => {
        const x = x0 - s.row * pitch;
        const z = s.col === 0 ? -0.62 : 0.62;
        out.push({
          seat: s, x, y: FLOOR + 0.12, z,
          eye: { x: x + 1.15, y: FLOOR + 1.4, z: z * 0.2 },
          look: { x: x - 0.1, y: FLOOR + 0.45, z: z * 0.9 },
          deck: deck.id, kind: 'suite',
        });
      });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* coach                                                               */
/* ------------------------------------------------------------------ */

class CoachMesh {
  constructor(def, route, index) {
    this.def = def;
    this.index = index;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.rollGroup = new THREE.Group();   // everything that rolls
    this.group.add(this.rollGroup);
    this.wheels = [];
    this.seatMesh = null;
    this.seatIndex = [];
    this.layout = layoutSeats(def);
    this.layoutById = new Map(this.layout.map((s) => [s.seat.id, s]));
    this.state = {};

    this.clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 100);

    this.buildShell(route);
    this.buildInterior();
    this.buildSeats();
    this.buildLetters();
  }

  mat(opts = {}) {
    const m = new THREE.MeshStandardMaterial(opts);
    m.clippingPlanes = [this.clip];
    m.clipShadows = true;
    return m;
  }

  buildShell(route) {
    const t = this.def.theme;
    const shell = new THREE.Group();
    this.shellGroup = shell;
    this.rollGroup.add(shell);

    const paint = () => this.mat({ color: t.bg2, metalness: 0.3, roughness: 0.38 });
    const dark = () => this.mat({ color: t.deep, metalness: 0.2, roughness: 0.55 });

    // lower flank (below the windows)
    for (const sgn of [-1, 1]) {
      const low = new THREE.Mesh(new THREE.BoxGeometry(L - 0.55, 1.05, 0.09), paint());
      low.position.set(-0.1, 1.58, sgn * (W / 2 - 0.045));
      low.castShadow = true;
      shell.add(low);

      const high = new THREE.Mesh(new THREE.BoxGeometry(L - 0.55, 0.3, 0.09), paint());
      high.position.set(-0.1, 3.16, sgn * (W / 2 - 0.045));
      high.castShadow = true;
      shell.add(high);

      const sill = new THREE.Mesh(new THREE.BoxGeometry(L - 0.5, 0.07, 0.13), dark());
      sill.position.set(-0.1, 2.08, sgn * (W / 2 - 0.02));
      shell.add(sill);
    }

    // skirt + underbody
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(L - 0.3, 0.34, W - 0.04), dark());
    skirt.position.set(0, 0.92, 0);
    skirt.castShadow = true;
    shell.add(skirt);

    const under = new THREE.Mesh(new THREE.BoxGeometry(L - 1.2, 0.3, W - 0.7), dark());
    under.position.set(0, 0.62, 0);
    shell.add(under);

    // roof
    const roof = new THREE.Mesh(
      new RoundedBoxGeometry(L - 0.5, 0.5, W - 0.06, 4, 0.24),
      this.mat({ color: t.bg2, metalness: 0.35, roughness: 0.45 }),
    );
    roof.position.set(-0.1, 3.4, 0);
    roof.castShadow = true;
    roof.material.side = THREE.DoubleSide;
    if (roof.material.isMeshStandardMaterial) roof.material.color.set('#e8e2d6');
    shell.add(roof);

    const ac = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 1.5), dark());
    ac.position.set(-1.4, 3.68, 0);
    shell.add(ac);

    // glass
    const glass = this.mat({
      color: 0x0d141c, metalness: 0.9, roughness: 0.06,
      transparent: true, opacity: 0.55, side: THREE.DoubleSide,
    });
    this.glassMat = glass;

    // window bays
    const bays = [];
    for (let i = 0; i < 11; i++) {
      const x = -6.35 + i * 1.12;
      if (x > 2.95 && x < 4.35) continue; // door
      bays.push(x);
    }
    for (const sgn of [-1, 1]) {
      for (const x of bays) {
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.88), glass);
        pane.position.set(x, 2.55, sgn * (W / 2 - 0.02));
        pane.rotation.y = sgn > 0 ? 0 : Math.PI;
        shell.add(pane);
        // frame
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.94, 0.05), dark());
        frame.position.set(x, 2.55, sgn * (W / 2 - 0.055));
        shell.add(frame);
      }
    }

    // livery panel on the lower flank
    const livery = liveryTexture(this.def);
    for (const sgn of [-1, 1]) {
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(12.2, 0.86),
        this.mat({ map: livery, metalness: 0.25, roughness: 0.4 }),
      );
      panel.position.set(-0.9, 1.6, sgn * (W / 2 + 0.001));
      panel.rotation.y = sgn > 0 ? 0 : Math.PI;
      shell.add(panel);
    }

    // front: bumper, nose, windscreen
    const bumper = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.62, W - 0.08, 3, 0.16), dark());
    bumper.position.set(L / 2 - 0.28, 0.92, 0);
    bumper.castShadow = true;
    shell.add(bumper);

    const nose = new THREE.Mesh(new RoundedBoxGeometry(0.55, 1.1, W - 0.12, 3, 0.2), paint());
    nose.position.set(L / 2 - 0.2, 1.6, 0);
    shell.add(nose);

    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.7, W - 0.12), dark());
    mask.position.set(L / 2 - 0.16, 2.55, 0);
    shell.add(mask);

    const shield = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.42, 1.42), glass);
    shield.position.set(L / 2 - 0.02, 2.58, 0);
    shield.rotation.y = Math.PI / 2;
    shield.rotation.x = 0.08;
    shell.add(shield);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, W - 0.3), dark());
    visor.position.set(L / 2 - 0.2, 3.2, 0);
    shell.add(visor);

    // rear
    const tail = new THREE.Mesh(new RoundedBoxGeometry(0.4, 2.0, W - 0.1, 3, 0.16), paint());
    tail.position.set(-L / 2 + 0.18, 2.1, 0);
    shell.add(tail);

    const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.7, 0.8), glass);
    rearGlass.position.set(-L / 2 + 0.0, 2.7, 0);
    rearGlass.rotation.y = -Math.PI / 2;
    shell.add(rearGlass);

    // LED route board
    const boardTex = boardTexture(this.def, route);
    this.board = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.34),
      this.mat({ map: boardTex, emissive: 0xffb340, emissiveIntensity: 0.7, emissiveMap: boardTex }),
    );
    this.board.position.set(L / 2 - 0.09, 3.06, 0);
    this.board.rotation.y = Math.PI / 2;
    shell.add(this.board);

    // headlights
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff3d0, emissive: 0xffe6b0, emissiveIntensity: 1.4 });
    for (const sgn of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.6), lampMat);
      lamp.position.set(L / 2 - 0.12, 1.24, sgn * 0.8);
      shell.add(lamp);
    }

    // side marker lights
    const markerMat = new THREE.MeshStandardMaterial({ color: 0xffb060, emissive: 0xff9a3c, emissiveIntensity: 1.1 });
    for (let i = 0; i < 7; i++) {
      for (const sgn of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.05), markerMat);
        m.position.set(-5 + i * 1.7, 1.12, sgn * (W / 2 + 0.005));
        shell.add(m);
      }
    }

    // door (right side, near the front)
    this.door = new THREE.Group();
    const doorPanel = new THREE.Mesh(
      new THREE.BoxGeometry(1.08, 1.9, 0.06),
      this.mat({ color: 0x0e141b, metalness: 0.8, roughness: 0.12, transparent: true, opacity: 0.85 }),
    );
    doorPanel.position.y = FLOOR + 0.9;
    this.door.add(doorPanel);
    const doorEdge = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 1.9, 0.05),
      this.mat({ color: t.accent, metalness: 0.6, roughness: 0.3 }),
    );
    doorEdge.position.set(-0.56, FLOOR + 0.9, 0);
    this.door.add(doorEdge);
    this.door.position.set(3.65, 0, W / 2 - 0.03);
    shell.add(this.door);

    // steps under the door
    const stepMat = this.mat({ color: 0x1b1f24, metalness: 0.4, roughness: 0.6 });
    for (let i = 0; i < 2; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.07, 0.34), stepMat);
      step.position.set(3.65, 0.45 + i * 0.34, W / 2 + 0.12 - i * 0.05);
      shell.add(step);
    }

    // wheels
    const tyre = new THREE.MeshStandardMaterial({ color: 0x111316, roughness: 0.95, metalness: 0.02 });
    const hub = new THREE.MeshStandardMaterial({ color: 0xc8ced4, roughness: 0.28, metalness: 0.95 });
    const axles = [
      { x: 4.45, pairs: [-1, 1] },
      { x: -3.3, pairs: [-1, 1] },
      { x: -4.65, pairs: [-1, 1] },
    ];
    for (const axle of axles) {
      for (const sgn of axle.pairs) {
        const wheel = new THREE.Group();
        const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.34, 24), tyre);
        t1.rotation.x = Math.PI / 2;
        t1.castShadow = true;
        const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.36, 20), hub);
        h1.rotation.x = Math.PI / 2;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.38, 12), new THREE.MeshStandardMaterial({ color: 0x3a4048, metalness: 0.9, roughness: 0.3 }));
        cap.rotation.x = Math.PI / 2;
        wheel.add(t1, h1, cap);
        wheel.position.set(axle.x, 0.56, sgn * (W / 2 - 0.05));
        this.rollGroup.add(wheel);
        this.wheels.push(wheel);
      }
    }
  }

  buildInterior() {
    const t = this.def.theme;
    const inside = new THREE.Group();
    this.interiorGroup = inside;
    this.rollGroup.add(inside);

    const floorMat = new THREE.MeshStandardMaterial({ color: 0x8d7452, roughness: 0.85 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.08, 2.3), floorMat);
    floor.position.set(-0.2, FLOOR - 0.04, 0);
    inside.add(floor);

    const ceilMat = new THREE.MeshStandardMaterial({ color: 0xf2ebdc, roughness: 1, emissive: 0x3a3020, emissiveIntensity: 0.6 });
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.06, 2.5), ceilMat);
    ceil.position.set(-0.2, ROOF - 0.06, 0);
    inside.add(ceil);

    // side panels below the windows and above them
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x9c8f7b, roughness: 0.9 });
    for (const s of [-1, 1]) {
      const low = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.94, 0.06), wallMat);
      low.position.set(-0.2, FLOOR + 0.47, s * (W / 2 - 0.07));
      inside.add(low);
      const high = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.3, 0.06), wallMat);
      high.position.set(-0.2, ROOF - 0.16, s * (W / 2 - 0.07));
      inside.add(high);
      // pillars between windows
      for (let i = 0; i <= 11; i++) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.08), wallMat);
        p.position.set(-6.35 + i * 1.12, FLOOR + 1.42, s * (W / 2 - 0.07));
        inside.add(p);
      }
    }

    // front bulkhead + rear wall
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, W - 0.2), new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.85 }));
    frontWall.position.set(L / 2 - 1.55, FLOOR + 1.1, 0);
    inside.add(frontWall);

    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, W - 0.35), new THREE.MeshStandardMaterial({ color: 0x1b1f25, roughness: 0.8 }));
    dash.position.set(L / 2 - 1.15, FLOOR + 0.55, 0);
    inside.add(dash);

    const driver = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.75, 0.5), new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.9 }));
    driver.position.set(L / 2 - 1.95, FLOOR + 0.4, 0.55);
    inside.add(driver);

    // downlights
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffd9a0, emissiveIntensity: 1.6 });
    for (let i = 0; i < 5; i++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.22), lightMat);
      l.position.set(-5 + i * 2.4, ROOF - 0.09, 0);
      inside.add(l);
    }

    // ambient warm light inside
    const cabinLight = new THREE.PointLight(0xffd9a8, 26, 16, 2);
    cabinLight.position.set(1.2, ROOF - 0.45, 0);
    this.rollGroup.add(cabinLight);
    const cabinLight2 = new THREE.PointLight(0xffcf9a, 20, 14, 2);
    cabinLight2.position.set(-4.2, ROOF - 0.45, 0);
    this.rollGroup.add(cabinLight2);

    // interior surfaces share the roof-cutting plane
    inside.traverse((o) => {
      if (!o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => { m.clippingPlanes = [this.clip]; m.needsUpdate = true; });
    });
  }

  buildSeats() {
    const layout = this.layout;
    const n = layout.length;
    const cushionGeo = new THREE.BoxGeometry(0.5, 0.14, 0.56);
    const backGeo = new THREE.BoxGeometry(0.5, 0.66, 0.12);
    const stripGeo = new THREE.BoxGeometry(0.05, 0.04, 0.34);
    const bedGeo = new THREE.BoxGeometry(1.82, 0.16, 0.78);
    const pillowGeo = new THREE.BoxGeometry(0.42, 0.13, 0.5);
    const tileGeo = new THREE.PlaneGeometry(0.46, 0.5);

    const fabric = new THREE.MeshStandardMaterial({ color: 0x2c3138, roughness: 0.9 });
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: 0x3cf08f, emissiveIntensity: 0.85, roughness: 0.5,
    });
    const bedMat = new THREE.MeshStandardMaterial({ color: 0xd8cdb8, roughness: 0.85 });
    const pillowMat = new THREE.MeshStandardMaterial({ color: 0xf0e9dc, roughness: 0.9 });
    const tileMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.55, emissiveIntensity: 0, side: THREE.DoubleSide,
    });

    this.cushions = new THREE.InstancedMesh(cushionGeo, fabric, n);
    this.backs = new THREE.InstancedMesh(backGeo, fabric, n);
    this.strips = new THREE.InstancedMesh(stripGeo, stripMat, n);
    this.beds = new THREE.InstancedMesh(bedGeo, bedMat, n);
    this.pillows = new THREE.InstancedMesh(pillowGeo, pillowMat, n);
    this.tiles = new THREE.InstancedMesh(tileGeo, tileMat, n);

    this.cushions.castShadow = true;
    this.strips.castShadow = false;
    this.tiles.visible = false;
    this.tiles.renderOrder = 2;

    // amber glow that marks the seats a scroll step is revealing
    this.glow = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.5, 0.56),
      new THREE.MeshBasicMaterial({
        color: 0xffc457, transparent: true, opacity: 0.62,
        side: THREE.DoubleSide, depthWrite: false,
      }),
      14,
    );
    this.glow.renderOrder = 3;
    this.glow.frustumCulled = false;
    this.glow.material.clippingPlanes = [this.clip];
    this.glowHidden = new THREE.Matrix4().compose(
      new THREE.Vector3(0, -60, 0), new THREE.Quaternion(), new THREE.Vector3(0.001, 0.001, 0.001),
    );
    for (let i = 0; i < 14; i++) this.glow.setMatrixAt(i, this.glowHidden);
    this.glow.instanceMatrix.needsUpdate = true;

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3(1, 1, 1);
    const color = new THREE.Color();

    layout.forEach((item, i) => {
      const isBerth = item.kind === 'berth';
      const isSuite = item.kind === 'suite';
      if (isBerth || isSuite) {
        // hide recliner parts far away
        m.compose(new THREE.Vector3(0, -50, 0), q.identity(), new THREE.Vector3(0.001, 0.001, 0.001));
        this.cushions.setMatrixAt(i, m);
        this.backs.setMatrixAt(i, m);
        this.strips.setMatrixAt(i, m);

        pos.set(item.x, item.y + (isSuite ? 0.5 : 0.08), item.z);
        m.compose(pos, q.identity(), isSuite ? new THREE.Vector3(0.95, 1, 1) : scl);
        this.beds.setMatrixAt(i, m);

        pos.set(item.x - (isBerth ? 0.55 : 0.5), item.y + (isSuite ? 0.65 : 0.2), item.z);
        m.compose(pos, q.identity(), scl);
        this.pillows.setMatrixAt(i, m);

        // state strip along the berth edge
        pos.set(item.x, item.y + (isSuite ? 0.62 : 0.2), item.z + 0.42);
        m.compose(pos, q.identity(), new THREE.Vector3(3, 1, 1));
        this.strips.setMatrixAt(i, m);
        this.strips.setColorAt(i, color.set(SEAT_COLORS.free));
      } else {
        m.compose(new THREE.Vector3(0, -50, 0), q.identity(), new THREE.Vector3(0.001, 0.001, 0.001));
        this.beds.setMatrixAt(i, m);
        this.pillows.setMatrixAt(i, m);

        pos.set(item.x, item.y, item.z);
        m.compose(pos, q.identity(), scl);
        this.cushions.setMatrixAt(i, m);

        pos.set(item.x - 0.22, item.y + 0.34, item.z);
        m.compose(pos, q.identity(), scl);
        this.backs.setMatrixAt(i, m);

        pos.set(item.x + 0.06, item.y + 0.1, item.z + (item.z < 0 ? 0.28 : -0.28));
        m.compose(pos, q.identity(), new THREE.Vector3(1, 1, 0.9));
        this.strips.setMatrixAt(i, m);
        this.strips.setColorAt(i, color.set(SEAT_COLORS.free));
      }

      // top view tile, flat on the deck
      pos.set(item.x, item.y + (isBerth ? 0.28 : isSuite ? 0.62 : 0.32), item.z);
      q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
      m.compose(pos, q, isSuite ? new THREE.Vector3(3.6, 1.4, 1) : new THREE.Vector3(1, 1, 1));
      this.tiles.setMatrixAt(i, m);
      this.tiles.setColorAt(i, color.set(SEAT_COLORS.free));
      q.identity();
    });

    // remember per-seat strip matrices so a deck can hide the other deck's strips
    this.stripMatrices = [];
    this.berthSeatIdx = [];
    for (let i = 0; i < n; i++) {
      const mm = new THREE.Matrix4();
      this.strips.getMatrixAt(i, mm);
      this.stripMatrices.push(mm);
      if (layout[i].kind !== 'recliner') this.berthSeatIdx.push(i);
    }

    this.cushions.instanceMatrix.needsUpdate = true;
    this.backs.instanceMatrix.needsUpdate = true;
    this.strips.instanceMatrix.needsUpdate = true;
    this.beds.instanceMatrix.needsUpdate = true;
    this.pillows.instanceMatrix.needsUpdate = true;
    this.tiles.instanceMatrix.needsUpdate = true;

    [this.cushions, this.backs, this.strips, this.beds, this.pillows].forEach((mesh) => {
      mesh.material.clippingPlanes = [this.clip];
      mesh.material.clipShadows = true;
    });
    this.rollGroup.add(this.cushions, this.backs, this.strips, this.beds, this.pillows, this.tiles, this.glow);
    this.seatMesh = this.cushions;
    this.tileMesh = this.tiles;
  }

  buildLetters() {
    this.letters = new THREE.Group();
    this.letters.position.set(-11.5, 0, -19);
    this.group.add(this.letters);
    const chars = this.def.name.split('');
    const H = 5.9;
    const slotW = 3.15;
    const gap = 0.18;
    const total = chars.length * slotW + (chars.length - 1) * gap;
    this.letterItems = [];
    this.letterBaseY = H / 2;

    chars.forEach((ch, i) => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 800;
      const g = canvas.getContext('2d');
      g.fillStyle = '#fff';
      g.font = '400 700px Anton, Impact, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(ch, 256, 400);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;

      const letterGroup = new THREE.Group();
      const depth = 7;
      for (let d = depth; d >= 0; d--) {
        const shade = d === 0 ? 1 : 0.62 - d * 0.05;
        const mat = new THREE.MeshStandardMaterial({
          map: tex,
          color: new THREE.Color(this.def.theme.bg2).multiplyScalar(shade),
          transparent: true,
          alphaTest: 0.4,
          metalness: 0.28,
          roughness: 0.42,
        });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(slotW, H), mat);
        mesh.position.z = -d * 0.14;
        mesh.castShadow = d === 0;
        letterGroup.add(mesh);
      }
      letterGroup.position.set(-total / 2 + i * (slotW + gap) + slotW / 2, this.letterBaseY, 0);
      letterGroup.visible = false;
      this.letters.add(letterGroup);
      this.letterItems.push(letterGroup);
    });
    this.letters.rotation.y = 0.2;
  }

  // Real coach body (licensed GLB). Shown in the showroom; the hand-built cabin
  // takes over the moment the camera walks up to the door.
  setModel(root) {
    this.model = root;
    root.visible = this.stage !== 'cabin';
    this.group.add(root);
    this.applyModelVisibility();
  }

  applyModelVisibility() {
    const show = !!this.model && this.outsideOnly;
    if (!this.model) return;
    this.model.visible = show;
    if (this.shellGroup) this.shellGroup.visible = !show;
    if (this.interiorGroup) this.interiorGroup.visible = !show;
    // hand-built cabin fittings (seats, berths, state strips) belong to the inside only
    const parts = [this.cushions, this.backs, this.strips, this.beds, this.pillows, this.tiles, this.glow];
    if (show) {
      parts.forEach((m) => { if (m) m.visible = false; });
    } else {
      this.applyDeckVisibility(this.deck || 'lower');
      if (this.tiles) this.tiles.visible = false;
    }
  }

  setHighlight(ids = []) {
    const want = new Set(ids);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();
    let k = 0;
    this.layout.forEach((item) => {
      if (!want.has(item.seat.id) || k >= 14) return;
      const isRecliner = item.kind === 'recliner';
      p.set(item.x, item.y + (isRecliner ? 0.17 : 0.32), item.z);
      q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
      sc.set(isRecliner ? 1.15 : 3.4, 1.15, 1);
      m.compose(p, q, sc);
      this.glow.setMatrixAt(k++, m);
    });
    for (let i = k; i < 14; i++) this.glow.setMatrixAt(i, this.glowHidden);
    this.glow.instanceMatrix.needsUpdate = true;
    this.glow.visible = k > 0;
  }

  applyDeckVisibility(deck) {
    const def = this.def.decks.find((d) => d.id === deck);
    const berthDeck = def ? def.type === 'berth' : false;
    this.beds.visible = berthDeck;
    this.pillows.visible = berthDeck;
    this.cushions.visible = !berthDeck;
    this.backs.visible = !berthDeck;
    if (!this.stripMatrices) return;
    const hide = new THREE.Matrix4().compose(
      new THREE.Vector3(0, -60, 0), new THREE.Quaternion(), new THREE.Vector3(0.001, 0.001, 0.001),
    );
    this.berthSeatIdx.forEach((i) => {
      this.strips.setMatrixAt(i, berthDeck ? this.stripMatrices[i] : hide);
    });
    this.strips.instanceMatrix.needsUpdate = true;
  }

  setSeatStates(state) {
    // state: Map seatId -> 'free'|'booked'|'pick'|'hover'
    const color = new THREE.Color();
    this.layout.forEach((item, i) => {
      const st = state.get(item.seat.id) || 'free';
      const c = st === 'booked' ? SEAT_COLORS.booked : st === 'pick' ? SEAT_COLORS.pick : SEAT_COLORS.free;
      this.strips.setColorAt(i, color.set(c));
      this.tiles.setColorAt(i, color.set(c));
    });
    if (this.strips.instanceColor) this.strips.instanceColor.needsUpdate = true;
    if (this.tiles.instanceColor) this.tiles.instanceColor.needsUpdate = true;
  }

  setRoute(route) {
    const tex = boardTexture(this.def, route);
    this.board.material.map = tex;
    this.board.material.emissiveMap = tex;
    this.board.material.needsUpdate = true;
  }

  setDoor(open) {
    gsap.to(this.door.position, { z: open ? W / 2 - 0.72 : W / 2 + 0.03, duration: 0.9, ease: 'power2.inOut' });
  }

  spinWheels(distance) {
    const r = 0.54;
    for (const w of this.wheels) w.rotation.z -= distance / r;
  }

  showLetters(v) {
    this.letterItems.forEach((t) => { t.visible = v; });
  }
}

/* ------------------------------------------------------------------ */
/* world                                                               */
/* ------------------------------------------------------------------ */

export class World {
  constructor(canvas, opts = {}) {
    this.opts = opts;
    this.canvas = canvas;
    this.isMobile = window.matchMedia('(max-width: 640px)').matches;
    this.stage = 'showroom';
    this.view = 'walk';
    this.deck = 'lower';

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.isMobile ? 1.5 : 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = !this.isMobile;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xe8d3b6, 70, 320);

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 900);
    this.camera.position.set(11, 4, 14);
    this.target = new THREE.Vector3(0, 1.9, 0);
    this.camState = { fov: 30, x: 11, y: 4, z: 14, tx: 0, ty: 1.9, tz: 0 };

    this.buildEnvironment();
    this.buildTrack();

    this.route = ROUTES[0];
    this.coaches = COACHES.map((def, i) => new CoachMesh(def, this.route, i));
    this.coaches.forEach((c) => { c.outsideOnly = true; this.scene.add(c.group); });
    this.loadCoachModel().catch(() => { /* fall back to the hand-built body */ });
    this.coaches[2].group.visible = true;
    this.current = 2;
    this.coaches[2].showLetters(true);
    this.coaches[2].letters.position.y = 0;

    this.look = { yaw: 0, pitch: 0, dragging: false, lastX: 0, lastY: 0, moved: 0 };
    this.aisleX = 3.2;
    this.bindEvents();
    this.resize();
    this.applyStage('showroom', { instant: true });
    this.clock = new THREE.Clock();
    this.running = true;
    this.animate();
  }

  buildEnvironment() {
    const env = envTexture();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envMap = pmrem.fromEquirectangular(env).texture;
    this.scene.environment = envMap;
    this.scene.environmentIntensity = 0.5;

    // sky dome
    const skyGeo = new THREE.SphereGeometry(600, 32, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color('#a9b7c6') },
        mid: { value: new THREE.Color('#dfe2e2') },
        horizon: { value: new THREE.Color('#f8dcb6') },
        sunColor: { value: new THREE.Color('#ffcf95') },
        sunDir: { value: new THREE.Vector3(0.55, 0.06, -0.82).normalize() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main(){
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sunColor; uniform vec3 sunDir;
        varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(horizon, mid, smoothstep(0.0, 0.20, h));
          col = mix(col, top, smoothstep(0.16, 0.7, h));
          float sd = max(dot(d, normalize(sunDir)), 0.0);
          col += sunColor * pow(sd, 24.0) * 1.1;
          col += sunColor * pow(sd, 5.0) * 0.22;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.scene.add(new THREE.Mesh(skyGeo, this.skyMat));

    const hemi = new THREE.HemisphereLight(0xffe6c2, 0x2a2620, 1.15);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffc38a, 2.6);
    sun.position.set(48, 16, -62);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const d = 26;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 200;
    sun.shadow.bias = -0.0006;
    this.scene.add(sun);
    this.sun = sun;

    const fill = new THREE.DirectionalLight(0xbfd2e6, 0.55);
    fill.position.set(-30, 12, 40);
    this.scene.add(fill);

    const front = new THREE.DirectionalLight(0xffe2c4, 0.85);
    front.position.set(26, 14, 34);
    this.scene.add(front);
  }

  buildTrack() {
    const asphalt = new THREE.Mesh(
      new THREE.PlaneGeometry(600, 220),
      new THREE.MeshStandardMaterial({ map: asphaltTexture(), color: 0xc2c7cc, roughness: 0.92, metalness: 0.02 }),
    );
    asphalt.rotation.x = -Math.PI / 2;
    asphalt.receiveShadow = true;
    this.scene.add(asphalt);

    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(1200, 1200),
      new THREE.MeshStandardMaterial({ color: 0x4a5540, roughness: 1 }),
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.02;
    grass.receiveShadow = true;
    this.scene.add(grass);

    const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTexture(), roughness: 0.8 });
    for (const z of [-46, 46]) {
      const kerb = new THREE.Mesh(new THREE.BoxGeometry(300, 0.12, 1.1), kerbMat);
      kerb.position.set(0, 0.05, z);
      kerb.receiveShadow = true;
      this.scene.add(kerb);
    }

    const lineMat = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.7 });
    for (const z of [-9.5, 9.5]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(300, 0.14), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(0, 0.012, z);
      this.scene.add(line);
    }

  }

  /* ---------------- camera stages ---------------- */

  stageCamera(stage) {
    const portrait = this.camera.aspect < 0.95;
    const base = {
      showroom: portrait
        ? { x: 19, y: 7.0, z: 26, tx: 0.5, ty: 2.6, tz: 0, fov: 56 }
        : { x: 16.5, y: 5.2, z: 20.5, tx: 0.6, ty: 2.4, tz: 0, fov: 30 },
      checkout: portrait
        ? { x: 19, y: 6.4, z: 24, tx: 3.0, ty: 2.2, tz: 0, fov: 58 }
        : { x: 17.5, y: 4.9, z: 18.0, tx: 3.4, ty: 2.0, tz: 0, fov: 31 },
      ticket: portrait
        ? { x: 20, y: 8.0, z: 26, tx: 2.0, ty: 2.0, tz: 0, fov: 58 }
        : { x: 19, y: 7.2, z: 24, tx: 2.0, ty: 1.8, tz: 0, fov: 32 },
      top: { x: 0, y: portrait ? 28 : 20, z: 0.02, tx: 0, ty: 1.2, tz: 0, fov: portrait ? 34 : 36 },
    }[stage];
    return base;
  }

  applyStage(stage, { instant = false } = {}) {
    this.stage = stage;
    const target = this.stageCamera(stage);
    const dur = instant ? 0 : 1.1;
    const ease = 'power2.inOut';
    if (target) this.camTween(target, dur);
    // clipping for the top view
    const clipY = stage === 'top' ? (this.deck === 'upper' ? 3.06 : 2.42) : 100;
    for (const c of this.coaches) c.clip.constant = clipY;
    for (const c of this.coaches) {
      if (stage !== 'cabin' && stage !== 'seat') c.setHighlight([]);
      c.outsideOnly = stage === 'showroom' || stage === 'checkout' || stage === 'ticket';
      c.applyModelVisibility();
      c.applyDeckVisibility(this.deck);
      c.tiles.visible = stage === 'top';
      if (stage === 'showroom' || stage === 'entering') c.showLetters(stage === 'showroom');
    }
    if (stage === 'top' && this.current != null) {
      this.coaches[this.current].showLetters(false);
    }
    const portraitNow = this.camera.aspect < 0.95;
    this.coaches.forEach((c) => { c.group.rotation.y = stage === 'top' && portraitNow ? -Math.PI / 2 : 0; });
  }

  camTween(target, duration = 1.0, onDone = null) {
    this.camTweenState = {
      from: { ...this.camState },
      to: { ...this.camState, ...target },
      t0: performance.now(),
      duration: Math.max(duration, 0.001) * 1000,
      onDone,
    };
    if (duration <= 0) {
      Object.assign(this.camState, this.camTweenState.to);
      this.syncCamera();
      this.camTweenState = null;
      onDone?.();
    }
  }

  updateCamTween() {
    const tw = this.camTweenState;
    if (!tw) return;
    const k = Math.min(1, (performance.now() - tw.t0) / tw.duration);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // easeInOutQuad
    for (const key of Object.keys(tw.to)) {
      this.camState[key] = tw.from[key] + (tw.to[key] - tw.from[key]) * e;
    }
    this.syncCamera();
    if (k >= 1) { this.camTweenState = null; tw.onDone?.(); }
  }

  syncCamera() {
    const s = this.camState;
    this.camera.position.set(s.x, s.y, s.z);
    this.camera.fov = s.fov;
    this.camera.updateProjectionMatrix();
    this.target.set(s.tx, s.ty, s.tz);
    this.camera.lookAt(this.target);
  }

  async loadCoachModel() {
    const loader = new GLTFLoader();
    const url = `${import.meta.env.BASE_URL}models/bus.glb`;
    const gltf = await loader.loadAsync(url);
    const src = gltf.scene;
    // the model is ~157 units long on Z, 50 wide on X, 49 tall; squash it onto our coach box
    const scale = { x: (W - 0.1) / 50.06, y: (ROOF - 0.02) / 48.81, z: (L + 0.2) / 157.46 };
    this.coaches.forEach((c) => {
      const root = src.clone(true);
      root.scale.set(scale.x, scale.y, scale.z);
      root.rotation.y = Math.PI / 2;          // model length runs on Z; our coach runs on X
      root.position.set(-0.1, 0, 0);
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = false;
        if (o.material) {
          o.material = o.material.clone();
          o.material.clippingPlanes = [c.clip];
          o.material.clipShadows = true;
          o.material.side = THREE.FrontSide;
          // paint the licensed body in this coach's livery colour
          const base = o.material.color ? o.material.color.clone() : new THREE.Color(1, 1, 1);
          o.material.color = base.multiply(new THREE.Color(c.def.theme.bg2));
          o.material.metalness = 0.25;
          o.material.roughness = 0.45;
        }
      });
      c.setModel(root);
    });
  }

  setCoach(index, dir = 1) {
    if (index === this.current || this.moving) return;
    const from = this.coaches[this.current];
    const to = this.coaches[index];
    this.moving = true;
    to.group.visible = true;
    to.group.position.x = dir > 0 ? 46 : -46;
    to.letters.position.y = 0;
    to.showLetters(true);
    from.showLetters(true);

    const roll = { d: 0 };
    gsap.to(roll, {
      d: dir > 0 ? -48 : 48, duration: 1.05, ease: 'power2.in',
      onUpdate: () => {
        from.group.position.x = roll.d;
        from.spinWheels(Math.abs(roll.d - (from._lastRoll || 0)));
        from._lastRoll = roll.d;
      },
      onComplete: () => { from.group.visible = false; from.group.position.x = 0; from._lastRoll = 0; },
    });

    const roll2 = { d: dir > 0 ? 46 : -46 };
    gsap.to(roll2, {
      d: 0, duration: 1.55, delay: 0.42, ease: 'power2.out',
      onUpdate: () => {
        to.group.position.x = roll2.d;
        to.spinWheels(Math.abs(roll2.d - (to._lastRoll || 0)));
        to._lastRoll = roll2.d;
      },
      onComplete: () => {
        this.moving = false;
        to._lastRoll = 0;
        gsap.fromTo(to.group.position, { y: 0.06 }, { y: 0, duration: 0.55, ease: 'elastic.out(1, 0.35)' });
      },
    });

    // letters: old sinks, new rises
    this.letterAnim(from, to, dir);
    this.current = index;
  }

  letterAnim(from, to, dir) {
    const H = 5.9;
    from.letterItems.forEach((t, i) => {
      gsap.to(t.position, { y: -H, duration: 0.7, delay: i * 0.02, ease: 'power2.in' });
    });
    to.letterItems.forEach((t, i) => {
      t.position.y = -H;
      gsap.to(t.position, { y: this.letterBaseY, duration: 1.1, delay: 0.45 + i * 0.08, ease: 'power3.out' });
    });
  }

  enterCoach() {
    const coach = this.coaches[this.current];
    coach.showLetters(false);
    this.stage = 'entering';
    coach.setDoor(true);
    const portrait = this.camera.aspect < 0.95;
    const doorX = 3.65;
    const doorZ = W / 2 - 0.03;
    // walk up to the coach, stop square in front of its own door
    this.camTween({ x: doorX + 5.2, y: 2.2, z: doorZ + 5.4, tx: doorX, ty: 1.95, tz: doorZ - 0.2, fov: 40 }, 1.9, () => {
      this.camTween({ x: doorX + 0.85, y: 1.95, z: doorZ + 1.75, tx: doorX - 0.25, ty: 1.88, tz: 0.85, fov: 56 }, 1.5, () => {
        // hand over from the licensed body to the hand-built cabin, right at the door
        coach.outsideOnly = false;
        coach.applyModelVisibility();
        // step in through the open doorway
        this.camTween({ x: doorX + 0.1, y: 2.3, z: 0.55, tx: doorX - 2.0, ty: 2.14, tz: 0.02, fov: portrait ? 70 : 64 }, 1.4, () => {
          this.stage = 'cabin';
          this.view = 'walk';
          coach.setDoor(false);
          this.look.yaw = 0;
          this.look.pitch = 0;
          coach.applyDeckVisibility(this.deck);
          this.buildAisle();
          this.goAisleStep(0, false);
          this.opts.onEntered?.();
        });
      });
    });
  }

  buildAisle() {
    const coach = this.coaches[this.current];
    const rows = new Map();
    coach.layout.forEach((item) => {
      if (item.deck !== this.deck) return;
      if (!rows.has(item.seat.row)) rows.set(item.seat.row, { row: item.seat.row, x: item.x, left: [], right: [] });
      const g = rows.get(item.seat.row);
      (item.z < 0 ? g.left : g.right).push(item.seat.id);
    });
    this.aisleRows = [...rows.values()].sort((a, b) => a.row - b.row);
    return this.aisleRows;
  }

  goAisleStep(step, instant = false) {
    const coach = this.coaches[this.current];
    if (!this.aisleRows || !this.aisleRows.length) this.buildAisle();
    const total = this.aisleRows.length * 2;
    if (!total) return;
    this.aisleStep = clamp(step, 0, total - 1);
    const row = this.aisleRows[Math.floor(this.aisleStep / 2)];
    const side = this.aisleStep % 2;          // 0 = left (window side), 1 = right
    const dz = side === 0 ? -1 : 1;
    const portrait = this.camera.aspect < 0.95;
    this.stage = 'cabin';
    this.view = 'walk';
    this.aisleX = row.x;
    this.camTween({
      x: row.x + 1.9,
      y: FLOOR + 1.5,
      z: dz * 0.22,
      tx: row.x - 0.7,
      ty: FLOOR + 0.3,
      tz: dz * 0.62,
      fov: portrait ? 74 : 66,
    }, instant ? 0 : 0.6);
    coach.setHighlight(side === 0 ? row.left : row.right);
    this.opts.onRow?.({
      row: row.row + 1,
      side: side === 0 ? 'left' : 'right',
      index: this.aisleStep,
      total,
      seats: side === 0 ? row.left : row.right,
    });
  }

  scrollAisle(dir) {
    if (this.stage !== 'cabin') return;
    this.goAisleStep((this.aisleStep || 0) + dir);
  }

  exitCoach() {
    const coach = this.coaches[this.current];
    coach.showLetters(true);
    this.applyStage('showroom');
  }

  topView() {
    this.view = 'top';
    this.applyStage('top');
  }

  walkView() {
    this.view = 'walk';
    this.stage = 'cabin';
    for (const c of this.coaches) {
      c.clip.constant = 100;
      c.tiles.visible = false;
    }
    this.buildAisle();
    this.goAisleStep(this.aisleStep || 0, false);
  }

  setDeck(deck) {
    this.deck = deck;
    for (const c of this.coaches) c.applyDeckVisibility(deck);
    this.buildAisle();
    if (this.stage === 'cabin') this.goAisleStep(0, false);
    if (this.stage === 'top') {
      for (const c of this.coaches) c.clip.constant = deck === 'upper' ? 3.06 : 2.42;
    }
  }

  focusSeat(seatId) {
    const coach = this.coaches[this.current];
    const item = coach.layoutById.get(seatId);
    if (!item) return;
    this.stage = 'seat';
    coach.setHighlight([seatId]);
    const e = item.eye;
    const l = item.look;
    this.camTween({
      x: e.x, y: e.y, z: e.z,
      tx: l.x, ty: l.y, tz: l.z,
      fov: 62,
    }, 1.6);
    this.aisleX = Math.min(e.x + 1.0, 5.2);
  }

  walkTo(x) {
    this.aisleX = clamp(x, -5.6, 5.4);
    if (this.stage === 'cabin') {
      this.camState.x = this.aisleX;
      this.camState.tx = this.aisleX - 3.2;
      this.syncCamera();
    }
  }

  setRoute(route) {
    this.route = route;
    this.coaches.forEach((c) => c.setRoute(route));
  }

  /* ---------------- input ---------------- */

  bindEvents() {
    const el = this.canvas;
    this.pointer = new THREE.Vector2();

    el.addEventListener('pointerdown', (e) => {
      this.look.dragging = true;
      this.look.lastX = e.clientX;
      this.look.lastY = e.clientY;
      this.look.moved = 0;
      this.look.startX = e.clientX;
      this.look.startY = e.clientY;
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      const rect = el.getBoundingClientRect();
      this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      if (!this.look.dragging) return;
      const dx = e.clientX - this.look.lastX;
      const dy = e.clientY - this.look.lastY;
      this.look.lastX = e.clientX;
      this.look.lastY = e.clientY;
      this.look.moved += Math.abs(dx) + Math.abs(dy);
      if (this.stage === 'cabin') {
        this.look.yaw = clamp(this.look.yaw - dx * 0.004, -1.5, 1.5);
        this.look.pitch = clamp(this.look.pitch - dy * 0.003, -0.5, 0.5);
      }
    });

    el.addEventListener('pointerup', (e) => {
      const wasDragging = this.look.dragging;
      this.look.dragging = false;
      const dx = e.clientX - (this.look.startX || e.clientX);
      const dy = e.clientY - (this.look.startY || e.clientY);
      if (wasDragging && Math.abs(dx) > 60 && this.stage === 'showroom' && !this.moving) {
        this.opts.onSwipe?.(dx < 0 ? 1 : -1);
      } else if (wasDragging && this.stage === 'cabin' && Math.abs(dy) > 46 && Math.abs(dy) > Math.abs(dx)) {
        this.scrollAisle(dy < 0 ? 1 : -1);
      } else if (wasDragging && this.look.moved < 8) {
        this.pick(e);
      }
    });

    el.addEventListener('wheel', (e) => {
      if (this.stage === 'showroom') {
        e.preventDefault();
        const now = performance.now();
        if (this.lastWheel && now - this.lastWheel < 1300) return;
        this.lastWheel = now;
        this.opts.onSwipe?.(e.deltaY > 0 ? 1 : -1);
      } else if (this.stage === 'cabin') {
        e.preventDefault();
        const now = performance.now();
        if (this.lastStep && now - this.lastStep < 280) return;
        this.lastStep = now;
        this.scrollAisle(e.deltaY > 0 ? 1 : -1);
      }
    }, { passive: false });
  }

  pick(e) {
    if (this.stage !== 'cabin' && this.stage !== 'top' && this.stage !== 'seat') return;
    const rect = this.canvas.getBoundingClientRect();
    const p = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(p, this.camera);
    const coach = this.coaches[this.current];
    const meshes = [coach.cushions, coach.beds, coach.tiles];
    for (const mesh of meshes) {
      if (!mesh.visible) continue;
      const hit = ray.intersectObject(mesh, false)[0];
      if (hit && hit.instanceId != null) {
        const item = coach.layout[hit.instanceId];
        if (item) { this.opts.onSeatClick?.(item.seat.id); return; }
      }
    }
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.isMobile = w <= 640;
    if (this.stage === 'showroom' || this.stage === 'checkout' || this.stage === 'ticket' || this.stage === 'top') {
      const t = this.stageCamera(this.stage);
      Object.assign(this.camState, t);
      this.syncCamera();
    }
  }

  animate = () => {
    if (!this.running) return;
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.updateCamTween();

    if (this.stage === 'cabin' || this.stage === 'seat') {
      // apply drag-look around the camera target
      const base = this.target.clone();
      const dir = base.clone().sub(this.camera.position).normalize();
      const yaw = this.look.yaw;
      const pitch = this.look.pitch;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
      const nd = dir.clone().applyQuaternion(q);
      this.camera.lookAt(this.camera.position.clone().add(nd));
    }

    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.running = false;
    this.renderer.dispose();
  }
}
