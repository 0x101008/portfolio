/* ============================================================
   撕纸层：一块全屏 shader，画一条会随滚动移动的「纸的撕裂带」。
   为什么用 WebGL 而不是 CSS clip-path：撕口需要逐像素的毛边
   （噪声 + 纤维），CSS 的 mask 只能给一条平滑曲线。
   WebGL 不可用 / 用户开了减少动效时，main.js 会给 body 加
   no-webgl，这一层完全不出现，内容照常可读。
   ============================================================ */

import * as THREE from "./three.module.min.js";

const VERT = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAG = /* glsl */ `
  precision highp float;

  uniform vec2  uRes;
  uniform float uTime;
  uniform float uProgress;   // 0 顶部 -> 1 底部
  uniform float uOpacity;

  // 便宜的 2D 值噪声：够用即可，不用 simplex
  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.02;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uRes;
    float aspect = uRes.x / uRes.y;

    // 撕裂带：上边缘 -> 下边缘，两者都用不同的噪声毛边
    float span = 0.30;                       // 带子占屏幕高度
    float center = mix(1.12, -0.12, uProgress);
    float top = center + span * 0.5;
    float bot = center - span * 0.5;

    float ragged = (fbm(vec2(uv.x * 9.0 * aspect, uTime * 0.05)) - 0.5) * 0.085;
    float ragged2 = (fbm(vec2(uv.x * 13.0 * aspect + 31.0, 7.0)) - 0.5) * 0.06;

    float yTop = top + ragged;
    float yBot = bot + ragged2;

    float inside = step(yBot, uv.y) * step(uv.y, yTop);

    // 纸面：奶油底 + 纤维 + 很轻的暗角
    float fiber = fbm(vec2(uv.x * 120.0 * aspect, uv.y * 260.0));
    vec3 paper = vec3(0.957, 0.937, 0.890);
    paper -= fiber * 0.045;
    paper -= smoothstep(0.35, 0.0, abs(uv.x - 0.5)) * 0.0; // 保持平坦，留位

    // 撕口：紧贴两条边缘的深色毛边 + 一点点高光
    float dTop = abs(uv.y - yTop);
    float dBot = abs(uv.y - yBot);
    float fringe = smoothstep(0.016, 0.0, min(dTop, dBot));
    vec3 ink = vec3(0.13, 0.14, 0.18);
    paper = mix(paper, ink, fringe * 0.42);

    // 边缘外侧的投影，让「纸掀起来」有一点立体
    float shade = smoothstep(0.09, 0.0, min(dTop, dBot)) * (1.0 - fringe);
    paper -= shade * 0.10;

    float a = inside * uOpacity;
    // 带的上下边界略软一点，避免硬切换
    a *= smoothstep(0.0, 0.02, min(uv.y - yBot, yTop - uv.y) + 0.02);

    gl_FragColor = vec4(paper, a);
  }
`;

export function createTearLayer(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      powerPreference: "low-power",
    });
  } catch (err) {
    return null; // 交给 main.js 走 CSS 回退
  }

  // 手机上按 1x 渲染足够：这层是大面积渐变 + 噪声，不是细节
  const isSmall = Math.min(window.innerWidth, window.innerHeight) < 720;
  const dpr = Math.min(window.devicePixelRatio || 1, isSmall ? 1 : 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setClearAlpha(0);

  const uniforms = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uProgress: { value: 0 },
    uOpacity: { value: 0 },
  };
  const MAX_OPACITY = 0.9;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    })
  );
  scene.add(mesh);

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    uniforms.uRes.value.set(w * dpr, h * dpr);
  }
  resize();
  window.addEventListener("resize", resize, { passive: true });

  let raf = 0;
  let visible = false;
  const clock = new THREE.Clock();

  function frame() {
    raf = 0;
    uniforms.uTime.value = clock.getElapsedTime();
    // 只在可见时渲染，避免空转吃电
    uniforms.uOpacity.value += ((visible ? MAX_OPACITY : 0) - uniforms.uOpacity.value) * 0.18;
    if (uniforms.uOpacity.value < 0.004 && !visible) return;
    renderer.render(scene, camera);
    if (visible || uniforms.uOpacity.value > 0.004) raf = requestAnimationFrame(frame);
  }

  function kick() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  return {
    set(progress, show) {
      uniforms.uProgress.value = Math.max(0, Math.min(1, progress));
      if (show !== visible) {
        visible = show;
        document.body.classList.toggle("tearing", show);
        kick();
      } else if (show) {
        kick();
      }
    },
    dispose() {
      cancelAnimationFrame(raf);
      renderer.dispose();
    },
  };
}
