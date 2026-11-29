# NEON FIST — 上线说明

这是一个纯静态 Web 游戏：`index.html + game.js + assets/`，不需要后端、数据库或构建步骤。

## 本地验证

```powershell
cd <本目录>
python -m http.server 8000
```

打开 <http://127.0.0.1:8000/>。不要用 `file://` 做最终上线验证（虽然本地可直接打开）。

## 部署方式

### Netlify Drop
1. 将整个目录压缩为 zip（`index.html` 必须在 zip 根目录）。
2. 打开 <https://app.netlify.com/drop>，拖入 zip。
3. 得到 HTTPS 域名；在手机横屏测试触屏与全屏。

### GitHub Pages
1. 把本目录内容推到仓库（`index.html` 在根目录或 `docs/`）。
2. Settings → Pages → 选择分支/目录。
3. 等待 HTTPS 生效。

### itch.io
1. 新建 HTML 项目，上传 zip，勾选 “This file will be played in the browser”。
2. 视口选择 1600×900 或 “Fullscreen”；勾选 mobile friendly。
3. 建议在项目页放 `assets/og.jpg` 作为封面。

### 其他静态托管
Cloudflare Pages / Vercel / S3 + CDN 均可；确保：
- `.webp` 返回 `image/webp`
- `.webmanifest` 返回 `application/manifest+json`
- `.js` 返回 `application/javascript`
- 站点使用 HTTPS（全屏、PWA、手柄震动在 HTTPS 下更稳定）

## 上线前替换（域名确定后一条命令）

在站点根目录（`index.html` 所在目录）用 PowerShell 运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\SET_SITE_URL.ps1 -SiteUrl https://your-domain.com
```

脚本会把 `og:image` / `twitter:image` 改为绝对 URL，并补 `og:url` 与 `canonical`。  
如果站点在子目录，传完整路径，例如 `https://example.com/neonfist`。  
改完后重新上传 `index.html`。

## 缓存
- `index.html` 引用 `game.js?v=41`；`sprite_boxes.js` / `sprite_polys.js` 为逐帧轮廓数据。
- 静态资源可设置长缓存；首次上线后建议加 `Cache-Control: public, max-age=31536000, immutable`（文件名带 hash 更佳）。
- 本包没有 Service Worker，不会出现“旧版本永远不更新”的问题。

## 兼容性
- 目标：最新版 Edge / Chrome / Safari（桌面与移动）。
- WebP 是必需项；旧版浏览器会显示加载兜底/简化画面。
- iOS Safari 不支持 `requestFullscreen` 时，可用“添加到主屏幕”获得接近全屏体验。
- 本地 2P 需要键盘或手柄；手机触屏只控制 1P。

## 隐私
游戏不收集、不上传任何数据。设置与街机通关记录只写入浏览器 `localStorage`。
