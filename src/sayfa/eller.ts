/** Üç boyutlu el, yumruk ve ayak: saydam bir tuvalde, sahnenin üstünde. El modeli burada pozlanır, yumuşatılır ve deriyle kaplanır. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type Uzuv = 'tokat' | 'yumruk' | 'tekme';
const PARMAK = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];

/** Eklemler bağımsız düğümlerdir: bükülme zinciri burada kurulur, köşeler elle derilenir. */
function pozla(ag: THREE.SkinnedMesh, yumruk: boolean): THREE.BufferGeometry {
  const s = ag.skeleton, ad = new Map(s.bones.map((b, i) => [b.name, i])), M = s.boneInverses.map((m) => m.clone().invert()), yeni = M.map((m) => m.clone());
  const bukum = (zincir: string[], acilar: number[]): void => {
    const toplam = new THREE.Matrix4();
    zincir.forEach((n, i) => {
      const j = ad.get(n)!, a = acilar[i] ?? 0;
      if (a) { const yer = new THREE.Vector3().setFromMatrixPosition(M[j]), eksen = new THREE.Vector3().setFromMatrixColumn(M[j], 0).normalize(); const d = new THREE.Matrix4().makeTranslation(yer.x, yer.y, yer.z).multiply(new THREE.Matrix4().makeRotationAxis(eksen, -a)).multiply(new THREE.Matrix4().makeTranslation(-yer.x, -yer.y, -yer.z)); toplam.multiply(d); }
      yeni[j].copy(toplam).multiply(M[j]);
    });
  };
  for (const p of PARMAK) bukum([`${p}-metacarpal`, `${p}-phalanx-proximal`, `${p}-phalanx-intermediate`, `${p}-phalanx-distal`, `${p}-tip`], yumruk ? [0, 1.35, 1.6, 1.05, 0] : [0, 0.06, 0.1, 0.08, 0]);
  bukum(['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'], yumruk ? [0.45, 0.55, 0.8, 0] : [0, 0.05, 0.05, 0]);
  const g = ag.geometry, P = g.getAttribute('position'), I = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'), cikti = new Float32Array(P.count * 3), v = new THREE.Vector3(), t = new THREE.Vector3(), top = new THREE.Vector3(), m = new THREE.Matrix4();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(ag.bindMatrix); top.set(0, 0, 0); let w = 0;
    for (let k = 0; k < 4; k++) { const a = W.getComponent(i, k); if (!a) continue; const j = I.getComponent(i, k); m.multiplyMatrices(yeni[j], s.boneInverses[j]); top.addScaledVector(t.copy(v).applyMatrix4(m), a); w += a; }
    top.divideScalar(w || 1).toArray(cikti, i * 3);
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(cikti, 3)); o.setIndex(g.index); return o;
}

/** Aynı yerdeki köşeleri birleştirip Loop alt bölmesi. */
function yumusat(g: THREE.BufferGeometry, tur: number): THREE.BufferGeometry {
  const P = g.getAttribute('position'), yer = new Map<string, number>(); let V: THREE.Vector3[] = [];
  const es = Array.from({ length: P.count }, (_, i) => { const v = new THREE.Vector3().fromBufferAttribute(P, i), k = v.toArray().map((x) => Math.round(x * 1e5)).join(); let j = yer.get(k); if (j === undefined) { j = V.push(v) - 1; yer.set(k, j); } return j; });
  let F = Array.from(g.index ? g.index.array : es.keys(), (i) => es[i]);
  for (let n = 0; n < tur; n++) {
    const kenar = new Map<string, { a: number; b: number; karsi: number[]; no: number }>(), komsu = V.map(() => new Set<number>());
    const k = (a: number, b: number, c: number) => { const id = a < b ? `${a}_${b}` : `${b}_${a}`; let e = kenar.get(id); if (!e) kenar.set(id, (e = { a, b, karsi: [], no: 0 })); e.karsi.push(c); komsu[a].add(b); komsu[b].add(a); return e; };
    const uc = []; for (let i = 0; i < F.length; i += 3) { const [a, b, c] = [F[i], F[i + 1], F[i + 2]]; uc.push([a, b, c, k(a, b, c), k(b, c, a), k(c, a, b)] as const); }
    const sinir = V.map(() => [] as number[]); for (const e of kenar.values()) if (e.karsi.length === 1) { sinir[e.a].push(e.b); sinir[e.b].push(e.a); }
    const Y = V.map((v, i) => { const s = sinir[i]; if (s.length >= 2) return v.clone().multiplyScalar(0.75).addScaledVector(V[s[0]], 0.125).addScaledVector(V[s[1]], 0.125); const d = komsu[i].size, b = d === 3 ? 3 / 16 : 3 / (8 * d), o = v.clone().multiplyScalar(1 - d * b); for (const j of komsu[i]) o.addScaledVector(V[j], b); return o; });
    for (const e of kenar.values()) e.no = Y.push(e.karsi.length === 2 ? V[e.a].clone().add(V[e.b]).multiplyScalar(0.375).addScaledVector(V[e.karsi[0]], 0.125).addScaledVector(V[e.karsi[1]], 0.125) : V[e.a].clone().add(V[e.b]).multiplyScalar(0.5)) - 1;
    F = uc.flatMap(([a, b, c, ab, bc, ca]) => [a, ab.no, ca.no, b, bc.no, ab.no, c, ca.no, bc.no, ab.no, bc.no, ca.no]); V = Y;
  }
  const o = new THREE.BufferGeometry().setFromPoints(V); o.setIndex(F); o.computeVertexNormals(); return o;
}

/** Deri: nesne uzayında gürültüyle renk alacası, gözenek ve kırışık. `olcek`: metre başına. */
function deri(): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xc08466, roughness: 0.52, sheen: 0.35, sheenColor: 0xff8866, sheenRoughness: 0.6, clearcoat: 0.08, clearcoatRoughness: 0.4, envMapIntensity: 0.45 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vYer;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vYer = position;');
    s.fragmentShader = `varying vec3 vYer;
float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float gu(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
 float al=gu(vYer*90.)*.6+gu(vYer*260.)*.4; diffuseColor.rgb*=mix(vec3(1.06,.86,.82),vec3(.96,1.03,1.),smoothstep(.25,.75,al)); diffuseColor.rgb*=.97+.06*gu(vYer*520.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 float yk=gu(vYer*600.)*.00008+gu(vYer*vec3(160.,160.,420.))*.00025;
 vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),r1=cross(py,normal),r2=cross(normal,px); float det=dot(px,r1);
 normal=normalize(abs(det)*normal-sign(det)*(dFdx(yk)*r1+dFdy(yk)*r2)*3.);`);
  };
  return m;
}

export class Eller {
  private readonly cizici = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  private readonly sahne = new THREE.Scene();
  private readonly kamera = new THREE.PerspectiveCamera(30, 1, 0.05, 10);
  private readonly uzuv: Partial<Record<Uzuv, THREE.Group>> = {};
  private kare = 0;

  constructor() {
    const t = this.cizici.domElement; t.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:4'; document.body.append(t);
    this.cizici.toneMapping = THREE.ACESFilmicToneMapping; this.cizici.setPixelRatio(Math.min(2, devicePixelRatio));
    this.sahne.environment = new THREE.PMREMGenerator(this.cizici).fromScene(new RoomEnvironment()).texture; this.sahne.environmentIntensity = 0.5;
    const ana = new THREE.DirectionalLight(0xfff0e0, 2.6); ana.position.set(-1, 1.2, 1); const sirt = new THREE.DirectionalLight(0x9fb8ff, 1.6); sirt.position.set(1.2, 0.4, -0.8); this.sahne.add(ana, sirt);
    this.kamera.position.z = 1.4;
    const boyut = (): void => { this.cizici.setSize(innerWidth, innerHeight, false); this.kamera.aspect = innerWidth / innerHeight; this.kamera.updateProjectionMatrix(); this.cizici.render(this.sahne, this.kamera); }; addEventListener('resize', boyut); boyut();
    void this.yukle().catch((e) => console.error('eller', e));
  }

  get hazir(): boolean { return !!this.uzuv.tekme && !!this.uzuv.yumruk; }

  private async yukle(): Promise<void> {
    const y = new GLTFLoader(), [el, ayakkabi] = await Promise.all([y.loadAsync('./dov/el.glb'), y.loadAsync('./dov/ayakkabi.gltf')]);
    let ag!: THREE.SkinnedMesh; el.scene.updateMatrixWorld(true); el.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) ag = o as THREE.SkinnedMesh; });
    const ten = deri(), kumas = new THREE.MeshPhysicalMaterial({ color: 0x14141a, roughness: 0.95, sheen: 1, sheenColor: 0x333344 });
    /** Bilekten geriye ön kol ve kol ağzı; modelde +z bilekten dirseğe. */
    const kol = (g: THREE.Group): void => {
      const boru = (r1: number, r2: number, boy: number, z: number, m: THREE.Material) => { const b = new THREE.CylinderGeometry(r2, r1, boy, 48, 24, true); b.rotateX(Math.PI / 2); b.scale(1.18, 0.82, 1); const k = new THREE.Mesh(b, m); k.position.z = z; g.add(k); };
      boru(0.025, 0.046, 0.24, 0.121, ten); boru(0.052, 0.062, 0.4, 0.42, kumas);
    };
    for (const [ad, yumruk] of [['tokat', false], ['yumruk', true]] as const) {
      const mesh = new THREE.Mesh(yumusat(pozla(ag, yumruk), 2), ten); 
      const g = new THREE.Group(), bilek = ag.skeleton.boneInverses[ag.skeleton.bones.findIndex((b) => b.name === 'wrist')];
      mesh.geometry.applyMatrix4(bilek); /* bilek eklemi uzayı: parmaklar −z, elin sırtı +y */ g.add(mesh); kol(g); this.uzuv[ad] = g;
    }
    const ayak = new THREE.Group(), s = ayakkabi.scene, kutu = new THREE.Box3().setFromObject(s), boy = kutu.getSize(new THREE.Vector3()), olcek = 0.28 / Math.max(boy.x, boy.z);
    const ic = new THREE.Group(), don = new THREE.Group(); ic.add(s); ic.scale.setScalar(olcek); ic.position.copy(kutu.getCenter(new THREE.Vector3())).multiplyScalar(-olcek); don.add(ic); if (boy.x > boy.z) don.rotation.y = Math.PI / 2; ayak.add(don);
    const paca = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.046, 0.55, 40, 12, true), new THREE.MeshPhysicalMaterial({ color: 0x27374f, roughness: 0.92, sheen: 0.6, sheenColor: 0x667799, side: THREE.DoubleSide })); paca.position.set(0, 0.3, 0.075); paca.rotation.x = 0.12; ayak.add(paca);
    this.uzuv.tekme = ayak;
    for (const g of Object.values(this.uzuv)) { g.visible = false; this.sahne.add(g); }
  }

  /** `x`, `y`: değme noktası (CSS pikseli). `yon` 1: soldan gelir. Değme, sürenin %35'inde. */
  vur(tur: Uzuv, x: number, y: number, yon: number): void {
    const g = this.uzuv[tur]; if (!g) return;
    cancelAnimationFrame(this.kare); for (const u of Object.values(this.uzuv)) u.visible = false; g.visible = true;
    const yari = Math.tan((this.kamera.fov * Math.PI) / 360) * this.kamera.position.z, z = 0.12, o = (yari * (this.kamera.position.z - z)) / this.kamera.position.z;
    const hedef = new THREE.Vector3(((2 * x) / innerWidth - 1) * o * this.kamera.aspect, (1 - (2 * y) / innerHeight) * o, z), olcek = Math.min(1.25, Math.max(0.6, this.kamera.aspect));
    // Modelde parmaklar −z, elin sırtı +y, sağ elin başparmağı −x.
    const d = new THREE.Vector3(), ileri = new THREE.Vector3(), ust = new THREE.Vector3(), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    if (tur === 'tokat') { ileri.set(yon * 0.5, 0.82, -0.3); ust.set(-yon * 0.5, 0, 0.8); }
    else if (tur === 'yumruk') { ileri.set(yon * 0.65, 0.3, -0.7); ust.set(-yon * 0.25, 1, 0.1); }
    ileri.normalize(); ust.addScaledVector(ileri, -ust.dot(ileri)).normalize();
    const solEl = tur !== 'tekme' && yon > 0;
    if (tur === 'tekme') q.setFromEuler(new THREE.Euler(0.15, -yon * 1.25, yon * 0.3)); else q.setFromRotationMatrix(M.makeBasis(d.crossVectors(ust, ileri.clone().negate()), ust, ileri.clone().negate()));
    g.scale.set(solEl ? -olcek : olcek, olcek, olcek); g.quaternion.copy(q);
    // Değen yer: avuç, boğumlar ya da burun; grubun köküne göre.
    const degen = (tur === 'tokat' ? new THREE.Vector3(0, -0.01, -0.09) : tur === 'yumruk' ? new THREE.Vector3(0, 0.005, -0.095) : new THREE.Vector3(0, -0.02, -0.11)).multiply(g.scale).applyQuaternion(g.quaternion);
    const son = hedef.clone().sub(degen), bas = son.clone().add(tur === 'tokat' ? new THREE.Vector3(-yon * 0.55, -0.12, 0.12) : tur === 'yumruk' ? new THREE.Vector3(-yon * 0.4, -0.25, 0.28) : new THREE.Vector3(-yon * 0.4, -0.5, 0.2));
    const t0 = performance.now(), sure = 480;
    const ciz = (): void => {
      const t = Math.min(1, (performance.now() - t0) / sure), k = t < 0.35 ? (t / 0.35) ** 2 : t < 0.5 ? 1 + 0.06 * Math.sin(((t - 0.35) / 0.15) * Math.PI) : 1 - ((t - 0.5) / 0.5) ** 2;
      g.position.lerpVectors(bas, son, k); g.visible = t < 1; this.cizici.render(this.sahne, this.kamera); if (t < 1) this.kare = requestAnimationFrame(ciz);
    };
    ciz();
  }
}
