import * as THREE from 'three';
import { LIGHT_COMMON } from './shaders';

const N = 1400;
const SPAN = 36;

const VERT = `
uniform vec3 uOrigin;
uniform float uPx;
uniform float uTime;
uniform float uMotes;
uniform float uRealm;
attribute vec4 seed;
varying vec3 vCol;
varying float vA;
varying float bubble;
${LIGHT_COMMON}
void main() {
  float t = uTime;
  float S = ${SPAN.toFixed(1)};
  vec2 base = seed.xy * S;
  vec2 drift = vec2(sin(t * 0.11 + seed.w * 6.28), cos(t * 0.09 + seed.w * 4.1)) * 0.5 + vec2(0.05, -0.03) * t;
  vec2 rel = mod(base + drift - uOrigin.xz + S * 0.5, S) - S * 0.5;
  vec3 p = vec3(uOrigin.x + rel.x, 0.3 + seed.z * 2.5 + sin(t * 0.17 + seed.w * 9.0) * 0.12, uOrigin.z + rel.y);
  bubble = step(.93,seed.w);
  float driftUp = uRealm > .5 ? 1. : bubble;
  float rise = fract(seed.z + t * (.16 + .14 * seed.x));
  p.y = mix(p.y, (uRealm > 1.5 ? 1.-rise : rise) * 4.6, driftUp);
  if (uRealm>.5) p.x += sin(rise*6.28+seed.y*13.)*.52;
  vec3 lm = texture(uLight, p.xz / uLmSize).rgb;
  float l = dot(lm, vec3(0.3, 0.55, 0.15));
  vA = uMotes * smoothstep(0.25, 0.85, l) * (1.0 - smoothstep(S * 0.32, S * 0.5, length(rel)));
  vA *= mix(1., smoothstep(0.,.15,rise)*(1.-smoothstep(.68,1.,rise)),bubble);
  vCol = mix(lm, vec3(.36,.79,.92), bubble);
  if (uRealm>.5) {
    vCol = uRealm < 1.5 ? vec3(1.75,.44,.065) : mix(vec3(.21,1.4,.83),vec3(1.2,.49,.91),seed.z);
    vA = uMotes * sin(rise*3.14159) * (.4+seed.y*.6) * (1.-smoothstep(12.,18.,length(rel)));
    bubble = 0.;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  gl_PointSize = vA > 0.001 ? uPx * (0.8 + seed.w * 0.7 + bubble * (2. + seed.y * 2.)) : 0.0;
}
`;

const FRAG = `
precision highp float;
varying vec3 vCol;
varying float vA;
varying float bubble;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  if (vA < 0.001 || dot(c, c) > 0.25) discard;
  float rim = 0.44 * smoothstep(.12, .215, dot(c,c)) + .65 * (1.-smoothstep(.02,.13,length(c+vec2(.18))));
  gl_FragColor = vec4(vCol * mix(.60,rim,bubble) * vA, 1.0);
}
`;

export class Motes {
  readonly points: THREE.Points;
  readonly mat: THREE.ShaderMaterial;

  constructor(U: Record<string, THREE.IUniform>) {
    const seed = new Float32Array(N * 4);
    for (let i = 0; i < N * 4; i++) seed[i] = Math.random();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { ...U, uOrigin: { value: new THREE.Vector3() }, uPx: { value: 2 }, uMotes: { value: 1 }, uRealm:{value:0} },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
  }

  update(x: number, z: number, px: number) {
    (this.mat.uniforms.uOrigin.value as THREE.Vector3).set(x, 0, z);
    this.mat.uniforms.uPx.value = px;
  }
}
