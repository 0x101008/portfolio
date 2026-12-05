/* ============================================================
   页面行为：平滑滚动、入场、卡片微倾、撕纸转场驱动。
   没有依赖、没有埋点；所有效果都能被降级关掉。
   ============================================================ */


const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const GOTO_OFFSET = 0;

/* ---------- 平滑滚动 ---------- */
// 不用 scroll-behavior:smooth：它和撕纸进度都要读 scrollY，原生平滑会让
// 转场与位置不同步。这里自己缓动，结束时正好停在段落顶部。
let scrollAnim = 0;
function animateScrollTo(y) {
  cancelAnimationFrame(scrollAnim);
  const start = window.scrollY;
  const dist = y - start;
  if (Math.abs(dist) < 2) return;
  const dur = Math.min(900, Math.max(320, Math.abs(dist) * 0.55));
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    const e = 1 - Math.pow(1 - p, 3); // easeOutCubic
    window.scrollTo(0, start + dist * e);
    if (p < 1) scrollAnim = requestAnimationFrame(step);
  };
  scrollAnim = requestAnimationFrame(step);
}

function gotoId(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const y = el.getBoundingClientRect().top + window.scrollY + GOTO_OFFSET;
  if (reduced) window.scrollTo(0, y);
  else animateScrollTo(y);
}

document.querySelectorAll("[data-goto]").forEach((a) => {
  a.addEventListener("click", (ev) => {
    const id = a.getAttribute("data-goto");
    if (!document.getElementById(id)) return;
    ev.preventDefault();
    gotoId(id);
    history.replaceState(null, "", "#" + id);
  });
});

/* ---------- 入场：元素滚进视口才淡入 ---------- */
const revealTargets = [
  ...document.querySelectorAll(".panel .kicker, .panel h2, .panel .prose, .panel .facts"),
  ...document.querySelectorAll(".card, .row, details, .hero-inner"),
];
revealTargets.forEach((el) => el.classList.add("reveal"));

if (reduced || !("IntersectionObserver" in window)) {
  revealTargets.forEach((el) => el.classList.add("in"));
} else {
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      });
    },
    { rootMargin: "0px 0px -12% 0px", threshold: 0.08 }
  );
  revealTargets.forEach((el) => io.observe(el));
}

/* ---------- 卡片微倾：只对精细指针生效 ---------- */
if (!reduced && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
  document.querySelectorAll(".card").forEach((card) => {
    let raf = 0;
    const onMove = (ev) => {
      const r = card.getBoundingClientRect();
      const px = (ev.clientX - r.left) / r.width - 0.5;
      const py = (ev.clientY - r.top) / r.height - 0.5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        card.style.transform =
          `perspective(900px) rotateX(${(-py * 5).toFixed(2)}deg) rotateY(${(px * 6).toFixed(2)}deg) translateY(-3px)`;
      });
    };
    const reset = () => {
      cancelAnimationFrame(raf);
      card.style.transform = "";
    };
    card.addEventListener("pointermove", onMove);
    card.addEventListener("pointerleave", reset);
    card.addEventListener("blur", reset);
  });
}

/* ---------- 撕纸转场 ---------- */
const canvas = document.getElementById("tear");
let tear = null;
let tearLoading = false;

// three.js 有 670KB：首屏不需要它（内容全是静态 HTML），
// 等用户真的快滚到段落边界时再拉，省掉首屏的大头。
async function ensureTear() {
  if (tear || tearLoading || reduced || !canvas) return tear;
  tearLoading = true;
  try {
    const mod = await import("./scene.js");
    tear = mod.createTearLayer(canvas);
    if (!tear) document.body.classList.add("no-webgl");
  } catch (err) {
    document.body.classList.add("no-webgl");
  }
  tearLoading = false;
  onScroll();
  return tear;
}

if (!reduced && canvas) {
  const near = () => window.scrollY > window.innerHeight * 0.35;
  if (near()) ensureTear();
  else {
    const kick = () => {
      if (near()) {
        ensureTear();
        removeEventListener("scroll", kick);
      }
    };
    addEventListener("scroll", kick, { passive: true });
  }
} else if (canvas) {
  document.body.classList.add("no-webgl");
}

// 每两个段落之间有一个「撕裂窗口」：下一段从屏幕底部升上来时，纸被撕开一次。
// 锚点 = 下一段顶部 - 1 屏（它刚露头的位置），窗口 0.7 屏——太短会抖，太长会糊住内容。
const panels = [...document.querySelectorAll(".panel")];
let boundaries = [];

function measure() {
  const vh = window.innerHeight;
  boundaries = panels
    .slice(1)
    .map((el) => ({ y: el.getBoundingClientRect().top + window.scrollY - vh }))
    .filter((b) => b.y > 0);
}
measure();
addEventListener("resize", measure, { passive: true });
addEventListener("load", measure);

let ticking = false;
function onScroll() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    if (!tear) {
      if (!reduced && canvas && window.scrollY > window.innerHeight * 0.35) ensureTear();
      return;
    }
    const vh = window.innerHeight;
    const win = vh * 0.7;
    const y = window.scrollY;
    let best = null;
    for (const b of boundaries) {
      const t = (y - b.y) / win;
      if (t > -0.02 && t < 1.02) {
        best = t;
        break;
      }
    }
    if (best === null) tear.set(0, false);
    else tear.set(Math.max(0, Math.min(1, best)), true);
  });
}
addEventListener("scroll", onScroll, { passive: true });
onScroll();

/* ---------- 键盘可达性：Tab 到锚点时不要被固定顶栏挡住 ---------- */
document.querySelectorAll("section[id], main[id]").forEach((s) => s.style.scrollMarginTop = "18px");
