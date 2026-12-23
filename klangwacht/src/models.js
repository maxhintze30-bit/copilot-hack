import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

const BASE = './a/';
export const manager = new THREE.LoadingManager();
const texL = new THREE.TextureLoader(manager), cache = {};
export function tex(name, { rep = 1, srgb = true, wrap = true, flip = true } = {}) {
  const k = name + rep + srgb + flip; if (cache[k]) return cache[k];
  const t = cache[k] = texL.load(BASE + 'tex/' + name + '.webp'); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(rep); t.anisotropy = 8; t.flipY = flip; return t;
}
const n = (name, rep) => tex(name + '_n', { rep, srgb: false }), r = (name, rep) => tex(name + '_r', { rep, srgb: false });
// Drei Klassen: Metall mit Gebrauchsspuren, Stoff mit Webstruktur, Leder mit Rissen.
const metal = (c, rough, rep = 1.6, k = 0.35) => ({ color: c, metalness: 1, roughness: rough, normalMap: n('metall', rep), normalScale: new THREE.Vector2(k, k), roughnessMap: r('metall', rep * 0.7), envMapIntensity: 1.25 });
const cloth = (c, rep = 1.4, k = 0.8, rough = 0.95) => ({ color: c, map: tex('stoff', { rep }), normalMap: n('stoff', rep), normalScale: new THREE.Vector2(k, k), roughness: rough, metalness: 0, sheen: true });
const hide = (c, rep = 1.3) => ({ color: c, map: tex('leder', { rep }), normalMap: n('risse', rep), normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.62, metalness: 0 });
const DEF = {
  stahl: () => metal(0x8b8e92, 0.56), stahl_dunkel: () => metal(0x43474d, 0.6), bronze: () => metal(0xb98548, 0.55, 2), eisen: () => metal(0x74777a, 0.7), rost: () => ({ ...metal(0x6b4c3a, 0.95, 1.4, 1), metalness: 0.65, map: tex('fels', { rep: 1.4 }) }), kette: () => ({ ...metal(0x7d8288, 0.6, 1), normalMap: n('stoff', 5), normalScale: new THREE.Vector2(2, 2), map: tex('stoff', { rep: 5 }) }),
  leder: () => hide(0x8a6448), leder_dunkel: () => hide(0x4c392e), sohle: () => hide(0x1c1613),
  wolle_dunkel: () => cloth(0x4a474e, 2), wolle_gruen: () => cloth(0x55644a, 2), leinen: () => ({ ...cloth(0x8f8068, 3.4, 0.3), map: null }), leinen_alt: () => ({ ...cloth(0x5c5447, 3.2, 0.4), map: null }), wappenrock: () => cloth(0x8d2f28, 1.6), umhang: () => cloth(0x7a2826, 1.8), umhang_kante: () => cloth(0xb9924e, 2.5), orvane_tuch: () => cloth(0x343b63, 1.8), bronze_tuch: () => cloth(0xb08a4a, 2.5), schleier: () => cloth(0x34393f, 1.6, 1), pelz: () => cloth(0x5c4a39, 4, 1.6),
  schatten: () => ({ color: 0x030405, roughness: 1 }), glut: () => ({ color: 0x9fe4ff, emissive: 0x8fdcff, emissiveIntensity: 5 }),
};
const HAIR = { held: 0x3a2a1e, tilda: 0xb9b2a6, ilka: 0x8a4022, jonne: 0xb08a50, hauke: 0x2b211b, bruno: 0x6a6058 }, SKIN = { held: 'haut_mann', raeuber: 'haut_mann', hohl: 'haut_alt', tilda: 'haut_altefrau', ilka: 'haut_frau', jonne: 'haut_jung', hauke: 'haut_dunkel', bruno: 'haut_alt' }, EYE = { held: 'ice', ilka: 'green', tilda: 'ice' };
const mats = {}, G = { flip: false }; // glTF zaehlt Texturzeilen von oben
function material(name, who) {
  const own = /^(haut|haar|auge|braue|wimper)/.test(name), key = own ? name + who : name; if (mats[key]) return mats[key];
  let d, flags = { side: THREE.DoubleSide, vertexColors: !/^(haar|auge|braue|wimper|glut)/.test(name) };
  if (name === 'haut') { d = { map: tex(SKIN[who] ?? 'haut_mann', G), roughness: 0.58, color: who === 'hohl' ? 0x14161a : 0xffffff, normalMap: n('risse', 9), normalScale: new THREE.Vector2(0.12, 0.12) }; flags.side = THREE.FrontSide; }
  else if (name.startsWith('haar')) d = { map: tex('haar_' + name.replace(/^haar(_(grau|rot|blond))?_/, ''), { wrap: false, ...G }), color: HAIR[who] ?? 0x3a2a1e, roughness: 0.5, alphaTest: 0.3, alphaToCoverage: true };
  else if (name === 'auge') d = { map: tex('auge_' + (EYE[who] ?? 'brown'), G), roughness: 0.15, envMapIntensity: 0.8, color: new THREE.Color(2.2, 2.2, 2.2) };
  else if (name.startsWith('braue')) d = { map: tex('braue_' + name.slice(-3), G), color: HAIR[who] ?? 0x2a1e16, transparent: true, depthWrite: false, roughness: 0.8 };
  else if (name === 'wimper') d = { map: tex('wimper', G), color: 0x181210, transparent: true, depthWrite: false, roughness: 0.8 };
  else d = (DEF[name] ?? DEF.leder)();
  const { sheen, ...p } = d, m = mats[key] = new THREE.MeshStandardMaterial({ ...p, ...flags }); m.name = name; return m;
}
const loader = new GLTFLoader(manager); loader.setMeshoptDecoder(MeshoptDecoder);
const models = {};
export async function loadFigures(names, low) {
  await Promise.all(names.map(async who => { if (models[who]) return; const g = await loader.loadAsync(`${BASE}figur/${who}${low ? '_s' : ''}.glb`); g.scene.traverse(o => { if (o.isMesh) { o.material = material(o.material.name, who); o.castShadow = !/^(auge|braue|wimper)/.test(o.material.name); o.receiveShadow = !/^(auge|wimper)/.test(o.material.name); } }); models[who] = g.scene; }));
}
export const loadHDR = name => new HDRLoader(manager).loadAsync(BASE + name + '.hdr').then(t => { t.mapping = THREE.EquirectangularReflectionMapping; return t; });
export const loadGLB = name => loader.loadAsync(BASE + name + '.glb');
export function figure(who) {
  const g = new THREE.Group(), m = clone(models[who]); g.add(m); const meshes = [];
  m.traverse(o => { if (o.isSkinnedMesh) { o.frustumCulled = false; meshes.push(o); } }); return { g, m, meshes };
}
// Treffer aufleuchten lassen: eigene Materialkopien erst bei Bedarf
export function glow(meshes, hex, k) {
  for (const o of meshes) { if (!o.userData.own) { if (!k) continue; o.material = o.material.clone(); o.userData.own = true; o.userData.e = o.material.emissive.getHex(); o.userData.i = o.material.emissiveIntensity; } o.material.emissive.setHex(k ? hex : o.userData.e); o.material.emissiveIntensity = k || o.userData.i; }
}
export { material };
