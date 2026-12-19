// ==UserScript==
// @name         Gamers520 网盘直链（二维码换直链）
// @namespace    local.gamers520.links
// @version      1.0.1
// @description  在 520.gamers520.com 资源页把网盘二维码换成可点击的直链按钮和「复制链接」，不用扫码。
// @match        https://520.gamers520.com/*
// @match        http://520.gamers520.com/*
// @run-at       document-end
// @grant        none
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  const CARD_SELECTOR = '.bdp-card';
  const STYLE_ID = 'g520-direct-style';
  const STYLE_TEXT = `
    .g520-direct-wrap { width: 88%; display: flex; flex-direction: column; gap: 8px; align-items: stretch; margin-bottom: 16px; }
    .g520-open { display: flex; align-items: center; justify-content: center; padding: 11px 15px; border-radius: 8px; font-size: 14px; font-weight: 600; text-decoration: none !important; color: #141414 !important; background: linear-gradient(135deg, #f4d58d, #d1a04a); box-shadow: 0 3px 12px rgba(0, 0, 0, .35); transition: transform .2s ease, filter .2s ease; }
    .g520-open:hover { transform: translateY(-1px); filter: brightness(1.08); }
    .g520-copy { cursor: pointer; background: #1b1915; color: #d1b480; border: 1px dashed #5a4827; border-radius: 6px; padding: 7px 10px; font-size: 12px; font-weight: 600; font-family: inherit; }
    .g520-copy:hover { background: #241f17; border-color: #d1b480; }
    .g520-copy.g520-copied { color: #9fe0b0; border-color: #4e8a63; }
    .g520-url { font-size: 11px; line-height: 1.45; color: #8f8678; word-break: break-all; user-select: all; }
  `;

  function decodeHtmlEntities(value) {
    return String(value)
      .replace(/&#x([0-9a-f]+);/gi, function (_, hex) { return String.fromCodePoint(parseInt(hex, 16)); })
      .replace(/&#(\d+);/g, function (_, dec) { return String.fromCodePoint(Number(dec)); })
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&');
  }

  // 站点的二维码图片是 api.qrserver.com/?...&data=<编码后的网盘直链>，
  // 所以直接读 data 参数即可，不需要解码图片像素。
  function readDirectLink(img) {
    if (!img) return null;
    const raw = img.getAttribute('src') || img.getAttribute('data-src') || img.getAttribute('data-original') || '';
    if (!raw) return null;
    const src = decodeHtmlEntities(raw).trim();
    if (!src || src.indexOf('data:') === 0) return null;
    let qrUrl;
    try {
      qrUrl = new URL(src, location.href);
    } catch (_) {
      return null;
    }
    if (!/(qr|qrcode)/i.test(qrUrl.hostname + qrUrl.pathname)) return null;
    const data = qrUrl.searchParams.get('data');
    if (!data) return null;
    let link;
    try {
      link = new URL(data.trim(), location.href);
    } catch (_) {
      return null;
    }
    if (link.protocol !== 'http:' && link.protocol !== 'https:') return null;
    return link.href;
  }

  function copyText(text, onDone, onFail) {
    const fallback = function () {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      area.remove();
      if (ok) onDone(); else onFail();
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(onDone, fallback);
    } else {
      fallback();
    }
  }

  function directButtonLabel(link) {
    let host = '';
    try { host = new URL(link).hostname.toLowerCase(); } catch (_) { host = ''; }
    if (host === 'pan.baidu.com' || host === 'yun.baidu.com') return '打开百度网盘直链 ↗';
    if (host === 'pan.quark.cn' || host === 'pan.uc.cn') return '打开夸克网盘直链 ↗';
    if (host === 'pan.xunlei.com') return '打开迅雷网盘直链 ↗';
    return '打开网盘直链 ↗';
  }

  function enhanceCard(card, link) {
    const box = card.querySelector('.bdp-qrcode-box');
    if (!box) return;
    card.dataset.g520Done = '1';

    const title = card.querySelector('.bdp-card-title');
    if (title && title.textContent.indexOf('扫码') !== -1) {
      title.textContent = title.textContent.replace(/扫码/g, '直链');
    }

    const wrap = document.createElement('div');
    wrap.className = 'g520-direct-wrap';

    const open = document.createElement('a');
    open.className = 'g520-open';
    open.href = link;
    open.target = '_blank';
    open.rel = 'noopener noreferrer';
    open.textContent = directButtonLabel(link);
    open.title = link;

    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'g520-copy';
    copy.textContent = '复制链接';
    copy.title = '复制完整直链（含提取码）';
    copy.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      copyText(link, function () {
        copy.textContent = '已复制 ✓';
        copy.classList.add('g520-copied');
        setTimeout(function () {
          copy.textContent = '复制链接';
          copy.classList.remove('g520-copied');
        }, 1600);
      }, function () {
        copy.textContent = '复制失败，请手动复制';
      });
    });

    const urlLine = document.createElement('div');
    urlLine.className = 'g520-url';
    urlLine.textContent = link;
    urlLine.title = link;

    wrap.appendChild(open);
    wrap.appendChild(copy);
    wrap.appendChild(urlLine);
    box.replaceWith(wrap);
  }

  function scan(root) {
    if (!root || (root.nodeType !== 1 && root.nodeType !== 9)) return;
    const cards = [];
    if (root.nodeType === 1 && root.matches && root.matches(CARD_SELECTOR)) cards.push(root);
    if (root.querySelectorAll) cards.push.apply(cards, Array.from(root.querySelectorAll(CARD_SELECTOR)));
    for (const card of cards) {
      if (card.dataset.g520Done === '1') continue;
      const box = card.querySelector('.bdp-qrcode-box');
      if (!box) continue;
      const link = readDirectLink(box.querySelector('img'));
      if (!link) continue;
      enhanceCard(card, link);
    }
  }

  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = STYLE_TEXT;
    (document.head || document.documentElement).appendChild(style);
  }

  function reportProblem(error) {
    try {
      const box = document.createElement('div');
      box.id = 'g520-problem';
      box.textContent = 'Gamers520 直链脚本出错：' + (error && error.message ? error.message : String(error));
      box.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483647;max-width:520px;padding:10px 14px;border-radius:8px;background:#5a1414;color:#ffe3e3;border:1px solid #ff8a8a;font:13px/1.5 Microsoft YaHei,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.45);white-space:pre-wrap;';
      (document.body || document.documentElement).appendChild(box);
      console.error('[Gamers520 直链]', error);
    } catch (_) { /* 报错面板本身失败时不再抛出 */ }
  }

  function start() {
    try {
      installStyle();
      scan(document);
      const observer = new MutationObserver(function (mutations) {
        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === 1) scan(node);
          }
        }
      });
      observer.observe(document.body || document.documentElement, { childList: true, subtree: true });
    } catch (error) {
      reportProblem(error);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
  // 兼容站点内容晚于脚本注入渲染的情况，加载完成后补扫一次（重复扫描由 data 标记挡住）。
  window.addEventListener('load', function () {
    setTimeout(function () {
      try { installStyle(); scan(document); } catch (error) { reportProblem(error); }
    }, 150);
  }, { once: true });
})();
