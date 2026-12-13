import * as THREE from 'three';
import { BOARD_SIZE } from './layout';

const vertex = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorld;
  float wave(vec2 p, vec2 dir, float freq, float speed, float amp) {
    return sin(dot(p, dir) * freq + uTime * speed) * amp;
  }
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    float h = wave(world.xz, vec2(1.0, 0.3), 0.55, 1.1, 0.07)
            + wave(world.xz, vec2(-0.4, 1.0), 0.9, 1.6, 0.04)
            + wave(world.xz, vec2(0.7, -0.8), 1.7, 2.3, 0.02);
    world.y += h;
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSun;
  uniform float uHalf;
  uniform vec3 uIslands[8];
  uniform int uIslandCount;
  varying vec3 vWorld;

  float sdBox(vec2 p, vec2 b) {
    vec2 d = abs(p) - b;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  }

  void main() {
    vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    if (n.y < 0.0) n = -n;
    float edge = sdBox(vWorld.xz, vec2(uHalf));
    vec3 color = mix(uShallow, uDeep, smoothstep(0.3, 7.0, edge));
    float diffuse = clamp(dot(n, normalize(uSun)), 0.0, 1.0);
    color *= 0.82 + diffuse * 0.25;
    vec3 viewDir = normalize(cameraPosition - vWorld);
    float spec = pow(max(dot(reflect(-normalize(uSun), n), viewDir), 0.0), 80.0);
    color += vec3(1.0, 0.97, 0.85) * spec * 0.9;
    float ripple = sin(edge * 9.0 - uTime * 2.2) * 0.5 + 0.5;
    float foam = smoothstep(0.9, 0.0, edge) * (0.55 + ripple * 0.45);
    // Islands get their own turquoise shallows and a line of surf along the beach.
    for (int i = 0; i < 8; i++) {
      if (i >= uIslandCount) break;
      float d = length(vWorld.xz - uIslands[i].xy) - uIslands[i].z;
      float shallow = 1.0 - smoothstep(-0.3, 2.4, d);
      color = mix(color, vec3(0.50, 0.89, 0.88) * (0.86 + diffuse * 0.2), shallow * 0.85);
      float surf = sin(d * 11.0 - uTime * 2.6) * 0.5 + 0.5;
      foam = max(foam, smoothstep(0.55, -0.1, d) * (0.45 + surf * 0.55));
    }
    color = mix(color, vec3(1.0), clamp(foam, 0.0, 1.0) * 0.75);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export interface Water {
  mesh: THREE.Mesh;
  update: (t: number) => void;
  /** Island centres and coastline radii (x, z, r), for shallows and surf. */
  setIslands: (islands: [number, number, number][]) => void;
}

export function createWater(): Water {
  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color('#0b6d8f') },
      uShallow: { value: new THREE.Color('#5fd0e0') },
      uSun: { value: new THREE.Vector3(0.5, 1, 0.35) },
      uHalf: { value: BOARD_SIZE / 2 + 0.25 },
      uIslands: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
      uIslandCount: { value: 0 },
    },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(90, 90, 180, 180), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.45;
  return {
    mesh,
    update: (t) => (material.uniforms.uTime.value = t),
    setIslands: (islands) => {
      islands.slice(0, 8).forEach(([x, z, r], i) => material.uniforms.uIslands.value[i].set(x, z, r));
      material.uniforms.uIslandCount.value = Math.min(islands.length, 8);
    },
  };
}

/** Same wave sum as the vertex shader, so boats can ride the drawn surface. */
export function waveHeight(x: number, z: number, t: number): number {
  const w = (dx: number, dz: number, freq: number, speed: number, amp: number) => Math.sin((x * dx + z * dz) * freq + t * speed) * amp;
  return w(1, 0.3, 0.55, 1.1, 0.07) + w(-0.4, 1, 0.9, 1.6, 0.04) + w(0.7, -0.8, 1.7, 2.3, 0.02);
}
