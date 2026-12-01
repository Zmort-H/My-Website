/* ══════════════════════════════════════════════════════════════════════════
   app.js —— 渲染与交互逻辑
   正常情况下不需要改这个文件；要加内容请去 posts.js
   ══════════════════════════════════════════════════════════════════════════ */

/* ─── 配置 ──────────────────────────────────────────────────────────── */
const CONFIG = {
  bgMusic: "assets/bgm.mp3", // 背景音乐文件；没有这个文件也不影响页面
  bgmTitle: "Sacred Play Secret Place", // 按钮上显示的歌名；会自动读 mp3 里的标签覆盖它，读不到就用这里
  volume: 0.6,               // 音量 0 ~ 1
  hoverDelay: 110,           // 鼠标悬停多久后播放实况（毫秒）
  defaultLocation: "广东"     // 没写 location 时显示的默认地区
};

/* ─── 小工具 ────────────────────────────────────────────────────────── */
const $ = (id) => document.getElementById(id);

/** 转义 HTML，防止文字里的 < > & " ' 把页面结构弄坏 */
const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => "&#" + char.charCodeAt(0) + ";");

/** "2026-12-01" → "2026.12.01" */
const fmtDate = (value) => {
  const date = new Date(value + "T12:00:00");
  if (Number.isNaN(date.getTime())) return value;
  return date
    .toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" })
    .replaceAll("/", ".");
};

/* ─── 读 mp3 里的歌名（ID3v2 的 TIT2 帧） ─────────────────────────────── */
/** ID3 用的 syncsafe 整数 */
function syncsafe(bytes, offset) {
  return (
    (bytes[offset] & 0x7f) * 0x200000 +
    (bytes[offset + 1] & 0x7f) * 0x4000 +
    (bytes[offset + 2] & 0x7f) * 0x80 +
    (bytes[offset + 3] & 0x7f)
  );
}

/** 按 ID3 的编码标记把文字段解出来 */
function decodeId3Text(bytes, start, end) {
  const encoding = bytes[start];
  const body = bytes.subarray(start + 1, end);
  let text = "";

  if (encoding === 1 || encoding === 2) {
    // UTF-16：encoding 1 带 BOM，2 是大端
    let little = encoding === 1;
    let offset = 0;
    if (encoding === 1 && body.length >= 2) {
      if (body[0] === 0xff && body[1] === 0xfe) {
        little = true;
        offset = 2;
      } else if (body[0] === 0xfe && body[1] === 0xff) {
        little = false;
        offset = 2;
      }
    }
    for (let i = offset; i + 1 < body.length; i += 2) {
      const code = little ? body[i] | (body[i + 1] << 8) : (body[i] << 8) | body[i + 1];
      if (code === 0) break;
      text += String.fromCharCode(code);
    }
  } else {
    // 0 = ISO-8859-1，3 = UTF-8
    text = new TextDecoder(encoding === 3 ? "utf-8" : "iso-8859-1").decode(body);
  }

  return text.replace(/[\u0000-\u001f]/g, "").trim();
}

/** 从文件头部字节里取标题，读不到就返回空串 */
function id3Title(bytes) {
  const size = bytes.length;
  if (size < 10) return "";
  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return ""; // "ID3"

  const version = bytes[3];
  const flags = bytes[5];
  const end = Math.min(size, 10 + syncsafe(bytes, 6));
  let pos = 10;

  // 有扩展头就跳过
  if (flags & 0x40) pos += version === 2 ? 6 : syncsafe(bytes, pos) + 4;

  const idLength = version === 2 ? 3 : 4;
  const headLength = version === 2 ? 3 : 6; // 帧头里除 id 之外的长度

  while (pos + idLength + headLength <= end) {
    if (bytes[pos] === 0) break; // 进入填充区
    const id = String.fromCharCode(...bytes.subarray(pos, pos + idLength));
    let frameSize;
    if (version === 2) {
      frameSize = (bytes[pos + 3] << 16) | (bytes[pos + 4] << 8) | bytes[pos + 5];
    } else if (version === 4) {
      frameSize = syncsafe(bytes, pos + 4);
    } else {
      frameSize = ((bytes[pos + 4] << 24) | (bytes[pos + 5] << 16) | (bytes[pos + 6] << 8) | bytes[pos + 7]) >>> 0;
    }
    if (frameSize <= 0) break;

    const frameStart = pos + idLength + headLength;
    if (id === "TIT2" || id === "TT2") {
      return decodeId3Text(bytes, frameStart, Math.min(frameStart + frameSize, end));
    }
    pos = frameStart + frameSize;
  }
  return "";
}

/* ─── 卡片里的媒体区域：完整视频 > 实况 > 普通图片 ────────────────────── */
function mediaHtml(post) {
  // 1. 完整视频，带原生控件
  if (post.video) {
    return `<video class="post-video" src="${esc(post.video)}" controls preload="metadata" playsinline></video>`;
  }

  // 没有图片也没有视频，就什么都不显示
  if (!post.image) return "";

  // 2. 普通图片
  if (!post.live) {
    return `<img class="post-image" src="${esc(post.image)}" alt="" loading="lazy">`;
  }

  // 3. 实况：静态帧铺底，视频叠在上面，播放时才显示
  return `
    <div class="live" data-live>
      <img src="${esc(post.image)}" alt="" loading="lazy">
      <video src="${esc(post.live)}" muted loop playsinline preload="none" disablepictureinpicture></video>
      <span class="live-badge">实况</span>
    </div>`;
}

/* ─── 渲染整张卡片 ──────────────────────────────────────────────────── */
function cardHtml(post) {
  return `
    <article class="post">
      <time class="post-date" datetime="${esc(post.date)}">${esc(fmtDate(post.date))}</time>
      <p class="post-text">${esc(post.text)}</p>
      ${mediaHtml(post)}
      <div class="post-foot">${esc(post.location || CONFIG.defaultLocation)}</div>
    </article>`;
}

/* ─── 渲染列表 ──────────────────────────────────────────────────────── */
function renderPosts(list) {
  const sorted = list.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  $("postCount").textContent = sorted.length + " 条";
  $("postList").innerHTML = sorted.map(cardHtml).join("");
}

/* ─── 实况交互：桌面悬停、触屏按住 ──────────────────────────────────── */
function initLive() {
  document.querySelectorAll("[data-live]").forEach((box) => {
    const video = box.querySelector("video");
    let hoverTimer = 0;

    const play = () => {
      const started = video.play();
      if (started) started.catch(() => {});
      box.classList.add("is-playing");
    };

    const stop = () => {
      box.classList.remove("is-playing");
      video.pause();
      if (video.readyState > 0) video.currentTime = 0;
    };

    // 鼠标：进入等一小会儿再播，避免划过就触发
    box.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "mouse") return;
      hoverTimer = setTimeout(play, CONFIG.hoverDelay);
    });
    box.addEventListener("pointerleave", (event) => {
      if (event.pointerType !== "mouse") return;
      clearTimeout(hoverTimer);
      stop();
    });

    // 触屏 / 手写笔：按住播，松手停
    box.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse") return;
      play();
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach((type) => {
      box.addEventListener(type, (event) => {
        if (event.pointerType === "mouse") return;
        stop();
      });
    });

    // 屏蔽 iOS 长按菜单和桌面右键菜单
    box.addEventListener("contextmenu", (event) => event.preventDefault());

    // 视频挂了就让角标提示，静态帧照常显示
    video.addEventListener("error", () => {
      box.classList.remove("is-playing");
      box.querySelector(".live-badge").textContent = "实况加载失败";
    });
  });
}

/* ─── 背景音乐 + 右上角开关 ──────────────────────────────────────────── */
function initMusic() {
  const audio = new Audio(CONFIG.bgMusic);
  audio.loop = true;
  audio.volume = CONFIG.volume;

  const btn = $("musicToggle");
  const label = $("musicLabel");

  // 规则：每次打开页面都自动播放；关掉只对本次有效，刷新就恢复
  let enabled = true;
  let blocked = false; // 被浏览器自动播放策略拦住时为 true
  let unavailable = false; // 音频文件不存在或无法解码
  let songTitle = ""; // 从 mp3 里自动读到的歌名
  const fallbackTitle = CONFIG.bgmTitle || ""; // 读不到时用的名字

  function paint() {
    btn.classList.toggle("is-on", enabled && !blocked && !unavailable);
    btn.classList.toggle("is-off", !enabled);
    btn.classList.toggle("is-blocked", blocked && enabled && !unavailable);
    btn.classList.toggle("is-unavailable", unavailable);
    btn.setAttribute("aria-pressed", String(enabled));

    if (unavailable) {
      label.textContent = "无音乐";
      btn.title = "没有找到 " + CONFIG.bgMusic;
      return;
    }

    const name = songTitle || fallbackTitle;
    label.textContent = name || "音乐";
    const hint = !enabled ? "开启背景音乐" : blocked ? "浏览器拦截了自动播放，点页面任意处开始" : "关闭背景音乐";
    btn.title = name ? name + " · " + hint : hint;
  }

  function play() {
    const started = audio.play();
    if (!started) return;
    started
      .then(() => {
        blocked = false;
        paint();
      })
      .catch(() => {
        // 通常是自动播放被拦截，等用户第一次交互再补播
        blocked = enabled;
        paint();
      });
  }

  function pause() {
    audio.pause();
    blocked = false;
    paint();
  }

  btn.addEventListener("click", () => {
    if (unavailable) return;

    enabled = !enabled;
    if (enabled) {
      blocked = false;
      play();
    } else {
      pause();
    }
    paint();
  });

  // 音频加载失败（文件不存在 / 格式不支持）就别装作在放
  audio.addEventListener("error", () => {
    unavailable = true;
    console.warn("[背景音乐] 加载失败，检查文件是否存在：", CONFIG.bgMusic);
    paint();
  });

  audio.addEventListener("play", () => {
    blocked = false;
    paint();
  });
  audio.addEventListener("pause", paint);

  // 自动播放被拦时：用户点/按页面任意处（按钮自己除外，它负责开关）
  // 就在这里补播一次，不需要额外点“开始”
  function resumeByGesture(evt) {
    if (btn.contains(evt.target)) return; // 点按钮本身交给 click 处理，避免“刚开又被关”
    if (enabled && !unavailable && audio.paused) play();
  }
  ["pointerdown", "keydown"].forEach((evt) => {
    window.addEventListener(evt, resumeByGesture, { passive: true });
  });

  paint();
  if (enabled) play();

  // 自动读歌名：只抓文件头部，够读 ID3 标签就行
  if (!songTitle) {
    fetch(CONFIG.bgMusic, { headers: { Range: "bytes=0-65535" } })
      .then((res) => (res.ok || res.status === 206 ? res.arrayBuffer() : null))
      .then((buffer) => {
        if (!buffer) return;
        const title = id3Title(new Uint8Array(buffer));
        if (title) {
          songTitle = title;
          paint();
        }
      })
      // file:// 直接打开或跨域读不到时，保持显示「音乐」
      .catch(() => {});
  }
}

/* ─── 启动 ──────────────────────────────────────────────────────────── */
(function init() {
  if (typeof POSTS === "undefined" || !Array.isArray(POSTS)) {
    $("postList").innerHTML = '<p class="post-text">posts.js 没有加载成功，检查一下文件是否在同目录。</p>';
    return;
  }

  renderPosts(POSTS);
  initLive();
  initMusic();
})();
