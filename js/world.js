// Loads a design's baked model and turns it into something to look at.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// AgX with the same punchy contrast as the photographs.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `uniform float uEve; // white balance: 5900 K by day, 4900 K in the evening, like the photographs
  #ifdef LIVE_WB
    uniform vec3 uWhite; // the builder follows the light in the room instead
  #endif
  vec3 CustomToneMapping( vec3 color ) {
    #ifdef LIVE_WB
      color *= uWhite;
    #endif
    vec3 c = AgXToneMapping( color * mix( vec3( 0.945, 1.005, 1.114 ), vec3( 0.825, 1.011, 1.406 ), uEve ) );
    c = pow( max( c, 0.0 ), vec3( 1.16 ) ) * 1.05;
    float g = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    return clamp( mix( vec3( g ), c, 1.14 ), 0.0, 1.0 );
  }`,
);

export const light = {
  uNight: { value: 0 }, uEve: { value: 0 }, uM: { value: 6 }, uRef: { value: 0.4 }, uCut: { value: 1.32 }, uInk: { value: new THREE.Color('#122a33') }, uFill: { value: 0.3 },
};

const NIGHT_INK = new THREE.Color('#46636e');

const texCache = new Map();
const loader = new THREE.TextureLoader();
export function texture(name, { data = false, repeat = true, aniso = 6 } = {}) {
  const k = name + data;
  if (!texCache.has(k)) texCache.set(k, new Promise((ok) => { const ask = (i) => loader.load(`textures/${name}.webp`, (t) => {
    t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    ok(t);
  }, undefined, () => (i < 2 ? setTimeout(ask, 700 * (i + 1), i + 1) : ok(null))); ask(0); })); // asked again twice if it does not arrive
  return texCache.get(k);
}

// Streams the packed meshes, reporting real progress.
async function fetchBin(url, total, onBytes, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error('The 3D model did not load (' + res.status + ').');
  if (!self.DecompressionStream) throw new Error('This browser is too old for the 3D walkthrough. Updating it will fix that.');
  let got = 0;
  const count = new TransformStream({ transform(c, ctl) { got += c.byteLength; onBytes(got / total); ctl.enqueue(c); } });
  const out = res.body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(out).arrayBuffer());
}

const VERT_HEAD = `
#ifdef LM_TEX
  attribute vec2 aLm; varying vec2 vLm;
#else
  attribute vec4 aDay; attribute vec4 aNight; varying vec3 vBaked; uniform float uNight; uniform float uM;
  float gained( float g ) { return exp2( ( g - 1.0 ) * 10.0 ); }
#endif
#ifdef CUT
  varying vec3 vW;
#endif
`;
const FRAG_HEAD = `
uniform float uRef; uniform float uGloss;
#ifdef LM_TEX
  uniform sampler2D uDayMap; uniform sampler2D uNightMap; uniform sampler2D uGainMap; uniform float uNight; uniform float uM; varying vec2 vLm;
#else
  varying vec3 vBaked;
#endif
#ifdef CUT
  varying vec3 vW; uniform float uCut; uniform vec3 uInk; uniform float uFill;
#endif
`;

function patch(mat, cls, cut, maps, open, gloss) {
  mat.defines = { ...mat.defines, [cls === 'A' ? 'LM_TEX' : 'LM_VERT']: 1, ...(cut ? { CUT: 1 } : {}), ...(cut && !open ? { SOLID: 1 } : {}) };
  mat.customProgramCacheKey = () => cls + cut + open;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, light, maps, { uGloss: { value: gloss } });
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef LM_TEX
        vLm = aLm;
      #else
        vec3 d_ = aDay.rgb, n_ = aNight.rgb;
        vBaked = mix( d_ * d_ * gained( aDay.a ), n_ * n_ * gained( aNight.a ), uNight ) * uM;
      #endif
      #ifdef CUT
        vW = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
      #endif`);
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', `
        #ifdef CUT
          // the air-con ledge and the corridor outside go with the ceiling
          if ( vW.y > uCut || ( vW.z > 6.71 && vW.x > 1.6 && vW.x < 4.5 ) || vW.z > 9.3 || ( vW.z > 7.98 && vW.x > 10.0 ) ) discard;
          #ifdef SOLID
            // looking into a sliced wall or cupboard: fill it like a section drawing
            if ( ! gl_FrontFacing ) {
              gl_FragColor = linearToOutputTexel( vec4( uInk, 1.0 ) );
              return;
            }
          #endif
        #endif`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #ifdef LM_TEX
          vec3 d_ = texture2D( uDayMap, vLm ).rgb, n_ = texture2D( uNightMap, vLm ).rgb;
          vec2 g_ = exp2( ( texture2D( uGainMap, vLm ).rg - 1.0 ) * 10.0 ); // how bright this part of the map is
          vec3 baked = mix( d_ * d_ * g_.x, n_ * n_ * g_.y, uNight ) * uM;
        #else
          vec3 baked = vBaked;
        #endif
        #ifdef CUT
          // with the lid off, closed rooms get a little sky
          baked = max( baked, vec3( uFill ) * ( 0.55 + 0.45 * normal.y ) );
        #endif
        iblIrradiance = vec3( 0.0 ); irradiance = vec3( 0.0 );
        // reflections dim where little light reaches
        float seen = clamp( dot( baked, vec3( 0.3333 ) ) / uRef, 0.1, 1.35 );
        radiance *= seen * uGloss;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse += baked * material.diffuseColor;`);
  };
  return mat;
}

export class World {
  constructor(renderer, small) {
    this.renderer = renderer;
    this.small = small;
    this.scene = new THREE.Scene();
    this.pmrem = new THREE.PMREMGenerator(renderer);
    const blank = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
    this.blank = this.pmrem.fromCubemap(blank.texture).texture;
    this.scene.environment = this.blank;
    this.probes = new Map();
    this.version = 0;
    this.view = this.makeView();
    this.scene.add(this.view);
  }

  // The sea is far brighter than the room, so its brightness follows the eye.
  gain(g) { this.view.material.uniforms.uGain.value = g; }

  // The sea outside, on a cylinder 60 m across the water.
  makeView() {
    const g = new THREE.CylinderGeometry(60, 60, 80, 64, 1, true);
    const u = { uDayV: { value: null }, uNightV: { value: null }, uNight: light.uNight, uEve: light.uEve, uGain: { value: 1 } };
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: u, depthWrite: false,
      vertexShader: 'varying vec2 v; void main(){ v = vec2( 1.0 - uv.x, uv.y ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `uniform sampler2D uDayV, uNightV; uniform float uNight, uGain; varying vec2 v;
        void main(){ vec2 p = vec2( v.x * 2.0, v.y ); vec3 c = mix( texture2D( uDayV, p ).rgb * 0.95, texture2D( uNightV, p ).rgb * 0.5, uNight ) * uGain;
        gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(7, 6, 4.5);
    mesh.rotation.y = Math.PI;
    mesh.renderOrder = -1;
    Promise.all([texture('a_view_day'), texture('a_view_night')]).then(([d, n]) => { u.uDayV.value = d; u.uNightV.value = n; this.version++; });
    return mesh;
  }

  async load(key, onProgress, signal) {
    const data = await (await fetch(`models/${key}.json`, { signal })).json();
    let a = 0, b = 0;
    const tell = () => onProgress(Math.min(0.98, a * 0.7 + b * 0.3));
    const sfx = this.small ? '_s' : '';
    let done = 0;
    const lm = async (t, sfx) => {
      const tex = await new Promise((ok, no) => loader.load(`models/${key}_${t}${sfx}.webp`, ok, undefined, () => no(new Error('The light map did not load.'))));
      tex.colorSpace = THREE.NoColorSpace;
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      b = ++done / 3;
      tell();
      return tex;
    };
    const [bin, ...maps] = await Promise.all([fetchBin(`models/${key}.bin`, data.bytes, (f) => { a = f; tell(); }, signal), lm('day', sfx), lm('night', sfx), lm('gain', ''), MeshoptDecoder.ready]);
    if (signal?.aborted) throw new DOMException('', 'AbortError');
    this.build(data, bin, ...maps);
    onProgress(1);
    return data;
  }

  build(data, bin, day, night, gain) {
    this.clear();
    this.data = data;
    light.uM.value = data.M;
    const maps = { uDayMap: { value: day }, uNightMap: { value: night }, uGainMap: { value: gain } };
    this.maps = maps;
    const root = (this.root = new THREE.Group());
    const s = data.scale / 65535;
    this.groups = {};
    for (const it of data.interactive) {
      const g = new THREE.Group();
      g.position.set(...it.pivot);
      root.add(g);
      this.groups[it.id] = { obj: g, it, t: 0, goal: 0 };
    }
    this.meshes = [];
    this.mats = new Map();
    for (const c of data.chunks) {
      const idx = new Uint8Array(c.ni * 4);
      MeshoptDecoder.decodeGltfBuffer(idx, c.ni, 4, bin.subarray(c.i[0], c.i[0] + c.i[1]), 'TRIANGLES');
      const g = new THREE.BufferGeometry();
      const i32 = new Uint32Array(idx.buffer);
      g.setIndex(new THREE.BufferAttribute(c.nv < 65536 ? new Uint16Array(i32) : i32, 1));
      let cls = 'G';
      for (const [kind, stride, at, len] of c.s) {
        const raw = new Uint8Array(c.nv * stride);
        MeshoptDecoder.decodeGltfBuffer(raw, c.nv, stride, bin.subarray(at, at + len), 'ATTRIBUTES');
        if (kind === 'pos') g.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Uint16Array(raw.buffer), 4), 3, 0));
        else if (kind === 'nor') g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(raw.buffer), 4), 3, 0, true));
        else if (kind === 'uv') {
          const q = new Uint16Array(raw.buffer), f = new Float32Array(q.length);
          for (let i = 0; i < q.length; i++) f[i] = (q[i] / 65535) * c.uvs[i & 1] + c.uvo[i & 1];
          g.setAttribute('uv', new THREE.BufferAttribute(f, 2));
        } else if (kind === 'lm') { cls = 'A'; g.setAttribute('aLm', new THREE.BufferAttribute(new Uint16Array(raw.buffer), 2, true)); }
        else { cls = 'V'; g.setAttribute(kind === 'day' ? 'aDay' : 'aNight', new THREE.BufferAttribute(raw, 4, true)); }
      }
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(32768, 32768, 32768), 1e6);
      const mesh = new THREE.Mesh(g, this.material(c.m, cls, false));
      mesh.userData = { m: c.m, cls, ceiling: c.L === 1 };
      mesh.scale.setScalar(s);
      mesh.position.set(...data.lo);
      if (cls === 'G') mesh.renderOrder = 3;
      else if (mesh.material.transparent) mesh.renderOrder = 2;
      this.meshes.push(mesh);
      if (c.g) { mesh.position.sub(this.groups[c.g].obj.position); this.groups[c.g].obj.add(mesh); } else root.add(mesh);
    }
    this.scene.add(root);
    this.setNight(light.uNight.value);
  }

  material(name, cls, cut) {
    const k = name + cls + cut;
    if (this.mats.has(k)) return this.mats.get(k);
    const d = this.data.mats[name] ?? { c: '#cccccc' };
    let m;
    if (cls === 'G') {
      m = new THREE.MeshStandardMaterial({ color: '#f4fbfa', roughness: 0.02, transparent: true, opacity: 0.05, depthWrite: false, side: cut ? THREE.DoubleSide : THREE.FrontSide, envMapIntensity: 1.2 });
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uEve = light.uEve;
        if (cut) { sh.uniforms.uCut = light.uCut; sh.vertexShader = 'varying float vY;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = ( modelMatrix * vec4( position, 1.0 ) ).y;'); }
        sh.fragmentShader = (cut ? 'varying float vY; uniform float uCut;\n' : '') + sh.fragmentShader
          .replace('#include <clipping_planes_fragment>', cut ? 'if ( vY > uCut ) discard;' : '')
          .replace('#include <opaque_fragment>', 'diffuseColor.a = 0.035 + 0.55 * pow( 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 4.0 );\n#include <opaque_fragment>');
      };
      m.customProgramCacheKey = () => 'G' + cut;
    } else {
      const see = (d.o ?? 1) < 1;
      const P = d.cc || d.sheen ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
      m = new P({
        color: d.map ? '#ffffff' : d.c ?? '#cccccc', roughness: d.r ?? 0.6, metalness: d.m ?? 0,
        transparent: see, opacity: d.o ?? 1, side: d.ds || cut || see ? THREE.DoubleSide : THREE.FrontSide,
      });
      if (d.cc) { m.clearcoat = d.cc * 0.6; m.clearcoatRoughness = 0.1; }
      if (d.sheen) { m.sheen = 0.5; m.sheenRoughness = 0.4; m.sheenColor.set(d.c); }
      if (d.map) texture(d.map).then((t) => { m.map = t; if (d.emap) m.emissiveMap = t; m.needsUpdate = true; this.version++; });
      if (d.nor && !this.small) texture(d.nor, { data: true, aniso: 2 }).then((t) => { m.normalMap = t; m.normalScale.setScalar(d.ns ?? 0.5); m.needsUpdate = true; this.version++; });
      if (d.e) m.emissive.set(d.emap ? '#ffffff' : d.e);
      patch(m, cls, cut, this.maps, !!d.ds || see, name === 'screen' ? 0.06 : 1); // a TV seen from the side would mirror the walls
    }
    m.userData.d = d;
    m.userData.name = name;
    this.mats.set(k, m);
    return m;
  }

  setNight(k) {
    light.uNight.value = light.uEve.value = k;
    light.uFill.value = 0.3 - 0.24 * k;
    light.uInk.value.set('#122a33').lerp(NIGHT_INK, k);
    for (const m of this.mats?.values() ?? []) {
      const { d, name } = m.userData;
      if (!d.e) continue;
      const dim = name === 'screen' ? 0.05 : 1, a = (d.ei ?? 1) * 1.6, b = (d.ein ?? d.ei ?? 1) * 2.6;
      m.emissiveIntensity = (a + (b - a) * k) * dim;
    }
  }

  // What shiny things reflect: the room itself, captured once per room and time of day.
  probe(id, x, z, night) {
    const k = id + night;
    if (!this.probes.has(k)) {
      const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
      const cam = new THREE.CubeCamera(0.08, 100, rt);
      cam.position.set(x, 1.45, z);
      const env = this.scene.environment;
      this.scene.environment = this.blank;
      cam.update(this.renderer, this.scene);
      this.scene.environment = env;
      this.probes.set(k, this.pmrem.fromCubemap(rt.texture));
      rt.dispose();
    }
    this.scene.environment = this.probes.get(k).texture;
  }

  overview(on) {
    for (const m of this.meshes) {
      m.visible = !(on && m.userData.ceiling);
      m.material = this.material(m.userData.m, m.userData.cls, on);
    }
    this.view.visible = !on;
    this.setNight(light.uNight.value);
  }

  clear() {
    for (const p of this.probes.values()) p.dispose();
    this.probes.clear();
    if (!this.root) return;
    this.scene.remove(this.root);
    for (const m of this.meshes) m.geometry.dispose();
    for (const m of this.mats.values()) m.dispose();
    for (const t of Object.values(this.maps)) t.value.dispose();
    this.root = null;
    this.scene.environment = this.blank;
  }
}
