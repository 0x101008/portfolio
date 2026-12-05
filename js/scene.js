/* ============================================================
   撕纸层：一块全屏 WebGL shader，画一条随滚动移动的「撕裂带」。
   为什么不用 CSS clip-path：撕口要逐像素毛边（噪声 + 纤维），
   CSS mask 只能给平滑曲线。

   为什么不用 Three.js：这个效果只需要一个全屏三角形 + 一个
   fragment shader，Three 的 670 KB 在国内网络上比效果本身还贵。
   这里手写 ~90 行 WebGL1，去掉依赖（GLSL ES 1.0，兼容性最好）。

   降级：拿不到 context、shader 编译失败、或用户开了减少动效，
   main.js 会给 body 加 no-webgl，这一层完全不出现。
   ============================================================ */

const VERT = `
  attribute vec2 aPos;
  void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
  precision mediump float;

  uniform vec2  uRes;
  uniform float uTime;
  uniform float uProgress;   // 0 顶部 -> 1 底部
  uniform float uOpacity;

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

    float span = 0.30;                        // 带子占屏高
    float center = mix(1.10, -0.10, uProgress);
    float top = center + span * 0.5;
    float bot = center - span * 0.5;

    float ragged  = (fbm(vec2(uv.x * 9.0  * aspect, uTime * 0.05)) - 0.5) * 0.085;
    float ragged2 = (fbm(vec2(uv.x * 13.0 * aspect + 31.0, 7.0))  - 0.5) * 0.060;

    float yTop = top + ragged;
    float yBot = bot + ragged2;
    float inside = step(yBot, uv.y) * step(uv.y, yTop);

    float fiber = fbm(vec2(uv.x * 120.0 * aspect, uv.y * 260.0));
    vec3 paper = vec3(0.957, 0.937, 0.890) - fiber * 0.045;

    float dTop = abs(uv.y - yTop);
    float dBot = abs(uv.y - yBot);
    float fringe = smoothstep(0.016, 0.0, min(dTop, dBot));
    vec3 ink = vec3(0.13, 0.14, 0.18);
    paper = mix(paper, ink, fringe * 0.42);

    float shade = smoothstep(0.09, 0.0, min(dTop, dBot)) * (1.0 - fringe);
    paper -= shade * 0.10;

    float a = inside * uOpacity;
    a *= smoothstep(0.0, 0.02, min(uv.y - yBot, yTop - uv.y) + 0.02);

    gl_FragColor = vec4(paper, a);
  }
`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.error("[tear] shader 编译失败:", gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export function createTearLayer(canvas) {
  const gl =
    canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: false, depth: false }) ||
    canvas.getContext("experimental-webgl", { alpha: true, antialias: false });
  if (!gl) return null;

  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.bindAttribLocation(prog, 0, "aPos");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error("[tear] program 链接失败:", gl.getProgramInfoLog(prog));
    return null;
  }
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  // 两个三角形拼满屏幕，不需要 camera/matrix
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, "uRes");
  const uTime = gl.getUniformLocation(prog, "uTime");
  const uProgress = gl.getUniformLocation(prog, "uProgress");
  const uOpacity = gl.getUniformLocation(prog, "uOpacity");

  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  // 手机上按 1x 渲染：这层是大面积渐变 + 噪声，不是细节
  const isSmall = Math.min(window.innerWidth, window.innerHeight) < 720;
  const dpr = Math.min(window.devicePixelRatio || 1, isSmall ? 1 : 1.5);

  let width = 1;
  let height = 1;
  function resize() {
    width = Math.floor(window.innerWidth * dpr);
    height = Math.floor(window.innerHeight * dpr);
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.uniform2f(uRes, width, height);
  }
  resize();
  window.addEventListener("resize", resize, { passive: true });

  const MAX_OPACITY = 0.9;
  let opacity = 0;
  let progress = 0;
  let visible = false;
  let raf = 0;
  const t0 = performance.now();

  function frame() {
    raf = 0;
    opacity += ((visible ? MAX_OPACITY : 0) - opacity) * 0.18;
    if (opacity < 0.004 && !visible) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uTime, (performance.now() - t0) / 1000);
    gl.uniform1f(uProgress, progress);
    gl.uniform1f(uOpacity, opacity);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    raf = requestAnimationFrame(frame);
  }

  function kick() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  // 上下文丢失（切后台、显卡驱动重置）时别让页面崩掉
  canvas.addEventListener("webglcontextlost", (ev) => {
    ev.preventDefault();
    cancelAnimationFrame(raf);
    raf = 0;
    document.body.classList.add("no-webgl");
  });

  return {
    set(p, show) {
      progress = Math.max(0, Math.min(1, p));
      if (show !== visible) {
        visible = show;
        document.body.classList.toggle("tearing", show);
      }
      if (show || opacity > 0.004) kick();
    },
    dispose() {
      cancelAnimationFrame(raf);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
