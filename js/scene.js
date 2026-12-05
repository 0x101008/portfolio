/* 手写 WebGL 撕纸（零依赖）：一张纸沿对角撕开，露出下面的页面 */
(function () {
  var cv = document.getElementById('tear');
  if (!cv) return;
  var gl = cv.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) { window.__TEAR = null; document.documentElement.classList.add('no-webgl'); return; }

  var VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS = [
    'precision mediump float;',
    'uniform vec2 uRes; uniform float uP; uniform float uTime;',
    'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
    'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);',
    '  return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}',
    'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p*=2.03;a*=.5;}return v;}',
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy/uRes;',
    '  float aspect=uRes.x/uRes.y;',
    '  vec2 q=vec2(uv.x*aspect,uv.y);',
    /* 撕口位置：从左下到右上推过整屏 */
    '  float edge=(q.x+q.y)*0.5;',
    '  float band=0.16+0.02*sin(uTime*0.7);',
    '  float f=fbm(q*9.0+vec2(0.0,uTime*0.05))*0.10+fbm(q*38.0)*0.045;',
    '  float d=edge-uP*0.92-f;',
    '  float cover=smoothstep(0.0,-band,d);',              /* 1=纸还在，0=已露底 */
    '  float fibre=smoothstep(0.30,0.0,abs(d+band*0.42))*(0.30+0.45*n(q*140.0));',
    '  float shade=smoothstep(0.0,-band*1.25,d)*0.34;',    /* 纸边投影 */
    '  vec3 paper=vec3(0.976,0.976,0.972)*(0.975+0.03*fbm(q*120.0));',
    '  vec3 col=paper*(1.0-shade)+(1.0-paper)*fibre*0.22;',
    '  float a=max(cover,shade)*(1.0-step(1.0,uP)*0.0);',
    '  gl_FragColor=vec4(col*cover+vec3(0.0)*shade, clamp(a,0.0,1.0));',
    '}'
  ].join('\n');

  function sh(t, src) {
    var s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  var prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  var uRes = gl.getUniformLocation(prog, 'uRes');
  var uP = gl.getUniformLocation(prog, 'uP');
  var uT = gl.getUniformLocation(prog, 'uTime');
  var dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    var w = Math.floor(innerWidth * dpr), h = Math.floor(innerHeight * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, cv.width, cv.height);
  }
  addEventListener('resize', resize, { passive: true });
  resize();

  var prog01 = 0, t0 = performance.now(), running = false, dir = 1, onMid = null, onEnd = null;

  function frame(now) {
    var t = (now - t0) / 1000;
    prog01 = Math.min(1, Math.max(0, prog01 + dir * 0.045));
    if (prog01 % 1 === 1) {}
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uRes, cv.width, cv.height);
    gl.uniform1f(uP, prog01);
    gl.uniform1f(uT, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (dir > 0 && prog01 >= 0.5 && onMid) { var f = onMid; onMid = null; f(); }
    if (dir > 0 && prog01 >= 1) { dir = -1; if (onMid) { var g = onMid; onMid = null; g(); } }
    else if (dir < 0 && prog01 <= 0) {
      running = false; cv.classList.remove('on'); cv.style.opacity = '0';
      if (onEnd) { var h2 = onEnd; onEnd = null; h2(); }
      return;
    }
    if (running) requestAnimationFrame(frame);
  }

  window.__TEAR = {
    /* sweep(startFn, midFn)：纸盖上来 → 到中位执行 midFn（切位置）→ 继续推走 */
    sweep: function (midFn) {
      if (running) return false;
      running = true; dir = 1; prog01 = 0;
      cv.classList.add('on'); cv.style.opacity = '1';
      onMid = midFn || null;
      t0 = performance.now();
      requestAnimationFrame(frame);
      return true;
    },
    isRunning: function () { return running; }
  };
})();
