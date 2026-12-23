import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
// Umgebungsverdeckung, Hoehennebel mit Sonnenstreuung und Farbabstimmung aus der Tiefe des Bildes.
export class Luft extends Pass {
  constructor(camera) {
    super(); this.camera = camera; this.u = { tC: { value: null }, tD: { value: null }, pi: { value: camera.projectionMatrixInverse }, pj: { value: camera.projectionMatrix }, cw: { value: camera.matrixWorld }, sun: { value: new THREE.Vector3(0, 1, 0) }, sc: { value: new THREE.Color() }, fog: { value: new THREE.Color() }, den: { value: 0.004 }, hf: { value: 1 }, px: { value: new THREE.Vector2() } };
    this.q = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `
      varying vec2 v; uniform sampler2D tC, tD; uniform mat4 pi, pj, cw; uniform vec3 sun, sc, fog; uniform float den, hf; uniform vec2 px;
      vec3 vp(vec2 u){ vec4 p = pi * vec4(vec3(u, texture2D(tD, u).x) * 2. - 1., 1.); return p.xyz / p.w; }
      void main(){
        vec4 c = texture2D(tC, v); float d = texture2D(tD, v).x; if (d >= 1.) { gl_FragColor = c; return; }
        vec3 p = vp(v), a = vp(v + vec2(px.x, 0.)) - p, a2 = p - vp(v - vec2(px.x, 0.)), b = vp(v + vec2(0., px.y)) - p, b2 = p - vp(v - vec2(0., px.y));
        vec3 n = normalize(cross(abs(a.z) < abs(a2.z) ? a : a2, abs(b.z) < abs(b2.z) ? b : b2)); float ao = 0., dist = length(p);
        if (dist < 70.) { float R = .55 + dist * .012, rot = 6.283 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
          for (int i = 0; i < 14; i++) { float t = (float(i) + .5) / 14., an = rot + float(i) * 2.4; vec2 o = vec2(cos(an), sin(an)) * sqrt(t) * R * pj[1][1] * .5 / -p.z; o.x *= px.x / px.y; vec3 q = vp(v + o) - p; float l = length(q); ao += max(0., dot(q, n) / (l + 1e-4) - .12) * smoothstep(R * 1.6, 0., l); }
          ao = min(.8, ao / 14. * 2.1) * smoothstep(70., 40., dist); }
        vec3 col = c.rgb * mix(vec3(1.), vec3(.32, .36, .44), ao);
        vec3 wp = (cw * vec4(p, 1.)).xyz, cp = cw[3].xyz, r = wp - cp; float h = max(abs(r.y), .01) * sign(r.y + 1e-5), base = den * dist, low = hf * .010 * exp(-max(cp.y, 0.) * .07) * (1. - exp(-h * .07)) / (h * .07) * dist;
        float f = 1. - exp(-pow(base, 1.25) - low), g = pow(max(dot(normalize(r), sun), 0.), 7.); col = mix(col, fog + sc * g * .55, clamp(f, 0., 1.)); gl_FragColor = vec4(col, c.a);
      }` }));
    this.g = new FullScreenQuad(new THREE.ShaderMaterial({}));
  }
  render(renderer, w, r) { this.u.tC.value = r.texture; this.u.tD.value = r.depthTexture; this.u.px.value.set(1 / r.width, 1 / r.height); renderer.setRenderTarget(this.renderToScreen ? null : w); this.q.render(renderer); }
}
// Schluss: leichte S-Kurve, kuehle Schatten, warme Lichter, Randabdunklung, feines Korn
export const FARBE = { uniforms: { tDiffuse: { value: null }, t: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse; uniform float t; void main(){ vec3 c = texture2D(tDiffuse, v).rgb; float l = dot(c, vec3(.3, .59, .11));
  c = mix(vec3(l), c, .94); c = mix(c, c * c * (3. - 2. * c), .28); c += mix(vec3(-.006, .002, .014), vec3(.018, .008, -.012), smoothstep(.1, .75, l)); vec2 q = v - .5; c *= 1. - dot(q, q) * .62; c += (fract(sin(dot(gl_FragCoord.xy + t, vec2(12.9898, 78.233))) * 43758.5) - .5) * .014; gl_FragColor = vec4(c, 1.); }` };
