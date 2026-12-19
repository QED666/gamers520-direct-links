# gamers520-direct-links

把 `520.gamers520.com` 资源页的网盘二维码卡片，换成能直接点开的链接按钮和「复制链接」按钮。不用掏出手机扫码。

两种形态，按浏览器环境选一种：

| 形态 | 位置 | 状态 |
| --- | --- | --- |
| **Edge / Chromium 原生扩展（推荐）** | 仓库根目录：`manifest.json` + `content.js` | 在 Edge Dev 160.0.4435.0 的真实资源页实测可用 |
| 用户脚本（Tampermonkey / Violentmonkey） | `userscript/gamers520.user.js` | 逻辑通过 jsdom 测试；Edge Dev 160 + Tampermonkey 5.5.1 有上游兼容问题，见下 |

## 做了什么

打开资源页（例如 `https://520.gamers520.com/48787.html`）后，原来的三张「百度网盘扫码 / 夸克网盘扫码 / 迅雷网盘扫码」卡片会变成：

- 金色按钮 **「打开百度/夸克/迅雷网盘直链 ↗」**：新标签页打开对应网盘分享链接（带 `?pwd=` 提取码）。
- **「复制链接」**：复制完整直链到剪贴板，按钮短暂变成「已复制 ✓」。
- 下方一行小字显示完整链接，方便手动选中。

原始页面下方「提取码: nsvi」等静态文本保持原样；已替换的卡片由 `data-g520-done="1"` 标记，不会重复处理。

## 装扩展（Edge）

1. 克隆本仓库（或者下载 ZIP 解压到固定目录，别删）。
2. 打开 `edge://extensions/`，开启左下角「开发人员模式」。
3. 点「加载解压缩的扩展」，选择仓库根目录（里面有 `manifest.json`）。
4. 刷新已经打开的资源页。三张扫码卡片会变成直链按钮。

扩展是 Manifest V3 的原生 content script，只申请 `clipboardWrite` 权限，只匹配 `520.gamers520.com`。没有后台服务、没有第三方依赖，代码只有 `manifest.json` 和 `content.js`。

如果改了 `content.js`，在扩展卡片点「重新加载」再刷新页面。

### 用户脚本怎么装

1. 先安装 Tampermonkey 或 Violentmonkey。
2. 把 `userscript/gamers520.user.js` 拖进浏览器窗口，或在脚本管理器里新建/导入。
3. 打开资源页。脚本匹配 `https://520.gamers520.com/*` 和 `http://520.gamers520.com/*`。

### 为什么本机 Edge Dev 用扩展版

2026-12-20 在 **Edge Dev 160.0.4435.0 + Tampermonkey 5.5.1** 上实测：用户脚本能安装、显示已启用，但页面不生效，控制台报

```
content.js:9 Uncaught TypeError: String.prototype.indexOf called on null or undefined
```

这是 Tampermonkey 的上游问题：[Tampermonkey/tampermonkey#2954](https://github.com/Tampermonkey/tampermonkey/issues/2954)。新版 Chromium 对由已移除 iframe 构造的 `CustomEvent` 在扩展隔离世界返回 `detail = null`，油猴的页面桥接握手失败，所有 `@grant none` 脚本都跑不起来。脚本内部再包 try/catch 也绕不过，因为根本没执行到脚本正文。原生 content script 不经过这座桥，所以同一份逻辑改成扩展后工作正常。

等 Edge / Tampermonkey 升级修复后，用户脚本可直接使用；届时若扩展和脚本都启用也安全：先处理的一方会设置 `data-g520-done` 并移走二维码框，后处理的一方会跳过。

## 原理

站点没有把链接藏进无法读取的图片像素。以 48787 为例，页面 HTML 的二维码卡片里有：

```text
<img src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&#038;data=https%3A%2F%2Fpan.baidu.com%2Fs%2F...">
```

`data=` 参数解码后就是 `https://pan.baidu.com/s/...?pwd=...`。脚本：

1. 遍历 `.bdp-card` → `.bdp-qrcode-box img` 的 `src` / `data-src` / `data-original`。
2. 解码 `&#038;` 等 HTML 实体，解析 QR URL（域名或路径含 `qr` / `qrcode`），取 `searchParams.get('data')`。
3. 只接受 `http:` / `https:`；按最终链接域名显示「百度 / 夸克 / 迅雷 / 网盘」。
4. 用 `MutationObserver` 处理页面后加载的卡片；`load` 后补扫一次。只通过 `createElement` + `textContent` 写文本，不拼 `innerHTML`。

不做图像识别，不请求任何第三方服务器；脚本本身没有任何网络请求和数据上传。

## 边界

- 站点改成服务端生成不透明二维码、或不再把直链放在 QR URL 的 `data` 参数时，卡片保持原样（脚本不会猜测）。
- 只负责打开/复制链接，不下载文件、不登录、不转存、不保证网盘链接长期有效。
- 链接内含提取码，公开分享输出前请自行判断。

## 开发与验证

扩展代码 `content.js` 与用户脚本正文同一份逻辑；用户脚本额外有油猴元数据头。

- `node --check content.js`、`node --check userscript/gamers520.user.js`：语法通过。
- jsdom 离线测试（真实资源页 HTML）：3 个链接按钮、3 个复制按钮、3 个标题改写，原 `.bdp-qrcode-box` 均被替换，样式已注入。
- Edge Dev 160.0.4435.0 真页 `48787.html`：扩展加载后实际显示三组金色按钮和复制按钮；点击复制后用 Windows 剪贴板核对，内容分别为完整百度链接（`...?pwd=nsvi`）和完整夸克链接（`...?pwd=q4nl`）。
- 在 2026-12-20 的测试环境里 Tampermonkey 5.5.1 因上述上游问题无法执行任何页面上下文脚本，故油猴路径只到 jsdom 验证；日常浏览器请用扩展。
