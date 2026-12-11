const CONFIG = {
  hoverDelay: 110
};

const $ = (id) => document.getElementById(id);

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");

const parts = (v) => String(v).match(/(\d{4})\D(\d{1,2})\D(\d{1,2})/);

const fmtDate = (v) => {
  const m = parts(v);
  return m ? `${m[1]}/${m[2].padStart(2, "0")}/${m[3].padStart(2, "0")}` : String(v);
};

const isoDate = (v) => {
  const m = parts(v);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : String(v);
};

const stamp = (v) => isoDate(v).replaceAll("-", "");

function mediaHtml(p, first) {
  if (p.video) {
    return `<video class="post-video" src="${esc(p.video)}" controls preload="metadata" playsinline></video>`;
  }
  if (!p.image) return "";

  const img = `src="${esc(p.image)}" alt="" decoding="async" ${
    first ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'
  }`;

  if (!p.live) return `<img class="post-image" ${img}>`;

  return `<div class="live" data-live>
      <img ${img}>
      <video src="${esc(p.live)}" muted loop playsinline preload="none" disablepictureinpicture></video>
      <span class="live-badge">实况</span>
    </div>`;
}

const cardHtml = (p, i) => `<article class="post">
      <p class="post-text">${esc(p.text)}</p>
      ${mediaHtml(p, i === 0)}
      <time class="post-date" datetime="${esc(isoDate(p.date))}">${esc(fmtDate(p.date))}</time>
    </article>`;

function initLive() {
  document.querySelectorAll("[data-live]").forEach((box) => {
    const video = box.querySelector("video");
    let timer = 0;

    const play = () => {
      const p = video.play();
      if (p) p.catch(() => {});
      box.classList.add("is-playing");
    };
    const stop = () => {
      box.classList.remove("is-playing");
      video.pause();
      if (video.readyState > 0) video.currentTime = 0;
    };

    box.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "mouse") timer = setTimeout(play, CONFIG.hoverDelay);
    });
    box.addEventListener("pointerleave", () => {
      clearTimeout(timer);
      stop();
    });
    box.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse") play();
    });
    box.addEventListener("pointerup", (e) => {
      if (e.pointerType !== "mouse") stop();
    });
    box.addEventListener("pointercancel", stop);
    box.addEventListener("contextmenu", (e) => e.preventDefault());

    video.addEventListener("error", () => {
      box.classList.remove("is-playing");
      box.querySelector(".live-badge").textContent = "实况加载失败";
    });
  });
}

(function init() {
  if (typeof POSTS === "undefined" || !Array.isArray(POSTS)) {
    $("postList").innerHTML = '<p class="post-text">posts.js 没有加载成功，检查一下文件是否在同目录。</p>';
    return;
  }

  const sorted = POSTS.slice().sort((a, b) => stamp(b.date).localeCompare(stamp(a.date)));
  $("postCount").textContent = sorted.length + " 条";
  $("postList").innerHTML = sorted.map(cardHtml).join("");

  initLive();
})();
