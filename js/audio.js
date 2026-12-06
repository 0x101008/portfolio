/* WebAudio 现场合成：翻页的纸张摩擦声 + 可选的低音量环境垫。不加载任何音频文件。 */
(function () {
  var ctx = null, ambGain = null, sfxVol = 0.6, ambVol = 0, armed = false;

  /* 浏览器要求音频上下文必须在用户手势之后创建，否则只会得到一条警告并保持 suspended。
     这里记一个 armed 标记：首次 pointerdown / keydown 之后才允许真正建上下文。 */
  function arm() {
    armed = true;
    window.removeEventListener('pointerdown', arm, true);
    window.removeEventListener('keydown', arm, true);
  }
  window.addEventListener('pointerdown', arm, true);
  window.addEventListener('keydown', arm, true);

  function ac() {
    if (!armed) return null;
    if (!ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      ambGain = ctx.createGain();
      ambGain.gain.value = 0;
      ambGain.connect(ctx.destination);
      startAmbient();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noiseBuffer(seconds) {
    var n = Math.floor(ctx.sampleRate * seconds);
    var buf = ctx.createBuffer(1, n, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  /* 纸张摩擦：噪声 + 带通 + 快速衰减包络，随机化听起来才不机械 */
  function rustle(amount) {
    var c = ac(); if (!c || sfxVol <= 0) return;
    var src = c.createBufferSource();
    src.buffer = noiseBuffer(0.5);
    var bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1400 + Math.random() * 2200; bp.Q.value = 0.9;
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 600;
    var g = c.createGain();
    var t = c.currentTime, a = 0.05 + Math.random() * 0.05;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22 * (amount || 1) * sfxVol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0008, t + a + 0.28 + Math.random() * 0.2);
    src.connect(bp); bp.connect(hp); hp.connect(g); g.connect(c.destination);
    src.start(t); src.stop(t + 0.7);
  }

  /* 环境垫：两个失谐正弦 + 低通噪声，音量默认 0，只有用户拉滑块才响 */
  function startAmbient() {
    var osc1 = ctx.createOscillator(), osc2 = ctx.createOscillator();
    osc1.type = 'sine'; osc1.frequency.value = 110;
    osc2.type = 'sine'; osc2.frequency.value = 111.7;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    var nz = ctx.createBufferSource(); nz.buffer = noiseBuffer(4); nz.loop = true;
    var nzg = ctx.createGain(); nzg.gain.value = 0.06;
    osc1.connect(lp); osc2.connect(lp); nz.connect(nzg); nzg.connect(lp);
    lp.connect(ambGain);
    osc1.start(); osc2.start(); nz.start();
    osc1.detune.value = -6; osc2.detune.value = 7;
  }

  window.SFX = {
    rustle: rustle,
    setSfx: function (v) { sfxVol = Math.max(0, Math.min(1, v)); },
    setAmb: function (v) {
      ambVol = Math.max(0, Math.min(1, v));
      if (!ac()) return;
      ambGain.gain.cancelScheduledValues(ctx.currentTime);
      ambGain.gain.linearRampToValueAtTime(ambVol * 0.05, ctx.currentTime + 0.6);
    }
  };
})();
