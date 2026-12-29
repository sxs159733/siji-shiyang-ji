/* ============================================================
   四季食养记 · 12 款简单快手早餐 —— 交互逻辑
   ============================================================ */
(function () {
  "use strict";

  /* ---------- 小工具 ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const pad = (n) => String(n).padStart(2, "0");
  const icon = (name, cls = "") => `<svg class="${cls}"><use href="#${name}"/></svg>`;
  const byId = (id) => RECIPES.find((r) => r.id === Number(id));
  const seriesByKey = (key) => SERIES.find((s) => s.key === key);

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem("ssy_" + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem("ssy_" + key, JSON.stringify(value));
      } catch (e) { /* 忽略隐私模式下的写入失败 */ }
    }
  };

  /* ---------- 应用状态 ---------- */
  const savedFavs = store.get("favs", []);
  const savedCart = store.get("cart", []);
  let savedPlan = store.get("plan", null);
  if (!Array.isArray(savedPlan) || savedPlan.length !== 7) savedPlan = DEFAULT_PLAN.slice();
  savedPlan = savedPlan.map((id) => (id && byId(id) ? Number(id) : null));

  const state = {
    series: "all",
    time: "all",
    favOnly: false,
    q: "",
    favs: new Set(Array.isArray(savedFavs) ? savedFavs.filter((id) => byId(id)) : []),
    cart: Array.isArray(savedCart) ? Array.from(new Set(savedCart.filter((id) => byId(id)))) : [],
    cartDone: new Set(store.get("cartDone", [])),
    plan: savedPlan,
    current: null
  };

  /* 每道食谱在本次会话中的备料 / 步骤勾选状态 */
  const sess = {};
  function getSess(id) {
    if (!sess[id]) sess[id] = { ing: new Set(), step: new Set() };
    return sess[id];
  }

  /* ---------- 轻提示 ---------- */
  const toastEl = $("#toast");
  let toastTimer = null;
  function toast(msg, iconName = "i-check") {
    toastEl.innerHTML = icon(iconName) + "<span>" + msg + "</span>";
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2400);
  }

  /* ============================================================
     渲染：风味系列
     ============================================================ */
  const seriesGrid = $("#seriesGrid");
  function renderSeries() {
    seriesGrid.innerHTML = SERIES.map((s) => {
      const count = RECIPES.filter((r) => r.series === s.key).length;
      return `
        <button class="series-card reveal" type="button" data-series="${s.key}" style="--c:${s.color};--soft:${s.soft}" aria-label="查看${s.name}的 ${count} 道食谱">
          <span class="series-range">${s.range}</span>
          <span class="series-badge">${icon(s.icon)}</span>
          <span class="series-en">${s.en} · ${s.range}</span>
          <span class="series-name">${s.name}</span>
          <span class="series-desc">${s.desc}</span>
          <span class="series-link">看看这 ${count} 道 ${icon("i-arrow-right")}</span>
        </button>`;
    }).join("");
  }

  seriesGrid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-series]");
    if (!btn) return;
    setSeries(btn.dataset.series, true);
  });

  /* ============================================================
     渲染：筛选条 + 食谱网格
     ============================================================ */
  const seriesChips = $("#seriesChips");
  const timeChips = $("#timeChips");
  const favOnlyBtn = $("#favOnlyBtn");
  const favCountEl = $("#favCount");
  const searchInput = $("#searchInput");
  const recipeGrid = $("#recipeGrid");
  const emptyState = $("#emptyState");
  const resultText = $("#resultText");
  const resetFilter = $("#resetFilter");

  function renderChips() {
    const all = `<button class="chip ${state.series === "all" ? "active" : ""}" data-series-chip="all">全部<span class="n">${RECIPES.length}</span></button>`;
    seriesChips.innerHTML =
      all +
      SERIES.map((s) => {
        const count = RECIPES.filter((r) => r.series === s.key).length;
        return `<button class="chip ${state.series === s.key ? "active" : ""}" data-series-chip="${s.key}" style="--c:${s.color}">${state.series !== s.key ? '<span class="dot"></span>' : ""}${s.name.replace("系列", "")}<span class="n">${count}</span></button>`;
      }).join("");
  }

  function filteredRecipes() {
    const tokens = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return RECIPES.filter((r) => {
      if (state.series !== "all" && r.series !== state.series) return false;
      if (state.favOnly && !state.favs.has(r.id)) return false;
      if (state.time === "le10" && r.mins > 10) return false;
      if (state.time === "11to15" && (r.mins < 11 || r.mins > 15)) return false;
      if (state.time === "gt15" && r.mins <= 15) return false;
      if (tokens.length) {
        const hay = [
          r.name,
          r.highlight,
          r.key,
          r.intro,
          r.tags.join(" "),
          seriesByKey(r.series).name,
          r.ingredients.map((i) => i.n).join(" ")
        ].join(" ").toLowerCase();
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
  }

  function cardHTML(r, index) {
    const s = seriesByKey(r.series);
    const fav = state.favs.has(r.id);
    return `
      <article class="recipe-card" style="--i:${index}" data-id="${r.id}" tabindex="0" role="button" aria-label="查看 ${r.name} 的做法">
        <div class="card-media">
          <img src="assets/img/dishes/${pad(r.id)}.jpg" alt="${r.name}" loading="lazy" width="640" height="1000" />
          <span class="card-num">${pad(r.id)}</span>
          <button class="fav-btn ${fav ? "on" : ""}" type="button" data-fav="${r.id}" aria-label="${fav ? "取消收藏" : "收藏"} ${r.name}" aria-pressed="${fav}">${icon("i-heart")}</button>
          <span class="card-series" style="--c:${s.color}">${s.name.replace("系列", "")}</span>
          <span class="card-time">${icon("i-clock")}${r.timeShort}</span>
        </div>
        <div class="card-body">
          <h3 class="card-title">${r.name}</h3>
          <p class="card-highlight">${r.highlight}</p>
          <div class="card-tags">${r.tags.slice(0, 3).map((t) => `<span class="tag">${t}</span>`).join("")}</div>
          <div class="card-more"><span>查看做法</span>${icon("i-arrow-right")}</div>
        </div>
      </article>`;
  }

  function filtersActive() {
    return state.series !== "all" || state.time !== "all" || state.favOnly || state.q.trim() !== "";
  }

  function renderGrid() {
    const list = filteredRecipes();
    const favN = state.favs.size;
    favCountEl.textContent = favN;
    favOnlyBtn.classList.toggle("active", state.favOnly);
    favOnlyBtn.setAttribute("aria-pressed", String(state.favOnly));

    recipeGrid.innerHTML = list.map(cardHTML).join("");
    emptyState.hidden = list.length !== 0;
    resultText.innerHTML = `共 <b>${list.length}</b> 道食谱${filtersActive() ? " · 已按筛选条件显示" : ""}`;
    resetFilter.hidden = !filtersActive();
  }

  function setSeries(key, scroll) {
    state.series = key;
    renderChips();
    renderGrid();
    if (scroll) document.getElementById("recipes").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function resetFilters() {
    state.series = "all";
    state.time = "all";
    state.favOnly = false;
    state.q = "";
    searchInput.value = "";
    $$("[data-time]", timeChips).forEach((b) => b.classList.toggle("active", b.dataset.time === "all"));
    renderChips();
    renderGrid();
  }

  seriesChips.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-series-chip]");
    if (!chip) return;
    setSeries(chip.dataset.seriesChip, false);
  });

  timeChips.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-time]");
    if (!chip) return;
    state.time = chip.dataset.time;
    $$("[data-time]", timeChips).forEach((b) => b.classList.toggle("active", b === chip));
    renderGrid();
  });

  favOnlyBtn.addEventListener("click", () => {
    state.favOnly = !state.favOnly;
    renderGrid();
    if (state.favOnly && state.favs.size === 0) toast("还没有收藏，点卡片右上角的爱心试试", "i-heart");
  });

  let searchTimer = null;
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.q = searchInput.value;
      renderGrid();
    }, 120);
  });

  resetFilter.addEventListener("click", resetFilters);
  $("#emptyReset").addEventListener("click", resetFilters);

  /* 卡片事件委托 */
  recipeGrid.addEventListener("click", (e) => {
    const favBtn = e.target.closest("[data-fav]");
    if (favBtn) {
      e.stopPropagation();
      toggleFav(Number(favBtn.dataset.fav));
      return;
    }
    const card = e.target.closest(".recipe-card");
    if (card) openRecipe(Number(card.dataset.id));
  });
  recipeGrid.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = e.target.closest(".recipe-card");
    if (card && e.target === card) {
      e.preventDefault();
      openRecipe(Number(card.dataset.id));
    }
  });

  /* ============================================================
     收藏
     ============================================================ */
  function toggleFav(id) {
    const on = !state.favs.has(id);
    if (on) state.favs.add(id);
    else state.favs.delete(id);
    store.set("favs", Array.from(state.favs));

    $$(`.fav-btn[data-fav="${id}"]`).forEach((b) => {
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
      b.setAttribute("aria-label", (on ? "取消收藏 " : "收藏 ") + (byId(id) ? byId(id).name : ""));
    });
    const modalBtn = $(".fav-action", $("#recipeDialog"));
    if (modalBtn && Number(modalBtn.dataset.fav) === id) {
      modalBtn.classList.toggle("on", on);
      const span = $("span", modalBtn);
      if (span) span.textContent = on ? "已收藏" : "收藏这道";
    }
    favCountEl.textContent = state.favs.size;
    if (state.favOnly) renderGrid();
    toast(on ? "已收藏「" + byId(id).name + "」" : "已取消收藏", on ? "i-heart" : "i-refresh");
  }

  /* ============================================================
     采购清单
     ============================================================ */
  const cartDrawer = $("#cartDrawer");
  const cartOverlay = $("#cartOverlay");
  const cartBody = $("#cartBody");
  const cartSub = $("#cartSub");
  const cartBadge = $("#cartBadge");

  function escapeAttr(str) {
    return String(str).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  function buildCart() {
    const recipes = state.cart.map(byId).filter(Boolean);
    const map = new Map();
    recipes.forEach((r) => {
      r.ingredients.forEach((ing) => {
        if (ing.c === "-") return;
        if (!map.has(ing.n)) map.set(ing.n, { name: ing.n, c: ing.c, uses: [] });
        map.get(ing.n).uses.push({ a: ing.a, r: r.name });
      });
    });
    return { recipes, items: Array.from(map.values()) };
  }

  function qtyText(item) {
    const amounts = item.uses.map((u) => u.a);
    const unique = Array.from(new Set(amounts));
    if (unique.length > 1) return unique.join(" / ");
    return amounts.length > 1 ? `${unique[0]} ×${amounts.length}` : unique[0];
  }

  function cartItemHTML(item) {
    const done = state.cartDone.has(item.name);
    const tip = item.uses.map((u) => `${u.r}：${u.a}`).join("；");
    return `
      <div class="cart-item ${done ? "done" : ""}" data-ing="${escapeAttr(item.name)}" role="checkbox" aria-checked="${done}" tabindex="0" title="${escapeAttr(tip)}">
        <span class="box">${icon("i-check")}</span>
        <span class="ci-name">${item.name}</span>
        <span class="ci-qty">${qtyText(item)}</span>
      </div>`;
  }

  function renderCart() {
    const { recipes, items } = buildCart();
    cartBadge.hidden = items.length === 0;
    cartBadge.textContent = items.length;

    if (!recipes.length) {
      cartSub.textContent = "还没有添加食谱";
      cartBody.innerHTML = `
        <div class="cart-empty">
          <div class="empty-icon">${icon("i-cart")}</div>
          <h4>清单还是空的</h4>
          <p>在食谱详情里点「加入采购清单」，<br/>或者到「一周计划」里一键加入整周食材。</p>
        </div>`;
      return;
    }

    cartSub.textContent = `来自 ${recipes.length} 道食谱 · 共 ${items.length} 种食材`;
    const order = ["v", "p", "s", "k"];
    let html = "";
    order.forEach((c) => {
      const group = items.filter((i) => i.c === c);
      if (!group.length) return;
      html += `<section class="cart-group"><h4 style="--c:${CATS[c].color}"><i></i>${CATS[c].name}</h4>${group.map(cartItemHTML).join("")}</section>`;
    });
    cartBody.innerHTML = html;
  }

  function openCart() {
    renderCart();
    cartOverlay.classList.add("open");
    cartDrawer.classList.add("open");
    cartDrawer.setAttribute("aria-hidden", "false");
    syncBodyLock();
  }
  function closeCart() {
    cartOverlay.classList.remove("open");
    cartDrawer.classList.remove("open");
    cartDrawer.setAttribute("aria-hidden", "true");
    syncBodyLock();
  }

  function addToCart(ids) {
    let added = 0;
    ids.forEach((id) => {
      if (byId(id) && !state.cart.includes(Number(id))) {
        state.cart.push(Number(id));
        added++;
      }
    });
    store.set("cart", state.cart);
    renderCart();

    $$("[data-cart-add]").forEach((btn) => {
      if (state.cart.includes(Number(btn.dataset.cartAdd))) {
        btn.disabled = true;
        const span = $("span", btn);
        if (span) span.textContent = "已在采购清单";
      }
    });
    return added;
  }

  $("#cartOpen").addEventListener("click", openCart);
  $("#cartClose").addEventListener("click", closeCart);
  cartOverlay.addEventListener("click", closeCart);

  cartBody.addEventListener("click", (e) => {
    const item = e.target.closest(".cart-item");
    if (!item) return;
    toggleCartItem(item);
  });
  cartBody.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const item = e.target.closest(".cart-item");
    if (item) {
      e.preventDefault();
      toggleCartItem(item);
    }
  });
  function toggleCartItem(item) {
    const name = item.dataset.ing;
    if (state.cartDone.has(name)) state.cartDone.delete(name);
    else state.cartDone.add(name);
    store.set("cartDone", Array.from(state.cartDone));
    item.classList.toggle("done", state.cartDone.has(name));
    item.setAttribute("aria-checked", String(state.cartDone.has(name)));
  }

  $("#cartClear").addEventListener("click", () => {
    if (!state.cart.length) {
      toast("清单本来就是空的", "i-cart");
      return;
    }
    state.cart = [];
    state.cartDone = new Set();
    store.set("cart", []);
    store.set("cartDone", []);
    renderCart();
    $$("[data-cart-add]").forEach((btn) => {
      btn.disabled = false;
      const span = $("span", btn);
      if (span) span.textContent = "加入采购清单";
    });
    toast("采购清单已清空", "i-trash");
  });

  $("#cartCopy").addEventListener("click", async () => {
    const { recipes, items } = buildCart();
    if (!recipes.length) {
      toast("清单还是空的，先加几道食谱吧", "i-cart");
      return;
    }
    const order = ["v", "p", "s", "k"];
    const lines = ["【四季食养记 · 采购清单】", "来自 " + recipes.length + " 道食谱：" + recipes.map((r) => r.name).join("、"), ""];
    order.forEach((c) => {
      const group = items.filter((i) => i.c === c);
      if (group.length) lines.push(CATS[c].name + "：" + group.map((i) => i.name + " " + qtyText(i)).join("、"));
    });
    const text = lines.join("\n");
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (e) { ok = false; }
    if (!ok) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch (e) { ok = false; }
    }
    toast(ok ? "清单已复制，去粘贴到备忘录吧" : "复制失败，请手动选择文本复制", ok ? "i-copy" : "i-bulb");
  });

  /* ============================================================
     一周计划
     ============================================================ */
  const plannerGrid = $("#plannerGrid");
  const plannerSummary = $("#plannerSummary");
  const todayIdx = (new Date().getDay() + 6) % 7;

  function renderPlanner() {
    plannerGrid.innerHTML = state.plan.map((id, i) => {
      const r = id ? byId(id) : null;
      const d = DAYS[i];
      const cls = ["day-card", r ? "" : "is-empty", i === todayIdx ? "today" : ""].join(" ").trim();
      return `
        <button class="${cls}" type="button" data-day="${i}" style="--i:${i}" aria-label="${d.zh}${r ? "：" + r.name : "：未安排，点击选择"}">
          <span class="day-en">${d.en}${i === todayIdx ? " · 今天" : ""}</span>
          <span class="day-zh">${d.zh}</span>
          <span class="day-thumb">${r ? `<img src="assets/img/dishes/${pad(r.id)}.jpg" alt="" loading="lazy" />` : `<span class="day-plus">${icon("i-plus")}</span>`}</span>
          <span class="day-name">${r ? r.name : "点我安排"}</span>
          ${r ? `<span class="day-meta">${icon("i-clock")}${r.timeShort}</span>` : ""}
        </button>`;
    }).join("");

    const filled = state.plan.filter(Boolean);
    const usedSeries = new Set(filled.map((id) => byId(id).series)).size;
    if (!filled.length) {
      plannerSummary.innerHTML = "还没有安排，点击任意一天开始挑选";
    } else {
      plannerSummary.innerHTML = `已安排 <b>${filled.length}</b> / 7 天 · 覆盖 <b>${usedSeries}</b> 个系列`;
    }
  }

  function savePlan() {
    store.set("plan", state.plan);
    renderPlanner();
    syncModalDayChips();
  }

  function assignPlan(day, id) {
    state.plan[day] = Number(id);
    savePlan();
    toast(`已把「${byId(id).name}」排到${DAYS[day].zh}`, "i-calendar");
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function pickWeek() {
    const ids = RECIPES.map((r) => r.id);
    let best = null;
    let bestScore = -Infinity;
    for (let t = 0; t < 500; t++) {
      const pool = shuffle(ids.slice()).slice(0, 7);
      const used = new Set(pool.map((id) => byId(id).series));
      let score = used.size * 12;
      for (let i = 0; i < 6; i++) {
        if (byId(pool[i]).series === byId(pool[i + 1]).series) score -= 5;
      }
      if (byId(pool[5]).mins >= 12) score += 2;
      if (byId(pool[6]).mins >= 12) score += 2;
      const total = pool.reduce((sum, id) => sum + byId(id).mins, 0);
      if (total <= 92) score += 3;
      score += Math.random();
      if (score > bestScore) {
        bestScore = score;
        best = pool;
      }
    }
    return best;
  }

  plannerGrid.addEventListener("click", (e) => {
    const card = e.target.closest("[data-day]");
    if (card) openPicker(Number(card.dataset.day));
  });

  $("#autoPlan").addEventListener("click", () => {
    state.plan = pickWeek();
    savePlan();
    toast("一周已排满，7 天不重样", "i-spark");
  });

  $("#clearPlan").addEventListener("click", () => {
    if (!state.plan.some(Boolean)) {
      toast("计划已经是空的", "i-calendar");
      return;
    }
    state.plan = [null, null, null, null, null, null, null];
    savePlan();
    toast("一周计划已清空", "i-trash");
  });

  $("#planToCart").addEventListener("click", () => {
    const ids = state.plan.filter(Boolean);
    if (!ids.length) {
      toast("还没有安排任何一天，先排个计划吧", "i-calendar");
      return;
    }
    const added = addToCart(ids);
    openCart();
    toast(added ? `已加入 ${ids.length} 道食谱的食材` : "这周的食材已经在清单里了", "i-cart");
  });

  /* ---------- 一周计划：选菜弹窗 ---------- */
  const pickerModal = $("#pickerModal");
  const pickerContent = $("#pickerContent");
  let pickerDay = 0;

  function openPicker(day) {
    pickerDay = day;
    const cur = state.plan[day] ? byId(state.plan[day]) : null;
    pickerContent.innerHTML = `
      <h3 class="picker-title">给${DAYS[day].zh}挑一道早餐</h3>
      <p class="picker-sub">${cur ? `当前安排：${cur.name}，点击其他食谱即可替换。` : "这一天还没有安排，点击下面的食谱安排上。"}</p>
      <div class="picker-list">
        ${RECIPES.map((r) => {
          const s = seriesByKey(r.series);
          return `
            <button class="pick-item ${cur && cur.id === r.id ? "current" : ""}" type="button" data-pick="${r.id}">
              <img src="assets/img/dishes/${pad(r.id)}.jpg" alt="" loading="lazy" />
              <span class="pick-info">
                <span class="pick-name">${r.name}</span>
                <span class="pick-meta">${s.name.replace("系列", "")} · ${r.timeShort}${cur && cur.id === r.id ? " · 当前" : ""}</span>
              </span>
            </button>`;
        }).join("")}
      </div>`;
    openModal(pickerModal);
  }

  function closePicker() {
    closeModal(pickerModal);
  }

  pickerContent.addEventListener("click", (e) => {
    const item = e.target.closest("[data-pick]");
    if (!item) return;
    assignPlan(pickerDay, Number(item.dataset.pick));
    closePicker();
  });

  /* ============================================================
     四季食养
     ============================================================ */
  const seasonGrid = $("#seasonGrid");
  function renderSeasons() {
    seasonGrid.innerHTML = SEASONS.map((s, i) => `
      <article class="season-card reveal" style="--c:${s.color};--bg:${s.bg};--delay:${i * 0.07}s">
        <span class="season-glyph" aria-hidden="true">${s.zh}</span>
        <span class="season-tag">${s.en} · ${s.zh}</span>
        <h3>${s.zh}日食单</h3>
        <p class="season-months">${s.months}</p>
        <ul class="season-list">${s.produce.map((p) => `<li>${p}</li>`).join("")}</ul>
        <p class="season-idea">${s.idea}</p>
        <button class="season-link" type="button" data-season-recipe="${s.recipeId}">${s.recipeLabel} ${icon("i-arrow-right")}</button>
      </article>`).join("");
  }

  seasonGrid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-season-recipe]");
    if (btn) openRecipe(Number(btn.dataset.seasonRecipe));
  });

  /* ============================================================
     原图海报 + 灯箱
     ============================================================ */
  const POSTERS = [
    { src: "assets/img/posters/01.jpg", cap: "第 1 页 · 封面总览" },
    { src: "assets/img/posters/02.jpg", cap: "第 2 页 · 01 土豆丝鸡蛋饼 / 02 香蕉燕麦饼" },
    { src: "assets/img/posters/03.jpg", cap: "第 3 页 · 03 芝士玉米饼 / 04 火腿芝士吐司" },
    { src: "assets/img/posters/04.jpg", cap: "第 4 页 · 05 金枪鱼三明治 / 06 手抓饼鸡蛋卷" },
    { src: "assets/img/posters/05.jpg", cap: "第 5 页 · 07 番茄鸡蛋汤面 / 08 紫菜鲜肉馄饨" },
    { src: "assets/img/posters/06.jpg", cap: "第 6 页 · 09 香菇鸡蛋汤饭 / 10 海苔肉松饭团" },
    { src: "assets/img/posters/07.jpg", cap: "第 7 页 · 11 酸奶水果燕麦杯 / 12 苹果肉桂燕麦粥" }
  ];
  const galleryTrack = $("#galleryTrack");
  function renderGallery() {
    galleryTrack.innerHTML = POSTERS.map((p, i) => `
      <button class="poster" type="button" data-poster="${i}" aria-label="放大查看${p.cap}">
        <img src="${p.src}" alt="${p.cap}" loading="lazy" width="900" height="1200" />
        <span class="poster-zoom">${icon("i-zoom")}</span>
        <span class="poster-cap">${p.cap.split(" · ")[0]}</span>
      </button>`).join("");
  }

  galleryTrack.addEventListener("click", (e) => {
    const p = e.target.closest("[data-poster]");
    if (p) openLightbox(Number(p.dataset.poster));
  });

  const galleryPrev = $("#galleryPrev");
  const galleryNext = $("#galleryNext");
  function updateGalleryArrows() {
    const max = galleryTrack.scrollWidth - galleryTrack.clientWidth - 2;
    galleryPrev.disabled = galleryTrack.scrollLeft <= 2;
    galleryNext.disabled = galleryTrack.scrollLeft >= max;
  }
  galleryPrev.addEventListener("click", () => galleryTrack.scrollBy({ left: -320, behavior: "smooth" }));
  galleryNext.addEventListener("click", () => galleryTrack.scrollBy({ left: 320, behavior: "smooth" }));
  galleryTrack.addEventListener("scroll", updateGalleryArrows, { passive: true });
  window.addEventListener("resize", updateGalleryArrows);

  const lightbox = $("#lightbox");
  const lbImg = $("#lbImg");
  const lbCap = $("#lbCap");
  let lbIndex = 0;
  function openLightbox(i) {
    lbIndex = (i + POSTERS.length) % POSTERS.length;
    lbImg.src = POSTERS[lbIndex].src;
    lbImg.alt = POSTERS[lbIndex].cap;
    lbCap.textContent = POSTERS[lbIndex].cap + `　${lbIndex + 1} / ${POSTERS.length}`;
    lightbox.classList.add("open");
    lightbox.setAttribute("aria-hidden", "false");
    syncBodyLock();
  }
  function closeLightbox() {
    lightbox.classList.remove("open");
    lightbox.setAttribute("aria-hidden", "true");
    syncBodyLock();
  }
  function stepLightbox(dir) {
    openLightbox(lbIndex + dir);
  }
  $("#lbClose").addEventListener("click", closeLightbox);
  $("#lbPrev").addEventListener("click", () => stepLightbox(-1));
  $("#lbNext").addEventListener("click", () => stepLightbox(1));
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  /* ============================================================
     通用弹窗开关
     ============================================================ */
  function syncBodyLock() {
    const locked = $$(".modal.open").length > 0 || cartDrawer.classList.contains("open") || lightbox.classList.contains("open");
    document.body.classList.toggle("no-scroll", locked);
  }
  function openModal(modal) {
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    syncBodyLock();
  }
  function closeModal(modal) {
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    syncBodyLock();
  }

  document.addEventListener("click", (e) => {
    const closer = e.target.closest("[data-close]");
    if (!closer) return;
    const kind = closer.dataset.close;
    if (kind === "recipe") closeRecipe();
    else if (kind === "picker") closePicker();
    else if (kind === "random") closeRandom();
  });

  /* ============================================================
     食谱详情弹窗
     ============================================================ */
  const recipeModal = $("#recipeModal");
  const recipeDialog = $("#recipeDialog");
  let lastFocus = null;

  function openRecipe(id) {
    const r = byId(id);
    if (!r) return;
    if (!state.current) lastFocus = document.activeElement;
    state.current = r.id;
    renderRecipe(r);
    openModal(recipeModal);
    const right = $("#rmRight");
    if (right) right.scrollTop = 0;
    const closeBtn = $(".modal-close", recipeDialog);
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }

  function closeRecipe() {
    if (!recipeModal.classList.contains("open")) return;
    closeModal(recipeModal);
    state.current = null;
    if (lastFocus && document.contains(lastFocus) && typeof lastFocus.focus === "function") {
      lastFocus.focus({ preventScroll: true });
    }
    lastFocus = null;
  }

  function renderRecipe(r) {
    const s = seriesByKey(r.series);
    const ss = getSess(r.id);
    const fav = state.favs.has(r.id);
    const inCart = state.cart.includes(r.id);
    const prev = byId(r.id === 1 ? RECIPES.length : r.id - 1);
    const next = byId(r.id === RECIPES.length ? 1 : r.id + 1);
    const stepsDone = ss.step.size;

    recipeDialog.innerHTML = `
      <button class="modal-close" type="button" data-close="recipe" aria-label="关闭食谱详情">${icon("i-close")}</button>
      <div class="rm-left">
        <img src="assets/img/dishes/${pad(r.id)}.jpg" alt="${r.name}" />
        <div class="rm-quote">
          <span>${icon("i-spark")}好吃关键</span>
          <p>${r.key}</p>
        </div>
      </div>
      <div class="rm-right" id="rmRight">
        <div class="rm-top">
          <span class="rm-series" style="--c:${s.color}">${s.name}</span>
          <span class="rm-no">No.${pad(r.id)}</span>
          ${r.tags.slice(0, 3).map((t) => `<span class="tag">${t}</span>`).join("")}
        </div>
        <h2 class="rm-title">${r.name}</h2>
        <p class="rm-highlight">${r.highlight}</p>
        <p class="rm-intro">${r.intro}</p>
        <div class="rm-meta">
          <span class="meta-pill">${icon("i-clock")}${r.time}</span>
          <span class="meta-pill">${icon("i-users")}${r.servings}</span>
          <span class="meta-pill">${icon("i-spark")}${r.level}</span>
        </div>

        <div class="rm-block">
          <div class="rm-block-head">
            <h3>食材清单</h3>
            <span class="sub" id="ingCount">已备 <b>${ss.ing.size}</b> / ${r.ingredients.length}</span>
          </div>
          <div class="ing-grid">
            ${r.ingredients.map((ing, i) => `
              <div class="ing ${ss.ing.has(i) ? "done" : ""}" data-ing-i="${i}" role="checkbox" aria-checked="${ss.ing.has(i)}" tabindex="0">
                <span class="box">${icon("i-check")}</span>
                <span class="ing-name">${ing.n}</span>
                <span class="ing-amt">${ing.a}</span>
              </div>`).join("")}
          </div>
        </div>

        <div class="rm-block">
          <div class="rm-block-head">
            <h3>做法步骤</h3>
            <span class="sub" id="stepCount">已完成 <b>${stepsDone}</b> / ${r.steps.length} 步</span>
          </div>
          <div class="steps-progress"><span id="stepBar" style="width:${(stepsDone / r.steps.length) * 100}%"></span></div>
          <div class="steps">
            ${r.steps.map((st, i) => `
              <div class="step ${ss.step.has(i) ? "done" : ""}" data-step-i="${i}" role="checkbox" aria-checked="${ss.step.has(i)}" tabindex="0">
                <span class="step-num"><span class="n">${i + 1}</span>${icon("i-check", "ck")}</span>
                <div class="step-body">
                  <p class="step-t">${st.t}</p>
                  <p class="step-d">${st.d}</p>
                </div>
              </div>`).join("")}
          </div>
        </div>

        <div class="rm-notes">
          <div class="note"><h4>${icon("i-leaf")}营养亮点</h4><p>${r.nutrition}</p></div>
          <div class="note"><h4>${icon("i-bowl")}搭配建议</h4><p>${r.pair}</p></div>
          <div class="note wide"><h4>${icon("i-bulb")}进阶小贴士</h4><p>${r.tip}</p></div>
        </div>

        <div class="rm-actions">
          <button class="btn btn-ghost btn-sm fav-action ${fav ? "on" : ""}" type="button" data-fav="${r.id}">
            ${icon("i-heart")}<span>${fav ? "已收藏" : "收藏这道"}</span>
          </button>
          <button class="btn btn-primary btn-sm" type="button" data-cart-add="${r.id}" ${inCart ? "disabled" : ""}>
            ${icon("i-cart")}<span>${inCart ? "已在采购清单" : "加入采购清单"}</span>
          </button>
        </div>

        <div class="rm-days">
          <span>排入一周：</span>
          ${DAYS.map((d, i) => `
            <button class="day-chip ${state.plan[i] === r.id ? "active" : ""}" type="button" data-plan-day="${i}" title="${d.zh}" aria-label="排到${d.zh}" aria-pressed="${state.plan[i] === r.id}">${d.zh.slice(1)}</button>`).join("")}
        </div>

        <div class="rm-nav">
          <button type="button" data-goto="${prev.id}">${icon("i-arrow-left")}<span>上一道 · ${prev.name}</span></button>
          <button type="button" data-goto="${next.id}"><span>下一道 · ${next.name}</span>${icon("i-arrow-right")}</button>
        </div>
      </div>`;
  }

  function syncModalDayChips() {
    if (!state.current) return;
    $$(".day-chip", recipeDialog).forEach((chip) => {
      const on = state.plan[Number(chip.dataset.planDay)] === state.current;
      chip.classList.toggle("active", on);
      chip.setAttribute("aria-pressed", String(on));
    });
  }

  recipeDialog.addEventListener("click", (e) => {
    const closer = e.target.closest("[data-close]");
    if (closer) {
      closeRecipe();
      return;
    }
    const favBtn = e.target.closest(".fav-action");
    if (favBtn) {
      toggleFav(Number(favBtn.dataset.fav));
      return;
    }
    const cartBtn = e.target.closest("[data-cart-add]");
    if (cartBtn) {
      const id = Number(cartBtn.dataset.cartAdd);
      addToCart([id]);
      toast("已加入采购清单：" + byId(id).name, "i-cart");
      return;
    }
    const dayChip = e.target.closest("[data-plan-day]");
    if (dayChip) {
      const day = Number(dayChip.dataset.planDay);
      const id = state.current;
      if (state.plan[day] === id) {
        state.plan[day] = null;
        savePlan();
        toast(`已从${DAYS[day].zh}移出`, "i-refresh");
      } else {
        assignPlan(day, id);
      }
      return;
    }
    const goBtn = e.target.closest("[data-goto]");
    if (goBtn) {
      openRecipe(Number(goBtn.dataset.goto));
      return;
    }
    const ing = e.target.closest(".ing");
    if (ing) {
      toggleIng(Number(ing.dataset.ingI), ing);
      return;
    }
    const step = e.target.closest(".step");
    if (step) {
      toggleStep(Number(step.dataset.stepI), step);
    }
  });

  recipeDialog.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const target = e.target;
    if (target.matches && (target.matches(".ing") || target.matches(".step"))) {
      e.preventDefault();
      target.click();
    }
  });

  function toggleIng(i, el) {
    const ss = getSess(state.current);
    const r = byId(state.current);
    if (ss.ing.has(i)) ss.ing.delete(i);
    else ss.ing.add(i);
    const done = ss.ing.has(i);
    el.classList.toggle("done", done);
    el.setAttribute("aria-checked", String(done));
    const counter = $("#ingCount");
    if (counter) counter.innerHTML = `已备 <b>${ss.ing.size}</b> / ${r.ingredients.length}`;
    if (ss.ing.size === r.ingredients.length) toast("食材都备齐了，可以开火了", "i-check");
  }

  function toggleStep(i, el) {
    const ss = getSess(state.current);
    const r = byId(state.current);
    if (ss.step.has(i)) ss.step.delete(i);
    else ss.step.add(i);
    const done = ss.step.has(i);
    el.classList.toggle("done", done);
    el.setAttribute("aria-checked", String(done));
    const counter = $("#stepCount");
    const bar = $("#stepBar");
    if (counter) counter.innerHTML = `已完成 <b>${ss.step.size}</b> / ${r.steps.length} 步`;
    if (bar) bar.style.width = (ss.step.size / r.steps.length) * 100 + "%";
    if (ss.step.size === r.steps.length) toast("全部步骤完成，开吃吧！", "i-spark");
  }

  /* ============================================================
     今天吃什么
     ============================================================ */
  const randomModal = $("#randomModal");
  const randomContent = $("#randomContent");
  let randomTimer = null;
  let randomInterval = null;
  let randomFinal = null;

  function openRandom() {
    randomContent.innerHTML = `
      <p class="random-kicker">今天吃什么 · 交给运气</p>
      <div class="random-stage" id="randomStage">
        <div class="random-pic"><img id="randomImg" src="assets/img/dishes/07.jpg" alt="" /></div>
        <h3 class="random-name" id="randomName">正在翻牌…</h3>
        <p class="random-highlight" id="randomHL">12 道快手早餐，总有一道合你胃口</p>
      </div>
      <div class="random-actions">
        <button class="btn btn-ghost btn-sm" type="button" id="randomAgain">${icon("i-refresh")}再摇一次</button>
        <button class="btn btn-primary btn-sm" type="button" id="randomGo" hidden>${icon("i-arrow-right")}就吃这个</button>
      </div>`;
    openModal(randomModal);
    spinRandom();
  }

  function spinRandom() {
    const stage = $("#randomStage");
    const img = $("#randomImg");
    const name = $("#randomName");
    const hl = $("#randomHL");
    const go = $("#randomGo");
    if (!stage) return;

    clearTimeout(randomTimer);
    clearInterval(randomInterval);
    stage.classList.add("is-spinning");
    hl.textContent = "正在为你翻牌…";
    go.hidden = true;

    let last = -1;
    const pool = RECIPES.map((r) => r.id);
    randomInterval = setInterval(() => {
      let id;
      do { id = pool[Math.floor(Math.random() * pool.length)]; } while (id === last);
      last = id;
      img.src = `assets/img/dishes/${pad(id)}.jpg`;
      name.textContent = byId(id).name;
    }, 85);

    randomTimer = setTimeout(() => {
      clearInterval(randomInterval);
      const choices = RECIPES.filter((r) => !randomFinal || r.id !== randomFinal.id);
      randomFinal = choices[Math.floor(Math.random() * choices.length)];
      img.src = `assets/img/dishes/${pad(randomFinal.id)}.jpg`;
      name.textContent = randomFinal.name;
      hl.textContent = randomFinal.highlight + " · " + randomFinal.timeShort;
      stage.classList.remove("is-spinning");
      go.hidden = false;
      go.dataset.go = randomFinal.id;
    }, 1500);
  }

  function closeRandom() {
    clearTimeout(randomTimer);
    clearInterval(randomInterval);
    closeModal(randomModal);
  }

  randomContent.addEventListener("click", (e) => {
    if (e.target.closest("#randomAgain")) {
      spinRandom();
      return;
    }
    const go = e.target.closest("#randomGo");
    if (go && go.dataset.go) {
      const id = Number(go.dataset.go);
      closeRandom();
      setTimeout(() => openRecipe(id), 180);
    }
  });

  $("#randomBtn").addEventListener("click", openRandom);
  $("#heroRandom").addEventListener("click", openRandom);

  /* ============================================================
     键盘：Esc 关闭 + 左右方向键
     ============================================================ */
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (lightbox.classList.contains("open")) { closeLightbox(); return; }
      if (randomModal.classList.contains("open")) { closeRandom(); return; }
      if (pickerModal.classList.contains("open")) { closePicker(); return; }
      if (recipeModal.classList.contains("open")) { closeRecipe(); return; }
      if (cartDrawer.classList.contains("open")) { closeCart(); return; }
      if ($("#mobileNav").classList.contains("open")) closeMobileNav();
      return;
    }
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea") return;

    if (lightbox.classList.contains("open")) {
      if (e.key === "ArrowLeft") stepLightbox(-1);
      if (e.key === "ArrowRight") stepLightbox(1);
      return;
    }
    if (recipeModal.classList.contains("open") && state.current) {
      if (e.key === "ArrowLeft") openRecipe(state.current === 1 ? RECIPES.length : state.current - 1);
      if (e.key === "ArrowRight") openRecipe(state.current === RECIPES.length ? 1 : state.current + 1);
    }
  });

  /* ============================================================
     头部、滚动、移动端菜单
     ============================================================ */
  const header = $("#siteHeader");
  const scrollProgress = $("#scrollProgress");
  const toTop = $("#toTop");
  const navLinks = $$("[data-nav]");
  const sections = ["series", "recipes", "planner", "seasons", "gallery", "tips"].map((id) => document.getElementById(id));

  let ticking = false;
  function onScroll() {
    const y = window.scrollY || window.pageYOffset;
    header.classList.toggle("scrolled", y > 24);
    toTop.classList.toggle("show", y > 640);
    const docH = document.documentElement.scrollHeight - window.innerHeight;
    scrollProgress.style.width = (docH > 0 ? Math.min(1, y / docH) * 100 : 0) + "%";

    let active = "";
    const probe = y + window.innerHeight * 0.32;
    sections.forEach((sec) => {
      if (sec && sec.offsetTop <= probe) active = sec.id;
    });
    navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + active));
    ticking = false;
  }
  window.addEventListener("scroll", () => {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(onScroll);
    }
  }, { passive: true });

  toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

  const mobileNav = $("#mobileNav");
  const menuToggle = $("#menuToggle");
  function closeMobileNav() {
    mobileNav.classList.remove("open");
    menuToggle.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
  }
  menuToggle.addEventListener("click", () => {
    const open = !mobileNav.classList.contains("open");
    mobileNav.classList.toggle("open", open);
    menuToggle.classList.toggle("open", open);
    menuToggle.setAttribute("aria-expanded", String(open));
  });
  mobileNav.addEventListener("click", (e) => {
    if (e.target.closest("a")) closeMobileNav();
  });
  document.addEventListener("click", (e) => {
    if (mobileNav.classList.contains("open") && !e.target.closest("#mobileNav") && !e.target.closest("#menuToggle")) {
      closeMobileNav();
    }
  });

  /* ============================================================
     滚动入场动画
     ============================================================ */
  function initReveal() {
    const els = $$(".reveal");
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      els.forEach((el) => el.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    els.forEach((el) => io.observe(el));
  }

  /* ============================================================
     初始化
     ============================================================ */
  renderSeries();
  renderChips();
  renderGrid();
  renderPlanner();
  renderSeasons();
  renderGallery();
  renderCart();
  $$("[data-time]", timeChips).forEach((b) => b.classList.toggle("active", b.dataset.time === state.time));
  initReveal();
  onScroll();
  updateGalleryArrows();
})();
