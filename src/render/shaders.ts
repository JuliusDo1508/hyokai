import { SHADOW_COMMON } from './keylight';

export const LIGHT_COMMON = `
uniform sampler2D uLight;
uniform vec2 uLmSize;
uniform vec3 uAmbient;
uniform vec3 uFog;
uniform float uFogDensity;
uniform vec4 uDynPos[8];
uniform vec4 uDynCol[8];
uniform int uDynN;
uniform float uBand;

vec3 dynLight(vec3 p, vec3 n, float omni) {
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (i >= uDynN) break;
    vec4 L = uDynPos[i];
    vec3 d = L.xyz - p;
    float d2 = dot(d, d);
    float r2 = L.w * L.w;
    if (d2 > r2) continue;
    float f = 1.0 - d2 / r2;
    float ndl = mix(max(dot(n, d * inversesqrt(max(d2, 1e-4))), 0.0) * 0.85 + 0.15, 1.0, omni);
    acc += uDynCol[i].rgb * (f * f) * ndl;
  }
  return acc;
}

vec3 band(vec3 L) {
  float l = dot(L, vec3(0.3, 0.55, 0.15));
  if (l < 1e-4) return L;
  float s = 3.5;
  float f = l * s;
  float fi = floor(f);
  float q = (fi + smoothstep(0.3, 0.7, f - fi)) / s;
  return L * mix(1.0, q / l, uBand);
}

vec3 applyFog(vec3 col, vec3 p) {
  float d = length(p - cameraPosition) * uFogDensity;
  float fog = 1.0 - exp(-d * d);
  return mix(col, uFog, clamp(fog, 0.0, 1.0));
}
`;

/**
 * Actors (hero, foes, lit sprites) under the dungeon mood. uActorK is 1 / the mood's exposure (1 when
 * the mood is off, which leaves actorTone a no-op). uLmActor and uAmbActor undo the mood's lamp-pool
 * boost (baked into uLight) and its dimmer ambient, both meant for the floor. Light the paint with
 * lm.rgb * uLmActor and uAmbient * uAmbActor, without uActorK, then pass the lit colour through actorTone.
 */
export const ACTOR_TONE = `
uniform float uActorK;
uniform float uLmActor;
uniform float uAmbActor;
vec3 actorTone(vec3 c) {
  if (uActorK <= 1.0) return c;
  float pk = max(c.r, max(c.g, c.b));
  if (pk < 1e-4) return c;
  // A soft ceiling that scales all three channels together. In a bright lamp pool a saturated paint
  // (the kani's red) ran one channel far past 1, where the tone map flattens it while the other two
  // keep climbing, so it washed out to pale pink. Below 0.75 nothing changes; the peak tends to 1.05.
  float pc = pk <= 0.75 ? pk : 0.75 + (pk - 0.75) / (1.0 + (pk - 0.75) / 0.3);
  c *= pc / pk;
  // Undo the post pass's dungeon exposure so the actor keeps its old brightness. That exposure spares
  // pixels peaking at 0.8-1.6, so a flat 1 / exposure lift would brighten those twice.
  return c / mix(1.0 / uActorK, 1.0, smoothstep(0.8, 1.6, pc));
}
`;

export const WORLD_VERT = `
attribute float layer;
attribute float ceilH;
attribute float wet;
attribute float alt;
attribute float deep;
attribute vec4 seal;
varying vec4 vSeal;
varying vec2 vUv;
varying float vLayer;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vCeil;
varying float vWet;
varying float vAlt;
varying float vDeep;
void main() {
  vUv = uv;
  vLayer = layer;
  vCeil = ceilH;
  vWet = wet;
  vAlt = alt;
  vDeep = deep;
  vSeal = seal;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vNormal = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const WORLD_FRAG = `
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uTex;
uniform sampler2D uRefl;
uniform sampler2D uTide;
uniform sampler2D uSeal;
uniform sampler2D uPaving;
uniform sampler2D uDepths;
uniform sampler2D uFrieze;
uniform vec4 uPaint;
uniform float uRealm;
uniform float uFrozen;
uniform vec4 uWakes[3];
varying vec4 vSeal;
uniform sampler2D uNoise;
uniform mat4 uReflMat;
uniform float uReflOn;
uniform float uTime;
uniform float uWallLift;
uniform float uRipple;
uniform vec3 uGrime;
uniform float uPatch;
uniform float uPatchWet;
uniform float uBump;
uniform float uRelief;
uniform float uMood;
uniform float uEdge;
uniform float uPoolLo;
uniform float uSea;
varying vec2 vUv;
varying float vLayer;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vCeil;
varying float vWet;
varying float vAlt;
varying float vDeep;
${LIGHT_COMMON}
${SHADOW_COMMON}
float lumi(vec3 c) {
  return dot(c, vec3(0.3, 0.55, 0.15));
}
vec3 rimOf(vec2 f, int m) {
  vec3 r = vec3(9.0, 0.0, 0.0);
  if ((m & 1) != 0 && 1.0 - f.x < r.x) r = vec3(1.0 - f.x, 1.0, 0.0);
  if ((m & 2) != 0 && f.x < r.x) r = vec3(f.x, -1.0, 0.0);
  if ((m & 4) != 0 && 1.0 - f.y < r.x) r = vec3(1.0 - f.y, 0.0, 1.0);
  if ((m & 8) != 0 && f.y < r.x) r = vec3(f.y, 0.0, -1.0);
  float c = max(1.0 - f.x, 1.0 - f.y);
  if ((m & 16) != 0 && c < r.x) r = vec3(c, 0.7071, 0.7071);
  c = max(f.x, 1.0 - f.y);
  if ((m & 32) != 0 && c < r.x) r = vec3(c, -0.7071, 0.7071);
  c = max(1.0 - f.x, f.y);
  if ((m & 64) != 0 && c < r.x) r = vec3(c, 0.7071, -0.7071);
  c = max(f.x, f.y);
  if ((m & 128) != 0 && c < r.x) r = vec3(c, -0.7071, -0.7071);
  return r;
}
vec3 dynGlint(vec3 p, vec3 n, vec3 V, float shine) {
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (i >= uDynN) break;
    vec4 L = uDynPos[i];
    vec3 d = L.xyz - p;
    float d2 = dot(d, d);
    float r2 = L.w * L.w;
    if (d2 > r2) continue;
    float f = 1.0 - d2 / r2;
    vec3 H = normalize(d * inversesqrt(max(d2, 1e-4)) + V);
    acc += uDynCol[i].rgb * (f * f) * pow(max(dot(n, H), 0.0), shine);
  }
  return acc;
}
vec2 rippleSlope(vec2 w) {
  vec2 a = texture(uNoise, w * 0.31 + uTime * vec2(0.019, 0.011)).gb - 0.5;
  vec2 b = texture(uNoise, w * 0.73 + uTime * vec2(-0.013, 0.023)).bg - 0.5;
  return a * 0.22 + b * 0.16;
}
float caustics(vec2 p) {
  vec2 q = p * vec2(.084,.104);
  q += .019*sin(p.yx*1.75 + uTime*.94) + .012*cos(p.xy*3.2 - uTime*.8);
  float a = texture(uTide,q+vec2(.027,.014)*uTime).r;
  float b = texture(uTide,q.yx*1.13-vec2(.018,.026)*uTime).r;
  return (1.-smoothstep(.015,.14,a))*(.3+.7*b) + (1.-smoothstep(.02,.09,b))*(.2+.55*a);
}
float bandLine(float x, float centre, float width) {
  return 1.-smoothstep(width,width+.016,abs(x-centre));
}
// Colour art is authored in the same display-like range as the painted zone pages.
// Divide each strip inside its gold fillets to avoid neighbouring motifs in the mips.
vec3 frieze(float along, float y) {
  return texture(uFrieze, vec2(along, (uPaint.w + clamp(y,.035,.965)) * .25)).rgb;
}
vec4 roundel(vec2 p) {
  float r = length(p);
  bool atlas = uPaint.y >= .5;
  vec2 quadrant = vec2(mod(uPaint.w, 2.),floor(uPaint.w * .5));
  vec2 uv = clamp(p + vec2(.494,.494),vec2(.008),vec2(.988));
  vec4 stone = texture(uSeal, atlas ? (uv+quadrant)*.5 : p*vec2(1.,-1.)+.5);
  return vec4(stone.rgb, atlas ? 1.-smoothstep(.478,.49,r) : stone.a);
}
// The room's local coordinates are continuous over cell boundaries. Shapes near
// the centre stay quieter than their bronze surrounds, especially under fire.
vec3 courtInlay(vec3 base, vec2 drift, float wear) {
  float style = vSeal.w;
  if (style < .5) return base;
  vec2 xy = vSeal.xy + drift;
  float r = length(xy);
  vec2 p = abs(xy);
  float diamond = (p.x+p.y)*.7071;
  float d = r;
  if (style > 2.5 && style < 3.5) d = max(max(p.x,p.y),diamond);
  else if (style > 3.5 && style < 4.5) d = diamond;
  else if (style > 4.5) d = max(p.x,p.y);
  if (d > .62) return base;
  float m = vSeal.z;
  float line = 1.-smoothstep(.018,.053,abs(d-.547)*m);
  float arc = 1.-smoothstep(.022,.048,abs(d-.492)*m);
  vec3 gold = uFrozen>.5 ? vec3(.58,.8,.96) : vec3(.96,.62,.24);
  float fillet = max(arc,line*.65);
  float keep = .38+.62*smoothstep(.17,.76,wear);
  float turn = atan(xy.y,xy.x+.00001)*.159155;
  float trim = 1.-smoothstep(.024,.036,abs(d-.52));
  if (trim>.01 && uPaint.z>.5) {
    vec3 weave = frieze(turn * 13., (d-.49)/.06);
    base = mix(base,weave*.81,trim*keep*.83);
  }
  if (style < 1.5) {
    vec4 crest = roundel(xy);
    base = mix(base,crest.rgb * (.78 + .38*wear),crest.a*(.64+.27*keep));
  } else {
    float inner = 1.-smoothstep(.012,.043,abs(d-.388)*m);
    float spokes = step(.84,cos(turn*6.283185*16.)) * smoothstep(.38,.404,d)*(1.-smoothstep(.44,.46,d));
    float lozenge = abs(abs(p.x-p.y)+abs(d-.425)-.047);
    float accent = 1.-smoothstep(.004,.009,lozenge);
    fillet = max(fillet,max(.5*inner,max(.43*spokes,accent)));
    float rose = .129 + .018*cos(turn*6.283185*8.);
    fillet = max(fillet,.29*(1.-smoothstep(.004,.012,abs(r-rose))));
    base *= 1. - .2*smoothstep(.37,.42,d)*(1.-smoothstep(.53,.57,d));
  }
  return mix(base,gold,fillet*(.34+.52*keep));
}
void main() {
  vec3 N = normalize(vNormal);
  if (vWet < -0.5 && vWet > -1.5) {
    vec3 rim = rimOf(vUv, int(vAlt + 0.5));
    float d = rim.x * 3.0;
    vec2 w = vWorld.xz;
    float n1 = texture(uNoise, w*.092+uTime*vec2(.009,.012)).r;
    float n2 = texture(uNoise, w*.26+uTime*vec2(-.024,.017)).g;
    float shallow = exp(-vDeep*1.25);
    vec3 col = mix(vec3(.012,.052,.12),vec3(.012,.37,.46),clamp(shallow*.6 + n1*.44 + n2*.12,0.,1.));
    col += vec3(.11,.4,.46)*caustics(w)*(.24+shallow*.62);
    float edge = d-.56 + .15*(n2-.5) + .07*sin(w.x*3.+w.y*3.+uTime*2.);
    col += vec3(.36,.9,.93)*bandLine(edge,0.,.04)*(.3+n1);
    col += vec3(.1,.45,.5)*bandLine(edge,.22,.022)*n2;
    if (uFrozen>.5) {
      float floe = smoothstep(.57,.62,n1*.76+n2*.24);
      col = mix(col * vec3(1.45,.67,1.27) + vec3(.04,.02,.11), vec3(.49,.74,1.)*(.5+n2*.5), floe);
    }
    if (uRealm > .5 && uRealm < 1.5) {
      vec3 basalt = texture(uTide,w*.08 + .021*vec2(n1,n2) + uTime*vec2(.003,-.005)).rgb;
      float fire = (1.-smoothstep(.015,.27,basalt.r))*.78 + smoothstep(.38,.8,n1)*.65;
      col = mix(vec3(.076,.011,.024),vec3(.83,.055,.012),n1);
      col += vec3(1.35,.23,.008)*fire + vec3(1.,.68,.08)*smoothstep(.89,1.3,fire);
      col *= .67 + .4*n2;
    } else if (uRealm>1.5) {
      float vein = caustics(w*.54 + vec2(.14,-.22)*uTime);
      col = mix(vec3(.028,.009,.084),vec3(.42,.035,.42),n1*n1);
      col += vec3(.42,.14,.57) * (vein*.21+shallow*.7+n2*n2*.15);
      col += vec3(.65,.19,.58)*bandLine(edge,0.,.055);
    }
    if (d >= .46) {
      // Keep the relief beneath the animated surface. A slight tilt breaks
      // symmetry across the mirrored page without stretching the painting.
      vec2 panel = vec2(mod(uPaint.w, 2.),floor(uPaint.w * .5));
      vec2 q = mat2(.983,.184,-.184,.983)*w*.031 + vec2(.123,.313);
      q += (.5-vec2(n1,n2)) * (uFrozen>.5 ? .0009 : .0045);
      vec2 bed = abs(fract(q)*2.-1.)*.981+.009;
      vec4 art = texture(uDepths,(panel+bed)*.5);
      vec3 backing = art.rgb * (1.2+.18*n1);
      if (uRealm>.5 && uRealm<1.5) backing += vec3(.38,.17,.01)*art.r*art.r*(.45+n2);
      else backing += .075*col+.075*caustics(w);
      col = mix(col,backing,art.a*(.63+.26*smoothstep(.47,1.3,d)));
    }
    if (d < .46) {
      float along = abs(rim.y)>.85 ? w.y : w.x;
      float cut = smoothstep(.0,.032,abs(fract(along/1.5+.5)-.5));
      col = mix(vec3(.13,.23,.31),vec3(.45,.62,.64),n1*.74+n2*.3);
      col *= .52+.48*cut;
      if(uRealm>.5) col *= uRealm<1.5 ? vec3(.83,.32,.34) : vec3(.52,.58,.83);
      if (uPaint.z > .5) col = mix(col,frieze(along/2.24,d/.46),.86);
      col = mix(col,vec3(.96,.68,.26),bandLine(d,.044,.023)+bandLine(d,.421,.013));
    }
    col += dynLight(vWorld,N,0.)*.14;
    if (uMood > .5) {
      // Flooded rock around the rooms sinks into the dark the further it is from a room; the stone
      // lip on top of the wall stays a little lighter so the room's outline still reads.
      col *= (uSea+.05) * mix(1., .57, smoothstep(.35, 2.6, vDeep));
      if (d < .46) col *= 1.35;
    }
    gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
    return;
  }
  bool btop = vWet < -1.5;
  int bm = btop ? int(vAlt + 0.5) : 0;
  bool turned = (bm & 256) != 0;
  vec2 tuv = turned ? vec2(vUv.y, 1.0 - vUv.x) : vUv;
  vec3 albedo = texture(uTex, vec3(tuv, vLayer)).rgb;
  vec3 raw = albedo;
  vec4 lm = texture(uLight, (vWorld.xz + N.xz * 0.26) / uLmSize);
  float sh = keyShadow(vWorld, N);
  vec3 Lt = lm.rgb * mix(uShadowK, 1.0, sh);
  float ao = lm.a;
  float patchK = 0.0;
  if (btop) {
    ao = mix(ao, 1.0, 0.75);
    albedo *= 0.88 + 0.24 * texture(uNoise, vWorld.xz * 0.077 + 0.31).g;
  } else if (N.y > 0.5) {
    vec2 w = vWorld.xz;
    float n1 = texture(uNoise, w * 0.021).r;
    float n2 = texture(uNoise, w * 0.077 + 0.31).g;
    float n3 = texture(uNoise, w * 0.29 + 0.67).b;
    if (vAlt > -0.5) {
      float m = n1 * 0.72 + n2 * 0.28 + (n3 - 0.5) * 0.07;
      if (uPatchWet > 0.5) {
        vec2 bend = rippleSlope(w) * 0.05;
        patchK = smoothstep(uPatch, uPatch + 0.004, m);
        float depth = smoothstep(uPatch + 0.004, uPatch + 0.1, m);
        float damp = smoothstep(uPatch - 0.035, uPatch, m) * (1.0 - patchK);
        if (patchK > 0.0) {
          vec3 under = texture(uTex, vec3(vUv + bend * 0.6, vLayer)).rgb * vec3(0.42, 0.52, 0.52);
          vec3 deep = texture(uTex, vec3(vUv + vec2(0.37, 0.61) + bend, vAlt)).rgb;
          albedo = mix(albedo, mix(under, deep, depth), patchK);
          albedo *= 1.0 + 0.5 * patchK * (1.0 - smoothstep(uPatch + 0.004, uPatch + 0.009, m));
        }
        albedo *= 1.0 - 0.3 * damp;
      } else {
        patchK = smoothstep(uPatch, uPatch + 0.03, m);
        if (patchK > 0.0) albedo = mix(albedo, texture(uTex, vec3(vUv + vec2(0.37, 0.61), vAlt)).rgb, patchK);
        albedo *= 1.0 - 0.35 * smoothstep(0.0, 0.5, patchK) * smoothstep(1.0, 0.5, patchK);
      }
    }
    float g = clamp(smoothstep(0.45, 0.85, n1 * 0.5 + n2 * 0.35 + n3 * 0.15) * 0.75 + (1.0 - ao) * 0.9, 0.0, 1.0);
    albedo *= mix(vec3(1.0), uGrime, g);
    albedo *= 0.9 + 0.2 * n2;
    float l = dot(albedo, vec3(0.3, 0.55, 0.15));
    albedo = mix(vec3(l), albedo, 0.88 + 0.24 * n1);
  } else if (N.y > -0.5) {
    float nw = texture(uNoise, vec2(vWorld.x + vWorld.z, vWorld.y * 1.7) * 0.083).g;
    albedo *= 0.9 + 0.2 * nw;
  }
  vec3 Np = N;
  if (N.y > -0.5) {
    vec3 T = N.y > 0.5 ? (turned ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)) : normalize(cross(vec3(0.0, 1.0, 0.0), N));
    vec3 B = N.y > 0.5 ? (turned ? vec3(-1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0)) : vec3(0.0, 1.0, 0.0);
    float e = max(1.5 / 1024.0, length(fwidth(tuv)) * 0.7);
    float h0 = lumi(raw);
    float hu = lumi(texture(uTex, vec3(tuv + vec2(e, 0.0), vLayer)).rgb);
    float hv = lumi(texture(uTex, vec3(tuv + vec2(0.0, e), vLayer)).rgb);
    float k = uBump * (1.0 - patchK) * (1.5 / 1024.0) / e;
    Np = normalize(N - k * ((hu - h0) * T + (hv - h0) * B));
    Lt *= clamp(1.0 + uRelief * (dot(Np, uKeyDir) - dot(N, uKeyDir)), 0.55, 1.45);
  }
  float waterK = 0.0;
  if (N.y > 0.5 && !btop) {
    float n0 = texture(uNoise, vWorld.xz * 0.045).r;
    waterK = vWet > 0.99 ? 1.0 : max(smoothstep(0.45, 0.6, n0) * max(vWet, 0.0), patchK * uPatchWet);
  }
  vec2 slope = waterK > 0.01 ? rippleSlope(vWorld.xz) : vec2(0.0);
  if (waterK > 0.01) Np = normalize(mix(Np, normalize(vec3(-slope.x, 1.0, -slope.y)), waterK));
  if (abs(N.y) < 0.5) {
    float y = vWorld.y;
    float k = mix(0.6, 1.0, smoothstep(0.0, 1.1, y));
    k *= 1.0 - 0.5 * smoothstep(3.2, max(vCeil, 3.3), y) * step(3.6, vCeil);
    k *= 1.0 - 0.3 * smoothstep(vCeil - 0.7, vCeil, y);
    Lt *= k * uWallLift;
    ao = mix(1.0, ao, 0.3);
  } else if (N.y < -0.5) {
    Lt *= 0.5;
  }
  vec3 light = band(Lt + uAmbient * (0.6 + 0.4 * ao));
  vec3 dynL = dynLight(vWorld, Np, 0.0);
  light += dynL;
  vec3 col = albedo * light * mix(0.6, 1.0, ao);
  vec3 V = normalize(cameraPosition - vWorld);
  float gloss = (N.y > 0.5 ? 0.22 : 0.1) + 0.6 * waterK;
  float shine = mix(18.0, 60.0, waterK);
  col += pow(max(dot(Np, normalize(uKeyDir + V)), 0.0), shine) * gloss * sh * (Lt * 0.8 + uAmbient);
  col += dynGlint(vWorld, Np, V, shine * 1.5) * gloss * 1.6;
  if (btop) {
    float d = rimOf(vUv, bm & 255).x * 3.0;
    col *= 1.0 + 0.55 * (1.0 - smoothstep(0.03, 0.06, d));
    col *= 1.0 - 0.28 * (smoothstep(0.075, 0.09, d) - smoothstep(0.11, 0.13, d));
  }

  if (N.y > 0.5 && uReflOn > 0.5) {
    float wet = vWet;
    float puddle = waterK;
    if (puddle > 0.01) {
      vec2 rip = slope * (wet > 0.99 ? 0.07 : 0.025) * uRipple;
      vec4 rp = uReflMat * vec4(vWorld, 1.0);
      vec3 refl = texture(uRefl, rp.xy / rp.w + rip).rgb;
      vec3 V = normalize(cameraPosition - vWorld);
      float fres = 0.3 + 0.7 * pow(1.0 - max(V.y, 0.0), 3.0);
      float k = puddle * fres * (wet > 0.99 ? 0.85 : 0.7);
      col = mix(col, col * 0.3 + refl * 0.95, k);
    }
  }
  if (vLayer == 6.) {
    // Bronze double gates. The same crest is carried from the floor to the lintel.
    vec2 uv = vUv - .5;
    vec2 border = .5 - abs(uv);
    float edge = min(border.x,border.y);
    vec3 bronze = vec3(.94,.57,.16);
    vec3 enamel = uRealm < .5 ? vec3(.028,.16,.19) : uRealm < 1.5 ? vec3(.24,.046,.028) : vec3(.11,.07,.23);
    float relief = step(.52,fract(uv.x*16.))*.18;
    col = enamel * (.6+relief+texture(uNoise,vUv*1.9).r*.5);
    float trim = bandLine(edge,.042,.02) + bandLine(edge,.105,.009) + bandLine(abs(uv.x),.018,.008);
    col = mix(col,bronze,clamp(trim,0.,1.));
    if (uPaint.z > .5 && edge < .104) {
      vec2 t = border.x < border.y ? vec2(uv.y,border.x) : vec2(uv.x,border.y);
      col = mix(col,frieze(t.x*2.,t.y*9.8),.85);
    }
    vec4 motif = roundel(uv*vec2(1.5,-1.5));
    col = mix(col,motif.rgb,motif.a * (1.-smoothstep(.32,.34,length(uv))));
    col *= .82 + .28*sin(vUv.y*3.14);
  } else if (N.y > .5 && !btop) {
    vec2 w = vWorld.xz;
    float wet = max(waterK,.17);
    vec2 flow = rippleSlope(w*.64);
    float rays = caustics(w + flow*.23);
    vec3 frost = texture(uTide,w*.052 + .003*sin(w.yx*4.)).rgb;
    frost.g = mix(.5, frost.g, smoothstep(.0, .16, frost.r));
    float veins = 1.-smoothstep(.006,.052,frost.r);
    float surf = texture(uNoise,w*.095+flow*.13+uTime*.009).g;
    float marble = texture(uNoise,w*.057).r;
    vec2 tile = abs(fract(w/1.5)-.5);
    float grout = smoothstep(.478,.496,max(tile.x,tile.y));
    col = mix(col,vec3(lumi(col)) * vec3(.32,.82,.95),.55);
    col = col * (1.-wet*.35) + vec3(.005,.23,.32)*wet*(.45+surf);
    col += vec3(.0,.08,.11)*(.4+marble);
    col *= 1.-grout*.21;
    if (uFrozen>.5) {
      float snow = smoothstep(.54,.78,marble*.5+surf*.36+frost.b*.14);
      vec3 shelf = mix(vec3(.115,.245,.59),vec3(.48,.71,.98),frost.g*.48+marble*.53);
      shelf = mix(shelf,vec3(.78,.91,1.),snow*.73);
      col = mix(col,shelf,.86);
      col += vec3(.47,.58,.73)*veins*(.4+surf);
      rays *= .25;
    }
    if (uRealm>.5) {
      vec3 slabs = texture(uTide, w*.087+.004*sin(w.yx*3.)).rgb;
      // The per-cell tone (g) jumps at cell borders and the 256 px texture magnifies that jump into
      // stair steps; fade it to neutral near each border (r = distance to the edge) so cells blend.
      slabs.g = mix(.5, slabs.g, smoothstep(.0, .16, slabs.r));
      float crack = 1.-smoothstep(.0,.032,slabs.r);
      float seam = max(crack,grout*.44);
      float pool = smoothstep(.59,.78,marble*.57+slabs.g*.43);
      float lum = clamp(lumi(col),.07,.54);
      if(uRealm < 1.5) {
        col = mix(vec3(.046,.022,.044),vec3(.29,.127,.106),slabs.g*.45+lum+surf*.23);
        col *= .74 + .51*marble + .15*surf;
        col += vec3(.88,.155,.01)*seam*(.1+.9*pool)*(.38+.52*surf);
        col += vec3(.31,.088,.0)*wet*pool*.44;
      } else {
        col = mix(vec3(.068,.042,.14),vec3(.18,.32,.36),lum+.46*slabs.g);
        col = mix(col,vec3(.046,.225,.176),pool*.77);
        col *= .81+.46*marble;
        col += vec3(.16,.65,.39)*seam*(.15+pool*.42);
        col += vec3(.22,.042,.22)*pow(surf,3.);
      }
      rays = 0.;
    }
    // Irregular courses of stone, a different painting per realm. A low-frequency
    // offset breaks bilateral seams without making the pavement swim with time.
    if (uPaint.x > .5) {
      vec2 bed = w * .132 + vec2(.217,.431) + .043*texture(uNoise,w*.052).rg;
      vec3 paint = texture(uPaving,bed).rgb;
      float patina = .8+.32*marble;
      if (uRealm < .5 && uFrozen < .5) {
        paint *= vec3(.85,1.04,1.16);
        paint += vec3(.008,.04,.082)*(.32+wet);
        paint += vec3(.018,.04,.048)*surf;
      } else if (uRealm>.5 && uRealm<1.5) {
        paint *= vec3(1.04,.97,.97);
        paint += vec3(.42,.077,.006)*smoothstep(.44,.69,paint.r)*(.34+.28*surf);
      } else if (uRealm>1.5) {
        paint *= vec3(1.,.98,1.08);
        paint += vec3(.025,.046,.016)*smoothstep(.44,.6,marble);
      }
      paint *= patina;
      // The dynamic direct light, contact shadows, reflections and frost cracks
      // still reach the painted stone. Avoid washing out the slab bevels.
      col = mix(col,paint,uFrozen>.5 ? .64 : .79);
      col += dynL * (.13+.17*lumi(paint));
      col += vec3(.1,.18,.22)*veins*step(.5,uFrozen);
    }
    col = courtInlay(col,flow*.009*wet*step(uRealm,.5),marble);
    col += vec3(.14,.38,.35) * rays * (.21+.36*wet) * (.43+surf);
    for (int i=0;i<3;i++) {
      vec4 wake = uWakes[i];
      if (wake.w<.5) continue;
      float d = length(w-wake.xy+flow*.25);
      float wave = fract(d*1.65-uTime*(.75+wake.z*.53));
      float ring = (1.-smoothstep(.02,.13,abs(wave-.5))) * (1.-smoothstep(.24,1.2+wake.z*1.2,d));
      col += vec3(.34,.77,.8) * ring * (.39+wake.z*.46);
    }
  } else if (btop || (abs(N.y)<.5 && vLayer != 6.)) {
    vec3 w = vWorld;
    float patina = texture(uNoise,w.xz*.155+w.y*.09).r;
    vec3 stone = mix(vec3(.17,.29,.36),vec3(.53,.69,.7),patina);
    vec3 ore = vec3(.96,.65,.24);
    if(uRealm>.5) {
      stone *= uRealm<1.5 ? vec3(.79,.32,.29) : vec3(.49,.53,.74);
      ore = uRealm<1.5 ? vec3(1.25,.39,.028) : vec3(.82,.69,.33);
    }
    if (btop) {
      float edge = rimOf(vUv,bm & 255).x * 3.;
      stone *= .76+.3*patina;
      if (uPaint.x > .5) stone *= .49 + 1.47 * texture(uPaving,w.xz*.24).rgb;
      stone = mix(stone,ore,bandLine(edge,.2,.04)+bandLine(edge,.37,.017));
    } else {
      float along = (w.x+w.z)*1.333;
      float relief = step(.55,fract(along));
      stone *= .67 + .11*relief;
      if (uMood > .5) {
        // water stains running down the taller faces from the coping
        float streak = texture(uNoise, vec2((w.x+w.z)*.41, w.y*.035 + .37)).g;
        stone *= mix(1., .72 + .42*streak, smoothstep(.2, 1.3, w.y));
      }
      if (uPaint.x > .5) stone *= .6 + 1.14*texture(uPaving,vec2((w.x+w.z)*.18,w.y*.19)).rgb;
      if (uPaint.z > .5 && w.y > .42 && w.y < 1.38)
        stone = mix(stone,frieze((w.x+w.z)*.256,1.-(w.y-.42)/.96)*1.12,.91);
      stone = mix(stone,ore,bandLine(w.y,.42,.032) + bandLine(w.y,.24,.016) + bandLine(w.y,1.36,.027));
    }
    col = mix(vec3(lumi(col)),stone,.76);
    col += vec3(.08,.24,.29)*caustics(w.xz+w.y*.6)*.5;
    if (uFrozen>.5) col = mix(col, vec3(.53,.76,1.), btop ? .49 : .24);
  }
  if (uMood > .5 && vLayer != 6.) {
    // Dungeon mood: baked lamps and live lights keep their pools, everything else falls toward
    // uPoolLo, and floors darken toward walls and corners (the lightmap's AO carries the wall falloff).
    float pool = smoothstep(.06, .85, lumi(lm.rgb) + lumi(dynL) * .8);
    float k = mix(uPoolLo, 1., pool);
    // The top-down floor and wall paint strip most of the lamp colour; give it back inside the pools
    // (same luminance, the lamp's hue) so warm braziers and cold crystals read as coloured light.
    vec3 lamp = lm.rgb + dynL * .6;
    vec3 tint = lamp / max(lumi(lamp), 1e-3);
    col = mix(col, lumi(col) * min(tint, vec3(2.4)), .38 * pool);
    if (N.y > .5 && !btop) {
      k *= mix(1., ao, uEdge);
      // ember realm: the lava beyond the walls spills a low, slowly breathing glow over the room edge
      if (uRealm > .5 && uRealm < 1.5)
        col += vec3(.5, .11, .02) * (1. - ao) * (.3 + .08 * sin(uTime * 1.3 + vWorld.x * .7 + vWorld.z * .5)) / max(k, .2);
    }
    else if (abs(N.y) < .5) {
      // contact shadow where the wall meets the floor; tall faces fade toward the dark above
      k *= mix(.38, 1., smoothstep(.0, .75, vWorld.y));
      k *= 1. - .35 * smoothstep(.9, 2.4, vWorld.y);
    }
    col *= k;
  }
  gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
}
`;

export const PROP_VERT = `
attribute float layer;
attribute vec4 tint;
attribute vec4 edge;
attribute float glow;
varying vec2 vUv;
varying float vLayer;
varying vec4 vTint;
varying vec4 vEdge;
varying float vGlow;
varying vec3 vWorld;
varying vec3 vNormal;
void main() {
  vUv = uv;
  vLayer = layer;
  vTint = tint;
  vEdge = edge;
  vGlow = glow;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vNormal = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const PROP_FRAG = `
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uTex;
uniform float uFrozen;
uniform float uTime;
uniform float uInk;
varying vec2 vUv;
varying float vLayer;
varying vec4 vTint;
varying vec4 vEdge;
varying float vGlow;
varying vec3 vWorld;
varying vec3 vNormal;
${LIGHT_COMMON}
${SHADOW_COMMON}
void main() {
#ifdef SHARD
  if (vWorld.y < -0.003) discard;
#endif
  vec3 tex = texture(uTex, vec3(vUv, vLayer)).rgb;
  float lum = dot(tex, vec3(0.3, 0.55, 0.15));
  vec3 alb = vTint.a > 1.5 ? vTint.rgb : mix(tex * vTint.rgb, lum * vTint.rgb * 2.0, vTint.a);
  vec3 N = normalize(vNormal);
  vec4 lm = texture(uLight, (vWorld.xz + N.xz * 0.3) / uLmSize);
#ifdef SHARD
  if (!gl_FrontFacing) {
    gl_FragColor = vec4(applyFog(alb * 0.2 * (lm.rgb + uAmbient), vWorld), 1.0);
    return;
  }
#endif
  float k = mix(0.62, 1.0, smoothstep(0.0, 1.2, vWorld.y));
  k *= N.y > 0.5 ? 1.12 : (N.y < -0.5 ? 0.5 : 0.92 + 0.08 * N.x);
  vec3 light = band(lm.rgb * k * mix(uShadowK, 1.0, keyShadow(vWorld, N)) + uAmbient * (0.7 + 0.3 * lm.a));
  light += dynLight(vWorld, N, 0.0);
  vec3 col = alb * light;
  float dE = min(min(vEdge.x, 1.0 - vEdge.x) * vEdge.z, min(vEdge.y, 1.0 - vEdge.y) * vEdge.w);
  float aa = fwidth(dE);
  float far = length(vWorld - cameraPosition);
  float ink = (1.0 - smoothstep(0.012, 0.012 + aa * 1.5, dE)) * (1.0 - smoothstep(9.0, 24.0, far));
  col *= 1.0 - ink * uInk;
#ifndef SHARD
  if (vGlow > 0.0) {
    float hum = 0.95 + 0.05 * sin(uTime * 6.0 + vWorld.x * 2.3 + vWorld.z);
    col = mix(col, alb * 1.15 * hum, vGlow);
  }
  if (uFrozen>.5) {
    float rime = smoothstep(.45,1.5,vWorld.y + .55*N.y + .24*sin(vWorld.x*9.+vWorld.z*6.));
    col = mix(col,vec3(.37,.66,.98)*(.78+.26*N.y+lum*.33),rime*.57);
  }
#endif
  gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
}
`;

export const GLOW_VERT = `
attribute vec3 color;
varying vec3 vCol;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vCol = color;
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
export const GLOW_FRAG = `
precision highp float;
uniform vec3 uFog;
uniform float uFogDensity;
uniform float uGain;
varying vec3 vCol;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  float across = abs(vUv.y - 0.5) * 2.0;
  float along = min(vUv.x, 1.0 - vUv.x);
  float tube = smoothstep(0.62, 0.42, across) * smoothstep(0.0, 0.04, along);
  vec3 housing = vec3(0.16, 0.18, 0.18);
  vec3 col = mix(housing, vCol * uGain, tube);
  float d = length(vWorld - cameraPosition) * uFogDensity;
  col = mix(col, uFog, clamp(1.0 - exp(-d * d), 0.0, 1.0) * 0.7);
  gl_FragColor = vec4(col, 1.0);
}
`;

export const DECAL_VERT = `
attribute float glow;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vGlow;
void main() {
  vUv = uv;
  vGlow = glow;
  vNormal = normal;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
export const DECAL_FRAG = `
precision highp float;
uniform sampler2D uTex;
uniform float uTime;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vGlow;
${LIGHT_COMMON}
void main() {
  vec4 t = texture(uTex, vUv);
  if (t.a < 0.03) discard;
  vec3 col;
  if (vGlow > 0.5) {
    float hum = 0.94 + 0.06 * sin(uTime * 7.0 + vWorld.x * 3.1) * sin(uTime * 2.3 + vWorld.z);
    if (vGlow > 1.5) {
      float ph = fract(vGlow);
      float cyc = 4.5 + ph * 5.0;
      float burst = step(mod(uTime + ph * 37.0, cyc), 0.4);
      float on = step(0.42, fract(sin(floor(uTime * 17.0) * 12.9898 + ph * 78.233) * 43758.5453));
      hum *= mix(1.0, 0.12 + 0.88 * on, burst);
    }
    col = t.rgb * 1.25 * hum;
    float d = length(vWorld - cameraPosition) * uFogDensity * 0.8;
    col = mix(col, uFog, clamp(1.0 - exp(-d * d), 0.0, 1.0));
  } else {
    vec4 lm = texture(uLight, (vWorld.xz + vNormal.xz * 0.26) / uLmSize);
    vec3 light = band(lm.rgb + uAmbient) + dynLight(vWorld, normalize(vNormal), 0.0);
    col = applyFog(t.rgb * light, vWorld);
  }
  gl_FragColor = vec4(col, t.a);
}
`;

export const SPRITE_VERT = `
attribute vec3 iPos;
attribute vec4 iRect;
attribute vec4 iGeom;
attribute vec4 iFx;
attribute vec4 iTint;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
varying vec2 vUv;
varying vec3 vWorld;
varying vec4 vFx;
varying vec4 vTint;
void main() {
  vec2 c = position.xy;
  float right = (c.x - iGeom.z) * iGeom.x * iFx.z;
  float up = (iGeom.w - (1.0 - c.y)) * iGeom.y;
  vec3 upv = iTint.w > 0.5 ? uCamUp : vec3(0.0, 1.0, 0.0);
  vec3 wp = iPos + uCamRight * right + upv * up;
  vWorld = wp;
  vUv = vec2(mix(iRect.x, iRect.z, c.x), mix(iRect.y, iRect.w, c.y));
  vFx = iFx;
  vTint = iTint;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
export const SPRITE_FRAG = `
precision highp float;
uniform sampler2D uTex;
uniform float uMinLight;
varying vec2 vUv;
varying vec3 vWorld;
varying vec4 vFx;
varying vec4 vTint;
${LIGHT_COMMON}
${ACTOR_TONE}

vec4 bicubic(vec2 uv, vec2 size) {
  vec2 sp = uv * size;
  vec2 p1 = floor(sp - 0.5) + 0.5;
  vec2 f = sp - p1;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 p0 = (p1 - 1.0) / size;
  vec2 p3 = (p1 + 2.0) / size;
  vec2 p12 = (p1 + w2 / w12) / size;
  vec4 c = vec4(0.0);
  c += textureLod(uTex, vec2(p0.x, p0.y), 0.0) * w0.x * w0.y;
  c += textureLod(uTex, vec2(p12.x, p0.y), 0.0) * w12.x * w0.y;
  c += textureLod(uTex, vec2(p3.x, p0.y), 0.0) * w3.x * w0.y;
  c += textureLod(uTex, vec2(p0.x, p12.y), 0.0) * w0.x * w12.y;
  c += textureLod(uTex, vec2(p12.x, p12.y), 0.0) * w12.x * w12.y;
  c += textureLod(uTex, vec2(p3.x, p12.y), 0.0) * w3.x * w12.y;
  c += textureLod(uTex, vec2(p0.x, p3.y), 0.0) * w0.x * w3.y;
  c += textureLod(uTex, vec2(p12.x, p3.y), 0.0) * w12.x * w3.y;
  c += textureLod(uTex, vec2(p3.x, p3.y), 0.0) * w3.x * w3.y;
  return clamp(c, 0.0, 1.0);
}

void main() {
  vec2 size = vec2(textureSize(uTex, 0));
  vec2 du = dFdx(vUv);
  vec2 dv = dFdy(vUv);
  float texels = max(length(du * size), length(dv * size));
  vec4 t = texels < 0.85 ? bicubic(vUv, size) : textureGrad(uTex, vUv, du * 0.8, dv * 0.8);
  float a = t.a * vFx.y;
  if (a < 0.08) discard;
  vec3 col = t.rgb;
  if (vFx.w > 0.5) {
    vec4 lm = texture(uLight, vWorld.xz / uLmSize);
    float ground = mix(0.68, 1.0, smoothstep(0.0, 0.45, vWorld.y));
    vec3 light = band(lm.rgb * uLmActor * 1.15 + uAmbient * uAmbActor * 1.2) * ground;
    vec3 V = normalize(cameraPosition - vWorld);
    light += dynLight(vWorld, normalize(V + vec3(0.0, 0.3, 0.0)), 0.25);
    light = max(light, vec3(uMinLight));
    col = actorTone(col * light);
  }
  col *= vTint.rgb;
  col = mix(col, vec3(1.0, 0.97, 0.92), vFx.x);
  col = applyFog(col, vWorld);
  gl_FragColor = vec4(col, smoothstep(0.35, 0.65, a));
}
`;
export const FX_FRAG = `
precision highp float;
uniform sampler2D uTex;
varying vec2 vUv;
varying vec3 vWorld;
varying vec4 vFx;
varying vec4 vTint;
${LIGHT_COMMON}
void main() {
  vec4 t = texture(uTex, vUv);
  float a = t.a * vFx.y;
  if (a < 0.01) discard;
  vec3 col = t.rgb * vTint.rgb;
  if (vFx.w > 0.5) {
    vec4 lm = texture(uLight, vWorld.xz / uLmSize);
    col *= max(band(lm.rgb + uAmbient * 1.2) + dynLight(vWorld, vec3(0.0), 1.0), vec3(0.12));
  }
  col = applyFog(col, vWorld);
  gl_FragColor = vec4(col, a);
}
`;

export const LINE_VERT = `
attribute vec4 lCol;
attribute vec2 lSoft;
varying vec4 vCol;
varying vec2 vSoft;
void main() {
  vCol = lCol;
  vSoft = lSoft;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;
export const LINE_FRAG = `
precision highp float;
varying vec4 vCol;
varying vec2 vSoft;
void main() {
  float e = 1.0 - abs(vSoft.x);
  gl_FragColor = vec4(vCol.rgb, vCol.a * mix(1.0, e * e, vSoft.y));
}
`;

export const FS_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const BRIGHT_FRAG = `
precision highp float;
uniform sampler2D uScene;
uniform float uThreshold;
varying vec2 vUv;
void main() {
  vec3 c = texture(uScene, vUv).rgb;
  float l = max(c.r, max(c.g, c.b));
  float k = smoothstep(uThreshold, uThreshold + 0.6, l);
  gl_FragColor = vec4(c * k, 1.0);
}
`;

export const BLUR_FRAG = `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 s = texture(uTex, vUv).rgb * 0.227;
  s += texture(uTex, vUv + uDir * 1.385).rgb * 0.316;
  s += texture(uTex, vUv - uDir * 1.385).rgb * 0.316;
  s += texture(uTex, vUv + uDir * 3.23).rgb * 0.07;
  s += texture(uTex, vUv - uDir * 3.23).rgb * 0.07;
  gl_FragColor = vec4(s, 1.0);
}
`;

const VIEW_POS = `
uniform sampler2D uDepth;
uniform mat4 uProjInv;
vec3 viewPos(vec2 uv) {
  float d = textureLod(uDepth, uv, 0.0).r;
  vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
`;

export const AO_FRAG = `
precision highp float;
${VIEW_POS}
uniform vec2 uTexel;
uniform float uRadius;
uniform float uProjScale;
uniform float uIntensity;
varying vec2 vUv;
float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec2 uv = (floor(vUv / uTexel - 0.5) + 0.5) * uTexel;
  if (texture(uDepth, uv).r >= 1.0) {
    gl_FragColor = vec4(1.0);
    return;
  }
  vec3 P = viewPos(uv);
  vec3 a1 = viewPos(uv + vec2(uTexel.x, 0.0)) - P;
  vec3 a0 = P - viewPos(uv - vec2(uTexel.x, 0.0));
  vec3 b1 = viewPos(uv + vec2(0.0, uTexel.y)) - P;
  vec3 b0 = P - viewPos(uv - vec2(0.0, uTexel.y));
  vec3 N = normalize(cross(abs(a1.z) < abs(a0.z) ? a1 : a0, abs(b1.z) < abs(b0.z) ? b1 : b0));
  float rPx = uProjScale * uRadius / max(-P.z, 0.1);
  float spin = hash12(gl_FragCoord.xy) * 6.2831853;
  float sum = 0.0;
  float R2 = uRadius * uRadius;
  for (int i = 0; i < 12; i++) {
    float t = (float(i) + 0.5) / 12.0;
    float th = t * 7.0 * 6.2831853 + spin;
    vec3 Q = viewPos(uv + vec2(cos(th), sin(th)) * (t * rPx) * uTexel);
    vec3 v = Q - P;
    float vv = dot(v, v);
    float f = max(R2 - vv, 0.0);
    sum += f * f * f * max((dot(v, N) - 0.0015 * -P.z) / (vv + 0.01), 0.0);
  }
  float ao = max(0.0, 1.0 - sum * uIntensity * 5.0 / (R2 * R2 * R2 * 12.0));
  gl_FragColor = vec4(ao, 0.0, 0.0, 1.0);
}
`;

export const AO_BLUR_FRAG = `
precision highp float;
${VIEW_POS}
uniform sampler2D uAO;
uniform vec2 uDir;
uniform vec2 uTexel;
varying vec2 vUv;
float zAt(vec2 uv) {
  return viewPos((floor(uv / uTexel - 0.5) + 0.5) * uTexel).z;
}
void main() {
  float z0 = zAt(vUv);
  float acc = 0.0;
  float wsum = 0.0;
  for (int i = -4; i <= 4; i++) {
    vec2 uv = vUv + uDir * float(i);
    float z = zAt(uv);
    float w = exp(-float(i * i) / 8.0) * max(0.0, 1.0 - abs(z - z0) * 6.0 / max(-z0, 0.5));
    acc += textureLod(uAO, uv, 0.0).r * w;
    wsum += w;
  }
  gl_FragColor = vec4(acc / max(wsum, 1e-4), 0.0, 0.0, 1.0);
}
`;

export const POST_FRAG = `
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uBloom2;
uniform vec2 uRes;
uniform float uFrame;
uniform float uBloomK;
uniform vec3 uLift;
uniform vec3 uGain;
uniform float uSat;
uniform float uFade;
uniform vec4 uFlash;
uniform float uHurt;
uniform vec2 uHurtDir;
uniform float uGrain;
uniform sampler2D uAO;
uniform float uAOK;
uniform float uInkK;
uniform float uSharp;
uniform vec2 uTexel;
uniform float uDebug;
uniform float uMist;
uniform float uMistTop;
uniform vec3 uMistCol;
uniform mat4 uViewInv;
uniform sampler2D uLight;
uniform vec2 uLmSize;
uniform vec3 uAmbient;
uniform sampler2D uNoise;
uniform float uTime;
uniform float uExpo;
uniform float uVig;
uniform vec3 uVigR;
uniform float uBright;
${VIEW_POS}
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(443.897, 441.423));
  p += dot(p, p.yx + 19.19);
  return fract((p.x + p.y) * p.x);
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
void main() {
  vec2 uv = vUv;
  vec2 c = uv - 0.5;
  float r2 = dot(c, c);
  vec2 ca = c * r2 * 0.0065;
  vec3 col;
  col.r = texture(uScene, uv + ca).r;
  col.g = texture(uScene, uv).g;
  col.b = texture(uScene, uv - ca).b;
  if (uSharp > 0.0) {
    vec3 n0 = texture(uScene, uv + vec2(uTexel.x, 0.0)).rgb;
    vec3 n1 = texture(uScene, uv - vec2(uTexel.x, 0.0)).rgb;
    vec3 n2 = texture(uScene, uv + vec2(0.0, uTexel.y)).rgb;
    vec3 n3 = texture(uScene, uv - vec2(0.0, uTexel.y)).rgb;
    vec3 lo = min(min(n0, n1), min(n2, n3));
    vec3 hi = max(max(n0, n1), max(n2, n3));
    col = clamp(col + (col - (n0 + n1 + n2 + n3) * 0.25) * uSharp, min(lo, col), max(hi, col));
  }
  if (uMist > 0.0 && texture(uDepth, uv).r < 1.0) {
    vec3 W = (uViewInv * vec4(viewPos(uv), 1.0)).xyz;
    vec3 cam = (uViewInv * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float top = uMistTop;
    if (W.y < top) {
      vec3 ray = W - cam;
      float inLayer = (top - W.y) / max(-ray.y / length(ray), 0.15);
      vec2 q = W.xz * 0.055 + uTime * vec2(0.011, 0.006);
      float n = texture(uNoise, q).r * 0.6 + texture(uNoise, q * 2.7 + uTime * vec2(-0.009, 0.012)).g * 0.4;
      float dens = uMist * (0.08 + 0.5 * smoothstep(0.4, 0.85, n));
      float a = 1.0 - exp(-dens * inLayer);
      vec3 lit = texture(uLight, W.xz / uLmSize).rgb * 0.5 + uAmbient * 1.6;
      col = mix(col, lit * uMistCol, clamp(a, 0.0, 0.3));
    }
  }
  float l0 = dot(col, vec3(0.299, 0.587, 0.114));
  if (uAOK > 0.0) {
    float ao = texture(uAO, uv).r;
    col *= mix(1.0, ao, uAOK * (1.0 - smoothstep(0.9, 2.2, l0)));
  }
  if (uInkK > 0.0) {
    float z0 = -viewPos(uv).z;
    float zl = -viewPos(uv - vec2(uTexel.x, 0.0)).z;
    float zr = -viewPos(uv + vec2(uTexel.x, 0.0)).z;
    float zu = -viewPos(uv + vec2(0.0, uTexel.y)).z;
    float zd = -viewPos(uv - vec2(0.0, uTexel.y)).z;
    float jump = (max(max(zl, zr), max(zu, zd)) - z0) / z0;
    col *= 1.0 - uInkK * smoothstep(0.018, 0.04, jump) * step(texture(uDepth, uv).r, 0.9999);
  }
  col += (texture(uBloom, uv).rgb * 0.6 + texture(uBloom2, uv).rgb * 0.4) * uBloomK;
  // Dungeon exposure: the dark mood dims mid and low tones, but bright emissives (bullets, telegraphs,
  // glows, pickups) keep their full strength so they still pop against the darker floor.
  float pk = max(col.r, max(col.g, col.b));
  col *= mix(uExpo, max(uExpo, 1.0), smoothstep(0.8, 1.6, pk));
  col = mix(col / (1.0 + col * 0.22) * 1.12, aces(col * 0.9), 0.65);
  col = uLift + col * (uGain - uLift);
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, uSat);
  float side = 0.6 + 0.8 * max(0.0, dot(c * inversesqrt(max(r2, 1e-5)), uHurtDir));
  col = mix(col, col * vec3(1.25, 0.45, 0.4) + vec3(0.06, 0.0, 0.0), clamp(uHurt * side, 0.0, 1.0) * smoothstep(0.08, 0.5, r2));
  // uVigR: vignette start and end (r2), and how much of it bright pixels are spared (dungeon mood only)
  col *= 1.0 - uVig * smoothstep(uVigR.x, uVigR.y, r2) * (1.0 - uVigR.z * smoothstep(0.85, 1.6, pk));
  // Player Brightness: a gamma lift, so shadows open up while glows do not clip.
  col = pow(max(col, 0.0), vec3(uBright));
  float g = hash(uv * uRes + fract(uFrame * 0.6180339) * 100.0) - 0.5;
  col += g * uGrain * (0.6 + 0.6 * (1.0 - clamp(l, 0.0, 1.0)));
  col = mix(col, uFlash.rgb, uFlash.a);
  col *= uFade;
  if (uDebug > 0.5) {
    float z0 = -viewPos(uv).z;
    float jump = (max(max(-viewPos(uv - vec2(uTexel.x, 0.0)).z, -viewPos(uv + vec2(uTexel.x, 0.0)).z), max(-viewPos(uv + vec2(0.0, uTexel.y)).z, -viewPos(uv - vec2(0.0, uTexel.y)).z)) - z0) / z0;
    vec3 P = viewPos(uv);
    vec3 nx = viewPos(uv + vec2(uTexel.x, 0.0)) - P;
    vec3 ny = viewPos(uv + vec2(0.0, uTexel.y)) - P;
    col = uDebug < 1.5 ? vec3(texture(uAO, uv).r) : uDebug < 2.5 ? vec3(1.0 - smoothstep(0.018, 0.04, jump))
      : uDebug < 3.5 ? vec3(fract(-P.z * 4.0)) : normalize(cross(nx, ny)) * 0.5 + 0.5;
  }
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
