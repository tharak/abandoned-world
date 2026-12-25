// Collects coloured primitives and merges them into one mesh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);

export class Batch {
  constructor() { this.parts = []; }

  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, scale = null) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), scale ? new THREE.Vector3(...scale) : one);
    g.applyMatrix4(m4);
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts.push(g);
    return this;
  }

  // Sizes run along x, y (up), z. (x, z) is the centre, y the underside.
  box(w, h, d, color, x, y, z, ry = 0, rx = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, rx, ry, rz); }
  tube(r0, r1, h, color, x, y, z, sides = 10, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.CylinderGeometry(r1, r0, h, sides), color, x, y + h / 2, z, rx, ry, rz); }
  ball(r, color, x, y, z, scale, detail = 1) { return this.add(new THREE.IcosahedronGeometry(r, detail), color, x, y, z, 0, 0, 0, scale); }

  geometry() { return this.parts.length ? mergeGeometries(this.parts) : null; }

  mesh(material, { cast = true, receive = true } = {}) {
    const g = this.geometry();
    if (!g) return new THREE.Group();
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  }
}

// Adds dirt and wear in world space, so flat boxes stop looking flat.
export function grime(material, strength = 0.55, scale = 1) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 gw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          gw = instanceMatrix * gw;
        #endif
        vWorld = (modelMatrix * gw).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWorld;
        float gh(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float gn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(gh(i), gh(i + vec3(1,0,0)), f.x), mix(gh(i + vec3(0,1,0)), gh(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(gh(i + vec3(0,0,1)), gh(i + vec3(1,0,1)), f.x), mix(gh(i + vec3(0,1,1)), gh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 p = vWorld * ${scale.toFixed(2)};
          float n = gn(p * 1.1) * 0.55 + gn(p * vec3(6.0, 1.6, 6.0)) * 0.3 + gn(p * 15.0) * 0.15;
          float low = 1.0 - smoothstep(0.0, 1.5, vWorld.y);
          diffuseColor.rgb *= 1.0 - ${strength.toFixed(2)} * smoothstep(0.35, 0.75, n) - low * 0.18 * n; }`);
  };
  return material;
}
