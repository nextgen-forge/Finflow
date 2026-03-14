/* ══════════════════════════════════════════════════════
   FINFLOW — app.js
   Full dashboard controller: API calls, charts, UI logic
   ══════════════════════════════════════════════════════ */

const API = "http://localhost:5000/api";

/* ── Category colour palette ──────────────────────── */
const CAT_COLORS = {
  Food:          "#c9a84c",
  Transport:     "#5b8def",
  Housing:       "#9b72d9",
  Entertainment: "#f0615a",
  Health:        "#2dd4a0",
  Shopping:      "#e8766a",
  Utilities:     "#7ec8e3",
  Education:     "#f5a623",
  Salary:        "#2dd4a0",
  Freelance:     "#c9a84c",
  Investment:    "#5b8def",
  Gift:          "#d47aab",
  Other:         "#666a7f",
};
function catColor(cat) { return CAT_COLORS[cat] || CAT_COLORS.Other; }

/* ── Formatters ───────────────────────────────────── */
const fmt  = n => "₹" + Number(n).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
const fmtD = n => "₹" + Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ── State ────────────────────────────────────────── */
let currentMonth = new Date().toISOString().slice(0, 7);
let allTxns = [];
let monthlyChart, categoryChart, dailyChart;
let editingGoalId = null;

/* ══════════════════════════════════════════════════════
   INIT
   ══════════════════════════════════════════════════════ */
document.addEventListener("DOMContentLoaded", () => {
  buildMonthSelector();
  setupNavigation();
  setupModals();
  setupSidebar();

  // Default date in transaction form
  document.getElementById("f-date").value = new Date().toISOString().slice(0, 10);

  loadDashboard();
});

/* ── Month selector ───────────────────────────────── */
function buildMonthSelector() {
  const sel = document.getElementById("globalMonth");
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const val = d.toISOString().slice(0, 7);
    const label = d.toLocaleString("default", { month: "long", year: "numeric" });
    const opt = document.createElement("option");
    opt.value = val; opt.textContent = label;
    if (i === 0) opt.selected = true;
    sel.appendChild(opt);
  }
  sel.addEventListener("change", () => {
    currentMonth = sel.value;
    const activePage = document.querySelector(".page.active").id.replace("page-", "");
    loadPage(activePage);
  });
}

/* ══════════════════════════════════════════════════════
   NAVIGATION
   ══════════════════════════════════════════════════════ */
function setupNavigation() {
  document.querySelectorAll(".nav-item, .view-all").forEach(el => {
    el.addEventListener("click", e => {
      e.preventDefault();
      const page = el.dataset.page;
      navigateTo(page);
    });
  });
}

function navigateTo(page) {
  // Update nav highlight
  document.querySelectorAll(".nav-item").forEach(n => {
    n.classList.toggle("active", n.dataset.page === page);
  });
  // Switch page
  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  document.getElementById("page-" + page).classList.add("active");
  // Update title
  const titles = { dashboard: "Dashboard", transactions: "Transactions", budgets: "Budgets", goals: "Goals" };
  document.getElementById("pageTitle").textContent = titles[page] || page;
  // Show/hide export button
  document.getElementById("exportBtn").style.display = page === "transactions" ? "inline-block" : "inline-block";

  loadPage(page);
}

function loadPage(page) {
  if (page === "dashboard")    loadDashboard();
  if (page === "transactions") loadTransactions();
  if (page === "budgets")      loadBudgets();
  if (page === "goals")        loadGoals();
}

/* ══════════════════════════════════════════════════════
   API HELPERS
   ══════════════════════════════════════════════════════ */
async function apiFetch(path, opts = {}) {
  const res = await fetch(API + path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw new Error(e.error || "Request failed");
  }
  return res.json();
}

/* ══════════════════════════════════════════════════════
   DASHBOARD
   ══════════════════════════════════════════════════════ */
async function loadDashboard() {
  try {
    const [summary, monthly, cats, daily, recent] = await Promise.all([
      apiFetch(`/analytics/summary?month=${currentMonth}`),
      apiFetch("/analytics/monthly"),
      apiFetch(`/analytics/categories?month=${currentMonth}`),
      apiFetch(`/analytics/daily?month=${currentMonth}`),
      apiFetch(`/transactions?month=${currentMonth}`),
    ]);
    renderKPIs(summary);
    renderMonthlyChart(monthly);
    renderCategoryChart(cats);
    renderDailyChart(daily);
    renderRecent(recent.slice(0, 8));
  } catch (err) {
    showToast("⚠ Could not connect to server. Is Flask running?");
  }
}

/* ── KPI Cards ────────────────────────────────────── */
function renderKPIs(s) {
  document.getElementById("kv-income").textContent  = fmt(s.income);
  document.getElementById("kv-expense").textContent = fmt(s.expense);
  document.getElementById("kv-savings").textContent = fmt(s.savings);
  document.getElementById("kv-rate").textContent    = s.savings_rate.toFixed(1) + "%";

  const rateBar = document.getElementById("rateBar");
  setTimeout(() => { rateBar.style.width = Math.min(s.savings_rate, 100) + "%"; }, 100);

  setDelta("kd-income",  s.income_change);
  setDelta("kd-expense", s.expense_change);
  document.getElementById("kd-rate").textContent = `${s.savings_rate.toFixed(1)}% of income saved`;
  document.getElementById("kd-rate").className = "kpi-delta";
}

function setDelta(id, pct) {
  const el = document.getElementById(id);
  const sign = pct >= 0 ? "▲" : "▼";
  el.textContent = `${sign} ${Math.abs(pct)}% vs last month`;
  el.className = "kpi-delta " + (pct >= 0 ? "up" : "down");
}

/* ── Monthly Chart (Bar) ──────────────────────────── */
function renderMonthlyChart(data) {
  const labels   = data.map(d => d.month.slice(5) + "/" + d.month.slice(2, 4));
  const incomes  = data.map(d => d.income);
  const expenses = data.map(d => d.expense);

  if (monthlyChart) monthlyChart.destroy();
  monthlyChart = new Chart(document.getElementById("monthlyChart"), {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Income",
          data: incomes,
          backgroundColor: "rgba(45,212,160,0.75)",
          borderRadius: 4,
          borderSkipped: false,
        },
        {
          label: "Expenses",
          data: expenses,
          backgroundColor: "rgba(240,97,90,0.65)",
          borderRadius: 4,
          borderSkipped: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          labels: { color: "#7b7f8e", font: { family: "'Manrope'", size: 11 }, boxWidth: 10, boxHeight: 10 }
        },
        tooltip: {
          backgroundColor: "#1e2029",
          borderColor: "rgba(255,255,255,0.1)",
          borderWidth: 1,
          titleColor: "#e8eaf0",
          bodyColor: "#7b7f8e",
          callbacks: { label: ctx => " " + fmt(ctx.parsed.y) },
        },
      },
      scales: {
        x: { ticks: { color: "#454859", font: { family: "'IBM Plex Mono'", size: 10 } }, grid: { color: "rgba(255,255,255,0.04)" } },
        y: { ticks: { color: "#454859", font: { family: "'IBM Plex Mono'", size: 10 }, callback: v => fmt(v) }, grid: { color: "rgba(255,255,255,0.04)" } },
      },
    },
  });
}

/* ── Category Donut ───────────────────────────────── */
function renderCategoryChart(data) {
  document.getElementById("catMonthLabel").textContent = currentMonth;

  const labels = data.map(d => d.category);
  const values = data.map(d => d.total);
  const colors = labels.map(catColor);

  if (categoryChart) categoryChart.destroy();
  categoryChart = new Chart(document.getElementById("categoryChart"), {
    type: "doughnut",
    data: { labels, datasets: [{ data: values, backgroundColor: colors, borderWidth: 0, hoverOffset: 6 }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "68%",
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#1e2029",
          borderColor: "rgba(255,255,255,0.1)",
          borderWidth: 1,
          titleColor: "#e8eaf0",
          bodyColor: "#7b7f8e",
          callbacks: { label: ctx => " " + fmt(ctx.parsed) },
        },
      },
    },
  });

  // Custom legend
  const legend = document.getElementById("donutLegend");
  legend.innerHTML = "";
  const total = values.reduce((a, b) => a + b, 0);
  labels.forEach((lbl, i) => {
    const pct = total > 0 ? ((values[i] / total) * 100).toFixed(0) : 0;
    const item = document.createElement("div");
    item.className = "legend-item";
    item.innerHTML = `<span class="legend-dot" style="background:${colors[i]}"></span>${lbl} <span style="color:var(--text3);margin-left:2px">${pct}%</span>`;
    legend.appendChild(item);
  });
}

/* ── Daily Spending Line ──────────────────────────── */
function renderDailyChart(data) {
  document.getElementById("dailyMonthLabel").textContent = currentMonth;
  const labels = data.map(d => d.date.slice(8));  // day of month
  const values = data.map(d => d.total);

  if (dailyChart) dailyChart.destroy();
  dailyChart = new Chart(document.getElementById("dailyChart"), {
    type: "line",
    data: {
      labels,
      datasets: [{
        data: values,
        borderColor: "#c9a84c",
        backgroundColor: "rgba(201,168,76,0.08)",
        borderWidth: 1.5,
        fill: true,
        tension: 0.35,
        pointRadius: 2,
        pointBackgroundColor: "#c9a84c",
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#1e2029",
          borderColor: "rgba(255,255,255,0.1)",
          borderWidth: 1,
          titleColor: "#e8eaf0",
          bodyColor: "#7b7f8e",
          callbacks: { label: ctx => " " + fmt(ctx.parsed.y) },
        },
      },
      scales: {
        x: { ticks: { color: "#454859", font: { family: "'IBM Plex Mono'", size: 10 } }, grid: { display: false } },
        y: { ticks: { color: "#454859", font: { family: "'IBM Plex Mono'", size: 10 }, callback: v => fmt(v) }, grid: { color: "rgba(255,255,255,0.04)" } },
      },
    },
  });
}

/* ── Recent transactions list ─────────────────────── */
function renderRecent(txns) {
  const el = document.getElementById("recentList");
  el.innerHTML = "";
  if (!txns.length) { el.innerHTML = '<p style="color:var(--text3);font-size:.82rem;padding:12px 0">No transactions this month</p>'; return; }
  txns.forEach(t => {
    const div = document.createElement("div");
    div.className = "recent-item";
    div.innerHTML = `
      <span class="recent-cat-dot" style="background:${catColor(t.category)}"></span>
      <div class="recent-info">
        <div class="recent-desc">${esc(t.description || t.category)}</div>
        <div class="recent-date">${t.date} · ${t.category}</div>
      </div>
      <span class="recent-amount ${t.type}">${t.type === "income" ? "+" : "-"}${fmtD(t.amount)}</span>`;
    el.appendChild(div);
  });
}

/* ══════════════════════════════════════════════════════
   TRANSACTIONS PAGE
   ══════════════════════════════════════════════════════ */
async function loadTransactions() {
  try {
    allTxns = await apiFetch(`/transactions?month=${currentMonth}`);
    populateCatFilter();
    renderTxnTable(allTxns);
  } catch (e) { showToast("⚠ " + e.message); }
}

function populateCatFilter() {
  const sel = document.getElementById("txnCatFilter");
  const current = sel.value;
  const cats = [...new Set(allTxns.map(t => t.category))].sort();
  sel.innerHTML = '<option value="">All categories</option>';
  cats.forEach(c => { const o = document.createElement("option"); o.value = o.textContent = c; sel.appendChild(o); });
  sel.value = current;
}

function renderTxnTable(txns) {
  const body = document.getElementById("txnBody");
  body.innerHTML = "";
  if (!txns.length) {
    body.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text3);padding:40px">No transactions found</td></tr>';
    return;
  }
  txns.forEach(t => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="mono">${t.date}</td>
      <td style="color:var(--text)">${esc(t.description || "—")}</td>
      <td><span style="display:inline-flex;align-items:center;gap:6px">
        <span style="width:7px;height:7px;border-radius:50%;background:${catColor(t.category)};display:inline-block"></span>
        ${esc(t.category)}</span></td>
      <td><span class="type-badge ${t.type}">${t.type}</span></td>
      <td class="text-right mono" style="color:${t.type === "income" ? "var(--green)" : "var(--red)"}">${t.type === "income" ? "+" : "-"}${fmtD(t.amount)}</td>
      <td><button class="btn-del" onclick="deleteTxn(${t.id})">✕</button></td>`;
    body.appendChild(tr);
  });
}

/* Filters */
document.addEventListener("DOMContentLoaded", () => {
  ["txnSearch","txnTypeFilter","txnCatFilter"].forEach(id => {
    document.getElementById(id)?.addEventListener("input", filterTxns);
    document.getElementById(id)?.addEventListener("change", filterTxns);
  });
});

function filterTxns() {
  const search = document.getElementById("txnSearch").value.toLowerCase();
  const type   = document.getElementById("txnTypeFilter").value;
  const cat    = document.getElementById("txnCatFilter").value;
  const filtered = allTxns.filter(t =>
    (!type   || t.type === type) &&
    (!cat    || t.category === cat) &&
    (!search || t.description.toLowerCase().includes(search) || t.category.toLowerCase().includes(search))
  );
  renderTxnTable(filtered);
}

async function deleteTxn(id) {
  if (!confirm("Delete this transaction?")) return;
  try {
    await apiFetch(`/transactions/${id}`, { method: "DELETE" });
    allTxns = allTxns.filter(t => t.id !== id);
    filterTxns();
    showToast("Transaction deleted");
    loadDashboard();
  } catch (e) { showToast("⚠ " + e.message); }
}

/* ══════════════════════════════════════════════════════
   BUDGETS PAGE
   ══════════════════════════════════════════════════════ */
async function loadBudgets() {
  try {
    const budgets = await apiFetch(`/budgets?month=${currentMonth}`);
    renderBudgets(budgets);
  } catch (e) { showToast("⚠ " + e.message); }
}

function renderBudgets(budgets) {
  const grid = document.getElementById("budgetGrid");
  grid.innerHTML = "";
  if (!budgets.length) {
    grid.innerHTML = '<p style="color:var(--text3);font-size:.85rem">No budgets set for this month.</p>';
    return;
  }
  budgets.forEach(b => {
    const pct     = b.amount > 0 ? Math.min((b.spent / b.amount) * 100, 100) : 100;
    const rawPct  = b.amount > 0 ? (b.spent / b.amount) * 100 : 0;
    const cls     = rawPct >= 100 ? "over" : rawPct >= 80 ? "warn" : "ok";
    const status  = rawPct >= 100
      ? `Over by ${fmtD(b.spent - b.amount)}`
      : `${fmtD(b.amount - b.spent)} remaining`;

    const card = document.createElement("div");
    card.className = "budget-card";
    card.innerHTML = `
      <div class="budget-card-top">
        <span class="budget-cat">
          <span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${catColor(b.category)};margin-right:7px"></span>
          ${esc(b.category)}
        </span>
        <span class="budget-pct">${rawPct.toFixed(0)}%</span>
      </div>
      <div class="budget-amounts">
        <span>Spent: <span class="spent-val">${fmtD(b.spent)}</span></span>
        <span>Budget: ${fmtD(b.amount)}</span>
      </div>
      <div class="bud-bar-wrap">
        <div class="bud-bar ${cls}" style="width:0" data-w="${pct}"></div>
      </div>
      <div class="budget-status ${cls}">${status}</div>`;
    grid.appendChild(card);

    // Animate bar after paint
    setTimeout(() => {
      card.querySelector(".bud-bar").style.width = pct + "%";
    }, 80);
  });
}

/* ══════════════════════════════════════════════════════
   GOALS PAGE
   ══════════════════════════════════════════════════════ */
async function loadGoals() {
  try {
    const goals = await apiFetch("/goals");
    renderGoals(goals);
  } catch (e) { showToast("⚠ " + e.message); }
}

function renderGoals(goals) {
  const grid = document.getElementById("goalsGrid");
  grid.innerHTML = "";
  if (!goals.length) {
    grid.innerHTML = '<p style="color:var(--text3);font-size:.85rem">No goals yet. Add your first one!</p>';
    return;
  }
  goals.forEach(g => {
    const daysLeft = g.deadline
      ? Math.ceil((new Date(g.deadline) - new Date()) / 86400000)
      : null;
    const deadlineStr = daysLeft !== null
      ? (daysLeft > 0 ? `${daysLeft} days left` : "Deadline passed")
      : "No deadline";

    const card = document.createElement("div");
    card.className = "goal-card";
    card.innerHTML = `
      <div class="goal-top">
        <div class="goal-icon-name">
          <div class="goal-icon">${g.icon}</div>
          <div>
            <div class="goal-name">${esc(g.name)}</div>
            <div class="goal-deadline">${deadlineStr}</div>
          </div>
        </div>
        <div class="goal-actions">
          <button class="goal-btn" onclick="openEditGoal(${g.id})">Edit</button>
          <button class="goal-btn del" onclick="deleteGoal(${g.id})">✕</button>
        </div>
      </div>
      <div class="goal-amounts">
        <span class="goal-saved">${fmt(g.saved)}</span>
        <span class="goal-target">of ${fmt(g.target)}</span>
      </div>
      <div class="goal-bar-wrap">
        <div class="goal-bar" style="width:0" data-w="${Math.min(g.pct, 100)}"></div>
      </div>
      <div class="goal-footer">
        <span>${fmtD(g.target - g.saved)} to go</span>
        <span class="goal-pct">${g.pct.toFixed(1)}% complete</span>
      </div>`;
    grid.appendChild(card);
    setTimeout(() => {
      card.querySelector(".goal-bar").style.width = Math.min(g.pct, 100) + "%";
    }, 80);
  });
}

function openEditGoal(id) {
  apiFetch("/goals").then(goals => {
    const g = goals.find(x => x.id === id);
    if (!g) return;
    editingGoalId = id;
    document.getElementById("goalModalTitle").textContent = "Edit Goal";
    document.getElementById("g-icon").value     = g.icon;
    document.getElementById("g-name").value     = g.name;
    document.getElementById("g-target").value   = g.target;
    document.getElementById("g-saved").value    = g.saved;
    document.getElementById("g-deadline").value = g.deadline || "";
    openModal("goalModal");
  });
}

async function deleteGoal(id) {
  if (!confirm("Delete this goal?")) return;
  try {
    await apiFetch(`/goals/${id}`, { method: "DELETE" });
    showToast("Goal deleted");
    loadGoals();
  } catch (e) { showToast("⚠ " + e.message); }
}

/* ══════════════════════════════════════════════════════
   MODALS
   ══════════════════════════════════════════════════════ */
function setupModals() {
  // Add Transaction
  document.getElementById("addTxnBtn").addEventListener("click", () => openModal("txnModal"));
  document.getElementById("saveTxnBtn").addEventListener("click", saveTransaction);

  // Add Budget
  document.getElementById("addBudgetBtn").addEventListener("click", () => openModal("budgetModal"));
  document.getElementById("saveBudgetBtn").addEventListener("click", saveBudget);

  // Add Goal
  document.getElementById("addGoalBtn").addEventListener("click", () => {
    editingGoalId = null;
    document.getElementById("goalModalTitle").textContent = "New Goal";
    document.getElementById("g-icon").value = "🎯";
    ["g-name","g-target","g-saved","g-deadline"].forEach(id => document.getElementById(id).value = "");
    openModal("goalModal");
  });
  document.getElementById("saveGoalBtn").addEventListener("click", saveGoal);

  // Export CSV
  document.getElementById("exportBtn").addEventListener("click", () => {
    window.location.href = `${API}/export/csv?month=${currentMonth}`;
  });

  // Close on overlay click
  document.querySelectorAll(".modal-overlay").forEach(overlay => {
    overlay.addEventListener("click", e => {
      if (e.target === overlay) closeModal(overlay.id);
    });
  });
}

function openModal(id)  { document.getElementById(id).classList.add("open"); }
function closeModal(id) { document.getElementById(id).classList.remove("open"); }

async function saveTransaction() {
  const payload = {
    type:        document.getElementById("f-type").value,
    amount:      document.getElementById("f-amount").value,
    category:    document.getElementById("f-category").value,
    date:        document.getElementById("f-date").value,
    description: document.getElementById("f-desc").value,
  };
  try {
    await apiFetch("/transactions", { method: "POST", body: JSON.stringify(payload) });
    closeModal("txnModal");
    showToast("✓ Transaction saved");
    document.getElementById("f-amount").value = "";
    document.getElementById("f-desc").value   = "";
    // Reload active page
    const active = document.querySelector(".page.active").id.replace("page-","");
    loadPage(active);
    if (active !== "dashboard") loadDashboard();
  } catch (e) { showToast("⚠ " + e.message); }
}

async function saveBudget() {
  const payload = {
    category: document.getElementById("b-category").value,
    amount:   document.getElementById("b-amount").value,
    month:    currentMonth,
  };
  try {
    await apiFetch("/budgets", { method: "POST", body: JSON.stringify(payload) });
    closeModal("budgetModal");
    showToast("✓ Budget saved");
    loadBudgets();
  } catch (e) { showToast("⚠ " + e.message); }
}

async function saveGoal() {
  const payload = {
    icon:     document.getElementById("g-icon").value || "🎯",
    name:     document.getElementById("g-name").value,
    target:   document.getElementById("g-target").value,
    saved:    document.getElementById("g-saved").value || 0,
    deadline: document.getElementById("g-deadline").value || null,
  };
  if (!payload.name || !payload.target) { showToast("Name and target are required"); return; }
  try {
    if (editingGoalId) {
      await apiFetch(`/goals/${editingGoalId}`, { method: "PUT", body: JSON.stringify(payload) });
      showToast("✓ Goal updated");
    } else {
      await apiFetch("/goals", { method: "POST", body: JSON.stringify(payload) });
      showToast("✓ Goal created");
    }
    closeModal("goalModal");
    loadGoals();
  } catch (e) { showToast("⚠ " + e.message); }
}

/* ══════════════════════════════════════════════════════
   SIDEBAR MOBILE TOGGLE
   ══════════════════════════════════════════════════════ */
function setupSidebar() {
  const toggle  = document.getElementById("sidebarToggle");
  const sidebar = document.getElementById("sidebar");
  toggle.addEventListener("click", () => sidebar.classList.toggle("open"));
  // Close on nav click (mobile)
  document.querySelectorAll(".nav-item").forEach(n => {
    n.addEventListener("click", () => sidebar.classList.remove("open"));
  });
}

/* ══════════════════════════════════════════════════════
   UTILITIES
   ══════════════════════════════════════════════════════ */
function esc(str) {
  return String(str)
    .replace(/&/g,"&amp;").replace(/</g,"&lt;")
    .replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

let toastTimer;
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
}
