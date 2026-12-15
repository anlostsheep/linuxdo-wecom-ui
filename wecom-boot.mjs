import {
  STYLE_ID,
  THEME_CLASS,
  FAVICON_ID,
  WECOM_BRAND_SVG,
  applyColorMode,
  applyPageMode,
  isDarkFromScheme,
  isTopicPath,
  readDarkSchemeMedia,
  runStep,
  topicContextText,
  topicTitleFromDocumentTitle
} from "./wecom-core.mjs";

export function prefersDark() {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

export function injectStyle(document, css) {
  if (document.getElementById(STYLE_ID)) return;
  const el = document.createElement("style");
  el.id = STYLE_ID;
  el.textContent = css;
  (document.head || document.documentElement).appendChild(el);
}

export function syncColor(document) {
  applyColorMode(
    document.documentElement,
    isDarkFromScheme(readDarkSchemeMedia(document), prefersDark())
  );
}

let faviconObserver;

export function makeBrand(document) {
  const titleLink = document.querySelector(".d-header .title a");
  if (!titleLink || titleLink.querySelector(".wecom-brand")) return;
  const brand = document.createElement("span");
  brand.className = "wecom-brand";
  brand.setAttribute("aria-label", "企业微信");
  brand.innerHTML = `${WECOM_BRAND_SVG}<span>企业微信</span>`;
  titleLink.appendChild(brand);
}

const FAVICON_OBSERVE = {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ["href", "rel", "type", "sizes"]
};

function setAttrIfChanged(el, name, value) {
  if (el.getAttribute(name) === value) return false;
  el.setAttribute(name, value);
  return true;
}

// 直接用常量生成，不等品牌插进 DOM（后台打开的标签页里品牌要等切到前台才有）
const FAVICON_HREF = `data:image/svg+xml,${encodeURIComponent(
  WECOM_BRAND_SVG.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ')
)}`;

export function makeFavicon(document) {
  const head = document.head;
  if (!head) return;
  const href = FAVICON_HREF;
  let favicon = document.getElementById(FAVICON_ID);
  if (!favicon) {
    favicon = document.createElement("link");
    favicon.id = FAVICON_ID;
    favicon.rel = "icon";
    head.appendChild(favicon);
  }
  if (faviconObserver) {
    faviconObserver.disconnect();
    faviconObserver.takeRecords();
  }
  for (const icon of head.querySelectorAll("link[rel~='icon']")) {
    setAttrIfChanged(icon, "type", "image/svg+xml");
    setAttrIfChanged(icon, "sizes", "any");
    setAttrIfChanged(icon, "href", href);
  }
  const Observer = document.defaultView?.MutationObserver;
  if (!faviconObserver && typeof Observer === "function") {
    faviconObserver = new Observer(() => makeFavicon(document));
  }
  if (faviconObserver) faviconObserver.observe(head, FAVICON_OBSERVE);
}

export function makeDocIcons(document) {
  for (const mainLink of document.querySelectorAll(".topic-list-item .main-link")) {
    const titleLink = mainLink.querySelector("a.title") || mainLink.querySelector(".title");
    if (!titleLink) continue;
    if (titleLink.querySelector(".wecom-doc-icon")) continue;
    for (const orphan of mainLink.querySelectorAll(":scope > .wecom-doc-icon")) {
      orphan.remove();
    }
    const icon = document.createElement("span");
    icon.className = "wecom-doc-icon";
    icon.setAttribute("aria-hidden", "true");
    titleLink.prepend(icon);
  }
}

export function makeCreateTopicButton(document) {
  const button = document.querySelector(
    ".navigation-container .create-topic, .list-controls .create-topic, .create-topic"
  );
  if (!button) return;
  button.classList.add("wecom-create-topic");
}

export function makeTopicContext(document) {
  const headerContents = document.querySelector(".d-header .contents");
  if (!headerContents) return;
  const topicTitle = document.querySelector("#topic-title h1, #topic-title .fancy-title");
  let rawTitle = topicTitle?.textContent?.trim().replace(/\s+/g, " ") || "";
  let title = topicTitleFromDocumentTitle(rawTitle || document.title);
  if (!title) return;
  let context = headerContents.querySelector(".wecom-topic-context");
  if (!context) {
    context = document.createElement("div");
    context.className = "wecom-topic-context";
    headerContents.appendChild(context);
  }
  const category = document.querySelector(
    "#topic-title .badge-category__name, #topic-title .badge-wrapper, #topic-title .category-name"
  );
  const categoryText = category?.textContent?.trim().replace(/\s+/g, " ") || "";
  const routeKey = `${location.pathname}|${title}|${categoryText}`;
  if (context.dataset.routeKey === routeKey) return;
  context.dataset.routeKey = routeKey;
  context.textContent = topicContextText(categoryText || null, title);
}

// 返回伪装后的标签页标题；话题页拿不到标题时返回 null（保持原值）
export function documentTitleFor(document, isTopic, raw) {
  if (!isTopic) return "企业微信";
  const topicTitle = document.querySelector("#topic-title h1, #topic-title .fancy-title");
  const rawTitle = topicTitle?.textContent?.trim().replace(/\s+/g, " ") || "";
  const title = topicTitleFromDocumentTitle(rawTitle || raw);
  return title ? `${title} - 企业微信` : null;
}

export function makeDocumentTitle(document, isTopic) {
  const expected = documentTitleFor(document, isTopic, document.title);
  if (expected && document.title !== expected) {
    document.title = expected;
  }
}

const titleHooked = new WeakSet();

// Discourse 的 document-title 服务在切焦点、首页来新话题、路由切换时直接写 document.title。
// 只靠 MutationObserver 事后改回，原标题已经进过 <title>，标签栏会在「LINUX DO - …」和伪装标题间闪。
// 在 setter 里先换成伪装标题，原标题不进 DOM；observer 继续兜底直接改 <title> 节点的写法。
export function hookTitleSetter(document) {
  if (titleHooked.has(document)) return false;
  let proto = Object.getPrototypeOf(document);
  let desc;
  while (proto && !(desc = Object.getOwnPropertyDescriptor(proto, "title"))) {
    proto = Object.getPrototypeOf(proto);
  }
  if (typeof desc?.get !== "function" || typeof desc?.set !== "function") return false;
  titleHooked.add(document);
  Object.defineProperty(document, "title", {
    configurable: true,
    enumerable: desc.enumerable,
    get() {
      return desc.get.call(this);
    },
    set(value) {
      let next = value;
      try {
        const pathname = document.defaultView?.location?.pathname || "";
        next = documentTitleFor(document, isTopicPath(pathname), String(value)) ?? value;
      } catch {
        /* 伪装失败也要让原写入生效 */
      }
      desc.set.call(this, next);
    }
  });
  return true;
}

const tabWatched = new WeakSet();

// 后台标签页不跑 rAF：标题和 favicon 都在 head 里同步纠正，否则标签栏露出 LINUX DO
export function watchTabDisguise(document) {
  const Observer = document.defaultView?.MutationObserver;
  if (tabWatched.has(document) || typeof Observer !== "function") return;
  if (!document.head) {
    document.addEventListener("DOMContentLoaded", () => watchTabDisguise(document), { once: true });
    return;
  }
  tabWatched.add(document);
  const sync = () =>
    runStep(() =>
      makeDocumentTitle(document, isTopicPath(document.defaultView?.location?.pathname || ""))
    );
  new Observer(sync).observe(document.head, {
    childList: true,
    subtree: true,
    characterData: true
  });
  sync();
  runStep(() => makeFavicon(document));
}

export function removeLeftoverToc(document) {
  for (const toc of document.querySelectorAll("aside.wecom-toc")) {
    toc.remove();
  }
}

const CLOAK_MODULE = "discourse/modifiers/post-stream-viewport-tracker";
let cloakingNudgedFor = "";

export function markOpPost(document) {
  for (const post of document.querySelectorAll(".topic-post.wecom-op-post")) {
    if (!post.querySelector("#post_1")) post.classList.remove("wecom-op-post");
  }
  const op = document.querySelector("#post_1")?.closest(".topic-post");
  if (op) op.classList.add("wecom-op-post");
}

// 只让主帖免于 cloak；全局 disableCloaking 会让长帖 DOM 线性膨胀
export function keepOpUncloaked(win, document) {
  try {
    const req = win?.require;
    if (typeof req !== "function") return false;
    const mod = req(CLOAK_MODULE);
    if (typeof mod?.preventCloaking !== "function") return false;
    const postId = Number(
      document?.querySelector("article#post_1")?.dataset?.postId ||
        document?.querySelector("#post_1")?.dataset?.postId
    );
    if (!postId) return false;
    mod.preventCloaking(postId);
    const path = win?.location?.pathname || "";
    if (path && cloakingNudgedFor !== path) {
      cloakingNudgedFor = path;
      win.dispatchEvent(new Event("resize"));
    }
    return true;
  } catch {
    return false;
  }
}

export function applyTheme(document, css) {
  injectStyle(document, css);
  document.documentElement.classList.add(THEME_CLASS);
  syncColor(document);
  if (!document.body) return;
  const mode = applyPageMode(document.documentElement, document.body, location.pathname);
  runStep(() => makeBrand(document));
  runStep(() => makeFavicon(document));
  runStep(() => removeLeftoverToc(document));
  if (mode === "home") {
    document.querySelector(".wecom-topic-context")?.remove();
    runStep(() => makeDocumentTitle(document, false));
    runStep(() => makeCreateTopicButton(document));
    runStep(() => makeDocIcons(document));
  } else if (mode === "topic") {
    runStep(() => keepOpUncloaked(document.defaultView || globalThis, document));
    runStep(() => markOpPost(document));
    runStep(() => makeTopicContext(document));
    runStep(() => makeDocumentTitle(document, true));
  }
}

export function bootstrap(document, css) {
  if (!document.documentElement) {
    setTimeout(() => bootstrap(document, css), 0);
    return;
  }
  applyTheme(document, css);
}

export function bindNavigation(window, document, css) {
  if (window.__wecomNavBound) return;
  window.__wecomNavBound = true;
  let scheduled = false;
  let applying = false;
  const Observer = window.MutationObserver || globalThis.MutationObserver;
  const observer =
    typeof Observer === "function"
      ? new Observer(() => {
          if (applying) return;
          schedule();
        })
      : null;
  const schedule = () => {
    if (scheduled || applying) return;
    scheduled = true;
    const raf = window.requestAnimationFrame || ((cb) => setTimeout(cb, 0));
    raf(() => {
      scheduled = false;
      applying = true;
      try {
        applyTheme(document, css);
      } finally {
        observer?.takeRecords();
        applying = false;
      }
    });
  };
  const observeRoot = () => {
    if (!document.body) {
      document.addEventListener("DOMContentLoaded", observeRoot, { once: true });
      return;
    }
    observer?.observe(document.body, {
      childList: true,
      subtree: true
    });
  };
  observeRoot();
  for (const method of ["pushState", "replaceState"]) {
    const original = window.history[method];
    window.history[method] = function (...args) {
      const result = original.apply(this, args);
      schedule();
      return result;
    };
  }
  window.addEventListener("popstate", schedule);
  window.addEventListener("hashchange", schedule);
  document.addEventListener("turbo:load", schedule);
  document.addEventListener("page:changed", schedule);
  try {
    const colorMedia = window.matchMedia("(prefers-color-scheme: dark)");
    const onColor = () => syncColor(document);
    if (colorMedia.addEventListener) colorMedia.addEventListener("change", onColor);
    else if (colorMedia.addListener) colorMedia.addListener(onColor);
  } catch {}
}

export function start(document, css) {
  runStep(() => hookTitleSetter(document));
  bootstrap(document, css);
  bindNavigation(window, document, css);
  watchTabDisguise(document);
}

