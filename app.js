let DATA = null;

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function badgeFor(val) {
  const v = String(val || "");
  if (/^Critical$/i.test(v)) return `<span class="tag tag-crit">${esc(v)}</span>`;
  if (/^High$/i.test(v)) return `<span class="tag tag-high">${esc(v)}</span>`;
  if (/^Medium$/i.test(v)) return `<span class="tag tag-med">${esc(v)}</span>`;
  if (/^Low$/i.test(v)) return `<span class="tag tag-low">${esc(v)}</span>`;
  if (/^(Resolved|PASS|Confirmed)/i.test(v)) return `<span class="tag tag-ok">${esc(v)}</span>`;
  if (/^Proposed/i.test(v)) return `<span class="tag tag-prop">${esc(v)}</span>`;
  return esc(v);
}

function renderTable(containerId, headers, rows) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const thead = `<thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead>`;
  const tbody = `<tbody>${rows.map(r => `<tr>${r.map(c => `<td>${badgeFor(c)}</td>`).join("")}</tr>`).join("")}</tbody>`;
  el.innerHTML = `<table>${thead}${tbody}</table>`;
}

function renderCards(containerId, items) {
  const el = document.getElementById(containerId);
  el.innerHTML = items.map(it => `
    <div class="card">
      <div class="card-label">${esc(it.metric)}</div>
      <div class="card-val">${Number(it.value).toLocaleString()}</div>
      <div class="card-note">${esc(it.note)}</div>
    </div>
  `).join("");
}

function renderBars(containerId, obj) {
  const el = document.getElementById(containerId);
  const entries = Object.entries(obj);
  const maxVal = Math.max(...entries.map(e => e[1]), 1);
  el.innerHTML = entries.map(([k, v]) => `
    <div class="bar-row">
      <span>${esc(k)}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${(100 * v / maxVal).toFixed(1)}%"></div></div>
      <span class="bar-num">${v.toLocaleString()}</span>
    </div>
  `).join("");
}

function setupFilterableTable({ tableId, searchId, filters, dataset }) {
  const searchEl = document.getElementById(searchId);
  filters.forEach(f => {
    const sel = document.getElementById(f.selectId);
    const vals = [...new Set(dataset.rows.map(r => r[f.colIndex]).filter(Boolean))].sort();
    vals.forEach(v => {
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      sel.appendChild(opt);
    });
    sel.addEventListener("change", update);
  });
  searchEl.addEventListener("input", update);

  function update() {
    const q = searchEl.value.trim().toLowerCase();
    const activeFilters = filters.map(f => ({
      idx: f.colIndex,
      val: document.getElementById(f.selectId).value,
    }));
    const filtered = dataset.rows.filter(r => {
      for (const af of activeFilters) {
        if (af.val && r[af.idx] !== af.val) return false;
      }
      if (!q) return true;
      return r.some(c => String(c).toLowerCase().includes(q));
    });
    renderTable(tableId, dataset.headers, filtered);
  }
  update();
}

function initTabs() {
  const tabs = document.querySelectorAll(".tab");
  tabs.forEach(btn => {
    btn.addEventListener("click", () => {
      tabs.forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    });
  });
}

async function boot() {
  initTabs();
  const resp = await fetch("data.json");
  DATA = await resp.json();

  renderCards("wb1-cards", DATA.wb1_summary);
  renderCards("wb2-cards", DATA.wb2_summary);
  renderBars("chart-acq", DATA.distributions.acquisition_source);
  renderBars("chart-status", DATA.distributions.account_status);
  renderBars("chart-device", DATA.distributions.primary_device);
  renderBars("chart-tasks", DATA.distributions.task_status);

  renderTable("table-feature-usage", DATA.feature_usage.headers, DATA.feature_usage.rows);
  renderTable("table-coverage", DATA.data_coverage_matrix.headers, DATA.data_coverage_matrix.rows);
  renderTable("table-gaps", DATA.analytics_gaps.headers, DATA.analytics_gaps.rows);
  renderTable("table-user-spec", DATA.user_spec.headers, DATA.user_spec.rows);
  renderTable("table-controls", DATA.dq_controls.headers, DATA.dq_controls.rows);
  renderTable("table-backlog", DATA.backlog.headers, DATA.backlog.rows);
  renderTable("table-assumptions", DATA.assumptions.headers, DATA.assumptions.rows);
  renderTable("table-changelog", DATA.change_log.headers, DATA.change_log.rows);

  setupFilterableTable({
    tableId: "table-events",
    searchId: "search-events",
    filters: [{ selectId: "filter-event-feature", colIndex: 6 }],
    dataset: DATA.event_tracking_plan,
  });

  setupFilterableTable({
    tableId: "table-dict",
    searchId: "search-dict",
    filters: [
      { selectId: "filter-dict-entity", colIndex: 0 },
      { selectId: "filter-dict-status", colIndex: 11 },
    ],
    dataset: DATA.data_dictionary,
  });

  setupFilterableTable({
    tableId: "table-kpis",
    searchId: "search-kpi",
    filters: [{ selectId: "filter-kpi-cat", colIndex: 1 }],
    dataset: DATA.kpi_catalogue,
  });

  // DQ report toggle
  const dqButtons = document.querySelectorAll(".dq-toggle");
  function showDQ(key) {
    const ds = key === "wb1" ? DATA.dq_report_wb1 : DATA.dq_report_wb2;
    renderTable("table-dq", ds.headers, ds.rows);
  }
  dqButtons.forEach(b => {
    b.addEventListener("click", () => {
      dqButtons.forEach(x => {
        x.classList.remove("active", "btn-primary");
        x.classList.add("btn-outline");
      });
      b.classList.add("active", "btn-primary");
      b.classList.remove("btn-outline");
      showDQ(b.dataset.dq);
    });
  });
  showDQ("wb1");
}

boot().catch(err => {
  console.error(err);
  document.querySelector(".container").innerHTML = `<div class="panel">Failed to load data.json: ${esc(err)}</div>`;
});
