# 0x101008 · 作品集

手绘速写本风格的个人作品集。纯静态：没有框架、没有构建步骤、没有追踪脚本。

- **纸是底色**：纸纹用 CSS 渐变画，不加载图片；手写字用本地托管的 `Caveat` / `Patrick Hand` / `ZCOOL KuaiLe`（中文子集只切了页面用到的 561 个字形，726 KB → 53 KB）。
- **撕纸转场**：段落之间的撕口是 Three.js 全屏 shader 逐像素画出来的（噪声毛边 + 纤维 + 边缘投影）。`three` 有 670 KB，因此**首屏不加载**——滚到第一处边界时才动态 `import()`。
- **降级**：WebGL 不可用、或系统开了「减少动态效果」时，`body` 打上 `no-webgl`，撕纸层完全不出现，内容照常可读。

## 结构

```
index.html          六个段落：hero / about / work / doing / faq / footer
css/style.css       排版、纸纹、手绘边框（SVG feTurbulence + feDisplacementMap）
js/main.js          平滑滚动、入场、卡片微倾、撕纸进度驱动（含懒加载 three）
js/scene.js         撕纸 shader（顶点/片元着色器 + 渲染循环）
js/three.module.min.js  three r160（MIT）
fonts/              四个 woff2 子集
assets/favicon.svg
```

## 本地跑

```bash
python3 -m http.server 8080
# 打开 http://127.0.0.1:8080/
```

## 验证记录（2026-12-05）

| 项目 | 结果 |
|---|---|
| 首屏传输 | 199,507 B（含字体与 CSS；three 由懒加载另算 670 KB） |
| 加载耗时 | 652 ms（headless Chromium，本机） |
| 控制台 / 失败请求 | 0 / 0 |
| 字体 | ZCOOL KuaiLe / Caveat 400+700 / Patrick Hand 全部 loaded |
| 撕纸区间 | 滚动实测三处触发（800–1300 / 1900–2300 / 2700–3100），进入段落内部自动熄灭 |
| 布局 | 1440 / 768 / 390 三档无横向溢出，hero 不被顶栏遮挡 |
| 对比度 | 正文 14.84:1，次级文字 7.13:1（均超 WCAG AAA） |

MIT License.
