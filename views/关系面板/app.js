/* 关系档案面板 —— 人格 / 用户 / 关系库 / 旧数据 */
(function () {
  "use strict";

  var PLUGIN = "astrbot_plugin_relationship";
  var API_PREFIX = "page";
  var HTTP_BASES = [
    "/api/v1/plugins/extensions/" + PLUGIN + "/page",
    "/api/plug/" + PLUGIN + "/page"
  ];
  var INTRO_HOLD = 3600;
  var INTRO_FADE = 400;
  var THEME_KEY = "rel_panel_theme";

  var NAV = [
    { id: "overview", label: "总览" },
    { id: "personas", label: "人格" },
    { id: "users", label: "用户" },
    { id: "library", label: "关系库" },
    { id: "legacy", label: "旧数据" }
  ];
  var ICONS = {
    overview: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="5" rx="2"/><rect x="13" y="10" width="8" height="11" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/></svg>',
    personas: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>',
    users: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5"/><path d="M16 5.5a3.5 3.5 0 0 1 0 7"/><path d="M17.5 14.5c2.3.7 4 2.4 4 5.5"/></svg>',
    library: '<svg viewBox="0 0 24 24"><path d="M4 5h6v14H4zM14 5h6v14h-6z"/><path d="M7 2v2M17 2v2"/></svg>',
    legacy: '<svg viewBox="0 0 24 24"><path d="M3 7h18v13H3z"/><path d="M8 7V4h8v3"/><path d="M3 12h18"/></svg>'
  };
  var TITLES = {
    overview: "总览",
    personas: "人格",
    users: "用户关系",
    user: "关系档案",
    library: "关系库",
    legacy: "旧数据"
  };
  var HINTS = {
    overview: "先看整体，再进具体人格",
    personas: "一个 AstrBot 人格一份档案",
    users: "按人格分开，点开可以改性情",
    user: "私下是默认层；公开层只有群里打开开关才用",
    library: "139 个预设，可现场拼一个",
    legacy: "旧 BOT 桶只复制，不删除"
  };
  var DIAL_KEYS = [
    { key: "distance", label: "距离" },
    { key: "tension", label: "张力" },
    { key: "expression", label: "表达" },
    { key: "initiative", label: "主动" },
    { key: "possessiveness", label: "占有" }
  ];

  var state = {
    view: "overview",
    scope: "",
    uid: "",
    q: "",
    cat: "",
    sort: "recent",
    page: 1,
    pageSize: 24,
    meta: null,
    presets: null,
    personas: null,
    presetMap: {},
    detail: null,
    detailTab: "private",
    draft: null,
    draftNote: "",
    publicInGroup: false,
    composer: null,
    composerNote: "",
    composerScope: "",
    composerUid: "",
    libraryUsers: [],
    libraryQ: "",
    libraryCat: "",
    pickedPreset: "",
    token: 0,
    previewToken: 0,
    revealed: false,
    applied: false,
    previewTimer: 0,
    searchTimer: 0,
    toastTimer: 0,
    dirty: false,
    theme: "mist"
  };

  /* ---------------- 工具 ---------------- */
  function $(id) { return document.getElementById(id); }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function clone(value) {
    if (value == null) return value;
    return JSON.parse(JSON.stringify(value));
  }

  function num(value) {
    var n = Number(value);
    return isFinite(n) ? n : 0;
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function fmtTime(ts) {
    var v = num(ts);
    if (!v) return "—";
    var d = new Date(v * 1000);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " +
      pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function setStatus(text, cls) {
    var n = $("navStatus");
    if (!n) return;
    n.textContent = text;
    n.className = "status" + (cls ? " " + cls : "");
  }

  function banner(text, kind) {
    var node = $("banner");
    if (!node) return;
    if (!text) {
      node.hidden = true;
      node.textContent = "";
      return;
    }
    node.hidden = false;
    node.className = "banner" + (kind === "warn" ? " warn" : "");
    node.textContent = text;
  }

  function toast(text, bad) {
    var node = $("toast");
    if (!node) return;
    node.hidden = false;
    node.className = "toast" + (bad ? " bad" : "");
    node.textContent = text;
    void node.offsetWidth;
    node.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () {
      node.classList.remove("show");
      setTimeout(function () { if (!node.classList.contains("show")) node.hidden = true; }, 220);
    }, 2600);
  }

  function openModal(title, body) {
    var modal = $("modal");
    if (!modal) return;
    var t = $("modalTitle");
    var b = $("modalBody");
    if (t) t.textContent = title || "";
    if (b) b.textContent = body || "";
    modal.hidden = false;
  }

  function closeModal() {
    var modal = $("modal");
    if (modal) modal.hidden = true;
  }

  function setHtml(html) {
    var view = $("view");
    if (!view) return;
    view.innerHTML = html;
    view.classList.remove("view-in");
    void view.offsetWidth;
    view.classList.add("view-in");
    animateNumbers();
  }

  function animateNumbers() {
    var nodes = document.querySelectorAll("[data-count]");
    Array.prototype.forEach.call(nodes, function (node) {
      var target = num(node.getAttribute("data-count"));
      if (reducedMotion()) {
        node.textContent = String(target);
        return;
      }
      var start = null;
      var dur = 700;
      function step(now) {
        if (start === null) start = now;
        var p = Math.min(1, (now - start) / dur);
        var eased = 1 - Math.pow(1 - p, 3);
        node.textContent = String(Math.round(target * eased));
        if (p < 1) requestAnimationFrame(step);
      }
      node.textContent = "0";
      requestAnimationFrame(step);
    });
  }

  function markDirty() {
    state.dirty = true;
    updateDirtyUi();
  }

  function clearDirty() {
    state.dirty = false;
    updateDirtyUi();
  }

  function updateDirtyUi() {
    var chip = $("dirtyChip");
    if (chip) chip.hidden = !state.dirty;
    var btn = document.querySelector('[data-action="save-profile"]');
    if (btn) btn.classList.toggle("pulse", state.dirty);
  }

  function applyTheme(name) {
    var theme = name === "paper" ? "paper" : "mist";
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    var btn = $("btnTheme");
    if (btn) {
      btn.textContent = theme === "paper" ? "☾" : "☀";
      btn.title = theme === "paper" ? "切换到深色" : "切换到浅色";
    }
    try { sessionStorage.setItem(THEME_KEY, theme); } catch (e) { /* 无存储也能用 */ }
  }

  function chips(values) {
    return (values || []).map(function (v) {
      return '<span class="chip">' + esc(v) + "</span>";
    }).join("");
  }

  function joinText(values) {
    return (values || []).join("、");
  }

  /* ---------------- 接口 ---------------- */
  function getBridge() {
    return window.AstrBotPluginView || window.AstrBotPluginPage || null;
  }

  async function waitBridge(timeout) {
    timeout = timeout || 3000;
    var end = Date.now() + timeout;
    var bridge = getBridge();
    while (!bridge && Date.now() < end) {
      await sleep(70);
      bridge = getBridge();
    }
    if (bridge && typeof bridge.ready === "function") {
      try { await Promise.race([bridge.ready(), sleep(1500)]); } catch (e) { /* 桥没给上下文也能用 */ }
    }
    return bridge;
  }

  function unwrap(data) {
    if (data && typeof data === "object") {
      if (data.status === "error") throw new Error(data.message || "接口返回错误");
      if (data.ok === false) throw new Error(data.error || "接口返回错误");
      if (data.ok === true && Object.prototype.hasOwnProperty.call(data, "data")) {
        return data.data;
      }
    }
    return data;
  }

  async function httpReq(path, params, body) {
    var qs = "";
    if (params) {
      var parts = [];
      Object.keys(params).forEach(function (key) {
        if (params[key] === "" || params[key] == null) return;
        parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(params[key]));
      });
      if (parts.length) qs = "?" + parts.join("&");
    }
    var lastError = null;
    for (var i = 0; i < HTTP_BASES.length; i++) {
      try {
        var response = await fetch(HTTP_BASES[i] + "/" + path + qs, {
          method: body === undefined ? "GET" : "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: body === undefined ? {} : { "Content-Type": "application/json" },
          body: body === undefined ? undefined : JSON.stringify(body)
        });
        var data = null;
        try { data = await response.json(); } catch (e2) { data = null; }
        if (!data) throw new Error("HTTP " + response.status);
        return unwrap(data);
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError || new Error("请求失败");
  }

  async function api(path, params, body) {
    var bridge = await waitBridge(2500);
    if (bridge && typeof bridge.apiGet === "function") {
      var data = body === undefined
        ? await bridge.apiGet(API_PREFIX + "/" + path, params || {})
        : await bridge.apiPost(API_PREFIX + "/" + path, body);
      return unwrap(data);
    }
    return httpReq(path, params, body);
  }

  /* ---------------- 人格 / 作用域 ---------------- */
  function scopeList() {
    var list = (state.meta && state.meta.scopes) ? state.meta.scopes.slice() : [];
    var keys = {};
    list.forEach(function (item) { keys[item.key] = true; });
    if (!keys["unresolved"]) {
      list.push({ key: "unresolved", name: "未解析", source: "没有解析到人格" });
    }
    return list;
  }

  function scopeLabel(scope) {
    var found = null;
    scopeList().forEach(function (item) {
      if (item.key === scope) found = item;
    });
    return found ? (found.name || found.key) : (scope || "全部人格");
  }

  function scopeOptionsHtml(selected, includeAll) {
    var out = [];
    if (includeAll) {
      out.push('<option value=""' + (selected ? "" : " selected") + '>全部人格</option>');
    }
    scopeList().forEach(function (item) {
      out.push('<option value="' + esc(item.key) + '"' + (item.key === selected ? " selected" : "") + ">" +
        esc(item.name || item.key) + "</option>");
    });
    return out.join("");
  }

  function fillScopeSelect() {
    var select = $("scopeSelect");
    if (!select) return;
    select.innerHTML = scopeOptionsHtml(state.scope, true);
  }

  function presetByName(name) {
    return state.presetMap[name] || null;
  }

  function blankProfile(primary) {
    return {
      primary: primary || "",
      traits: [],
      setting: [],
      distance: "有界",
      tension: "稳",
      expression: "直",
      initiative: "中",
      possessiveness: "中",
      core: ""
    };
  }

  function normalizeDraft(profile) {
    var out = blankProfile(profile && profile.primary);
    if (!profile) return out;
    out.traits = Array.isArray(profile.traits) ? profile.traits.slice(0, 3) : [];
    out.setting = Array.isArray(profile.setting) ? profile.setting.slice(0, 2) : [];
    ["distance", "tension", "expression", "initiative", "possessiveness"].forEach(function (key) {
      if (profile[key]) out[key] = profile[key];
    });
    out.core = String(profile.core || "").slice(0, 40);
    return out;
  }

  /* ---------------- 启动 ---------------- */
  async function loadBootstrap() {
    var result = await Promise.all([api("meta"), api("presets"), api("personas")]);
    return { meta: result[0], presets: result[1], personas: result[2] };
  }

  function applyBootstrap(data) {
    if (state.applied) return;
    state.applied = true;
    state.meta = data.meta;
    state.presets = data.presets;
    state.personas = data.personas;
    state.presetMap = {};
    (state.presets.items || []).forEach(function (item) { state.presetMap[item.name] = item; });
    var version = $("navVer");
    if (version) {
      version.textContent = "v" + (state.meta.plugin_version || "3.1.0") + " · data " + (state.meta.data_version || 5);
    }
    if (!scopeList().some(function (item) { return item.key === state.scope; })) {
      state.scope = "";
    }
    fillScopeSelect();
    setStatus("已连接", "ok");
    var ro = $("roBanner");
    if (ro) {
      if (state.meta.read_only) {
        ro.hidden = false;
        ro.textContent = "数据文件损坏，已进入只读模式：面板和指令都不会写入，原文件没有改动。修好文件后重启插件即可恢复。";
      } else {
        ro.hidden = true;
        ro.textContent = "";
      }
    }
    if (state.meta.load_error) banner(state.meta.load_error, "warn");
    renderNav();
    route();
  }

  function applyBootstrapError(error) {
    setStatus("连接失败", "bad");
    banner("面板接口没有连上：" + (error && error.message ? error.message : error) + "。请确认 AstrBot 仍在运行，并且 panel_enabled 没关。", "warn");
    setHtml('<div class="empty"><strong>面板暂时读不到数据</strong>' +
      "检查 AstrBot 是否在运行、插件是否加载成功，然后点左下角「重载」。</div>");
  }

  function reveal() {
    if (state.revealed) return;
    state.revealed = true;
    document.body.classList.remove("booting");
    var app = $("app");
    var intro = $("intro");
    if (app) app.classList.add("ready");
    if (intro) {
      intro.classList.add("out");
      setTimeout(function () { intro.hidden = true; }, INTRO_FADE + 80);
    }
  }

  function startBoot() {
    try {
      var savedTheme = sessionStorage.getItem(THEME_KEY);
      if (savedTheme) applyTheme(savedTheme);
      else applyTheme("mist");
    } catch (e) {
      applyTheme("mist");
    }
    bindGlobal();
    renderNav();
    var intro = $("intro");
    if (intro) intro.addEventListener("click", reveal);
    var bootData = null;
    var bootError = null;
    loadBootstrap().then(function (data) {
      bootData = data;
      if (state.revealed) applyBootstrap(data);
    }).catch(function (error) {
      bootError = error;
      if (state.revealed) applyBootstrapError(error);
    });
    setTimeout(function () {
      reveal();
      if (bootData) {
        applyBootstrap(bootData);
      } else if (bootError) {
        applyBootstrapError(bootError);
      } else {
        setStatus("读取中", "");
        setHtml('<div class="skeleton tall"></div>');
        setTimeout(function () {
          if (bootData) applyBootstrap(bootData);
          else if (bootError) applyBootstrapError(bootError);
        }, 1200);
      }
    }, INTRO_HOLD);
  }

  /* ---------------- 导航 / 路由 ---------------- */
  function legacyEnabled() {
    return !(state.meta && state.meta.show_legacy_page === false);
  }

  function renderNav() {
    var box = $("nav");
    if (!box) return;
    var out = ['<div class="nav-label">视图</div>'];
    NAV.forEach(function (item) {
      if (item.id === "legacy" && !legacyEnabled()) return;
      out.push('<button type="button" class="nav-item' + (state.view === item.id ? " on" : "") +
        '" data-go="' + item.id + '"><span class="nav-ico" aria-hidden="true">' + (ICONS[item.id] || "") +
        '</span><span class="nav-txt">' + esc(item.label) + "</span></button>");
    });
    box.innerHTML = out.join("");
  }

  function setActiveNav() {
    var nodes = document.querySelectorAll("#nav [data-go]");
    Array.prototype.forEach.call(nodes, function (node) {
      node.classList.toggle("on", node.getAttribute("data-go") === state.view);
    });
  }

  function confirmLeaveDirty() {
    if (!state.dirty) return true;
    if (!window.confirm("当前草稿还没保存，离开会丢掉改动，继续吗？")) return false;
    clearDirty();
    return true;
  }

  function go(view) {
    if (!view) return;
    if (state.view === "user" && view !== "user" && !confirmLeaveDirty()) return;
    state.view = view;
    if (view !== "user") {
      state.uid = "";
    }
    renderNav();
    route();
  }

  async function route() {
    var token = ++state.token;
    if (state.view === "legacy" && !legacyEnabled()) state.view = "overview";
    setActiveNav();
    banner("");
    var title = $("viewTitle");
    var hint = $("viewHint");
    if (title) title.textContent = TITLES[state.view] || "";
    if (hint) hint.textContent = HINTS[state.view] || "";
    var view = $("view");
    if (!view) return;
    setHtml('<div class="skeleton tall"></div>');
    if (!state.applied) return;
    try {
      if (state.view === "overview") await renderOverview(token);
      else if (state.view === "personas") await renderPersonas(token);
      else if (state.view === "users") await renderUsers(token);
      else if (state.view === "user") await renderUser(token);
      else if (state.view === "library") await renderLibrary(token);
      else if (state.view === "legacy") await renderLegacy(token);
    } catch (error) {
      if (token !== state.token) return;
      banner("读取失败：" + (error && error.message ? error.message : error), "warn");
      setHtml('<div class="empty"><strong>这一页没读出来</strong>' +
        "可以点「重载」再试，或者先回总览。</div>");
    }
  }

  /* ---------------- 总览 ---------------- */
  async function renderOverview(token) {
    var data = await api("overview");
    if (token !== state.token) return;
    var cats = data.categories || [];
    var maxCount = 1;
    cats.forEach(function (row) { maxCount = Math.max(maxCount, num(row.count)); });
    var out = [];
    out.push('<div class="grid tiles">');
    out.push(tile("档案", data.total_users, "条", "当前人格作用域下的全部用户"));
    out.push(tile("人格作用域", (data.scopes || []).length, "个", "有档案的人格"));
    out.push(tile("今日活跃", data.active_today, "人", "今天有互动的用户"));
    out.push(tile("旧 BOT 桶", (data.legacy_bots || []).length, "个",
      "只复制，不删除" + (num(data.expiring) ? " · 已过期 " + num(data.expiring) : "")));
    out.push("</div>");

    out.push('<div class="split" style="margin-top:12px">');
    out.push('<div class="stack">');
    out.push('<div class="card" style="--i:0"><div class="section-title"><h2>分类分布</h2><span class="hint">档案数</span></div>');
    if (!cats.length) {
      out.push('<div class="empty">还没有关系档案。去聊天里发「设置关系 恋人」，或者先去关系库挑一条。</div>');
    } else {
      out.push('<div class="bars">');
      cats.forEach(function (row, index) {
        var width = Math.max(2, Math.round(num(row.count) / maxCount * 100));
        out.push('<div class="bar-row" style="--i:' + index + '"><span>' + esc(row.name) + "</span>" +
          '<div class="bar-track"><div class="bar-fill" style="--w:' + width + '%"></div></div>' +
          '<span class="right faint">' + num(row.count) + "</span></div>");
      });
      out.push("</div>");
    }
    out.push("</div>");

    out.push('<div class="card" style="--i:1"><div class="section-title"><h2>最近变更</h2><span class="hint">' +
      (data.recent_events || []).length + ' 条</span></div>');
    if (!(data.recent_events || []).length) {
      out.push('<div class="faint small">还没有变更记录。</div>');
    } else {
      out.push('<div class="timeline">');
      data.recent_events.forEach(function (row, index) {
        out.push('<div class="event" style="animation-delay:' + Math.min(index, 10) * 25 + 'ms"><span class="time">' +
          esc(row.at_text || "—") + "</span>" +
          '<span class="what">' + esc(row.text || "") + "</span></div>");
      });
      out.push("</div>");
    }
    out.push("</div>");
    out.push("</div>");

    out.push('<div class="stack">');
    out.push('<div class="card" style="--i:0"><div class="section-title"><h2>对外导出</h2><span class="hint">' +
      (data.config && data.config.export_to_social ? "已开" : "未开") + '</span></div>');
    out.push(exportHtml(data.export || {}));
    out.push('<div class="row" style="margin-top:10px"><button class="btn sm" type="button" data-action="export-run">立即写一次</button>' +
      '<button class="btn quiet sm" type="button" data-action="export-preview">预览导出内容</button>' +
      '<span class="faint tiny">写不写由 AstrBot 插件配置决定</span></div>');
    out.push("</div>");

    out.push('<div class="card" style="--i:1"><div class="section-title"><h2>当前规则</h2><span class="hint">在 AstrBot 插件配置里改</span></div>');
    out.push('<div class="kv">');
    out.push('<span class="k">默认层</span><span class="v">私下（群聊和私聊都用私下，除非用户打开公开开关）</span>');
    out.push('<span class="k">群覆盖</span><span class="v">' + (data.config && data.config.separate_group_relation ? "开" : "关") + "</span>");
    out.push('<span class="k">TTL</span><span class="v">' + (data.config && data.config.relation_ttl_days ? data.config.relation_ttl_days + " 天" : "不过期") + "</span>");
    out.push('<span class="k">注入档</span><span class="v">meta_level ' + (data.config && data.config.meta_level != null ? data.config.meta_level : 1) + "</span>");
    out.push("</div></div>");
    out.push("</div>");
    out.push("</div>");

    if ((data.scopes || []).length) {
      out.push('<div class="card" style="margin-top:12px;--i:2"><div class="section-title"><h2>人格作用域</h2>' +
        '<button class="btn quiet sm" type="button" data-go="personas">全部</button></div><div class="grid three">');
      data.scopes.forEach(function (item) {
        out.push('<div class="card persona-card" data-action="use-scope" data-scope="' + esc(item.scope) + '">' +
          '<div class="key">' + esc(item.scope) + "</div>" +
          '<div class="name">' + esc(item.name) + "</div>" +
          '<div class="card-sub">' + num(item.count) + " 条档案</div></div>");
      });
      out.push("</div></div>");
    }
    setHtml(out.join(""));
  }

  function tile(label, value, unit, foot) {
    return '<div class="card tile"><span class="label">' + esc(label) + '</span>' +
      '<span class="num"><span data-count="' + num(value) + '">0</span><small>' + esc(unit) + "</small></span>" +
      '<span class="foot">' + esc(foot) + "</span></div>";
  }

  function exportHtml(status) {
    if (!status || !Object.keys(status).length) {
      return '<div class="faint small">还没读过导出状态。</div>';
    }
    var out = ['<div class="kv">'];
    var keys = Object.keys(status).slice(0, 6);
    keys.forEach(function (key) {
      var value = status[key];
      if (value && typeof value === "object") value = JSON.stringify(value);
      out.push('<span class="k">' + esc(key) + '</span><span class="v">' + esc(value) + "</span>");
    });
    out.push("</div>");
    return out.join("");
  }

  /* ---------------- 人格 ---------------- */
  async function renderPersonas(token) {
    var result = await Promise.all([api("personas"), api("overview")]);
    if (token !== state.token) return;
    var data = result[0];
    var counts = {};
    (result[1].scopes || []).forEach(function (item) { counts[item.scope] = num(item.count); });
    var out = [];
    out.push('<div class="card" style="--i:0"><div class="section-title"><h2>AstrBot 人格</h2>' +
      '<span class="hint">关系档案按人格 id 分开</span></div><div class="grid three">');
    (data.items || []).forEach(function (item, index) {
      out.push('<div class="card persona-card" style="--i:' + Math.min(index, 10) + '" data-action="use-scope" data-scope="' + esc(item.key) + '">' +
        '<div class="key">' + esc(item.key) + "</div>" +
        '<div class="name">' + esc(item.name || item.persona_id) + "</div>" +
        '<div class="card-sub">' + esc(item.source || "人格") + " · " + (counts[item.key] || 0) + " 条档案</div>" +
        '<div class="row" style="margin-top:10px"><span class="chip accent">进入用户</span></div>' +
        "</div>");
    });
    out.push("</div></div>");

    out.push('<div class="card" style="margin-top:12px;--i:1"><div class="section-title"><h2>未解析</h2>' +
      '<span class="hint">解析不到人格时仍可设置关系</span></div>' +
      '<div class="faint small">这些档案挂在 unresolved 下；以后解析到人格，可以再复制过去。</div>' +
      '<div class="row" style="margin-top:10px"><span class="chip">' + (counts["unresolved"] || 0) + " 条</span>" +
      '<button class="btn quiet sm" type="button" data-action="use-scope" data-scope="unresolved">进入</button></div></div>');

    out.push('<div class="card" style="margin-top:12px;--i:2"><div class="section-title"><h2>旧 BOT 桶</h2>' +
      '<span class="hint">只复制，不删除</span></div>');
    if (!(data.legacy_bots || []).length) {
      out.push('<div class="faint small">没有旧 BOT 桶。v2.6.2 之前的数据如果存在，会在这里出现。</div>');
    } else {
      out.push('<div class="inline" style="margin-bottom:8px"><label class="field grow"><span class="faint tiny">复制到</span>' +
        '<select class="select" id="personaCopyTarget">' + scopeOptionsHtml(state.scope, false) + "</select></label></div>");
      out.push('<div class="timeline">');
      data.legacy_bots.forEach(function (item) {
        out.push('<div class="event"><span class="time">旧 BOT</span><span class="what">' +
          esc(item.bot) + " · " + num(item.count) + " 条 " +
          '<button class="btn sm" type="button" data-action="copy-legacy-bot" data-bot="' + esc(item.bot) + '">复制到当前人格</button>' +
          "</span></div>");
      });
      out.push("</div>");
    }
    out.push("</div>");
    setHtml(out.join(""));
  }

  /* ---------------- 用户列表 ---------------- */
  async function renderUsers(token) {
    var cats = (state.meta && state.meta.categories) || [];
    var out = [];
    out.push('<div class="card filters-wrap" style="--i:0">');
    out.push('<form class="filters" id="userFilters">');
    out.push('<label class="field grow"><span class="faint tiny">搜索</span>' +
      '<input class="input" id="userSearch" name="q" value="' + esc(state.q) + '" placeholder="QQ / 关系 / 备注 / 核心" autocomplete="off">' +
      "</label>");
    out.push('<label class="field"><span class="faint tiny">分类</span><select class="select" name="category">' +
      '<option value="">全部分类</option>' +
      cats.map(function (item) {
        return '<option value="' + esc(item.name) + '"' + (state.cat === item.name ? " selected" : "") + ">" +
          esc(item.name) + "（" + num(item.count) + "）</option>";
      }).join("") + "</select></label>");
    out.push('<label class="field"><span class="faint tiny">排序</span><select class="select" name="sort">' +
      '<option value="recent"' + (state.sort === "recent" ? " selected" : "") + ">最近变更</option>" +
      '<option value="affection"' + (state.sort === "affection" ? " selected" : "") + ">好感高</option>" +
      '<option value="name"' + (state.sort === "name" ? " selected" : "") + ">关系名</option>" +
      '<option value="uid"' + (state.sort === "uid" ? " selected" : "") + ">QQ</option>" +
      "</select></label>");
    out.push('<button class="btn primary" type="submit">筛选</button>');
    out.push("</form>");
    out.push('<div class="row between" style="margin-top:10px"><span class="faint tiny">输入即筛选；点卡片查看完整档案</span>' +
      '<button class="btn primary sm" type="button" data-action="toggle-new-user">＋ 新建档案</button></div>');
    out.push('<div class="new-user" id="newUserPanel" hidden>' +
      '<form class="inline" id="newUserForm">' +
      '<label class="field grow"><span class="faint tiny">QQ</span>' +
      '<input class="input" name="uid" placeholder="对方 QQ 号" autocomplete="off"></label>' +
      '<label class="field grow"><span class="faint tiny">关系</span>' +
      '<input class="input" name="relation" list="relOptionsNew" placeholder="恋人 / 朋友 / 自定义" autocomplete="off">' +
      '<datalist id="relOptionsNew">' + presetOptionsHtml() + "</datalist></label>" +
      '<label class="field grow"><span class="faint tiny">备注（可选）</span>' +
      '<input class="input" name="note" placeholder="称呼或一句补充" autocomplete="off"></label>' +
      '<button class="btn primary" type="submit">保存</button>' +
      '<button class="btn quiet" type="button" data-action="toggle-new-user">取消</button>' +
      "</form></div>");
    out.push("</div>");
    out.push('<div class="row between" style="margin:10px 2px 8px"><span class="faint small" id="userCount">读取中…</span>' +
      '<button class="btn quiet sm" type="button" data-go="library">去关系库</button></div>');
    out.push('<div id="userList"><div class="skeleton tall"></div></div>');
    out.push('<div id="userPager" class="pager"></div>');
    setHtml(out.join(""));
    await loadUserList(token);
  }

  function presetOptionsHtml() {
    return (state.presets && state.presets.items || []).map(function (item) {
      return '<option value="' + esc(item.name) + '"></option>';
    }).join("");
  }

  async function loadUserList(token) {
    if (token != null && token !== state.token) return;
    var data = await api("users", {
      scope: state.scope,
      q: state.q,
      category: state.cat,
      sort: state.sort,
      limit: state.pageSize,
      page: state.page
    });
    if (token != null && token !== state.token) return;
    var list = $("userList");
    if (!list) return;
    var items = data.items || [];
    var total = num(data.total);
    var pages = Math.max(1, num(data.pages));
    if (state.page > pages) state.page = pages;
    var count = $("userCount");
    if (count) {
      count.textContent = (state.scope ? ("人格：" + scopeLabel(state.scope) + " · ") : "全部人格 · ") +
        "共 " + total + " 条" + (total ? " · 第 " + state.page + " / " + pages + " 页" : "");
    }
    if (!items.length) {
      list.innerHTML = '<div class="empty"><strong>没有匹配的关系档案</strong>' +
        "换个搜索词，或者点「新建档案」直接给一个 QQ 设置关系。<br>也可以在「关系库」挑一条，现场拼好再保存。</div>";
      renderUserPager(pages, total);
      return;
    }
    var out = ['<div class="grid two">'];
    items.forEach(function (row, index) {
      var traits = (row.traits || []).slice(0, 3);
      var dials = "距离" + (row.distance || "有界") + " · 张力" + (row.tension || "稳") +
        " · 主动" + (row.initiative || "中") + " · 占有" + (row.possessiveness || "中");
      out.push('<div class="card user-card" style="--i:' + Math.min(index, 12) + '" data-action="open-user" data-scope="' +
        esc(row.scope) + '" data-uid="' + esc(row.uid) + '">');
      out.push('<div class="row between"><span class="uid">QQ ' + esc(row.uid) + "</span>" +
        '<span class="chip ' + (row.expired ? "bad" : "accent") + '">' + esc(row.scope_name || scopeLabel(row.scope)) + "</span></div>");
      out.push('<div class="rel">' + esc(row.relation || "") + "</div>");
      out.push('<div class="row" style="margin-top:6px">' +
        '<span class="chip">' + esc(row.category || "自定义") + "</span>" +
        (row.roleplay ? '<span class="chip warm">演绎向</span>' : "") +
        (row.has_public ? '<span class="chip">有公开层</span>' : "") +
        (row.expired ? '<span class="chip bad">已过期</span>' : "") +
        (row.note ? '<span class="chip">备注 ' + esc(row.note) + "</span>" : "") +
        "</div>");
      if (traits.length) out.push('<div class="row" style="margin-top:6px">' + chips(traits) + "</div>");
      out.push('<div class="meta">' + esc(dials) + " · 好感 " + num(row.affection) + "</div>");
      out.push('<div class="preview">' + esc(row.core || "") + "</div>");
      out.push("</div>");
    });
    out.push("</div>");
    list.innerHTML = out.join("");
    renderUserPager(pages, total);
  }

  function renderUserPager(pages, total) {
    var box = $("userPager");
    if (!box) return;
    if (pages <= 1) {
      box.innerHTML = "";
      return;
    }
    var cur = Math.min(Math.max(1, state.page), pages);
    box.innerHTML = '<button class="btn quiet sm" type="button" data-action="users-page" data-page="' + (cur - 1) + '"' +
      (cur <= 1 ? " disabled" : "") + '>上一页</button>' +
      '<span class="faint small">第 ' + cur + " / " + pages + " 页 · 共 " + total + " 条</span>" +
      '<button class="btn quiet sm" type="button" data-action="users-page" data-page="' + (cur + 1) + '"' +
      (cur >= pages ? " disabled" : "") + '>下一页</button>';
  }

  /* ---------------- 单个用户 ---------------- */
  async function renderUser(token) {
    if (!state.uid) {
      var listing = await api("users", { scope: state.scope, limit: 12 });
      if (token !== state.token) return;
      var out = ['<div class="card" style="--i:0"><div class="section-title"><h2>选一个用户</h2>' +
        '<span class="hint">先点开，再改档案</span></div><div class="grid two">'];
      if (!(listing.items || []).length) {
        out.push('<div class="empty"><strong>这个作用域还没有档案</strong>' +
          "去「关系库」挑一条，或者回聊天里发「设置关系 恋人」。</div>");
      } else {
        listing.items.forEach(function (row, index) {
          out.push('<div class="card user-card" style="--i:' + index + '" data-action="open-user" data-scope="' +
            esc(row.scope) + '" data-uid="' + esc(row.uid) + '">' +
            '<div class="uid">QQ ' + esc(row.uid) + "</div>" +
            '<div class="rel">' + esc(row.relation) + "</div>" +
            '<div class="meta">' + esc(row.scope_name || "") + "</div></div>");
        });
      }
      out.push("</div></div>");
      setHtml(out.join(""));
      return;
    }
    var data = await api("user", { scope: state.scope, uid: state.uid });
    if (token !== state.token) return;
    state.detail = data;
    state.draft = normalizeDraft(data.private || {});
    state.draftNote = data.note || "";
    state.publicInGroup = !!data.use_public_in_group;
    state.detailTab = "private";
    clearDirty();
    renderUserPage(data);
  }

  function renderUserPage(data) {
    var profile = state.draft || normalizeDraft(data.private || {});
    var out = [];
    out.push('<div class="card" style="--i:0"><div class="row between">');
    out.push('<div><div class="row"><button class="btn quiet sm" type="button" data-go="users">返回</button>' +
      '<span class="chip accent">' + esc(scopeLabel(data.scope)) + "</span>" +
      '<span class="chip mono">QQ ' + esc(data.uid) + "</span>" +
      (data.expired ? '<span class="chip bad">已过期</span>' : "") +
      '<span class="chip warn" id="dirtyChip" hidden>未保存</span></div>' +
      '<div class="card-title" style="margin-top:8px;font-size:22px">' + esc(profile.primary || "未命名") + "</div>" +
      '<div class="card-sub">' + esc(data.relation_label || "") + " · " + esc(data.src_text || "") +
      (data.legacy_from ? " · 来自旧 BOT " + esc(data.legacy_from) : "") + "</div></div>");
    out.push('<div class="row"><button class="btn quiet sm" type="button" data-go="users">列表</button>' +
      '<button class="btn danger sm" type="button" data-action="clear-profile">清除关系</button></div>');
    out.push("</div></div>");

    out.push('<div class="split" style="margin-top:12px">');
    out.push('<div class="stack">');
    out.push('<div class="card" style="--i:1"><div class="row between"><div class="tabs">' +
      '<button type="button" class="tab' + (state.detailTab === "private" ? " on" : "") + '" data-action="tab" data-tab="private">私下</button>' +
      '<button type="button" class="tab' + (state.detailTab === "public" ? " on" : "") + '" data-action="tab" data-tab="public">公开</button>' +
      "</div>" +
      '<span class="faint tiny">' + (state.detailTab === "private" ? "默认层：群聊和私聊都用它" : "群里只有打开开关才用这一层") + "</span></div>" +
      '<div id="editorMount" style="margin-top:12px"></div></div>');
    out.push('<div class="card" style="--i:2"><div class="section-title"><h2>变更历史</h2><span class="hint">' +
      ((data.history || []).length) + ' 条</span></div>');
    if (!(data.history || []).length) {
      out.push('<div class="faint small">还没有变更。保存一次档案就会记一条。</div>');
    } else {
      out.push('<div class="timeline">');
      data.history.slice(0, 20).forEach(function (row, index) {
        out.push('<div class="event" style="animation-delay:' + Math.min(index, 10) * 25 + 'ms"><span class="time">' +
          esc(row.at_text || "—") + "</span>" +
          '<span class="what">' + esc((row.from || "（无）") + " → " + (row.to || "（无）")) +
          (row.by_text ? " · " + esc(row.by_text) : "") + (row.note ? " · " + esc(row.note) : "") + "</span></div>");
      });
      out.push("</div>");
    }
    out.push("</div>");

    out.push('<div class="card" style="--i:3"><div class="section-title"><h2>群覆盖</h2><span class="hint">' +
      ((data.groups || []).length) + ' 条</span></div>');
    if (!(data.groups || []).length) {
      out.push('<div class="faint small">没有群覆盖。开了 separate_group_relation 后，可以在这里给某个群单独设关系。</div>');
    } else {
      data.groups.forEach(function (group) {
        out.push('<div class="group-row"><span class="small wrap">' + esc(group.umo) +
          ' <span class="faint">→</span> ' + esc(group.relation) + "</span>" +
          '<button class="btn quiet sm" type="button" data-action="clear-group" data-umo="' + esc(group.umo) + '">清除</button></div>');
      });
    }
    out.push('<div class="inline" style="margin-top:10px">' +
      '<input class="input grow" id="groupUmo" placeholder="群会话标识，如 aiocqhttp:GroupMessage:123456" autocomplete="off">' +
      '<input class="input" id="groupRel" list="relOptionsGroup" placeholder="群内关系" style="max-width:130px" autocomplete="off">' +
      '<datalist id="relOptionsGroup">' + presetOptionsHtml() + "</datalist>" +
      '<button class="btn sm" type="button" data-action="add-group">添加</button></div>' +
      '<div class="faint tiny" style="margin-top:6px">群覆盖优先于公开/私下层；需要先在插件配置打开 separate_group_relation。</div></div>');
    out.push("</div>");

    out.push('<div class="stack">');
    out.push('<div class="card" style="--i:1"><div class="section-title"><h2>注入预览</h2><span class="hint" id="previewState">' +
      (state.detailTab === "private" ? "私下层" : "公开层") + '</span></div><div class="preview" id="hintPreview"></div>' +
      '<div class="faint tiny" style="margin-top:7px">这是模型实际收到的那段文字；改上面的标签或刻度会跟着变。</div></div>');
    out.push('<div class="card" style="--i:2"><div class="section-title"><h2>档案旁注</h2></div><div class="kv">');
    out.push('<span class="k">好感</span><span class="v">' + num(data.affection) + " · " + esc(data.phase || "陌生") + "</span>");
    out.push('<span class="k">互动</span><span class="v">' + num(data.count) + " 句</span>");
    out.push('<span class="k">最近</span><span class="v">' + esc(data.last_text || "—") + "</span>");
    out.push('<span class="k">认得</span><span class="v">' + esc(data.first_text || "—") + "</span>");
    out.push('<span class="k">公开层</span><span class="v">' + (data.public && data.public.primary ? "有 · " + esc(data.public.primary) : "未建") + "</span>");
    out.push("</div></div>");

    var trend = data.trend || [];
    var trendMax = 1;
    var trendSum = 0;
    trend.forEach(function (row) {
      trendMax = Math.max(trendMax, num(row.count));
      trendSum += num(row.count);
    });
    out.push('<div class="card" style="--i:3"><div class="section-title"><h2>近 14 天互动</h2><span class="hint">' +
      trendSum + ' 句</span></div>');
    if (!trend.length) {
      out.push('<div class="faint small">还没有互动记录。</div>');
    } else {
      out.push('<div class="trend">');
      trend.forEach(function (row, index) {
        var h = Math.max(4, Math.round(num(row.count) / trendMax * 100));
        out.push('<i style="--h:' + h + '%;--i:' + index + '" title="' + esc(row.date) + "：" + num(row.count) + ' 句"></i>');
      });
      out.push("</div>");
      out.push('<div class="row between faint tiny" style="margin-top:6px"><span>' +
        esc(trend[0].date || "") + "</span><span>" + esc(trend[trend.length - 1].date || "") + "</span></div>");
    }
    out.push("</div>");
    out.push("</div>");
    out.push("</div>");
    setHtml(out.join(""));
    renderUserEditor();
    var preview = $("hintPreview");
    if (preview) {
      preview.textContent = state.detailTab === "public"
        ? (data.hint_public || "公开层还没建；保存一次就有了。")
        : (data.hint_preview || "");
    }
    updateDirtyUi();
  }

  function renderUserEditor() {
    var mount = $("editorMount");
    if (!mount) return;
    mount.innerHTML = editorHtml(state.draft || blankProfile(""), {
      target: "user",
      note: true,
      showPublicToggle: state.detailTab === "public",
      publicInGroup: state.publicInGroup,
      layer: state.detailTab
    });
    var previewState = $("previewState");
    if (previewState) previewState.textContent = state.detailTab === "private" ? "私下层" : "公开层";
    updateDirtyUi();
  }

  function editorHtml(profile, opts) {
    var target = opts.target || "user";
    var draft = normalizeDraft(profile);
    var out = ['<div class="editor">'];
    out.push('<div class="field"><label>主关系</label><div class="inline">' +
      '<input class="input grow" list="relOptions" data-input="relation" data-target="' + target + '" value="' +
      esc(draft.primary) + '" placeholder="恋人 / 朋友 / 病娇 / 自己编一个">' +
      '<button class="btn quiet sm" type="button" data-action="apply-preset" data-target="' + target + '">套用预设</button>' +
      '</div><datalist id="relOptions">' +
      (state.presets.items || []).map(function (item) { return '<option value="' + esc(item.name) + '"></option>'; }).join("") +
      '</datalist><div class="help">改主关系会重新套预设；想保留现在的细节，先用「套用预设」再改。</div></div>');

    out.push('<div class="field"><label>性情</label><div class="stack" style="gap:7px">');
    ((state.presets && state.presets.trait_groups) || []).forEach(function (group) {
      out.push('<div class="row"><span class="faint tiny" style="width:34px">' + esc(group.name) + '</span><div class="chips">');
      (group.items || []).forEach(function (value) {
        var on = draft.traits.indexOf(value) >= 0;
        out.push('<span class="chip click' + (on ? " on" : "") + '" data-action="toggle-chip" data-target="' + target +
          '" data-field="traits" data-value="' + esc(value) + '">' + esc(value) + "</span>");
      });
      out.push("</div></div>");
    });
    out.push('</div><div class="help">最多 3 个，少而准比堆满强。</div></div>');

    out.push('<div class="field"><label>设定</label><div class="chips">');
    ((state.presets && state.presets.setting_tags) || []).forEach(function (value) {
      var on = draft.setting.indexOf(value) >= 0;
      out.push('<span class="chip click' + (on ? " on" : "") + '" data-action="toggle-chip" data-target="' + target +
        '" data-field="setting" data-value="' + esc(value) + '">' + esc(value) + "</span>");
    });
    out.push('</div><div class="help">最多 2 个，是关系成立的前提，不是行为清单。</div></div>');

    out.push('<div class="field"><label>五个刻度</label><div class="stack" style="gap:7px">');
    DIAL_KEYS.forEach(function (item) {
      var values = (state.presets && state.presets.dials && state.presets.dials[item.key]) || [];
      out.push('<div class="dial-row"><span class="dial-label">' + esc(item.label) + "</span>" +
        '<div class="seg">');
      values.forEach(function (value) {
        out.push('<button type="button" class="' + (draft[item.key] === value ? "on" : "") +
          '" data-action="set-dial" data-target="' + target + '" data-key="' + esc(item.key) +
          '" data-value="' + esc(value) + '">' + esc(value) + "</button>");
      });
      out.push("</div></div>");
    });
    out.push("</div></div>");

    out.push('<div class="field"><label>关系核心</label>' +
      '<textarea class="textarea" maxlength="40" data-input="core" data-target="' + target + '" placeholder="谁是谁的什么人；只写关系事实，不写语气和动作">' +
      esc(draft.core) + "</textarea>" +
      '<div class="help"><span data-core-count="core">' + draft.core.length + "</span> / 40 字。只写“是什么”，不写“会怎么做”。</div></div>");

    if (opts.note) {
      out.push('<div class="field"><label>备注</label>' +
        '<input class="input" maxlength="60" data-input="note" data-target="' + target + '" value="' + esc(state.draftNote || "") +
        '" placeholder="称呼，或一句补充；留空就是不备注">' +
        '<div class="help">备注跟着人走，换关系不会丢。</div></div>');
    }

    if (opts.showPublicToggle) {
      out.push('<label class="inline" style="gap:8px"><input type="checkbox" data-role="public-group" data-target="' + target + '"' +
        (opts.publicInGroup ? " checked" : "") + ">" +
        '<span class="small">群里也使用公开层</span></label>' +
        '<div class="faint tiny">默认关：群里和私聊都用私下层。打开后只有群聊用公开层。</div>');
    }

    out.push('<div class="row" style="margin-top:2px">');
    if (target === "composer") {
      out.push('<button class="btn primary" type="button" data-action="composer-save">保存到用户</button>' +
        '<button class="btn quiet" type="button" data-action="composer-reset">重置</button>');
    } else {
      out.push('<button class="btn primary" type="button" data-action="save-profile">保存' + (opts.layer === "public" ? "公开层" : "私下层") + "</button>" +
        '<button class="btn quiet" type="button" data-action="reset-draft">重置</button>');
      if (opts.layer === "public" && state.detail && state.detail.private) {
        out.push('<button class="btn quiet" type="button" data-action="copy-public">从私下复制</button>');
      }
    }
    out.push("</div></div>");
    return out.join("");
  }

  /* ---------------- 关系库 ---------------- */
  async function renderLibrary(token) {
    var result = await Promise.all([api("presets"), api("users", { limit: 200 })]);
    if (token !== state.token) return;
    state.presets = result[0];
    state.presetMap = {};
    (state.presets.items || []).forEach(function (item) { state.presetMap[item.name] = item; });
    state.libraryUsers = result[1].items || [];
    if (!state.composer) {
      state.composer = normalizeDraft((state.presets.items || [])[0] || blankProfile(""));
    }
    if (!state.composerScope && state.libraryUsers.length) {
      state.composerScope = state.libraryUsers[0].scope;
      state.composerUid = state.libraryUsers[0].uid;
    }
    var cats = (state.presets.categories || []);
    var out = [];
    out.push('<div class="split wide">');
    out.push('<div class="stack">');
    out.push('<div class="card filters-wrap" style="--i:0">' +
      '<div class="filters">' +
      '<label class="field grow"><span class="faint tiny">搜预设</span>' +
      '<input class="input" id="libQ" value="' + esc(state.libraryQ) + '" placeholder="病娇 / 同事 / 猫 / 关键词" autocomplete="off"></label>' +
      '<label class="field"><span class="faint tiny">分类</span><select class="select" id="libCat">' +
      '<option value="">全部分类</option>' +
      cats.map(function (item) {
        return '<option value="' + esc(item.name) + '"' + (state.libraryCat === item.name ? " selected" : "") + ">" +
          esc(item.name) + "（" + num(item.count) + "）</option>";
      }).join("") + "</select></label>" +
      '<div class="field"><span class="faint tiny">结果</span><span class="chip" id="libCount">—</span></div></div>' +
      '<div class="chips" style="margin-top:10px">' +
      '<span class="chip click' + (state.libraryCat === "" ? " on" : "") + '" data-action="lib-cat" data-cat="">全部</span>' +
      cats.map(function (item) {
        return '<span class="chip click' + (state.libraryCat === item.name ? " on" : "") + '" data-action="lib-cat" data-cat="' +
          esc(item.name) + '">' + esc(item.name) + " " + num(item.count) + "</span>";
      }).join("") + "</div></div>");
    out.push('<div class="card" style="--i:1"><div class="section-title"><h2>关系库</h2>' +
      '<span class="hint">点一张卡片，放到右边组合器</span></div><div class="preset-grid" id="libGrid"></div></div>');
    out.push("</div>");
    out.push('<aside class="stack">');
    out.push('<div class="card" style="--i:1"><div class="section-title"><h2>组合器</h2><span class="hint">现场拼一条</span></div>' +
      '<div id="composerMount"></div></div>');
    out.push('<div class="card" style="--i:2"><div class="section-title"><h2>注入预览</h2></div>' +
      '<div class="preview" id="composerPreview"></div>' +
      '<div class="faint tiny" style="margin-top:7px">保存后会写到目标用户的人格作用域；不改预设表。</div></div>');
    out.push("</aside></div>");
    setHtml(out.join(""));
    renderLibraryGrid();
    renderComposer();
    refreshPreview("composer", true);
  }

  function renderLibraryGrid() {
    var grid = $("libGrid");
    if (!grid) return;
    var q = state.libraryQ.toLowerCase();
    var cat = state.libraryCat;
    var items = (state.presets.items || []).filter(function (item) {
      if (cat && item.category !== cat) return false;
      if (!q) return true;
      return (item.name + " " + item.primary + " " + (item.traits || []).join(" ") + " " + (item.core || ""))
        .toLowerCase().indexOf(q) >= 0;
    });
    var count = $("libCount");
    if (count) count.textContent = items.length + " 条";
    if (!items.length) {
      grid.innerHTML = '<div class="empty" style="grid-column:1/-1">没有匹配的预设。</div>';
      return;
    }
    grid.innerHTML = items.map(function (item, index) {
      return '<div class="card preset-card' + (state.pickedPreset === item.name ? " on" : "") +
        '" style="--i:' + Math.min(index, 16) + '" data-action="pick-preset" data-name="' + esc(item.name) + '">' +
        '<div class="row between"><span class="name">' + esc(item.name) + "</span>" +
        '<span class="cat">' + esc(item.category) + "</span></div>" +
        '<div class="traits">' + chips((item.traits || []).slice(0, 3)) + "</div>" +
        '<div class="dials">距离' + esc(item.distance) + " · 张力" + esc(item.tension) +
        " · 主动" + esc(item.initiative) + " · 占有" + esc(item.possessiveness) + "</div></div>";
    }).join("");
  }

  function renderComposer() {
    var mount = $("composerMount");
    if (!mount) return;
    var out = [];
    out.push('<div class="field"><label>保存到</label><select class="select" id="composerTarget">');
    if (!state.libraryUsers.length) {
      out.push('<option value="">（还没有可保存的用户）</option>');
    } else {
      state.libraryUsers.forEach(function (row) {
        var value = row.scope + "|" + row.uid;
        var selected = row.scope === state.composerScope && row.uid === state.composerUid;
        out.push('<option value="' + esc(value) + '"' + (selected ? " selected" : "") + ">" +
          esc(row.scope_name || scopeLabel(row.scope)) + " · QQ " + esc(row.uid) + " · " + esc(row.relation) + "</option>");
      });
    }
    out.push("</select></div>");
    out.push(editorHtml(state.composer || blankProfile(""), {
      target: "composer",
      note: true,
      showPublicToggle: false,
      layer: "private"
    }));
    mount.innerHTML = out.join("");
    var noteInput = mount.querySelector('[data-input="note"]');
    if (noteInput) noteInput.value = state.composerNote || "";
  }

  /* ---------------- 旧数据 ---------------- */
  async function renderLegacy(token) {
    var data = await api("legacy");
    if (token !== state.token) return;
    var out = [];
    out.push('<div class="card" style="--i:0"><div class="section-title"><h2>旧 BOT 桶</h2>' +
      '<span class="hint">只复制，不删除</span></div>' +
      '<div class="faint small">v2.6.2 的数据没有丢：它们按旧 BOT QQ 留在这里。第一次在新人格作用域遇到用户时也会自动复制一份，旧桶仍然保留。</div>' +
      '<div class="inline" style="margin-top:10px"><label class="field grow"><span class="faint tiny">复制到</span>' +
      '<select class="select" id="legacyTarget">' + scopeOptionsHtml(state.scope, false) + "</select></label></div></div>");

    if (!(data.items || []).length) {
      out.push('<div class="empty" style="margin-top:12px"><strong>没有旧 BOT 桶</strong>' +
        "这是新装或已经全部迁移过的情况；不需要再做什么。</div>");
      setHtml(out.join(""));
      return;
    }

    var groups = {};
    data.items.forEach(function (row) {
      if (!groups[row.bot]) groups[row.bot] = [];
      groups[row.bot].push(row);
    });
    Object.keys(groups).sort().forEach(function (bot, index) {
      out.push('<div class="card" style="margin-top:12px;--i:' + Math.min(index + 1, 10) + '">');
      out.push('<div class="row between"><h3>旧 BOT ' + esc(bot) + "</h3>" +
        '<button class="btn sm" type="button" data-action="copy-legacy-bot" data-bot="' + esc(bot) + '">整桶复制到当前人格</button></div>');
      groups[bot].forEach(function (row) {
        out.push('<div class="legacy-row"><div><div class="who">QQ ' + esc(row.uid) + "</div>" +
          '<div class="small">' + esc(row.relation) + (row.note ? " · 备注 " + esc(row.note) : "") + "</div></div>" +
          '<span class="faint tiny">' + (row.at ? fmtTime(row.at) : "时间未知") + "</span>" +
          '<button class="btn quiet sm" type="button" data-action="copy-legacy-row" data-bot="' + esc(row.bot) +
          '" data-uid="' + esc(row.uid) + '">复制</button></div>');
      });
      out.push("</div>");
    });
    setHtml(out.join(""));
  }

  /* ---------------- 注入预览 ---------------- */
  function schedulePreview(target) {
    clearTimeout(state.previewTimer);
    state.previewTimer = setTimeout(function () { refreshPreview(target, false); }, 300);
  }

  async function refreshPreview(target, immediate) {
    var box = $(target === "composer" ? "composerPreview" : "hintPreview");
    if (!box) return;
    var profile;
    var note;
    var layer;
    var scope;
    var uid;
    if (target === "composer") {
      profile = state.composer;
      note = state.composerNote || "";
      layer = "private";
      scope = state.composerScope;
      uid = state.composerUid;
    } else {
      profile = state.draft;
      note = state.draftNote || "";
      layer = state.detailTab;
      scope = state.scope;
      uid = state.uid;
    }
    profile = normalizeDraft(profile || blankProfile(""));
    if (!profile.primary) {
      box.textContent = "先填主关系，再预览。";
      return;
    }
    var token = ++state.previewToken;
    if (!immediate) box.textContent = "正在生成预览…";
    try {
      var result = await api("preview", {}, { profile: profile, note: note, layer: layer, scope: scope, uid: uid });
      if (token !== state.previewToken) return;
      box.textContent = result.text || "（没有生成内容）";
      box.classList.remove("flash");
      void box.offsetWidth;
      box.classList.add("flash");
      setTimeout(function () { box.classList.remove("flash"); }, 500);
    } catch (error) {
      if (token !== state.previewToken) return;
      box.textContent = "预览失败：" + (error && error.message ? error.message : error);
    }
  }

  /* ---------------- 操作 ---------------- */
  async function saveUserProfile() {
    if (!state.detail || !state.scope || !state.uid) return;
    var profile = normalizeDraft(state.draft);
    if (!profile.primary) {
      toast("主关系不能为空", true);
      return;
    }
    var layer = state.detailTab;
    try {
      var result = await api("profile/save", {}, {
        scope: state.scope,
        uid: state.uid,
        layer: layer,
        profile: profile,
        note: state.draftNote || "",
        use_public_in_group: !!state.publicInGroup
      });
      if (!result.saved) {
        banner("没写进磁盘，检查 AstrBot 日志里的保存失败信息。", "warn");
        return;
      }
      clearDirty();
      toast("已保存" + (layer === "public" ? "公开层" : "私下层"));
      await reloadUser();
    } catch (error) {
      toast("保存失败：" + (error && error.message ? error.message : error), true);
    }
  }

  async function reloadUser(preserveDraft) {
    if (!state.scope || !state.uid) return;
    var data = await api("user", { scope: state.scope, uid: state.uid });
    state.detail = data;
    if (!preserveDraft) {
      state.draft = normalizeDraft(data.private || {});
      state.draftNote = data.note || "";
      state.publicInGroup = !!data.use_public_in_group;
      clearDirty();
    }
    renderUserPage(data);
  }

  async function clearUserProfile() {
    if (!state.scope || !state.uid) return;
    if (!window.confirm("清除这个用户的关系档案？可以用「关系 撤销」在十分钟内退回。")) return;
    try {
      await api("clear", {}, { scope: state.scope, uid: state.uid });
      toast("已清除");
      clearDirty();
      state.uid = "";
      state.view = "users";
      renderNav();
      route();
    } catch (error) {
      toast("清除失败：" + (error && error.message ? error.message : error), true);
    }
  }

  async function copyLegacy(bot, uid) {
    var select = $("legacyTarget") || $("personaCopyTarget");
    var scope = select ? select.value : state.scope;
    if (!bot) return;
    if (!scope) {
      toast("先选一个目标人格", true);
      return;
    }
    try {
      var result = await api("legacy/copy", {}, { bot: bot, scope: scope, uid: uid || "" });
      toast("已复制 " + num(result.copied) + " 条到 " + scopeLabel(scope));
      route();
    } catch (error) {
      toast("复制失败：" + (error && error.message ? error.message : error), true);
    }
  }

  async function saveComposer() {
    var profile = normalizeDraft(state.composer);
    if (!profile.primary) {
      toast("主关系不能为空", true);
      return;
    }
    if (!state.composerScope || !state.composerUid) {
      toast("先选一个保存目标", true);
      return;
    }
    try {
      var result = await api("profile/save", {}, {
        scope: state.composerScope,
        uid: state.composerUid,
        layer: "private",
        profile: profile,
        note: state.composerNote || "",
        use_public_in_group: null
      });
      if (!result.saved) {
        banner("没写进磁盘，检查 AstrBot 日志里的保存失败信息。", "warn");
        return;
      }
      toast("已保存到 QQ " + state.composerUid);
    } catch (error) {
      toast("保存失败：" + (error && error.message ? error.message : error), true);
    }
  }

  /* ---------------- 事件 ---------------- */
  function bindGlobal() {
    var nav = $("nav");
    if (nav) {
      nav.addEventListener("click", function (event) {
        var node = event.target.closest("[data-go]");
        if (node) go(node.getAttribute("data-go"));
      });
    }
    var scopeSelect = $("scopeSelect");
    if (scopeSelect) {
      scopeSelect.addEventListener("change", function () {
        state.scope = scopeSelect.value;
        state.uid = "";
        state.page = 1;
        if (state.view === "user") state.view = "users";
        if (state.view === "library") {
          if (state.libraryUsers.length) {
            var first = state.libraryUsers[0];
            state.composerScope = first.scope;
            state.composerUid = first.uid;
          }
        }
        renderNav();
        route();
      });
    }
    var reload = $("btnReload");
    if (reload) {
      reload.addEventListener("click", async function () {
        setStatus("重载中", "");
        state.applied = false;
        try {
          var data = await loadBootstrap();
          applyBootstrap(data);
          toast("已重载");
        } catch (error) {
          applyBootstrapError(error);
        }
      });
    }
    var themeBtn = $("btnTheme");
    if (themeBtn) {
      themeBtn.addEventListener("click", function () {
        applyTheme(state.theme === "paper" ? "mist" : "paper");
      });
    }
    var modal = $("modal");
    if (modal) {
      modal.addEventListener("click", function (event) {
        if (event.target === modal) closeModal();
      });
    }
    var modalClose = $("modalClose");
    if (modalClose) modalClose.addEventListener("click", closeModal);
    var modalCopy = $("modalCopy");
    if (modalCopy) {
      modalCopy.addEventListener("click", function () {
        var body = $("modalBody");
        var text = body ? body.textContent : "";
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { toast("已复制"); }, function () { toast("复制失败", true); });
        } else {
          toast("当前环境不支持剪贴板", true);
        }
      });
    }
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeModal();
    });
    window.addEventListener("beforeunload", function (event) {
      if (!state.dirty) return;
      event.preventDefault();
      event.returnValue = "";
    });
    var view = $("view");
    if (view) {
      view.addEventListener("click", onClick);
      view.addEventListener("input", onInput);
      view.addEventListener("change", onChange);
      view.addEventListener("submit", onSubmit);
    }
  }

  async function onClick(event) {
    var node = event.target.closest("[data-action]");
    if (!node) return;
    var action = node.getAttribute("data-action");
    if (action === "tab") {
      var tab = node.getAttribute("data-tab");
      if (tab === state.detailTab) return;
      if (state.dirty && !window.confirm("当前草稿还没保存，切换会丢掉改动，继续吗？")) return;
      state.detailTab = tab;
      clearDirty();
      if (state.detail) {
        var source = tab === "public"
          ? (state.detail.public && state.detail.public.primary ? state.detail.public : state.detail.private)
          : state.detail.private;
        state.draft = normalizeDraft(source || {});
        state.draftNote = state.detail.note || "";
        if (tab === "public" && !(state.detail.public && state.detail.public.primary)) {
          toast("公开层还没建，当前是私下层的副本；保存后才有公开层");
        }
      }
      renderUserPage(state.detail);
      return;
    }
    if (action === "toggle-new-user") {
      var panel = $("newUserPanel");
      if (panel) {
        panel.hidden = !panel.hidden;
        if (!panel.hidden) {
          var firstInput = panel.querySelector('[name="uid"]');
          if (firstInput) firstInput.focus();
        }
      }
      return;
    }
    if (action === "users-page") {
      state.page = Math.max(1, num(node.getAttribute("data-page")));
      try {
        await loadUserList();
      } catch (error) {
        toast("读取失败：" + (error && error.message ? error.message : error), true);
      }
      var list = $("userList");
      if (list && list.scrollIntoView) list.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
      return;
    }
    if (action === "toggle-chip") {
      var target = node.getAttribute("data-target") === "composer" ? "composer" : "user";
      var field = node.getAttribute("data-field");
      var value = node.getAttribute("data-value");
      var profile = target === "composer" ? state.composer : state.draft;
      if (!profile) return;
      var max = field === "traits" ? 3 : 2;
      var list2 = (profile[field] || []).slice();
      var index = list2.indexOf(value);
      if (index >= 0) list2.splice(index, 1);
      else if (list2.length >= max) {
        toast(field === "traits" ? "性情最多 3 个" : "设定最多 2 个", true);
        return;
      } else list2.push(value);
      profile[field] = list2;
      if (target === "composer") {
        renderComposer();
        refreshPreview("composer", false);
      } else {
        markDirty();
        renderUserEditor();
        refreshPreview("user", false);
      }
      return;
    }
    if (action === "set-dial") {
      var dialTarget = node.getAttribute("data-target") === "composer" ? "composer" : "user";
      var key = node.getAttribute("data-key");
      var dialValue = node.getAttribute("data-value");
      if (dialTarget === "composer" && state.composer) state.composer[key] = dialValue;
      else if (state.draft) state.draft[key] = dialValue;
      if (dialTarget === "composer") renderComposer();
      else {
        markDirty();
        renderUserEditor();
      }
      refreshPreview(dialTarget, false);
      return;
    }
    if (action === "apply-preset") {
      var presetTarget = node.getAttribute("data-target") === "composer" ? "composer" : "user";
      var profileForPreset = presetTarget === "composer" ? state.composer : state.draft;
      var input = document.querySelector('[data-input="relation"][data-target="' + presetTarget + '"]');
      var name = input ? input.value.trim() : (profileForPreset ? profileForPreset.primary : "");
      var preset = presetByName(name);
      if (!preset) {
        toast("「" + name + "」不是预设；可以直接用它当自定义关系", true);
        return;
      }
      var next = normalizeDraft(preset);
      if (presetTarget === "composer") state.composer = next;
      else {
        state.draft = next;
        markDirty();
      }
      if (presetTarget === "composer") renderComposer();
      else renderUserEditor();
      refreshPreview(presetTarget, false);
      return;
    }
    if (action === "save-profile") {
      await saveUserProfile();
      return;
    }
    if (action === "reset-draft") {
      if (state.detail) {
        var layer = state.detailTab;
        state.draft = normalizeDraft((state.detail[layer] && state.detail[layer].primary) ? state.detail[layer] : state.detail.private);
        state.draftNote = state.detail.note || "";
        clearDirty();
        renderUserPage(state.detail);
      }
      return;
    }
    if (action === "copy-public") {
      if (state.detail && state.detail.private) {
        state.draft = normalizeDraft(state.detail.private);
        state.detailTab = "public";
        markDirty();
        renderUserPage(state.detail);
        toast("已复制到公开草稿，确认后点保存");
      }
      return;
    }
    if (action === "clear-profile") {
      await clearUserProfile();
      return;
    }
    if (action === "add-group") {
      var umoInput = $("groupUmo");
      var relInput = $("groupRel");
      var umo = umoInput ? umoInput.value.trim() : "";
      var rel = relInput ? relInput.value.trim() : "";
      if (!umo || !rel) {
        toast("填群会话标识和关系名", true);
        return;
      }
      try {
        var gRes = await api("group-set", {}, { scope: state.scope, umo: umo, uid: state.uid, relation: rel });
        toast(gRes.saved ? "已设置群覆盖" : "没写进磁盘，检查日志", !gRes.saved);
        await reloadUser(true);
      } catch (error) {
        toast("保存失败：" + (error && error.message ? error.message : error), true);
      }
      return;
    }
    if (action === "clear-group") {
      var umoClear = node.getAttribute("data-umo") || "";
      if (!umoClear) return;
      try {
        var cRes = await api("group-set", {}, { scope: state.scope, umo: umoClear, uid: state.uid, relation: "" });
        toast(cRes.saved ? "已清除群覆盖" : "没写进磁盘，检查日志", !cRes.saved);
        await reloadUser(true);
      } catch (error) {
        toast("清除失败：" + (error && error.message ? error.message : error), true);
      }
      return;
    }
    if (action === "use-scope") {
      if (state.view === "user" && !confirmLeaveDirty()) return;
      state.scope = node.getAttribute("data-scope") || "";
      state.uid = "";
      state.page = 1;
      state.view = "users";
      fillScopeSelect();
      renderNav();
      route();
      return;
    }
    if (action === "open-user") {
      if (state.view === "user" && !confirmLeaveDirty()) return;
      state.scope = node.getAttribute("data-scope") || state.scope;
      state.uid = node.getAttribute("data-uid") || "";
      state.view = "user";
      fillScopeSelect();
      renderNav();
      route();
      return;
    }
    if (action === "pick-preset") {
      var presetName = node.getAttribute("data-name");
      var picked = presetByName(presetName);
      if (picked) {
        state.composer = normalizeDraft(picked);
        state.pickedPreset = presetName;
        renderComposer();
        renderLibraryGrid();
        refreshPreview("composer", false);
        toast("已放入组合器");
      }
      return;
    }
    if (action === "lib-cat") {
      state.libraryCat = node.getAttribute("data-cat") || "";
      var sel = $("libCat");
      if (sel) sel.value = state.libraryCat;
      var chipsNodes = document.querySelectorAll('[data-action="lib-cat"]');
      Array.prototype.forEach.call(chipsNodes, function (chip) {
        chip.classList.toggle("on", (chip.getAttribute("data-cat") || "") === state.libraryCat);
      });
      renderLibraryGrid();
      return;
    }
    if (action === "composer-save") {
      await saveComposer();
      return;
    }
    if (action === "composer-reset") {
      state.composer = normalizeDraft((state.presets.items || [])[0] || blankProfile(""));
      state.composerNote = "";
      state.pickedPreset = "";
      renderComposer();
      renderLibraryGrid();
      refreshPreview("composer", true);
      return;
    }
    if (action === "copy-legacy-bot") {
      await copyLegacy(node.getAttribute("data-bot"), "");
      return;
    }
    if (action === "copy-legacy-row") {
      await copyLegacy(node.getAttribute("data-bot"), node.getAttribute("data-uid"));
      return;
    }
    if (action === "export-run") {
      try {
        var result = await api("export/run", {}, { force: false });
        toast(result.written ? "已写一次" : "没写：可能被冲突保护挡了");
        route();
      } catch (error) {
        toast("导出失败：" + (error && error.message ? error.message : error), true);
      }
      return;
    }
    if (action === "export-preview") {
      try {
        var previewRes = await api("export/preview");
        openModal("导出预览（humanoid.contract/1）", JSON.stringify(previewRes.payload || {}, null, 2));
      } catch (error) {
        toast("预览失败：" + (error && error.message ? error.message : error), true);
      }
      return;
    }
  }

  function onInput(event) {
    var target = event.target;
    if (target && target.id === "libQ") {
      state.libraryQ = target.value || "";
      renderLibraryGrid();
      return;
    }
    if (target && target.id === "userSearch") {
      state.q = target.value || "";
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(function () {
        state.page = 1;
        loadUserList().catch(function (error) {
          toast("读取失败：" + (error && error.message ? error.message : error), true);
        });
      }, 260);
      return;
    }
    var input = target && target.closest ? target.closest("[data-input]") : null;
    if (!input) return;
    var kind = input.getAttribute("data-input");
    var which = input.getAttribute("data-target") === "composer" ? "composer" : "user";
    if (kind === "note") {
      if (which === "composer") state.composerNote = input.value;
      else state.draftNote = input.value;
    } else {
      var profile = which === "composer" ? state.composer : state.draft;
      if (profile) {
        if (kind === "relation") profile.primary = input.value;
        else profile[kind] = input.value;
      }
    }
    if (which === "user") markDirty();
    if (kind === "core") {
      var counter = document.querySelector('[data-core-count="core"]');
      if (counter) counter.textContent = String(input.value.length);
    }
    schedulePreview(which);
  }

  function onChange(event) {
    var target = event.target;
    if (target && target.id === "libCat") {
      state.libraryCat = target.value || "";
      var chipsNodes = document.querySelectorAll('[data-action="lib-cat"]');
      Array.prototype.forEach.call(chipsNodes, function (chip) {
        chip.classList.toggle("on", (chip.getAttribute("data-cat") || "") === state.libraryCat);
      });
      renderLibraryGrid();
      return;
    }
    if (target && target.closest && target.closest("#userFilters")) {
      if (target.name === "category") {
        state.cat = target.value || "";
        state.page = 1;
        loadUserList().catch(function (error) {
          toast("读取失败：" + (error && error.message ? error.message : error), true);
        });
        return;
      }
      if (target.name === "sort") {
        state.sort = target.value || "recent";
        state.page = 1;
        loadUserList().catch(function (error) {
          toast("读取失败：" + (error && error.message ? error.message : error), true);
        });
        return;
      }
    }
    if (target && target.id === "composerTarget") {
      var parts = String(target.value || "").split("|");
      state.composerScope = parts[0] || "";
      state.composerUid = parts[1] || "";
      refreshPreview("composer", false);
      return;
    }
    if (target && target.getAttribute && target.getAttribute("data-role") === "public-group") {
      state.publicInGroup = !!target.checked;
      markDirty();
      return;
    }
  }

  async function onSubmit(event) {
    var form = event.target;
    if (form && form.id === "newUserForm") {
      event.preventDefault();
      var uid = (form.querySelector('[name="uid"]') || {}).value || "";
      var relation = (form.querySelector('[name="relation"]') || {}).value || "";
      var note = (form.querySelector('[name="note"]') || {}).value || "";
      uid = uid.trim();
      relation = relation.trim();
      note = note.trim();
      var scope = state.scope || (scopeList()[0] && scopeList()[0].key) || "";
      if (!scope) {
        toast("先在右上角选一个人格", true);
        return;
      }
      if (!uid) {
        toast("填一个 QQ 号", true);
        return;
      }
      if (!relation) {
        toast("填一个关系名", true);
        return;
      }
      try {
        var res = await api("set", {}, { scope: scope, uid: uid, relation: relation, note: note });
        toast(res.saved ? "已写入 QQ " + uid + " · " + scopeLabel(scope) : "没写进磁盘，检查日志", !res.saved);
        if (res.saved) {
          form.reset();
          var panel = $("newUserPanel");
          if (panel) panel.hidden = true;
          state.page = 1;
          await loadUserList();
        }
      } catch (error) {
        toast("保存失败：" + (error && error.message ? error.message : error), true);
      }
      return;
    }
    if (!form || form.id !== "userFilters") return;
    event.preventDefault();
    var q = form.querySelector('[name="q"]');
    var category = form.querySelector('[name="category"]');
    var sort = form.querySelector('[name="sort"]');
    state.q = q ? q.value.trim() : "";
    state.cat = category ? category.value : "";
    state.sort = sort ? sort.value : "recent";
    state.page = 1;
    try {
      await loadUserList();
    } catch (error) {
      toast("读取失败：" + (error && error.message ? error.message : error), true);
    }
  }

  startBoot();
})();
