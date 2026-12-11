/* ---------- GRÁFICOS E CATEGORIAS ---------- */
const BUILTIN_CATEGORIES = [
  { key: "alimentacao", emoji: "🍽️", color: "#e8743b" },
  { key: "moradia", emoji: "🏠", color: "#3b82c4" },
  { key: "transporte", emoji: "🚗", color: "#8a6fd1" },
  { key: "saude", emoji: "💊", color: "#d9534f" },
  { key: "educacao", emoji: "📚", color: "#2a9d8f" },
  { key: "lazer", emoji: "🎮", color: "#e9b72f" },
  { key: "compras", emoji: "🛍️", color: "#d6639a" },
  { key: "servicos", emoji: "📱", color: "#4fb0d9" },
  { key: "cuidados", emoji: "💇", color: "#8bbf4a" },
  { key: "geral", emoji: "📦", color: "#8c93a0" }
];
const CUSTOM_COLORS = ["#b0603a", "#5f7f3b", "#3a7d8c", "#a64d79", "#6a5acd", "#c28f2c", "#2f6f4e", "#9a4d4d", "#4d6a9a", "#7a7a3a"];
const MAX_CUSTOM_CATEGORIES = 20;

let CATEGORIES = [];
const CATEGORY_BY_KEY = {};

function isValidCustomCategory(c) {
  return !!c && typeof c.key === "string" && c.key.startsWith("c_") &&
    typeof c.name === "string" && c.name.trim() !== "" && typeof c.emoji === "string";
}

/* Ordem: as 9 fixas, depois as suas, e "Geral" sempre por último. */
function rebuildCategories() {
  const geral = BUILTIN_CATEGORIES.find(c => c.key === "geral");
  const removed = settings.removedCats || [];
  const fixed = BUILTIN_CATEGORIES.filter(c => c.key !== "geral" && !removed.includes(c.key));
  const custom = (settings.customCategories || []).map((c, i) => ({
    key: c.key, emoji: c.emoji || "🏷️", name: c.name, custom: true, color: c.color || CUSTOM_COLORS[i % CUSTOM_COLORS.length]
  }));
  CATEGORIES = [...fixed, ...custom, geral];
  Object.keys(CATEGORY_BY_KEY).forEach(k => delete CATEGORY_BY_KEY[k]);
  CATEGORIES.forEach(c => { CATEGORY_BY_KEY[c.key] = c; });
}

function categoryName(c) {
  return c.custom ? c.name : t("cat_" + c.key);
}

rebuildCategories();

Object.assign(I18N.pt, {
  chartsTitle: "Gráficos", chartMonth: "Mês", chart6: "6 meses",
  chartEmpty: "Sem gastos neste mês.", avgLabel: "Média", category: "Categoria (opcional)",
  prevMonthLabel: "Mês anterior", nextMonthLabel: "Próximo mês",
  cat_alimentacao: "Alimentação", cat_moradia: "Moradia", cat_transporte: "Transporte",
  cat_saude: "Saúde", cat_educacao: "Educação", cat_lazer: "Lazer", cat_compras: "Compras",
  cat_servicos: "Serviços e assinaturas", cat_cuidados: "Cuidados pessoais", cat_geral: "Geral"
});
Object.assign(I18N.en, {
  chartsTitle: "Charts", chartMonth: "Month", chart6: "6 months",
  chartEmpty: "No spending this month.", avgLabel: "Average", category: "Category (optional)",
  prevMonthLabel: "Previous month", nextMonthLabel: "Next month",
  cat_alimentacao: "Food", cat_moradia: "Housing", cat_transporte: "Transport",
  cat_saude: "Health", cat_educacao: "Education", cat_lazer: "Leisure", cat_compras: "Shopping",
  cat_servicos: "Services and subscriptions", cat_cuidados: "Personal care", cat_geral: "General"
});
Object.assign(I18N.es, {
  chartsTitle: "Gráficos", chartMonth: "Mes", chart6: "6 meses",
  chartEmpty: "Sin gastos este mes.", avgLabel: "Promedio", category: "Categoría (opcional)",
  prevMonthLabel: "Mes anterior", nextMonthLabel: "Mes siguiente",
  cat_alimentacao: "Alimentación", cat_moradia: "Vivienda", cat_transporte: "Transporte",
  cat_saude: "Salud", cat_educacao: "Educación", cat_lazer: "Ocio", cat_compras: "Compras",
  cat_servicos: "Servicios y suscripciones", cat_cuidados: "Cuidado personal", cat_geral: "General"
});

/* Estado só na memória: o app SEMPRE abre com os gráficos fechados. */
let chartsOpen = false;
let chartsTab = "month";
let chartEnd = new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12);

function fillCategorySelect(select, value) {
  select.innerHTML = "";
  CATEGORIES.forEach(c => {
    const option = document.createElement("option");
    option.value = c.key;
    option.textContent = c.emoji + " " + categoryName(c);
    select.appendChild(option);
  });

  const add = document.createElement("option");
  add.value = "__new__";
  add.textContent = t("newCatOption");
  select.appendChild(add);

  select.value = CATEGORY_BY_KEY[value] ? value : "geral";
  select.dataset.prev = select.value;

  if (!select.dataset.catBound) {
    select.dataset.catBound = "1";
    select.addEventListener("change", () => {
      if (select.value !== "__new__") { select.dataset.prev = select.value; return; }
      const prev = select.dataset.prev || "geral";
      select.value = prev;
      openNewCategoryModal(cat => fillCategorySelect(select, cat.key));
    });
  }
}

function applyChartLabels() {
  setText("chartsToggleText", "📊 " + t("chartsTitle"));
  setText("tabMonth", t("chartMonth"));
  setText("tab6", t("chart6"));
  setText("lblCategory", t("category"));
  setText("lblCustomCats", t("customCats"));
  setText("addCatButton", t("newCat"));
  renderCustomCatList();
  document.getElementById("rangePrev").setAttribute("aria-label", t("prevMonthLabel"));
  document.getElementById("rangeNext").setAttribute("aria-label", t("nextMonthLabel"));
  const select = document.getElementById("category");
  fillCategorySelect(select, select.value || "geral");
}

/* Total gasto (despesas + cartão) de um mês qualquer, na mesma lógica da lista. */
function monthSpendingItems(date) {
  /* a parte que alguém vai devolver (lentAmt) não é gasto seu: fica fora dos gráficos e das metas */
  return getMonthTransactions(date).filter(tx => tx.type === "expense" || tx.type === "card")
    .map(tx => (tx.lentAmt > 0 ? { ...tx, amount: Math.max(0, tx.amount - tx.lentAmt) } : tx));
}

function moneyShort(value) {
  return Number(value).toLocaleString(I18N[settings.lang].locale, {
    style: "currency",
    currency: I18N[settings.lang].currency,
    maximumFractionDigits: 0
  });
}

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(name, attrs) {
  const el = document.createElementNS(SVG_NS, name);
  Object.keys(attrs || {}).forEach(k => el.setAttribute(k, attrs[k]));
  return el;
}

function renderPie() {
  const box = document.getElementById("chartMonth");
  box.innerHTML = "";

  const totals = {};
  monthSpendingItems(currentDate).forEach(tx => {
    const key = CATEGORY_BY_KEY[tx.category] ? tx.category : "geral";
    totals[key] = (totals[key] || 0) + tx.amount;
  });

  const rows = CATEGORIES.filter(c => totals[c.key] > 0)
    .map(c => ({ cat: c, value: totals[c.key] }))
    .sort((a, b) => b.value - a.value);
  const sum = rows.reduce((acc, r) => acc + r.value, 0);

  if (!rows.length) {
    const empty = document.createElement("div");
    empty.className = "chart-empty";
    empty.textContent = t("chartEmpty");
    box.appendChild(empty);
    appendBudgets(box);
    return;
  }

  const svg = svgEl("svg", { viewBox: "0 0 200 200", class: "chart-svg", role: "img" });
  const cx = 100, cy = 100, r = 90;

  if (rows.length === 1) {
    svg.appendChild(svgEl("circle", { cx, cy, r, fill: rows[0].cat.color }));
  } else {
    let angle = -Math.PI / 2;
    rows.forEach(row => {
      const share = row.value / sum;
      const next = angle + share * Math.PI * 2;
      const x1 = cx + r * Math.cos(angle), y1 = cy + r * Math.sin(angle);
      const x2 = cx + r * Math.cos(next), y2 = cy + r * Math.sin(next);
      const large = share > 0.5 ? 1 : 0;
      svg.appendChild(svgEl("path", {
        d: `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`,
        fill: row.cat.color,
        stroke: "var(--panel)",
        "stroke-width": "1.5"
      }));
      angle = next;
    });
  }

  const legend = document.createElement("div");
  legend.className = "legend";
  rows.forEach(row => {
    const line = document.createElement("div");
    line.className = "legend-row";

    const dot = document.createElement("span");
    dot.className = "legend-dot";
    dot.style.background = row.cat.color;

    const name = document.createElement("span");
    name.className = "legend-name";
    name.textContent = row.cat.emoji + " " + categoryName(row.cat);

    const val = document.createElement("span");
    val.className = "legend-val";
    val.textContent = money(row.value);

    const pct = document.createElement("span");
    pct.className = "legend-pct";
    pct.textContent = Math.round(row.value / sum * 100) + "%";

    line.append(dot, name, val, pct);
    legend.appendChild(line);
  });

  const wrap = document.createElement("div");
  wrap.className = "pie-wrap";
  wrap.append(svg, legend);
  box.appendChild(wrap);
  appendBudgets(box);
}

function renderBars() {
  const box = document.getElementById("chart6Svg");
  box.innerHTML = "";

  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(chartEnd.getFullYear(), chartEnd.getMonth() - i, 1, 12);
    const total = monthSpendingItems(d).reduce((acc, tx) => acc + tx.amount, 0);
    months.push({ date: d, total });
  }

  const endName = chartEnd.toLocaleDateString(I18N[settings.lang].locale, { month: "long", year: "numeric" });
  document.getElementById("rangeLabel").textContent = endName.charAt(0).toUpperCase() + endName.slice(1);

  const avg = months.reduce((acc, m) => acc + m.total, 0) / 6;
  const maxValue = Math.max(1, avg, ...months.map(m => m.total));

  const W = 360, H = 240, padX = 10, top = 34, bottom = 28;
  const plotH = H - top - bottom;
  const slot = (W - padX * 2) / 6;
  const barW = slot * 0.62;
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg", role: "img" });

  svg.appendChild(svgEl("line", {
    x1: padX, y1: H - bottom, x2: W - padX, y2: H - bottom,
    stroke: "var(--border)", "stroke-width": "1"
  }));

  months.forEach((m, i) => {
    const h = m.total > 0 ? Math.max(2, m.total / maxValue * plotH) : 0;
    const x = padX + slot * i + (slot - barW) / 2;
    const y = H - bottom - h;

    if (h > 0) {
      svg.appendChild(svgEl("rect", { x: x.toFixed(1), y: y.toFixed(1), width: barW.toFixed(1), height: h.toFixed(1), rx: 4, fill: "var(--accent)" }));
    }

    const value = svgEl("text", { x: (x + barW / 2).toFixed(1), y: (y - 5).toFixed(1), "text-anchor": "middle", "font-size": "9.5", "font-weight": "bold", stroke: "var(--panel)", "stroke-width": "3", "paint-order": "stroke" });
    value.textContent = moneyShort(m.total);
    svg.appendChild(value);

    const raw = m.date.toLocaleDateString(I18N[settings.lang].locale, { month: "short" }).replace(".", "");
    const label = svgEl("text", { x: (x + barW / 2).toFixed(1), y: H - 10, "text-anchor": "middle", "font-size": "10.5" });
    label.textContent = raw.charAt(0).toUpperCase() + raw.slice(1);
    svg.appendChild(label);
  });

  const avgY = H - bottom - avg / maxValue * plotH;
  svg.appendChild(svgEl("line", {
    x1: padX, y1: avgY.toFixed(1), x2: W - padX, y2: avgY.toFixed(1),
    stroke: "#e0a030", "stroke-width": "2", "stroke-dasharray": "6 4"
  }));
  /* Legenda da média numa linha própria no topo, para não ficar em cima das barras. */
  svg.appendChild(svgEl("line", {
    x1: padX, y1: 12, x2: padX + 26, y2: 12,
    stroke: "#e0a030", "stroke-width": "2", "stroke-dasharray": "6 4"
  }));
  const avgText = svgEl("text", { x: padX + 33, y: 16, "font-size": "11", "font-weight": "bold" });
  avgText.textContent = t("avgLabel") + ": " + money(avg);
  svg.appendChild(avgText);

  box.appendChild(svg);
}

function renderCharts() {
  const body = document.getElementById("chartsBody");
  body.hidden = !chartsOpen;
  document.getElementById("chartsToggle").setAttribute("aria-expanded", chartsOpen ? "true" : "false");
  document.getElementById("chartsArrow").textContent = chartsOpen ? "▴" : "▾";
  if (!chartsOpen) return;

  document.getElementById("tabMonth").classList.toggle("active", chartsTab === "month");
  document.getElementById("tab6").classList.toggle("active", chartsTab === "six");
  document.getElementById("chartMonth").hidden = chartsTab !== "month";
  document.getElementById("chart6").hidden = chartsTab !== "six";

  if (chartsTab === "month") renderPie(); else renderBars();
}

document.getElementById("chartsToggle").addEventListener("click", () => {
  chartsOpen = !chartsOpen;
  renderCharts();
});
document.getElementById("tabMonth").addEventListener("click", () => { chartsTab = "month"; renderCharts(); });
document.getElementById("tab6").addEventListener("click", () => { chartsTab = "six"; renderCharts(); });
document.getElementById("rangePrev").addEventListener("click", () => {
  chartEnd = new Date(chartEnd.getFullYear(), chartEnd.getMonth() - 1, 1, 12);
  renderCharts();
});
document.getElementById("rangeNext").addEventListener("click", () => {
  chartEnd = new Date(chartEnd.getFullYear(), chartEnd.getMonth() + 1, 1, 12);
  renderCharts();
});

/* ---------- AVISOS: VENCENDO EM BREVE E LEMBRETE DE BACKUP ---------- */
const SOON_DAYS = 3;
const BACKUP_REMIND_DAYS = 7;
let backupDismissed = false;   // só vale até fechar o app; depois o lembrete volta

Object.assign(I18N.pt, {
  soonTitle: "Vencem nos próximos {n} dias:", soonToday: "hoje", soonTomorrow: "amanhã", soonIn: "em {n} dias",
  backupOld: "Faz {n} dias que você não faz backup dos seus dados.",
  backupNever: "Você ainda não fez backup dos seus dados.",
  backupNow: "Fazer backup agora", backupLater: "Depois"
});
Object.assign(I18N.en, {
  soonTitle: "Due in the next {n} days:", soonToday: "today", soonTomorrow: "tomorrow", soonIn: "in {n} days",
  backupOld: "It has been {n} days since your last backup.",
  backupNever: "You have not backed up your data yet.",
  backupNow: "Back up now", backupLater: "Later"
});
Object.assign(I18N.es, {
  soonTitle: "Vencen en los próximos {n} días:", soonToday: "hoy", soonTomorrow: "mañana", soonIn: "en {n} días",
  backupOld: "Hace {n} días que no haces una copia de tus datos.",
  backupNever: "Aún no has hecho una copia de tus datos.",
  backupNow: "Hacer copia ahora", backupLater: "Después"
});

/* Pendentes que vencem de hoje até daqui a 3 dias (usa a mesma lógica da lista: repetição, parcelas e cartão). */
function getDueSoon() {
  const now = new Date();
  const today = dateString(now);
  const limit = dateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() + (settings.soonDays || SOON_DAYS), 12));
  const first = new Date(now.getFullYear(), now.getMonth(), 1, 12);
  const second = new Date(now.getFullYear(), now.getMonth() + 1, 1, 12);

  const seen = new Set();
  const found = [];
  [first, second].forEach(month => {
    getMonthTransactions(month).forEach(tx => {
      if (tx.type !== "expense" && tx.type !== "card") return;
      if (tx.paid || tx.date < today || tx.date > limit) return;
      const key = tx.originalId + "|" + tx.date;
      if (seen.has(key)) return;
      seen.add(key);
      found.push(tx);
    });
  });
  return found.sort((a, b) => a.date.localeCompare(b.date));
}

function updateSoonAlert() {
  const box = document.getElementById("soonAlert");
  const items = getDueSoon();

  box.innerHTML = "";
  if (!items.length) { box.hidden = true; return; }

  const todayDate = new Date(dateString(new Date()) + "T12:00:00");

  const title = document.createElement("strong");
  title.textContent = settings.soonDays === 1 ? t("soonTitle1") : t("soonTitle").replace("{n}", settings.soonDays);

  const ul = document.createElement("ul");
  items.forEach(tx => {
    const days = Math.round((new Date(tx.date + "T12:00:00") - todayDate) / 86400000);
    const when = days <= 0 ? t("soonToday") : days === 1 ? t("soonTomorrow") : t("soonIn").replace("{n}", days);
    const li = document.createElement("li");
    li.textContent = `${tx.description} - ${money(tx.amount)} (${when}, ${formatDate(tx.date)})`;
    ul.appendChild(li);
  });

  box.append(title, ul);
  box.hidden = false;
}

/* Avisa uma vez só (por categoria, por mês) quando um limite estoura. Depois só continua contando. */
function warnBudgetOnce() {
  const today = new Date();
  if (monthKey(currentDate) !== monthKey(today)) return;
  if (document.querySelector(".action-overlay:not([hidden])") || !document.getElementById("txOverlay").hidden) return;
  const key = monthKey(today);
  const warned = settings.budgetWarned[key] || [];
  const fresh = budgetRows().filter(r => r.spent > r.limit && !warned.includes(r.cat.key));
  if (!fresh.length) return;

  settings.budgetWarned = { [key]: [...warned, ...fresh.map(r => r.cat.key)] };
  saveSettings();

  const text = fresh.map(r => t("budgetOverOnce")
    .replace("{c}", r.cat.emoji + " " + categoryName(r.cat))
    .replace("{p}", Math.round(r.spent / r.limit * 100))
    .replace("{s}", money(r.spent))
    .replace("{l}", money(r.limit))).join("\n");
  const { overlay, menu } = showModal(t("budgetOverTitle"), text);
  menu.querySelector("p").style.whiteSpace = "pre-line";
  addModalButton(menu, t("ok"), () => overlay.remove());
}

function updateBackupAlert() {
  const box = document.getElementById("backupAlert");
  if (!box) return;

  box.innerHTML = "";

  let days = null;
  const last = localStorage.getItem(BACKUP_KEY);
  if (last) {
    const diff = (Date.now() - new Date(last).getTime()) / 86400000;
    if (isFinite(diff)) days = Math.floor(diff);
  }

  const needs = transactions.length > 0 && (days === null || days >= BACKUP_REMIND_DAYS);
  if (!needs || backupDismissed) { box.hidden = true; return; }

  const text = document.createElement("div");
  text.textContent = days === null ? t("backupNever") : t("backupOld").replace("{n}", days);

  const buttons = document.createElement("div");
  buttons.className = "alerta-botoes";

  const now = document.createElement("button");
  now.type = "button";
  now.textContent = t("backupNow");
  now.addEventListener("click", () => exportBackup());

  const later = document.createElement("button");
  later.type = "button";
  later.className = "secundario";
  later.textContent = t("backupLater");
  later.addEventListener("click", () => { backupDismissed = true; updateBackupAlert(); });

  buttons.append(now, later);
  box.append(text, buttons);
  box.hidden = false;
}

/* ---------- CATEGORIAS PERSONALIZADAS ---------- */
Object.assign(I18N.pt, {
  customCats: "Categorias personalizadas", newCat: "➕ Nova categoria", newCatOption: "➕ Nova categoria…",
  newCatTitle: "Nova categoria", newCatText: "Escolha um nome e, se quiser, um emoji.",
  newCatName: "Nome", newCatEmoji: "Emoji (opcional)",
  catNameEmpty: "Digite um nome para a categoria.", catExists: "Já existe uma categoria com esse nome.",
  catMax: "Limite de 20 categorias personalizadas.",
  catDelTitle: "Excluir categoria?", catDelText: "As despesas dessa categoria passam a aparecer em Geral.",
  catNone: "Nenhuma categoria personalizada ainda."
});
Object.assign(I18N.en, {
  customCats: "Custom categories", newCat: "➕ New category", newCatOption: "➕ New category…",
  newCatTitle: "New category", newCatText: "Choose a name and, if you like, an emoji.",
  newCatName: "Name", newCatEmoji: "Emoji (optional)",
  catNameEmpty: "Enter a name for the category.", catExists: "A category with this name already exists.",
  catMax: "Limit of 20 custom categories.",
  catDelTitle: "Delete category?", catDelText: "Expenses in this category will show up as General.",
  catNone: "No custom categories yet."
});
Object.assign(I18N.es, {
  customCats: "Categorías personalizadas", newCat: "➕ Nueva categoría", newCatOption: "➕ Nueva categoría…",
  newCatTitle: "Nueva categoría", newCatText: "Elige un nombre y, si quieres, un emoji.",
  newCatName: "Nombre", newCatEmoji: "Emoji (opcional)",
  catNameEmpty: "Escribe un nombre para la categoría.", catExists: "Ya existe una categoría con ese nombre.",
  catMax: "Límite de 20 categorías personalizadas.",
  catDelTitle: "¿Eliminar categoría?", catDelText: "Los gastos de esta categoría pasarán a aparecer en General.",
  catNone: "Aún no hay categorías personalizadas."
});

function firstEmoji(text) {
  const value = String(text || "").trim();
  if (!value) return "";
  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    const first = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(value)[Symbol.iterator]().next();
    return first && first.value ? first.value.segment : "";
  }
  return Array.from(value)[0] || "";
}

function categoryNameTaken(name) {
  const wanted = name.trim().toLowerCase();
  return CATEGORIES.some(c => categoryName(c).trim().toLowerCase() === wanted);
}

function createCustomCategory(name, emoji) {
  const cat = {
    key: "c_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: name.trim().slice(0, 24),
    emoji: firstEmoji(emoji) || "🏷️",
    color: CUSTOM_COLORS[settings.customCategories.length % CUSTOM_COLORS.length]
  };
  settings.customCategories.push(cat);
  saveSettings();
  rebuildCategories();
  applyChartLabels();     // refaz a lista do formulário e a lista das configurações
  renderCharts();
  return CATEGORY_BY_KEY[cat.key];
}

function openNewCategoryModal(onCreated) {
  if (settings.customCategories.length >= MAX_CUSTOM_CATEGORIES) {
    alert(t("catMax"));
    return;
  }

  const { overlay, menu } = showModal(t("newCatTitle"), t("newCatText"));

  const nameLabel = document.createElement("label");
  nameLabel.textContent = t("newCatName");
  const nameInput = document.createElement("input");
  nameInput.maxLength = 24;

  const emojiLabel = document.createElement("label");
  emojiLabel.textContent = t("newCatEmoji");
  const emojiInput = document.createElement("input");
  emojiInput.maxLength = 8;
  emojiInput.placeholder = "🏷️";

  menu.append(nameLabel, nameInput, emojiLabel, emojiInput);

  addModalButton(menu, t("save"), () => {
    const name = nameInput.value.trim();
    if (!name) { alert(t("catNameEmpty")); return; }
    if (categoryNameTaken(name)) { alert(t("catExists")); return; }

    const created = createCustomCategory(name, emojiInput.value);
    overlay.remove();
    if (onCreated) onCreated(created);
  });

  addModalButton(menu, t("cancel"), () => overlay.remove(), "cancel-action");
  setTimeout(() => nameInput.focus(), 50);
}

function deleteCustomCategory(key) {
  const cat = CATEGORY_BY_KEY[key];
  if (!cat) return;

  const { overlay, menu } = showModal(t("catDelTitle") + " " + cat.emoji + " " + cat.name, t("catDelText"));

  addModalButton(menu, t("delYes"), () => {
    settings.customCategories = settings.customCategories.filter(c => c.key !== key);
    saveSettings();
    rebuildCategories();
    applyChartLabels();
    overlay.remove();
    render();
  }, "delete-action");

  addModalButton(menu, t("delNo"), () => overlay.remove(), "cancel-action");
}

function renderCustomCatList() {
  const box = document.getElementById("customCatList");
  if (!box) return;
  box.innerHTML = "";

  if (!settings.customCategories.length) {
    const empty = document.createElement("p");
    empty.className = "backup-info cat-empty";
    empty.textContent = t("catNone");
    box.appendChild(empty);
    return;
  }

  settings.customCategories.forEach(c => {
    const row = document.createElement("div");
    row.className = "cat-row";

    const label = document.createElement("span");
    label.textContent = (c.emoji || "🏷️") + " " + c.name;

    const del = document.createElement("button");
    del.type = "button";
    del.textContent = "✕";
    del.setAttribute("aria-label", t("del") + " " + c.name);
    del.addEventListener("click", () => deleteCategory(c.key));

    row.append(label, del);
    box.appendChild(row);
  });
}

document.getElementById("addCatButton").addEventListener("click", () => openNewCategoryModal());

/* ---------- DESFAZER, PARCELAS RESTANTES, FATURA DO CARTÃO E PLANILHA ---------- */
Object.assign(I18N.pt, {
  undoBtn: "Desfazer", undoOne: "Despesa excluída.", undoMany: "{n} parcelas excluídas.",
  instLeft: "Faltam {n} de {t} parcelas · {v}", instDone: "Parcelamento quitado",
  invoiceLabel: "💳 Fatura do cartão", invoicePaidLabel: "💳 Fatura paga", invoiceCount: "{n} compra(s)",
  invoicePay: "Pagar fatura", invoiceConfirmTitle: "Pagar a fatura?", invoiceYes: "Sim, pagar",
  invoiceDone: "{n} compra(s) do cartão marcadas como pagas.",
  cardBoughtOn: "🛒 compra em {d}", invoiceDetailTitle: "💳 Compras da fatura", invoiceDetailSub: "Compras de {m} · vence em {d}", invoiceTotal: "Total: {v}", invoiceTapHint: "Toque numa compra para abrir.", invoiceClose: "Fechar",
  exportCsv: "Exportar planilha (CSV)",
  csvDate: "Data", csvDesc: "Descrição", csvType: "Tipo", csvCategory: "Categoria", csvAmount: "Valor",
  csvStatus: "Situação", csvRepeat: "Repetição", csvMonthly: "Mensal"
});
Object.assign(I18N.en, {
  undoBtn: "Undo", undoOne: "Expense deleted.", undoMany: "{n} installments deleted.",
  instLeft: "{n} of {t} installments left · {v}", instDone: "Installments fully paid",
  invoiceLabel: "💳 Card bill", invoicePaidLabel: "💳 Card bill paid", invoiceCount: "{n} purchase(s)",
  invoicePay: "Pay bill", invoiceConfirmTitle: "Pay the bill?", invoiceYes: "Yes, pay",
  invoiceDone: "{n} card purchase(s) marked as paid.",
  cardBoughtOn: "🛒 bought {d}", invoiceDetailTitle: "💳 Bill purchases", invoiceDetailSub: "Purchases from {m} · due {d}", invoiceTotal: "Total: {v}", invoiceTapHint: "Tap a purchase to open it.", invoiceClose: "Close",
  exportCsv: "Export spreadsheet (CSV)",
  csvDate: "Date", csvDesc: "Description", csvType: "Type", csvCategory: "Category", csvAmount: "Amount",
  csvStatus: "Status", csvRepeat: "Repeat", csvMonthly: "Monthly"
});
Object.assign(I18N.es, {
  undoBtn: "Deshacer", undoOne: "Gasto eliminado.", undoMany: "{n} cuotas eliminadas.",
  instLeft: "Faltan {n} de {t} cuotas · {v}", instDone: "Cuotas pagadas por completo",
  invoiceLabel: "💳 Factura de la tarjeta", invoicePaidLabel: "💳 Factura pagada", invoiceCount: "{n} compra(s)",
  invoicePay: "Pagar factura", invoiceConfirmTitle: "¿Pagar la factura?", invoiceYes: "Sí, pagar",
  invoiceDone: "{n} compra(s) de la tarjeta marcadas como pagadas.",
  cardBoughtOn: "🛒 compra el {d}", invoiceDetailTitle: "💳 Compras de la factura", invoiceDetailSub: "Compras de {m} · vence el {d}", invoiceTotal: "Total: {v}", invoiceTapHint: "Toca una compra para abrirla.", invoiceClose: "Cerrar",
  exportCsv: "Exportar hoja de cálculo (CSV)",
  csvDate: "Fecha", csvDesc: "Descripción", csvType: "Tipo", csvCategory: "Categoría", csvAmount: "Valor",
  csvStatus: "Estado", csvRepeat: "Repetición", csvMonthly: "Mensual"
});

/* Aviso com botão "Desfazer" (fica 8 segundos). */
let toastTimer = null;

function showUndoToast(message, undoAction) {
  const old = document.getElementById("undoToast");
  if (old) old.remove();
  if (toastTimer) clearTimeout(toastTimer);

  const toast = document.createElement("div");
  toast.id = "undoToast";
  toast.className = "toast";

  const text = document.createElement("span");
  text.textContent = message;

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = t("undoBtn");
  button.addEventListener("click", () => {
    toast.remove();
    if (toastTimer) clearTimeout(toastTimer);
    undoAction();
  });

  toast.append(text, button);
  document.body.appendChild(toast);
  toastTimer = setTimeout(() => toast.remove(), 8000);
}

/* Exclui e deixa desfazer: devolve cada item na mesma posição. */
function deleteItems(ids) {
  const wanted = new Set(ids);
  const removed = [];
  transactions.forEach((item, index) => {
    if (wanted.has(item.id)) removed.push({ item, index });
  });
  if (!removed.length) return;

  for (let i = transactions.length - 1; i >= 0; i--) {
    if (wanted.has(transactions[i].id)) transactions.splice(i, 1);
  }
  saveData();
  render();

  const message = removed.length === 1 ? t("undoOne") : t("undoMany").replace("{n}", removed.length);
  showUndoToast(message, () => {
    removed.forEach(r => transactions.splice(Math.min(r.index, transactions.length), 0, r.item));
    saveData();
    render();
  });
}

/* Quantas parcelas faltam e quanto ainda resta pagar da mesma compra. */
function installmentSummary(tx) {
  if (tx.repeat !== "installments") return "";
  const original = transactions.find(item => item.id === tx.originalId);
  if (!original) return "";

  const group = seriesOf(original);
  if (group.length < 2) return "";

  const open = group.filter(item => !item.paid);
  if (!open.length) return t("instDone");

  const left = open.reduce((sum, item) => sum + item.amount, 0);
  return t("instLeft").replace("{n}", open.length).replace("{t}", group.length).replace("{v}", money(left));
}

/* Fatura de cada cartão no mês que está na tela. */
function updateInvoiceBar() {
  const wrap = document.getElementById("invoiceBar");
  if (!wrap) return;

  const cards = getMonthTransactions().filter(tx => tx.type === "card");
  wrap.innerHTML = "";
  wrap.hidden = true;
  if (!cards.length) return;

  settings.cards.forEach(card => {
    const mine = cards.filter(tx => cardOf(tx).id === card.id);
    if (!mine.length) return;

    const pending = mine.filter(tx => !tx.paid);
    const shown = pending.length ? pending : mine;
    const total = shown.reduce((sum, tx) => sum + leftOf(tx), 0);

    const bar = document.createElement("div");
    bar.className = "invoice-bar" + (pending.length ? "" : " paga");

    const info = document.createElement("div");
    const label = document.createElement("span");
    const name = settings.cards.length > 1 ? " " + card.name : "";
    label.textContent = (pending.length ? t("invoiceLabel") : t("invoicePaidLabel")) + name + " · " + t("invoiceCount").replace("{n}", shown.length);
    const value = document.createElement("strong");
    value.textContent = money(total);
    info.append(label, value);
    bar.appendChild(info);

    if (pending.length) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = t("invoicePay");
      button.addEventListener("click", event => { event.stopPropagation(); confirmPayInvoice(card.id); });
      bar.appendChild(button);
    }

    bar.classList.add("clicavel");
    bar.addEventListener("click", () => showInvoiceDetails(card, mine));

    wrap.appendChild(bar);
  });

  wrap.hidden = !wrap.children.length;
}

/* Toca na fatura: mostra cada compra separada, com a data em que foi feita. Não junta nada. */
function showInvoiceDetails(card, list) {
  if (document.querySelector(".action-overlay:not(#settingsOverlay)")) return;
  if (!document.getElementById("settingsOverlay").hidden) return;

  const items = [...list].sort((a, b) => (a.buyDate || a.date).localeCompare(b.buyDate || b.date));
  const months = [...new Set(items.map(tx => (tx.buyDate || tx.date).slice(0, 7)))].map(key => {
    const [y, m] = key.split("-").map(Number);
    return new Date(y, m - 1, 1, 12).toLocaleDateString(I18N[settings.lang].locale, { month: "long", year: "numeric" });
  });
  const title = t("invoiceDetailTitle") + (settings.cards.length > 1 ? " " + card.name : "");
  const sub = t("invoiceDetailSub").replace("{m}", months.join(", ")).replace("{d}", formatDate(items[0].date));
  const { overlay, menu } = showModal(title, sub);

  const hint = document.createElement("p");
  hint.textContent = t("invoiceTapHint");
  menu.appendChild(hint);

  items.forEach(tx => {
    const line = document.createElement("div");
    line.className = "merge-item";
    const open = document.createElement("button");
    open.type = "button";
    open.className = "merge-open card" + (tx.paid ? " done" : "");
    open.textContent = `${tx.description}\n- ${money(tx.amount)} · ${t("cardBoughtOn").replace("{d}", formatDate(tx.buyDate || tx.date))} · ${tx.paid ? t("paid") : t("pending")}`;
    open.addEventListener("click", () => { overlay.remove(); transactionOptions(tx); });
    line.appendChild(open);
    menu.appendChild(line);
  });

  const total = document.createElement("p");
  total.className = "invoice-total";
  total.textContent = t("invoiceTotal").replace("{v}", money(items.reduce((sum, tx) => sum + tx.amount, 0)));
  menu.appendChild(total);

  addModalButton(menu, t("invoiceClose"), () => overlay.remove(), "cancel-action");
}

function pendingInvoice(cardId) {
  return getMonthTransactions().filter(tx => tx.type === "card" && !tx.paid && cardOf(tx).id === cardId);
}

function confirmPayInvoice(cardId) {
  if (document.querySelector(".action-overlay:not(#settingsOverlay)")) return;

  const pending = pendingInvoice(cardId);
  if (!pending.length) return;

  const total = pending.reduce((sum, tx) => sum + tx.amount, 0);
  const { overlay, menu } = showModal(t("invoiceConfirmTitle"), `${t("invoiceCount").replace("{n}", pending.length)} · ${money(total)}`);

  addModalButton(menu, t("invoiceYes"), () => {
    overlay.remove();
    payInvoice(cardId);
  });
  addModalButton(menu, t("delNo"), () => overlay.remove(), "cancel-action");
}

function payInvoice(cardId) {
  const pending = pendingInvoice(cardId);
  const snapshots = [];

  pending.forEach(tx => {
    const original = transactions.find(item => item.id === tx.originalId);
    if (!original) return;

    snapshots.push({
      original,
      paid: original.paid,
      hadMonths: Object.prototype.hasOwnProperty.call(original, "paidMonths"),
      months: original.paidMonths ? [...original.paidMonths] : undefined
    });

    if (tx.repeat === "monthly") {
      const key = monthKey(new Date(tx.date + "T12:00:00"));
      original.paidMonths = original.paidMonths || [];
      if (!original.paidMonths.includes(key)) original.paidMonths.push(key);
    } else {
      original.paid = true;
    }
  });

  if (!snapshots.length) return;
  saveData();
  render();

  showUndoToast(t("invoiceDone").replace("{n}", snapshots.length), () => {
    snapshots.forEach(snap => {
      snap.original.paid = snap.paid;
      if (snap.hadMonths) snap.original.paidMonths = snap.months;
      else delete snap.original.paidMonths;
    });
    saveData();
    render();
  });
}

/* Planilha (CSV): abre no Excel e no Google Planilhas. Separador ";" e acentos corretos. */
function csvCell(value) {
  const text = String(value === undefined || value === null ? "" : value);
  return /[;"\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function csvDateText(value) {
  const [year, month, day] = String(value).split("-");
  return day && month && year ? `${day}/${month}/${year}` : value;
}

function buildCsv() {
  const today = dateString(new Date());
  const capital = text => text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
  const withNote = !!settings.view.notes;
  const header = [t("csvDate"), t("csvDesc"), t("csvType"), t("csvCategory"), t("csvAmount"), t("csvStatus"), t("csvRepeat"), ...(withNote ? [t("noteShort")] : [])];

  const rows = [...transactions]
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map(tx => {
      const cat = CATEGORY_BY_KEY[tx.category] || CATEGORY_BY_KEY.geral;
      const category = tx.type === "income" ? "" : categoryName(cat);
      let status;
      if (tx.type === "income") status = tx.date <= today ? t("received") : t("planned");
      else if (tx.repeat === "monthly") status = tx.yearly ? t("repYearly") : t("csvMonthly");
      else status = tx.paid ? t("paid") : t("pending");

      const repeat = tx.repeat === "monthly" ? (tx.yearly ? t("repYearly") : t("repMonthly")) : tx.repeat === "installments" ? t("repInstallments") : t("repNone");

      return [
        csvDateText(tx.date),
        tx.description,
        capital(t(tx.type)),
        category,
        Number(tx.amount).toFixed(2).replace(".", ","),
        status,
        repeat,
        ...(withNote ? [tx.note || ""] : [])
      ];
    });

  return "﻿" + [header, ...rows].map(row => row.map(csvCell).join(";")).join("\r\n") + "\r\n";
}

async function exportCsv() {
  const fileName = `minhas-despesas-planilha-${dateString(new Date())}.csv`;
  const file = new File([buildCsv()], fileName, { type: "text/csv" });

  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: fileName });
      return;
    }
  } catch (error) {
    if (error && error.name === "AbortError") return;
  }

  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.getElementById("exportCsvButton").addEventListener("click", exportCsv);

/* ---------- NOVIDADES: DADOS PRIVADOS, FILTROS, ORÇAMENTOS, COFRES E PROTEÇÃO ---------- */
const PRIV_KEY = "minhasDespesasPriv";
const CRYPTO_KEY_NAME = "minhasDespesasCripto";
const SHORTCUT_KEY = "minhasDespesasAtalho";
const PBKDF2_ITER = 600000; /* novas proteções; as já criadas guardam o próprio número e continuam abrindo */
const MAX_VAULTS = 20;
const RELOCK_MS = 60000;

/* Dados novos (saldo inicial, orçamentos e cofres). As despesas continuam em "minhasDespesas". */
const AUX_DEFAULT = () => ({ house: "", people: 1, meals: 2, income: [], items: [], rancho: { budget: 0, items: [], removed: [], view: "week", weekOf: "" }, reviewDone: 0, reviewSnooze: "" });
const priv = { initialBalance: 0, budgets: {}, vaults: [], merges: [], contacts: [], plan: { income: 0, fixed: [], goals: [], autoOff: [] }, aux: AUX_DEFAULT() };

/* Respostas do auxiliar financeiro e lista de compras: ficam junto dos dados protegidos (senha, backup e cópias internas). */
function sanitizeAux(raw) {
  const out = AUX_DEFAULT();
  if (!raw || typeof raw !== "object") return out;
  const str = (x, n) => (typeof x === "string" ? x.slice(0, n) : "");
  const num = (x, lo, hi, d) => { x = Number(x); return isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
  out.house = str(raw.house, 12);
  out.people = Math.round(num(raw.people, 1, 10, 1));
  out.meals = Math.round(num(raw.meals, 1, 4, 2));
  out.reviewDone = Math.round(num(raw.reviewDone, 0, 3000, 0));
  out.reviewSnooze = str(raw.reviewSnooze, 10);
  if (Array.isArray(raw.income)) raw.income.slice(0, 4).forEach(x => { if (x && typeof x === "object") out.income.push({ name: str(x.name, 40), amount: num(x.amount, 0, 1e9, 0) }); });
  if (Array.isArray(raw.items)) raw.items.slice(0, 60).forEach(x => { if (x && typeof x === "object" && str(x.name, 40)) out.items.push({ name: str(x.name, 40), amount: num(x.amount, 0, 1e9, 0), kind: x.kind === "act" ? "act" : "fix" }); });
  const r = raw.rancho && typeof raw.rancho === "object" ? raw.rancho : {};
  out.rancho.budget = num(r.budget, 0, 1e9, 0);
  out.rancho.view = r.view === "month" ? "month" : "week";
  out.rancho.weekOf = str(r.weekOf, 10);
  if (Array.isArray(r.removed)) out.rancho.removed = r.removed.slice(0, 100).map(x => str(x, 40)).filter(Boolean);
  if (Array.isArray(r.items)) r.items.slice(0, 150).forEach((x, i) => {
    if (!x || typeof x !== "object" || !str(x.name, 40)) return;
    const it = { id: str(x.id, 40) || "r" + i, name: str(x.name, 40), unit: str(x.unit, 10) || "un", prio: Math.round(num(x.prio, 1, 3, 2)), done: !!x.done, cut: !!x.cut, wk: !!x.wk };
    if (typeof x.n === "number" && typeof x.unitPrice === "number") { it.n = num(x.n, 0, 100000, 1); it.unitPrice = num(x.unitPrice, 0, 1e9, 0); it.price = Math.round(it.n * it.unitPrice * 100) / 100; }
    else { it.qty = str(x.qty, 20); it.price = num(x.price, 0, 1e9, 0); }
    out.rancho.items.push(it);
  });
  return out;
}

Object.assign(I18N.pt, {
  searchPh: "Buscar pelo nome...", filters: "Filtros", filterAllCats: "Todas as categorias",
  filterAllStatus: "Todas as situações", filterPaid: "Pagas", filterPending: "Pendentes",
  filterOverdue: "Atrasadas", filterClear: "Limpar filtros", emptyFilter: "Nada encontrado com esses filtros.",
  budgetSet: "Orçamento por categoria", budgetBtn: "Definir orçamentos", budgetTitle: "Orçamento mensal",
  budgetHelp: "Limite de gasto por mês em cada categoria. Deixe vazio para não ter limite.",
  budgetAlertTitle: "Atenção aos orçamentos do mês:",
  budgetNear: "{c}: {p}% do limite ({s} de {l})", budgetOver: "{c}: {p}% do limite, estourou ({s} de {l})",
  budgetsTitle: "Orçamentos do mês",
  initialLabel: "Saldo inicial da carteira", initialHelp: "Quanto você já tinha na carteira antes de usar o app.",
  scopeTitle: "Alterar o valor", scopeText: "Esta conta se repete todo mês. Onde aplicar o novo valor?",
  scopeOne: "Só neste mês", scopeFrom: "Deste mês em diante", scopeAll: "Todos os meses (inclusive anteriores)",
  vaults: "🏦 Cofres", vaultNew: "➕ Novo cofre",
  vaultNone: "Nenhum cofre ainda. Crie um para juntar dinheiro para um plano futuro.",
  vaultName: "Nome do cofre", vaultEmoji: "Emoji (opcional)", vaultTarget: "Valor-alvo",
  vaultDate: "Data-alvo (opcional)", vaultNewTitle: "Novo cofre", vaultEditTitle: "Editar cofre",
  vaultSaved: "{s} de {t} ({p}%)", vaultDone: "🎉 Meta atingida!",
  vaultLeft: "Faltam {v} até {d} (cerca de {m} por mês)", vaultLate: "Prazo vencido: faltam {v}",
  vaultDeposit: "Guardar dinheiro", vaultWithdraw: "Retirar dinheiro", vaultAmountPh: "Valor",
  vaultInvalid: "Informe um nome e um valor-alvo maiores que zero.",
  vaultAmountInvalid: "Informe um valor válido.", vaultNoBalance: "Você só pode retirar até {v}.",
  vaultDelTitle: "Excluir cofre?", vaultDelText: "O dinheiro guardado volta para a Carteira.",
  vaultMax: "Limite de 20 cofres.", vaultEdit: "Editar cofre", vaultDel: "Excluir cofre",
  protectSet: "Proteção", protectOffInfo: "Desligada. Ao ligar, seus dados ficam criptografados e o app pede uma senha ao abrir.",
  protectOnInfo: "Ligada. Seus dados estão criptografados.",
  protectOn: "Ativar proteção com senha", protectOff: "Desativar proteção",
  protectWarnTitle: "Ativar proteção",
  protectWarn: "Se você esquecer a senha, os dados NÃO podem ser recuperados. Faça um backup antes de continuar.",
  protectBackupNow: "Exportar backup agora", protectContinue: "Continuar",
  protectPwTitle: "Criar senha", protectPwText: "Escolha uma senha com pelo menos 6 caracteres.",
  protectPw: "Senha", protectPw2: "Repita a senha",
  protectPwShort: "A senha precisa ter pelo menos 6 caracteres.", protectPwDiff: "As senhas não são iguais.",
  protectActivate: "Ativar", protectDone: "Proteção ativada. Seus dados agora estão criptografados.",
  protectFail: "Não consegui ativar a proteção. Nada foi alterado.",
  protectOffTitle: "Desativar proteção?", protectOffText: "Seus dados voltam a ser salvos sem criptografia.",
  protectOffDone: "Proteção desativada.", protectOffFail: "Não consegui desativar. Seus dados continuam protegidos.",
  lockTitle: "App bloqueado", lockText: "Digite a senha do app para abrir.", lockUnlock: "Desbloquear",
  lockWrong: "Senha incorreta.", lockDevice: "Usar desbloqueio do celular", lockBusy: "Abrindo...",
  shortcutOn: "Ativar desbloqueio do celular", shortcutOff: "Desativar desbloqueio do celular",
  shortcutDone: "Desbloqueio do celular ativado.", shortcutFail: "Não consegui ativar o desbloqueio do celular neste aparelho.",
  shortcutOffDone: "Desbloqueio do celular desativado.",
  backupPwTitle: "Backup protegido", backupPwText: "Digite a senha usada neste backup.", ok: "OK"
});
Object.assign(I18N.en, {
  searchPh: "Search by name...", filters: "Filters", filterAllCats: "All categories",
  filterAllStatus: "All statuses", filterPaid: "Paid", filterPending: "Pending",
  filterOverdue: "Overdue", filterClear: "Clear filters", emptyFilter: "Nothing found with these filters.",
  budgetSet: "Budget by category", budgetBtn: "Set budgets", budgetTitle: "Monthly budget",
  budgetHelp: "Monthly spending limit for each category. Leave empty for no limit.",
  budgetAlertTitle: "Watch your budgets this month:",
  budgetNear: "{c}: {p}% of the limit ({s} of {l})", budgetOver: "{c}: {p}% of the limit, exceeded ({s} of {l})",
  budgetsTitle: "Budgets this month",
  initialLabel: "Starting wallet balance", initialHelp: "How much you already had in your wallet before using the app.",
  scopeTitle: "Change the amount", scopeText: "This bill repeats every month. Where should the new amount apply?",
  scopeOne: "Only this month", scopeFrom: "From this month on", scopeAll: "All months (including earlier ones)",
  vaults: "🏦 Vaults", vaultNew: "➕ New vault",
  vaultNone: "No vaults yet. Create one to save money for a future plan.",
  vaultName: "Vault name", vaultEmoji: "Emoji (optional)", vaultTarget: "Target amount",
  vaultDate: "Target date (optional)", vaultNewTitle: "New vault", vaultEditTitle: "Edit vault",
  vaultSaved: "{s} of {t} ({p}%)", vaultDone: "🎉 Goal reached!",
  vaultLeft: "{v} left until {d} (about {m} per month)", vaultLate: "Deadline passed: {v} left",
  vaultDeposit: "Add money", vaultWithdraw: "Take money out", vaultAmountPh: "Amount",
  vaultInvalid: "Enter a name and a target amount greater than zero.",
  vaultAmountInvalid: "Enter a valid amount.", vaultNoBalance: "You can only take out up to {v}.",
  vaultDelTitle: "Delete vault?", vaultDelText: "The saved money goes back to the Wallet.",
  vaultMax: "Limit of 20 vaults.", vaultEdit: "Edit vault", vaultDel: "Delete vault",
  protectSet: "Protection", protectOffInfo: "Off. When on, your data is encrypted and the app asks for a password on opening.",
  protectOnInfo: "On. Your data is encrypted.",
  protectOn: "Turn on password protection", protectOff: "Turn off protection",
  protectWarnTitle: "Turn on protection",
  protectWarn: "If you forget the password, your data CANNOT be recovered. Make a backup before continuing.",
  protectBackupNow: "Export backup now", protectContinue: "Continue",
  protectPwTitle: "Create password", protectPwText: "Choose a password with at least 6 characters.",
  protectPw: "Password", protectPw2: "Repeat the password",
  protectPwShort: "The password needs at least 6 characters.", protectPwDiff: "The passwords do not match.",
  protectActivate: "Turn on", protectDone: "Protection on. Your data is now encrypted.",
  protectFail: "Could not turn on protection. Nothing was changed.",
  protectOffTitle: "Turn off protection?", protectOffText: "Your data goes back to being saved without encryption.",
  protectOffDone: "Protection off.", protectOffFail: "Could not turn off. Your data is still protected.",
  lockTitle: "App locked", lockText: "Enter the app password to open.", lockUnlock: "Unlock",
  lockWrong: "Wrong password.", lockDevice: "Use phone unlock", lockBusy: "Opening...",
  shortcutOn: "Turn on phone unlock", shortcutOff: "Turn off phone unlock",
  shortcutDone: "Phone unlock on.", shortcutFail: "Could not turn on phone unlock on this device.",
  shortcutOffDone: "Phone unlock off.",
  backupPwTitle: "Protected backup", backupPwText: "Enter the password used for this backup.", ok: "OK"
});
Object.assign(I18N.es, {
  searchPh: "Buscar por nombre...", filters: "Filtros", filterAllCats: "Todas las categorías",
  filterAllStatus: "Todos los estados", filterPaid: "Pagados", filterPending: "Pendientes",
  filterOverdue: "Atrasados", filterClear: "Limpiar filtros", emptyFilter: "No se encontró nada con estos filtros.",
  budgetSet: "Presupuesto por categoría", budgetBtn: "Definir presupuestos", budgetTitle: "Presupuesto mensual",
  budgetHelp: "Límite de gasto al mes en cada categoría. Déjalo vacío para no tener límite.",
  budgetAlertTitle: "Atención a los presupuestos del mes:",
  budgetNear: "{c}: {p}% del límite ({s} de {l})", budgetOver: "{c}: {p}% del límite, superado ({s} de {l})",
  budgetsTitle: "Presupuestos del mes",
  initialLabel: "Saldo inicial de la cartera", initialHelp: "Cuánto tenías en la cartera antes de usar la app.",
  scopeTitle: "Cambiar el valor", scopeText: "Esta cuenta se repite cada mes. ¿Dónde aplicar el nuevo valor?",
  scopeOne: "Solo este mes", scopeFrom: "Desde este mes en adelante", scopeAll: "Todos los meses (incluidos los anteriores)",
  vaults: "🏦 Cajas", vaultNew: "➕ Nueva caja",
  vaultNone: "Aún no hay cajas. Crea una para juntar dinero para un plan futuro.",
  vaultName: "Nombre de la caja", vaultEmoji: "Emoji (opcional)", vaultTarget: "Valor objetivo",
  vaultDate: "Fecha objetivo (opcional)", vaultNewTitle: "Nueva caja", vaultEditTitle: "Editar caja",
  vaultSaved: "{s} de {t} ({p}%)", vaultDone: "🎉 ¡Meta alcanzada!",
  vaultLeft: "Faltan {v} hasta {d} (unos {m} al mes)", vaultLate: "Plazo vencido: faltan {v}",
  vaultDeposit: "Guardar dinero", vaultWithdraw: "Retirar dinero", vaultAmountPh: "Valor",
  vaultInvalid: "Escribe un nombre y un valor objetivo mayor que cero.",
  vaultAmountInvalid: "Escribe un valor válido.", vaultNoBalance: "Solo puedes retirar hasta {v}.",
  vaultDelTitle: "¿Eliminar caja?", vaultDelText: "El dinero guardado vuelve a la Cartera.",
  vaultMax: "Límite de 20 cajas.", vaultEdit: "Editar caja", vaultDel: "Eliminar caja",
  protectSet: "Protección", protectOffInfo: "Desactivada. Al activarla, tus datos se cifran y la app pide una contraseña al abrir.",
  protectOnInfo: "Activada. Tus datos están cifrados.",
  protectOn: "Activar protección con contraseña", protectOff: "Desactivar protección",
  protectWarnTitle: "Activar protección",
  protectWarn: "Si olvidas la contraseña, los datos NO se pueden recuperar. Haz una copia antes de continuar.",
  protectBackupNow: "Exportar copia ahora", protectContinue: "Continuar",
  protectPwTitle: "Crear contraseña", protectPwText: "Elige una contraseña de al menos 6 caracteres.",
  protectPw: "Contraseña", protectPw2: "Repite la contraseña",
  protectPwShort: "La contraseña necesita al menos 6 caracteres.", protectPwDiff: "Las contraseñas no coinciden.",
  protectActivate: "Activar", protectDone: "Protección activada. Tus datos ahora están cifrados.",
  protectFail: "No pude activar la protección. No se cambió nada.",
  protectOffTitle: "¿Desactivar protección?", protectOffText: "Tus datos vuelven a guardarse sin cifrado.",
  protectOffDone: "Protección desactivada.", protectOffFail: "No pude desactivar. Tus datos siguen protegidos.",
  lockTitle: "App bloqueada", lockText: "Escribe la contraseña de la app para abrir.", lockUnlock: "Desbloquear",
  lockWrong: "Contraseña incorrecta.", lockDevice: "Usar desbloqueo del móvil", lockBusy: "Abriendo...",
  shortcutOn: "Activar desbloqueo del móvil", shortcutOff: "Desactivar desbloqueo del móvil",
  shortcutDone: "Desbloqueo del móvil activado.", shortcutFail: "No pude activar el desbloqueo del móvil en este aparato.",
  shortcutOffDone: "Desbloqueo del móvil desactivado.",
  backupPwTitle: "Copia protegida", backupPwText: "Escribe la contraseña usada en esta copia.", ok: "OK"
});

/* ----- ajudas ----- */
function parseMoneyText(value) {
  let s = String(value || "").trim().replace(/[^\d.,-]/g, "");
  if (!s) return 0;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return isFinite(n) ? n : 0;
}

function moneyInputText(n) {
  return n ? String(n).replace(".", ",") : "";
}

function normalizeText(text) {
  return String(text || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function sanitizePriv(raw) {
  const out = { initialBalance: 0, budgets: {}, vaults: [], merges: [], contacts: [], plan: { income: 0, fixed: [], goals: [], autoOff: [] }, aux: sanitizeAux(raw && raw.aux) };
  if (raw && Array.isArray(raw.contacts)) {
    raw.contacts.slice(0, 60).forEach(c => {
      if (c && typeof c.name === "string" && c.name.trim()) out.contacts.push({ id: typeof c.id === "string" && c.id ? c.id : crypto.randomUUID(), name: c.name.trim().slice(0, 30) });
    });
  }
  if (!raw || typeof raw !== "object") return out;

  /* Planejamento mensal: renda, gastos fixos essenciais e metas de gasto */
  if (raw.plan && typeof raw.plan === "object") {
    const income = Number(raw.plan.income);
    if (isFinite(income) && income > 0) out.plan.income = income;
    const clean = (list, withCat) => (Array.isArray(list) ? list : [])
      .filter(x => x && typeof x.name === "string" && x.name.trim() && Number(x.amount) > 0)
      .slice(0, 40)
      .map(x => ({ id: typeof x.id === "string" && x.id ? x.id : crypto.randomUUID(), name: x.name.trim().slice(0, 40), amount: Number(x.amount), ...(withCat ? { cat: typeof x.cat === "string" ? x.cat : "" } : {}) }));
    out.plan.fixed = clean(raw.plan.fixed, false);
    out.plan.goals = clean(raw.plan.goals, true);
    out.plan.autoOff = (Array.isArray(raw.plan.autoOff) ? raw.plan.autoOff : []).filter(x => typeof x === "string" && x).slice(0, 200);
  }

  const start = Number(raw.initialBalance);
  if (isFinite(start)) out.initialBalance = start;

  if (raw.budgets && typeof raw.budgets === "object") {
    Object.keys(raw.budgets).forEach(key => {
      const value = Number(raw.budgets[key]);
      if (isFinite(value) && value > 0) out.budgets[key] = value;
    });
  }

  if (Array.isArray(raw.vaults)) {
    raw.vaults.forEach(v => {
      if (!v || typeof v.id !== "string" || typeof v.name !== "string" || !(Number(v.target) > 0)) return;
      out.vaults.push({
        id: v.id,
        name: v.name.slice(0, 30),
        emoji: typeof v.emoji === "string" && v.emoji ? v.emoji : "🎯",
        target: Number(v.target),
        date: typeof v.date === "string" ? v.date : "",
        moves: Array.isArray(v.moves)
          ? v.moves
              .filter(m => m && isFinite(Number(m.amount)) && Number(m.amount) !== 0)
              .map(m => ({ id: String(m.id || crypto.randomUUID()), date: String(m.date || ""), amount: Number(m.amount) }))
          : []
      });
    });
    out.vaults = out.vaults.slice(0, MAX_VAULTS);
  }

  /* Movimentações juntas: { id, month: "AAAA-MM", ids: [ids originais] } */
  if (Array.isArray(raw.merges)) {
    raw.merges.forEach(m => {
      if (!m || typeof m.month !== "string" || !/^\d{4}-\d{2}$/.test(m.month) || !Array.isArray(m.ids)) return;
      const ids = [...new Set(m.ids.filter(id => typeof id === "string" && id))];
      if (ids.length < 2) return;
      const g = { id: typeof m.id === "string" && m.id ? m.id : crypto.randomUUID(), month: m.month, ids };
      const ym = /^\d{4}-\d{2}$/;
      if (typeof m.from === "string" && ym.test(m.from)) {
        g.from = m.from;
        if (typeof m.to === "string" && ym.test(m.to)) g.to = m.to;
        if (Array.isArray(m.skip)) g.skip = m.skip.filter(k => typeof k === "string" && ym.test(k));
      }
      out.merges.push(g);
    });
  }
  return out;
}

function applyPriv(raw) {
  const p = sanitizePriv(raw);
  priv.initialBalance = p.initialBalance;
  priv.budgets = p.budgets;
  priv.vaults = p.vaults;
  priv.merges = p.merges;
  priv.contacts = p.contacts;
  priv.plan = p.plan;
  priv.aux = p.aux;
  try { aux = priv.aux; } catch {}
}

function loadPriv() {
  try { applyPriv(JSON.parse(localStorage.getItem(PRIV_KEY))); } catch { applyPriv(null); }
}

/* ----- valor de contas mensais que mudaram de preço ----- */
function amountForMonth(tx, key) {
  let amount = Number(tx.amount);
  if (Array.isArray(tx.changes)) {
    tx.changes.forEach(change => {
      if (change && typeof change.from === "string" && change.from <= key) amount = Number(change.amount);
    });
  }
  return amount;
}

function setMonthlyChange(original, key, amount) {
  const changes = (Array.isArray(original.changes) ? original.changes : []).filter(c => c.from !== key);
  changes.push({ from: key, amount });
  changes.sort((a, b) => a.from.localeCompare(b.from));
  original.changes = changes;
}

function askMonthlyScope(original, tx, newAmount) {
  if (document.querySelector(".action-overlay:not(#settingsOverlay)")) return;
  const date = new Date(tx.date + "T12:00:00");
  const key = monthKey(date);
  const nextKey = monthKey(addMonths(date, 1));

  const { overlay, menu } = showModal(t("scopeTitle"), t("scopeText"));

  addModalButton(menu, t("scopeOne"), () => {
    const before = amountForMonth(original, key);
    const hasNext = Array.isArray(original.changes) && original.changes.some(c => c.from === nextKey);
    setMonthlyChange(original, key, newAmount);
    if (!hasNext) setMonthlyChange(original, nextKey, before);
    overlay.remove();
    saveData();
    render();
  });

  addModalButton(menu, t("scopeFrom"), () => {
    original.changes = (Array.isArray(original.changes) ? original.changes : []).filter(c => c.from <= key);
    setMonthlyChange(original, key, newAmount);
    overlay.remove();
    saveData();
    render();
  });

  addModalButton(menu, t("scopeAll"), () => {
    original.amount = newAmount;
    delete original.changes;
    overlay.remove();
    saveData();
    render();
  });

  addModalButton(menu, t("cancel"), () => overlay.remove(), "cancel-action");
}

/* ----- busca e filtros ----- */
const filters = { q: "", cat: "all", status: "all" };

function filtersActive() {
  return filters.q.trim() !== "" || filters.cat !== "all" || filters.status !== "all";
}

function applyFilters(items) {
  if (!settings.view.filters) return items;
  const today = dateString(new Date());
  const query = normalizeText(filters.q.trim());

  return items.filter(tx => {
    if (query && !normalizeText(tx.description).includes(query) && !(settings.view.notes && normalizeText(tx.note).includes(query))) return false;

    if (filters.cat !== "all") {
      if (tx.type === "income") return false;
      const key = CATEGORY_BY_KEY[tx.category] ? tx.category : "geral";
      if (key !== filters.cat) return false;
    }

    if (filters.status !== "all") {
      if (tx.type === "income") return false;
      if (filters.status === "paid" && !tx.paid) return false;
      if (filters.status === "pending" && tx.paid) return false;
      if (filters.status === "overdue" && !(!tx.paid && tx.date < today)) return false;
    }
    return true;
  });
}

function fillFilterCat(force) {
  const select = document.getElementById("filterCat");
  if (!select) return;
  if (!force && select.options.length === CATEGORIES.length + 1) return;
  select.innerHTML = "";

  const all = document.createElement("option");
  all.value = "all";
  all.textContent = t("filterAllCats");
  select.appendChild(all);

  CATEGORIES.forEach(c => {
    const option = document.createElement("option");
    option.value = c.key;
    option.textContent = c.emoji + " " + categoryName(c);
    select.appendChild(option);
  });

  select.value = (filters.cat === "all" || CATEGORY_BY_KEY[filters.cat]) ? filters.cat : "all";
  filters.cat = select.value;
}

function fillFilterStatus() {
  const select = document.getElementById("filterStatus");
  if (!select) return;
  const options = [["all", "filterAllStatus"], ["paid", "filterPaid"], ["pending", "filterPending"], ["overdue", "filterOverdue"]];
  select.innerHTML = "";
  options.forEach(([value, key]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = t(key);
    select.appendChild(option);
  });
  select.value = filters.status;
}

document.getElementById("searchInput").addEventListener("input", event => {
  filters.q = event.target.value;
  render();
});

document.getElementById("filterToggle").addEventListener("click", () => {
  const panel = document.getElementById("filterPanel");
  panel.hidden = !panel.hidden;
});

document.getElementById("filterCat").addEventListener("change", event => {
  filters.cat = event.target.value;
  render();
});

document.getElementById("filterStatus").addEventListener("change", event => {
  filters.status = event.target.value;
  render();
});

document.getElementById("filterClear").addEventListener("click", () => {
  filters.q = "";
  filters.cat = "all";
  filters.status = "all";
  document.getElementById("searchInput").value = "";
  document.getElementById("filterCat").value = "all";
  document.getElementById("filterStatus").value = "all";
  render();
});

/* ----- orçamento por categoria ----- */
function spentByCategory(date) {
  const totals = {};
  monthSpendingItems(date).forEach(tx => {
    const key = CATEGORY_BY_KEY[tx.category] ? tx.category : "geral";
    totals[key] = (totals[key] || 0) + tx.amount;
  });
  return totals;
}

/* Os limites por categoria agora são as metas do Planejamento mensal (as que têm categoria). */
function budgetLimits() {
  const limits = {};
  (priv.plan.goals || []).forEach(g => {
    if (g.cat && CATEGORY_BY_KEY[g.cat] && g.amount > 0) limits[g.cat] = (limits[g.cat] || 0) + g.amount;
  });
  return limits;
}

/* Orçamentos antigos viram metas do planejamento (uma vez só). */
function migrateBudgets() {
  const keys = Object.keys(priv.budgets || {});
  if (!keys.length) return;
  keys.forEach(k => {
    const value = Number(priv.budgets[k]);
    if (!(value > 0) || priv.plan.goals.some(g => g.cat === k) || priv.plan.goals.length >= 40) return;
    const cat = CATEGORY_BY_KEY[k];
    priv.plan.goals.push({ id: crypto.randomUUID(), name: cat ? categoryName(cat) : k, cat: k, amount: value });
  });
  priv.budgets = {};
  saveData();
}

function budgetRows() {
  const spent = spentByCategory(currentDate);
  const limits = budgetLimits();
  return CATEGORIES
    .filter(c => limits[c.key] > 0)
    .map(c => ({ cat: c, limit: limits[c.key], spent: spent[c.key] || 0 }));
}

function updateBudgetAlert() {
  const box = document.getElementById("budgetAlert");
  if (!box) return;

  warnBudgetOnce();
  const rows = budgetRows().filter(r => r.spent / r.limit >= 0.8);
  box.innerHTML = "";
  if (!rows.length) { box.hidden = true; return; }

  const over = rows.some(r => r.spent > r.limit);
  box.className = over ? "alerta" : "alerta aviso";

  const title = document.createElement("strong");
  title.textContent = t("budgetAlertTitle");

  const ul = document.createElement("ul");
  rows.forEach(r => {
    const li = document.createElement("li");
    const text = r.spent > r.limit ? t("budgetOver") : t("budgetNear");
    li.textContent = text
      .replace("{c}", r.cat.emoji + " " + categoryName(r.cat))
      .replace("{p}", Math.round(r.spent / r.limit * 100))
      .replace("{s}", money(r.spent))
      .replace("{l}", money(r.limit));
    ul.appendChild(li);
  });

  box.append(title, ul);
  box.hidden = false;
}

function appendBudgets(box) {
  const rows = budgetRows();
  if (!rows.length) return;

  const wrap = document.createElement("div");
  wrap.className = "budget-wrap";

  const title = document.createElement("strong");
  title.textContent = t("budgetsTitle");
  wrap.appendChild(title);

  rows.forEach(r => {
    const percent = r.spent / r.limit * 100;
    const line = document.createElement("div");
    line.className = "budget-row";

    const label = document.createElement("div");
    label.className = "budget-label";
    const name = document.createElement("span");
    name.textContent = r.cat.emoji + " " + categoryName(r.cat);
    const value = document.createElement("span");
    value.textContent = `${money(r.spent)} / ${money(r.limit)} (${Math.round(percent)}%)`;
    label.append(name, value);

    const bar = document.createElement("div");
    bar.className = "budget-bar";
    const fill = document.createElement("div");
    fill.className = "budget-fill" + (percent > 100 ? " over" : percent >= 80 ? " warn" : "");
    fill.style.width = Math.min(100, percent).toFixed(1) + "%";
    bar.appendChild(fill);

    line.append(label, bar);
    wrap.appendChild(line);
  });

  box.appendChild(wrap);
}

/* draft: valores digitados que ainda não foram salvos (para não perder ao excluir uma categoria). */
function openBudgetModal(draft) {
  if (document.querySelector(".action-overlay:not(#settingsOverlay)")) return;
  const { overlay, menu } = showModal(t("budgetTitle"), t("budgetHelp"));
  const inputs = [];
  const current = draft && typeof draft === "object" ? draft : null;

  const totalBox = document.createElement("div");
  totalBox.className = "budget-total";
  const totalLabel = document.createElement("span");
  totalLabel.textContent = t("budgetTotal");
  const totalValue = document.createElement("strong");
  totalBox.append(totalLabel, totalValue);

  const readValues = () => {
    const values = {};
    inputs.forEach(([key, input]) => { values[key] = input.value; });
    return values;
  };
  const updateTotal = () => {
    let sum = 0;
    inputs.forEach(([, input]) => { const v = parseMoneyText(input.value); if (v > 0) sum += v; });
    totalValue.textContent = money(sum);
  };

  CATEGORIES.forEach(c => {
    const label = document.createElement("label");
    label.textContent = c.emoji + " " + categoryName(c);
    const line = document.createElement("div");
    line.className = "budget-edit-line";
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "decimal";
    input.placeholder = "0,00";
    input.value = current && key_in(current, c.key) ? current[c.key] : moneyInputText(priv.budgets[c.key]);
    input.addEventListener("input", updateTotal);
    line.appendChild(input);

    if (c.key !== "geral") {
      const del = document.createElement("button");
      del.type = "button";
      del.className = "budget-del";
      del.textContent = "✕";
      del.setAttribute("aria-label", t("catDelTitle") + " " + categoryName(c));
      del.addEventListener("click", () => {
        const kept = readValues();
        delete kept[c.key];
        overlay.remove();
        deleteCategory(c.key, () => openBudgetModal(kept), () => openBudgetModal(readValuesFallback(kept, c.key, input.value)));
      });
      line.appendChild(del);
    }

    menu.append(label, line);
    inputs.push([c.key, input]);
  });

  menu.appendChild(totalBox);
  updateTotal();

  if ((settings.removedCats || []).length) {
    addModalButton(menu, t("catRestore"), () => {
      const kept = readValues();
      settings.removedCats = [];
      saveSettings();
      rebuildCategories();
      applyChartLabels();
      overlay.remove();
      render();
      openBudgetModal(kept);
    });
  }

  addModalButton(menu, t("save"), () => {
    const budgets = {};
    inputs.forEach(([key, input]) => {
      const value = parseMoneyText(input.value);
      if (value > 0) budgets[key] = value;
    });
    priv.budgets = budgets;
    overlay.remove();
    saveData();
    render();
  });
  addModalButton(menu, t("cancel"), () => overlay.remove(), "cancel-action");
}

function key_in(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }
function readValuesFallback(kept, key, value) { const back = { ...kept }; back[key] = value; return back; }

/* Exclui qualquer categoria (fixa ou sua). As despesas dela passam a aparecer em Geral; o histórico não é apagado. */
function deleteCategory(key, onDone, onCancel) {
  const cat = CATEGORY_BY_KEY[key];
  if (!cat || key === "geral") return;

  const { overlay, menu } = showModal(t("catDelTitle") + " " + cat.emoji + " " + categoryName(cat), t("catDelText"));

  addModalButton(menu, t("delYes"), () => {
    if (cat.custom) {
      settings.customCategories = settings.customCategories.filter(c => c.key !== key);
    } else if (!settings.removedCats.includes(key)) {
      settings.removedCats.push(key);
    }
    if (priv.budgets[key]) delete priv.budgets[key];
    priv.plan.goals = priv.plan.goals.filter(g => g.cat !== key);
    saveData();
    saveSettings();
    rebuildCategories();
    applyChartLabels();
    overlay.remove();
    render();
    if (onDone) onDone();
  }, "delete-action");

  addModalButton(menu, t("delNo"), () => { overlay.remove(); if (onCancel) onCancel(); }, "cancel-action");
}

/* O botão antigo de orçamento sumiu das Configurações: os limites agora ficam no Planejamento mensal. */
["lblBudget", "budgetButton"].forEach(id => { const el = document.getElementById(id); if (el) el.style.setProperty("display", "none", "important"); });

document.getElementById("initialBalanceInput").addEventListener("change", event => {
  priv.initialBalance = parseMoneyText(event.target.value);
  event.target.value = moneyInputText(priv.initialBalance);
  saveData();
  render();
});

/* ----- cofres ----- */
function vaultSaved(v) {
  return v.moves.reduce((sum, m) => sum + Number(m.amount), 0);
}

function vaultsTotal() {
  return priv.vaults.reduce((sum, v) => sum + vaultSaved(v), 0);
}

function makeField(menu, labelText, type, value, placeholder) {
  const label = document.createElement("label");
  label.textContent = labelText;
  const input = document.createElement("input");
  input.type = type;
  if (type === "text" && placeholder === "0,00") input.inputMode = "decimal";
  if (placeholder) input.placeholder = placeholder;
  input.value = value || "";
  menu.append(label, input);
  return input;
}

function modalMessage(menu) {
  const p = document.createElement("p");
  p.className = "modal-error";
  p.hidden = true;
  menu.appendChild(p);
  return text => { p.textContent = text || ""; p.hidden = !text; };
}

function vaultLine(v) {
  const saved = vaultSaved(v);
  const left = Math.max(0, v.target - saved);
  if (saved >= v.target) return t("vaultDone");
  if (!v.date) return "";
  const today = new Date();
  const end = new Date(v.date + "T12:00:00");
  if (isNaN(end.getTime())) return "";
  if (dateString(today) > v.date) return t("vaultLate").replace("{v}", money(left));
  const months = Math.max(1, (end.getFullYear() - today.getFullYear()) * 12 + end.getMonth() - today.getMonth());
  return t("vaultLeft").replace("{v}", money(left)).replace("{d}", formatDate(v.date)).replace("{m}", money(left / months));
}

function renderVaults() {
  const list = document.getElementById("vaultList");
  if (!list) return;
  list.innerHTML = "";

  const text = document.getElementById("vaultsToggleText");
  if (text) text.textContent = t("vaults") + (priv.vaults.length ? " (" + priv.vaults.length + ")" : "");

  if (!priv.vaults.length) {
    const empty = document.createElement("p");
    empty.className = "vault-empty";
    empty.textContent = t("vaultNone");
    list.appendChild(empty);
    return;
  }

  priv.vaults.forEach(v => {
    const saved = vaultSaved(v);
    const percent = Math.max(0, Math.min(100, saved / v.target * 100));

    const row = document.createElement("div");
    row.className = "vault-row";
    row.addEventListener("click", () => openVaultOptions(v));

    const top = document.createElement("div");
    top.className = "vault-top";
    const name = document.createElement("strong");
    name.textContent = v.emoji + " " + v.name;
    const value = document.createElement("span");
    value.textContent = t("vaultSaved")
      .replace("{s}", money(saved)).replace("{t}", money(v.target)).replace("{p}", Math.round(percent));
    top.append(name, value);

    const bar = document.createElement("div");
    bar.className = "budget-bar";
    const fill = document.createElement("div");
    fill.className = "budget-fill" + (saved >= v.target ? "" : " vault-fill");
    fill.style.width = percent.toFixed(1) + "%";
    bar.appendChild(fill);

    row.append(top, bar);
    const info = vaultLine(v);
    if (info) {
      const small = document.createElement("small");
      small.textContent = info;
      row.appendChild(small);
    }
    list.appendChild(row);
  });
}

function openVaultForm(vault) {
  if (document.querySelector(".action-overlay:not(#settingsOverlay)")) return;
  if (!vault && priv.vaults.length >= MAX_VAULTS) { alert(t("vaultMax")); return; }

  const { overlay, menu } = showModal(vault ? t("vaultEditTitle") : t("vaultNewTitle"));
  const nameInput = makeField(menu, t("vaultName"), "text", vault ? vault.name : "", "");
  nameInput.maxLength = 30;
  const emojiInput = makeField(menu, t("vaultEmoji"), "text", vault ? vault.emoji : "🎯", "");
  emojiInput.maxLength = 4;
  const targetInput = makeField(menu, t("vaultTarget"), "text", vault ? moneyInputText(vault.target) : "", "0,00");
  const dateInput = makeField(menu, t("vaultDate"), "date", vault ? vault.date : "", "");
  const showError = modalMessage(menu);

  addModalButton(menu, t("save"), () => {
    const name = nameInput.value.trim();
    const target = parseMoneyText(targetInput.value);
    if (!name || !(target > 0)) { showError(t("vaultInvalid")); return; }
    const emoji = emojiInput.value.trim() || "🎯";
    if (vault) {
      vault.name = name; vault.emoji = emoji; vault.target = target; vault.date = dateInput.value || "";
    } else {
      priv.vaults.push({ id: crypto.randomUUID(), name, emoji, target, date: dateInput.value || "", moves: [] });
    }
    overlay.remove();
    saveData();
    render();
  });
  addModalButton(menu, t("cancel"), () => overlay.remove(), "cancel-action");
}

function openVaultOptions(vault) {
  if (document.querySelector(".action-overlay:not(#settingsOverlay)")) return;
  const { overlay, menu } = showModal(vault.emoji + " " + vault.name);

  addModalButton(menu, t("vaultDeposit"), () => { overlay.remove(); openVaultMove(vault, 1); });
  addModalButton(menu, t("vaultWithdraw"), () => { overlay.remove(); openVaultMove(vault, -1); });
  addModalButton(menu, t("vaultEdit"), () => { overlay.remove(); openVaultForm(vault); });
  addModalButton(menu, t("vaultDel"), () => { overlay.remove(); confirmDeleteVault(vault); }, "delete-action");
  addModalButton(menu, t("cancel"), () => overlay.remove(), "cancel-action");
}

/* Quanto falta e quanto guardar por mês, depois de guardar "extra" agora. Os meses contam do atual (que recebe o depósito) até o do prazo. */
function vaultMonthPlan(v, extra) {
  const left = Math.max(0, v.target - vaultSaved(v) - (extra || 0));
  if (!v.date) return { left, months: 0, per: 0 };
  const end = new Date(v.date + "T12:00:00"), now = new Date();
  if (isNaN(end.getTime())) return { left, months: 0, per: 0 };
  const total = Math.max(1, (end.getFullYear() - now.getFullYear()) * 12 + end.getMonth() - now.getMonth());
  const months = extra > 0 ? Math.max(0, total - 1) : total;
  return { left, months, per: months > 0 ? left / months : 0 };
}

function openVaultMove(vault, sign) {
  if (document.querySelector(".action-overlay:not(#settingsOverlay)")) return;
  const { overlay, menu } = showModal(sign > 0 ? t("vaultDeposit") : t("vaultWithdraw"), vault.emoji + " " + vault.name);
  const plan0 = sign > 0 ? vaultMonthPlan(vault, 0) : null;
  const input = makeField(menu, t("vaultAmountPh"), "text", plan0 && plan0.per > 0 ? moneyInputText(Math.ceil(plan0.per * 100) / 100) : "", "0,00");
  let hint = null;
  if (plan0) {
    hint = document.createElement("p");
    hint.className = "vault-hint";
    menu.appendChild(hint);
    const upd = () => {
      const v = parseMoneyText(input.value) || 0;
      const pl = vaultMonthPlan(vault, v);
      if (pl.left <= 0) hint.textContent = "Meta alcançada!";
      else if (pl.months <= 0) hint.textContent = "Depois de guardar " + money(v) + " ainda faltam " + money(pl.left) + ".";
      else hint.textContent = "Sugestão deste mês: " + money(plan0.per) + ". Guardando " + money(v) + ", faltam " + money(pl.left) + " e o restante fica em " + money(pl.per) + " por mês, nos " + pl.months + " mês(es) que sobram.";
    };
    input.addEventListener("input", upd);
    upd();
  }
  const showError = modalMessage(menu);

  addModalButton(menu, t("save"), () => {
    const value = parseMoneyText(input.value);
    if (!(value > 0)) { showError(t("vaultAmountInvalid")); return; }
    const saved = vaultSaved(vault);
    if (sign < 0 && value > saved + 0.001) { showError(t("vaultNoBalance").replace("{v}", money(saved))); return; }
    vault.moves.push({ id: crypto.randomUUID(), date: dateString(new Date()), amount: sign * value });
    overlay.remove();
    saveData();
    render();
  });
  addModalButton(menu, t("cancel"), () => overlay.remove(), "cancel-action");
}

function confirmDeleteVault(vault) {
  if (document.querySelector(".action-overlay:not(#settingsOverlay)")) return;
  const { overlay, menu } = showModal(t("vaultDelTitle"), t("vaultDelText"));
  addModalButton(menu, t("vaultDel"), () => {
    priv.vaults = priv.vaults.filter(v => v.id !== vault.id);
    overlay.remove();
    saveData();
    render();
  }, "delete-action");
  addModalButton(menu, t("cancel"), () => overlay.remove(), "cancel-action");
}

document.getElementById("addVaultButton").addEventListener("click", () => openVaultForm(null));

document.getElementById("vaultsToggle").addEventListener("click", () => {
  const body = document.getElementById("vaultsBody");
  body.hidden = !body.hidden;
  document.getElementById("vaultsArrow").textContent = body.hidden ? "▾" : "▴";
});

/* ----- criptografia ----- */
let cryptoKey = null;
let cryptoSalt = null;
let cryptoIter = PBKDF2_ITER;
let saveQueue = Promise.resolve();

function bytesToB64(bytes) {
  let s = "";
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i += 8192) s += String.fromCharCode.apply(null, arr.subarray(i, i + 8192));
  return btoa(s);
}

function b64ToBytes(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function deriveKey(password, salt, iter) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: iter },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
  );
}

async function encryptText(text, key, salt, iter) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text));
  return {
    v: 1, alg: "AES-GCM", kdf: "PBKDF2-SHA256", iter,
    salt: bytesToB64(salt), iv: bytesToB64(iv), data: bytesToB64(data)
  };
}

async function decryptEnvelope(env, key) {
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b64ToBytes(env.iv) }, key, b64ToBytes(env.data)
  );
  return new TextDecoder().decode(plain);
}

function hasEnvelope() {
  try { return localStorage.getItem(CRYPTO_KEY_NAME) !== null; } catch { return false; }
}

function persistData() {
  if (cryptoKey) {
    const snapshot = JSON.stringify({ transactions, priv });
    const key = cryptoKey, salt = cryptoSalt, iter = cryptoIter;
    saveQueue = saveQueue
      .then(() => encryptText(snapshot, key, salt, iter))
      .then(env => { localStorage.setItem(CRYPTO_KEY_NAME, JSON.stringify(env)); })
      .catch(err => console.error("Erro ao salvar protegido", err));
    return;
  }
  if (hasEnvelope()) return; /* protegido e bloqueado: nunca grava em texto aberto */
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
  localStorage.setItem(PRIV_KEY, JSON.stringify(priv));
}

function loadDecrypted(text) {
  const data = JSON.parse(text);
  transactions.length = 0;
  if (Array.isArray(data.transactions)) transactions.push(...data.transactions);
  applyPriv(data.priv);
}

/* ----- IndexedDB para a chave do desbloqueio do celular ----- */
function idbOpen() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("despesaKeys", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("k");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbRun(mode, fn) {
  const db = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("k", mode);
    const req = fn(tx.objectStore("k"));
    tx.oncomplete = () => { db.close(); resolve(req ? req.result : undefined); };
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

const idbPut = (key, value) => idbRun("readwrite", s => s.put(value, key));
const idbGet = key => idbRun("readonly", s => s.get(key));
const idbDelete = key => idbRun("readwrite", s => s.delete(key));

function shortcutId() {
  try { return localStorage.getItem(SHORTCUT_KEY); } catch { return null; }
}

function shortcutSupported() {
  return !!(window.PublicKeyCredential && navigator.credentials && window.indexedDB);
}

async function enableShortcut() {
  if (!cryptoKey) return;
  try {
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: "Despesa" },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "despesa", displayName: "Despesa" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
        timeout: 60000
      }
    });
    if (!cred) throw new Error("sem credencial");
    await idbPut("key", cryptoKey);
    localStorage.setItem(SHORTCUT_KEY, bytesToB64(cred.rawId));
    alert(t("shortcutDone"));
  } catch (err) {
    console.error(err);
    alert(t("shortcutFail"));
  }
  updateProtectUI();
}

async function removeShortcut(silent) {
  try { localStorage.removeItem(SHORTCUT_KEY); } catch {}
  try { await idbDelete("key"); } catch {}
  if (!silent) alert(t("shortcutOffDone"));
  updateProtectUI();
}

/* ----- tela de bloqueio ----- */
let lockEl = null;
let hiddenAt = 0;

function showLockScreen() {
  if (lockEl) return;
  document.querySelectorAll(".action-overlay:not(#settingsOverlay)").forEach(o => o.remove());
  document.getElementById("settingsOverlay").hidden = true;

  lockEl = document.createElement("div");
  lockEl.className = "lock-screen";

  const box = document.createElement("div");
  box.className = "lock-box";

  const title = document.createElement("h2");
  title.textContent = "🔒 " + t("lockTitle");
  const text = document.createElement("p");
  text.textContent = t("lockText");

  const input = document.createElement("input");
  input.type = "password";
  input.autocomplete = "current-password";
  input.placeholder = t("protectPw");

  const error = document.createElement("p");
  error.className = "modal-error";
  error.hidden = true;

  const unlockBtn = document.createElement("button");
  unlockBtn.type = "button";
  unlockBtn.textContent = t("lockUnlock");

  box.append(title, text, input, error, unlockBtn);

  let deviceBtn = null;
  if (shortcutId() && shortcutSupported()) {
    deviceBtn = document.createElement("button");
    deviceBtn.type = "button";
    deviceBtn.className = "cancel-action";
    deviceBtn.textContent = "📱 " + t("lockDevice");
    box.appendChild(deviceBtn);
  }

  lockEl.appendChild(box);
  document.body.appendChild(lockEl);

  let busy = false;
  const fail = message => { error.textContent = message; error.hidden = false; };

  async function finish(key, salt, iter, text) {
    cryptoKey = key; cryptoSalt = salt; cryptoIter = iter;
    loadDecrypted(text);
    lockEl.remove();
    lockEl = null;
    applyNewLabels();
    render();
    updateProtectUI();
  }

  async function tryPassword() {
    if (busy) return;
    const password = input.value;
    if (!password) return;
    busy = true;
    unlockBtn.textContent = t("lockBusy");
    try {
      const env = JSON.parse(localStorage.getItem(CRYPTO_KEY_NAME));
      const salt = b64ToBytes(env.salt);
      const iter = env.iter || PBKDF2_ITER;
      const key = await deriveKey(password, salt, iter);
      let text;
      try { text = await decryptEnvelope(env, key); } catch { fail(t("lockWrong")); return; }
      await finish(key, salt, iter, text);
    } catch (err) {
      console.error(err);
      fail(t("lockWrong"));
    } finally {
      busy = false;
      if (unlockBtn.isConnected) unlockBtn.textContent = t("lockUnlock");
    }
  }

  async function tryDevice() {
    if (busy) return;
    busy = true;
    try {
      await navigator.credentials.get({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          allowCredentials: [{ type: "public-key", id: b64ToBytes(shortcutId()) }],
          userVerification: "required",
          timeout: 60000
        }
      });
      const key = await idbGet("key");
      if (!key) throw new Error("sem chave");
      const env = JSON.parse(localStorage.getItem(CRYPTO_KEY_NAME));
      let text;
      try { text = await decryptEnvelope(env, key); }
      catch { await removeShortcut(true); throw new Error("chave antiga"); }
      await finish(key, b64ToBytes(env.salt), env.iter || PBKDF2_ITER, text);
    } catch (err) {
      console.error(err);
      fail(t("lockWrong"));
    } finally {
      busy = false;
    }
  }

  unlockBtn.addEventListener("click", tryPassword);
  input.addEventListener("keydown", e => { if (e.key === "Enter") tryPassword(); });
  if (deviceBtn) deviceBtn.addEventListener("click", tryDevice);
  setTimeout(() => input.focus(), 50);
}

async function lockNow() {
  if (!cryptoKey || lockEl) return;
  try { await saveQueue; } catch {}
  cryptoKey = null;
  transactions.length = 0;
  applyPriv(null);
  render();
  showLockScreen();
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    hiddenAt = Date.now();
  } else if (cryptoKey && hiddenAt && Date.now() - hiddenAt > RELOCK_MS) {
    lockNow();
  }
});

/* ----- janelas de senha ----- */
function askPasswordModal(title, text) {
  return new Promise((resolve, reject) => {
    const { overlay, menu } = showModal(title, text);
    const input = document.createElement("input");
    input.type = "password";
    input.placeholder = t("protectPw");
    menu.appendChild(input);

    const submit = () => { if (!input.value) return; overlay.remove(); resolve(input.value); };
    input.addEventListener("keydown", e => { if (e.key === "Enter") submit(); });
    addModalButton(menu, t("ok"), submit);
    addModalButton(menu, t("cancel"), () => { overlay.remove(); reject(new Error("cancelado")); }, "cancel-action");
    setTimeout(() => input.focus(), 50);
  });
}

function askNewPassword() {
  const { overlay, menu } = showModal(t("protectPwTitle"), t("protectPwText"));
  const one = document.createElement("input");
  one.type = "password"; one.autocomplete = "new-password"; one.placeholder = t("protectPw");
  const two = document.createElement("input");
  two.type = "password"; two.autocomplete = "new-password"; two.placeholder = t("protectPw2");
  menu.append(one, two);
  const showError = modalMessage(menu);

  addModalButton(menu, t("protectActivate"), async () => {
    if (one.value.length < 6) { showError(t("protectPwShort")); return; }
    if (one.value !== two.value) { showError(t("protectPwDiff")); return; }
    const password = one.value;
    overlay.remove();
    await enableProtection(password);
  });
  addModalButton(menu, t("cancel"), () => overlay.remove(), "cancel-action");
}

function startEnableProtection() {
  if (document.querySelector(".action-overlay:not(#settingsOverlay)")) return;
  const { overlay, menu } = showModal(t("protectWarnTitle"), t("protectWarn"));
  addModalButton(menu, t("protectBackupNow"), () => { exportBackup(); });
  addModalButton(menu, t("protectContinue"), () => { overlay.remove(); askNewPassword(); });
  addModalButton(menu, t("cancel"), () => overlay.remove(), "cancel-action");
}

async function enableProtection(password) {
  let wrote = false;
  try {
    await saveQueue;
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveKey(password, salt, PBKDF2_ITER);
    const payload = JSON.stringify({ transactions, priv });
    const env = await encryptText(payload, key, salt, PBKDF2_ITER);
    if ((await decryptEnvelope(env, key)) !== payload) throw new Error("verificacao");

    localStorage.setItem(CRYPTO_KEY_NAME, JSON.stringify(env));
    wrote = true;
    const back = JSON.parse(localStorage.getItem(CRYPTO_KEY_NAME));
    if ((await decryptEnvelope(back, key)) !== payload) throw new Error("verificacao");

    cryptoKey = key; cryptoSalt = salt; cryptoIter = PBKDF2_ITER;
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(PRIV_KEY);
    updateProtectUI();
    alert(t("protectDone"));
  } catch (err) {
    console.error(err);
    if (wrote && !cryptoKey) { try { localStorage.removeItem(CRYPTO_KEY_NAME); } catch {} }
    alert(t("protectFail"));
  }
}

function confirmDisableProtection() {
  if (document.querySelector(".action-overlay:not(#settingsOverlay)")) return;
  const { overlay, menu } = showModal(t("protectOffTitle"), t("protectOffText"));
  addModalButton(menu, t("protectOff"), async () => {
    overlay.remove();
    await disableProtection();
  }, "delete-action");
  addModalButton(menu, t("cancel"), () => overlay.remove(), "cancel-action");
}

async function disableProtection() {
  try {
    await saveQueue;
    const txText = JSON.stringify(transactions);
    const privText = JSON.stringify(priv);
    localStorage.setItem(STORAGE_KEY, txText);
    localStorage.setItem(PRIV_KEY, privText);
    if (localStorage.getItem(STORAGE_KEY) !== txText || localStorage.getItem(PRIV_KEY) !== privText) {
      throw new Error("verificacao");
    }
    localStorage.removeItem(CRYPTO_KEY_NAME);
    cryptoKey = null; cryptoSalt = null;
    await removeShortcut(true);
    updateProtectUI();
    alert(t("protectOffDone"));
  } catch (err) {
    console.error(err);
    alert(t("protectOffFail"));
  }
}

function updateProtectUI() {
  const on = !!cryptoKey;
  const info = document.getElementById("protectInfo");
  const button = document.getElementById("protectButton");
  const sc = document.getElementById("shortcutButton");
  if (info) info.textContent = on ? t("protectOnInfo") : t("protectOffInfo");
  if (button) button.textContent = on ? t("protectOff") : t("protectOn");
  if (sc) {
    sc.hidden = !(on && shortcutSupported());
    sc.textContent = shortcutId() ? t("shortcutOff") : t("shortcutOn");
  }
}

document.getElementById("protectButton").addEventListener("click", () => {
  if (cryptoKey) confirmDisableProtection(); else startEnableProtection();
});

document.getElementById("shortcutButton").addEventListener("click", () => {
  if (shortcutId()) removeShortcut(false); else enableShortcut();
});

/* ----- textos novos ----- */
function applyNewLabels() {
  const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  const search = document.getElementById("searchInput");
  if (search) search.placeholder = t("searchPh");
  set("filterToggle", "⚙️ " + t("filters"));
  set("filterClear", t("filterClear"));
  fillFilterCat(true);
  fillFilterStatus();
  set("addVaultButton", t("vaultNew"));
  set("lblBudget", t("budgetSet"));
  set("budgetButton", t("budgetBtn"));
  set("lblInitial", t("initialLabel"));
  set("initialHelp", t("initialHelp"));
  set("lblProtect", t("protectSet"));
  const initial = document.getElementById("initialBalanceInput");
  if (initial) initial.value = moneyInputText(priv.initialBalance);
  updateProtectUI();
  renderVaults();
  applyExtraLabels();
}