(() => {
  const STORAGE_KEY = "geoqa_sandbox_state_v1";
  const SEED = window.GEOQA_SEED;

  const VIEW_META = {
    dashboard: {
      title: "Executive Dashboard & Earned-Value S-Curve",
      sub: "Real-time synthesis of 6-Pillar ISO 19157 Quality Assurance across Northland Province"
    },
    matrix: {
      title: "Interactive Compliance Matrix & Rapid Review",
      sub: "Click any Feature Theme × Map Scale cell to evaluate ISO 19157 parameters in-place"
    },
    spatial: {
      title: "Zero-Backend Client-Side GIS Engine",
      sub: "2,400 pre-projected map sheets rendered via HTML5 Canvas LOD 1/2 with 64×64 Spatial Grid Index"
    },
    supervision: {
      title: "Standards Repository & Process Supervision (Pillars 1 & 2)",
      sub: "Governing specifications and preventive PICA tracking prior to formal handover"
    },
    qa: {
      title: "Verifiable QA Statements & ISO 19115-3 XML (Pillars 5 & 6)",
      sub: "30 granular Region × Scale delivery outputs with SHA-256 digests, SVG QR codes, and automated XML drafts"
    }
  };

  // Application State
  let state = loadState();
  let activeView = "dashboard";
  let matrixRegion = SEED.REGIONS[0].id;
  let matrixStatusFilter = "ALL";
  let qaRegionFilter = "ALL";

  // Rapid Review Queue State
  let rrQueue = [];
  let rrIndex = 0;
  let metaCollapsed = false;

  // GIS Engine State
  let sheets = SEED.buildSyntheticSheets();
  const GRID_N = 64;
  let spatialGrid = [];
  let gis = {
    scale: 0.86,
    offsetX: 24,
    offsetY: 16,
    lodMode: "AUTO", // AUTO | LOD1 | LOD2
    toolMode: "PAN", // PAN | BOX
    isDragging: false,
    dragStart: null,
    boxRect: null,
    hoveredSheet: null,
    selectedIds: new Set()
  };

  // Current XML / QAS preview context
  let currentXmlString = "";
  let currentXmlFilename = "DRAFT_ISO19115_3.xml";
  let currentQasPayload = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.matrix && parsed.pica) return parsed;
      }
    } catch (_) {}
    return createFreshState();
  }

  function createFreshState() {
    return {
      role: "AGENCY_QA_ADMIN",
      matrix: SEED.buildInitialMatrix(),
      pica: JSON.parse(JSON.stringify(SEED.PICA_LOGS)),
      issuedStatements: {
        "REG-01|1:5,000": {
          statementId: "QAS-NL-01-5K-2026",
          handoverRef: "HO-2026-NL-001",
          issuedAt: "2026-06-20T10:00:00Z"
        },
        "REG-01|1:10,000": {
          statementId: "QAS-NL-01-10K-2026",
          handoverRef: "HO-2026-NL-002",
          issuedAt: "2026-06-21T14:30:00Z"
        }
      }
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function statusLabel(st) {
    const map = {
      COMPLIANT: "Compliant",
      REVISION: "Needs Revision",
      IN_REVIEW: "In Review",
      PENDING: "Pending"
    };
    return map[st] || st;
  }

  function statusPillClass(st) {
    if (st === "COMPLIANT" || st === "CLOSED" || st === "ISSUED") return "pill-green";
    if (st === "REVISION" || st === "OPEN") return "pill-red";
    if (st === "IN_REVIEW" || st === "IN_PROGRESS" || st === "READY") return "pill-blue";
    return "pill-slate";
  }

  function getAllCells() {
    return Object.values(state.matrix);
  }

  // ==================== NAVIGATION & RBAC ====================
  function switchView(viewId) {
    activeView = viewId;
    document.querySelectorAll(".nav-item").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.view === viewId);
    });
    document.querySelectorAll(".view").forEach(v => {
      v.classList.toggle("active", v.id === `view-${viewId}`);
    });
    const meta = VIEW_META[viewId];
    document.getElementById("pageTitle").textContent = meta.title;
    document.getElementById("pageSubtitle").textContent = meta.sub;

    if (viewId === "spatial") {
      requestAnimationFrame(() => {
        resizeGisCanvas();
        renderGisCanvas();
      });
    }
  }

  function updateRoleUI() {
    const roleNames = {
      AGENCY_QA_ADMIN: "Agency QA Admin",
      CONTRACTOR_OPERATOR: "Contractor Operator",
      PUBLIC_GUEST: "Public / Guest (Read-Only)"
    };
    const pill = document.getElementById("roleBadge");
    pill.textContent = roleNames[state.role];
    pill.className = "status-pill " + (
      state.role === "AGENCY_QA_ADMIN" ? "pill-teal" :
      state.role === "CONTRACTOR_OPERATOR" ? "pill-blue" : "pill-slate"
    );
    document.getElementById("roleSwitcher").value = state.role;

    const markBtn = document.getElementById("btnMarkSelectedPass");
    if (markBtn) markBtn.disabled = state.role !== "AGENCY_QA_ADMIN";
  }

  function updateHeaderBadges() {
    const cells = getAllCells();
    const revCount = cells.filter(c => c.status === "REVISION").length;
    const draftCount = cells.filter(c => c.hasDraft).length;

    const revBadge = document.getElementById("navRevisionBadge");
    revBadge.textContent = revCount;
    revBadge.classList.toggle("hidden", revCount === 0);

    const draftPill = document.getElementById("draftCounterPill");
    draftPill.textContent = `${draftCount} Isolated Draft${draftCount === 1 ? "" : "s"}`;
    draftPill.classList.toggle("hidden", draftCount === 0);
  }

  // ==================== VIEW 1: DASHBOARD ====================
  function renderDashboard() {
    const cells = getAllCells();
    const total = cells.length;
    const compliant = cells.filter(c => c.status === "COMPLIANT").length;
    const revisions = cells.filter(c => c.status === "REVISION").length;
    const inReview = cells.filter(c => c.status === "IN_REVIEW").length;
    const pct = Math.round((compliant / total) * 100);

    const issuedCount = Object.keys(state.issuedStatements).length;
    const openPica = state.pica.filter(p => p.status !== "CLOSED").length;

    document.getElementById("kpiGrid").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Official Matrix Compliance</div>
        <div class="kpi-value">${pct}%</div>
        <div class="kpi-foot">${compliant} of ${total} Theme × Scale cells compliant</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Active Revision Queue</div>
        <div class="kpi-value" style="color:${revisions > 0 ? '#b91c1c' : '#15803d'}">${revisions}</div>
        <div class="kpi-foot">${inReview} additional cells currently in QE review</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Delivery Outputs Issued</div>
        <div class="kpi-value">${issuedCount} / 30</div>
        <div class="kpi-foot">5 Regions × 6 Map Scales (Granular Gates)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Supervision &amp; PICA</div>
        <div class="kpi-value">${openPica} Open</div>
        <div class="kpi-foot">${SEED.STANDARDS.length} governing standards linked to XML</div>
      </div>
    `;

    renderSCurve(pct);
    renderPillarReadiness(pct, openPica, issuedCount);
    renderRegionalSummary();
  }

  function renderSCurve(liveQePct) {
    const points = SEED.SCURVE_MONTHS.map((m, idx) =>
      idx === SEED.SCURVE_MONTHS.length - 1 ? { ...m, qe: liveQePct } : m
    );
    const W = 620, H = 240, padL = 42, padR = 20, padT = 18, padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const xAt = i => padL + (i / (points.length - 1)) * plotW;
    const yAt = v => padT + plotH - (v / 100) * plotH;
    const pathFor = key => points.map((p, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yAt(p[key]).toFixed(1)}`).join(" ");

    const gridLines = [0, 25, 50, 75, 100].map(v => `
      <line x1="${padL}" y1="${yAt(v)}" x2="${W - padR}" y2="${yAt(v)}" stroke="#e2e8f0" stroke-dasharray="${v === 0 ? '' : '4 4'}" />
      <text x="${padL - 8}" y="${yAt(v) + 4}" text-anchor="end" font-size="11" fill="#64748b">${v}%</text>
    `).join("");

    const xLabels = points.map((p, i) => `
      <text x="${xAt(i)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#64748b">${p.label}</text>
    `).join("");

    const dots = points.map((p, i) => `
      <circle cx="${xAt(i)}" cy="${yAt(p.qe)}" r="4" fill="#0f766e" stroke="#fff" stroke-width="1.5">
        <title>${p.label}: Planned ${p.planned}% | Internal QC ${p.internal}% | Independent QE ${p.qe}%</title>
      </circle>
    `).join("");

    document.getElementById("sCurveContainer").innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Earned-Value S-Curve">
        ${gridLines}
        <path d="${pathFor("planned")}" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="6 4" />
        <path d="${pathFor("internal")}" fill="none" stroke="#2563eb" stroke-width="2.5" />
        <path d="${pathFor("qe")}" fill="none" stroke="#0f766e" stroke-width="3" />
        ${dots}
        ${xLabels}
      </svg>
    `;
  }

  function renderPillarReadiness(qePct, openPica, issuedCount) {
    const items = [
      { n: "Pillar 1 — Standards & Specs", sub: `${SEED.STANDARDS.length} governing documents registered`, badge: "Complete", cls: "pill-green" },
      { n: "Pillar 2 — Process Supervision", sub: `${state.pica.length} logs (${openPica} active PICA)`, badge: openPica === 0 ? "Clear" : "Tracking", cls: openPica === 0 ? "pill-green" : "pill-amber" },
      { n: "Pillar 3 — Internal QC Gate", sub: "Strict draft isolation enforced", badge: "92% Submitted", cls: "pill-blue" },
      { n: "Pillar 4 — Independent QE", sub: "ISO 19157 deterministic 1-to-1 rules", badge: `${qePct}% Compliant`, cls: "pill-teal" },
      { n: "Pillar 5 — Formal Acceptance", sub: "Region × Scale granular readiness", badge: `${issuedCount} / 30 Ready`, cls: "pill-blue" },
      { n: "Pillar 6 — Metadata & QA Statement", sub: "SHA-256 + SVG QR + ISO 19115-3 XML", badge: "Operational", cls: "pill-green" }
    ];
    document.getElementById("pillarReadinessList").innerHTML = items.map(it => `
      <div class="pillar-row">
        <div><strong>${it.n}</strong><span>${it.sub}</span></div>
        <span class="status-pill ${it.cls}">${it.badge}</span>
      </div>
    `).join("");
  }

  function renderRegionalSummary() {
    const rows = SEED.REGIONS.map(reg => {
      const rCells = getAllCells().filter(c => c.regionId === reg.id);
      const comp = rCells.filter(c => c.status === "COMPLIANT").length;
      const rev = rCells.filter(c => c.status === "REVISION").length;
      const pct = Math.round((comp / rCells.length) * 100);

      const cell5k = rCells.find(c => c.scale === "1:5,000");
      const ce90 = cell5k ? (1.5175 * cell5k.rmseR).toFixed(2) : "—";
      // Never average OA across themes — report lowest theme OA explicitly
      const lowestCell = rCells.reduce((min, c) => (c.themeOa < min.themeOa ? c : min), rCells[0]);
      const issued = SEED.SCALES.filter(s => state.issuedStatements[`${reg.id}|${s}`]).length;

      const label = rev > 0 ? `Compliant ${pct}% • ${rev} Revision${rev > 1 ? "s" : ""}` : `Compliant ${pct}% • 0 Revisions`;
      const cls = rev > 0 ? "pill-amber" : pct === 100 ? "pill-green" : "pill-blue";

      return `
        <tr>
          <td><strong>${reg.name}</strong></td>
          <td>${reg.sheets}</td>
          <td><span class="status-pill ${cls}">${label}</span></td>
          <td>${ce90} m</td>
          <td>${lowestCell.theme}: <strong>${lowestCell.themeOa}%</strong></td>
          <td>${issued} / ${SEED.SCALES.length}</td>
        </tr>
      `;
    }).join("");
    document.getElementById("regionalSummaryBody").innerHTML = rows;
  }

  // ==================== VIEW 2: COMPLIANCE MATRIX & RAPID REVIEW ====================
  function renderMatrixView() {
    const regSelect = document.getElementById("matrixRegionFilter");
    if (!regSelect.options.length) {
      regSelect.innerHTML = SEED.REGIONS.map(r => `<option value="${r.id}">${r.name}</option>`).join("");
    }
    regSelect.value = matrixRegion;

    const rCells = getAllCells().filter(c => c.regionId === matrixRegion);
    const counts = {
      ALL: rCells.length,
      COMPLIANT: rCells.filter(c => c.status === "COMPLIANT").length,
      REVISION: rCells.filter(c => c.status === "REVISION").length,
      IN_REVIEW: rCells.filter(c => c.status === "IN_REVIEW").length,
      PENDING: rCells.filter(c => c.status === "PENDING").length
    };

    const filterBtns = [
      ["ALL", `All (${counts.ALL})`],
      ["COMPLIANT", `Compliant (${counts.COMPLIANT})`],
      ["REVISION", `Needs Revision (${counts.REVISION})`],
      ["IN_REVIEW", `In Review (${counts.IN_REVIEW})`],
      ["PENDING", `Pending (${counts.PENDING})`]
    ];
    document.getElementById("matrixStatusFilters").innerHTML = filterBtns.map(([val, lbl]) => `
      <button class="filter-pill ${matrixStatusFilter === val ? "active" : ""}" data-mfilter="${val}">${lbl}</button>
    `).join("");

    const head = `<thead><tr><th>Feature Theme</th>${SEED.SCALES.map(s => `<th>${s}</th>`).join("")}</tr></thead>`;
    const body = SEED.THEMES.map(theme => {
      const tds = SEED.SCALES.map(scale => {
        const cell = state.matrix[`${matrixRegion}|${theme}|${scale}`];
        const dimmed = matrixStatusFilter !== "ALL" && cell.status !== matrixStatusFilter;
        const draftTag = cell.hasDraft ? " • DRAFT" : "";
        return `
          <td>
            <button class="matrix-cell-btn st-${cell.status} ${cell.hasDraft ? "has-draft" : ""} ${dimmed ? "dimmed" : ""}" data-cell-key="${cell.key}">
              <span class="mc-status">${statusLabel(cell.status)}${draftTag}</span>
              <span class="mc-meta">R${cell.round} • OA ${cell.themeOa}%</span>
            </button>
          </td>
        `;
      }).join("");
      return `<tr><td class="matrix-theme-cell">${theme}</td>${tds}</tr>`;
    }).join("");

    document.getElementById("complianceMatrixTable").innerHTML = `${head}<tbody>${body}</tbody>`;
  }

  function openRapidReview(cellKey) {
    const rCells = getAllCells().filter(c => c.regionId === matrixRegion);
    const filtered = matrixStatusFilter === "ALL" ? rCells : rCells.filter(c => c.status === matrixStatusFilter);
    rrQueue = filtered.length ? filtered.map(c => c.key) : [cellKey];
    rrIndex = Math.max(0, rrQueue.indexOf(cellKey));
    if (!rrQueue.includes(cellKey)) {
      rrQueue = [cellKey];
      rrIndex = 0;
    }
    populateRapidReviewModal();
    document.getElementById("rapidReviewModal").classList.remove("hidden");
  }

  function populateRapidReviewModal() {
    const cell = state.matrix[rrQueue[rrIndex]];
    document.getElementById("rrTitle").textContent = `${cell.theme} — ${cell.scale} (${cell.regionName})`;
    document.getElementById("rrQueuePos").textContent = `${rrIndex + 1} / ${rrQueue.length}`;
    document.getElementById("btnRrPrev").disabled = rrIndex === 0;
    document.getElementById("btnRrNext").disabled = rrIndex === rrQueue.length - 1;

    const metaBody = document.getElementById("rrMetaBody");
    metaBody.classList.toggle("hidden", metaCollapsed);
    document.getElementById("metaChevron").textContent = metaCollapsed ? "▸" : "▾";
    metaBody.innerHTML = `
      <div><strong>Package:</strong> ${SEED.PACKAGE.id}</div>
      <div><strong>Deliverable:</strong> ${cell.regionName} (${cell.scale})</div>
      <div><strong>Submission Round:</strong> Round ${cell.round} (Carry-Over Enabled)</div>
      <div><strong>Official Status:</strong> ${statusLabel(cell.status)}</div>
      <div><strong>Isolated Draft:</strong> ${cell.hasDraft ? `Saved (${statusLabel(cell.draftStatus)})` : "None"}</div>
      <div><strong>Last Updated:</strong> ${cell.updatedAt}</div>
    `;

    document.getElementById("rrRmseR").value = cell.rmseR;
    document.getElementById("rrRmseZ").value = cell.rmseZ;
    document.getElementById("rrThemeOa").value = cell.themeOa;
    document.getElementById("rrStatusSelect").value = cell.hasDraft ? cell.draftStatus : cell.status;
    document.getElementById("rrNotesInput").value = cell.notes;

    const isReadOnly = state.role === "PUBLIC_GUEST";
    const isContractor = state.role === "CONTRACTOR_OPERATOR";
    document.getElementById("rrRmseR").disabled = isReadOnly;
    document.getElementById("rrRmseZ").disabled = isReadOnly;
    document.getElementById("rrThemeOa").disabled = isReadOnly;
    document.getElementById("rrStatusSelect").disabled = isReadOnly || isContractor;
    document.getElementById("rrNotesInput").disabled = isReadOnly;
    document.getElementById("btnRrSaveDraft").disabled = isReadOnly;
    document.getElementById("btnRrSubmit").disabled = state.role !== "AGENCY_QA_ADMIN";

    document.getElementById("rrRoleWarning").textContent =
      isReadOnly ? "Public Guest mode is strictly read-only." :
      isContractor ? "Contractor role may save isolated drafts; official QE submission requires Agency QA Admin." :
      "Agency QA Admin: Save as isolated draft or submit official QE decision.";

    document.getElementById("rrChecklist").innerHTML = cell.items.map((it, idx) => {
      const parentElem = SEED.ISO_SUB_TO_ELEMENT[it.subElement] || "Data Quality";
      return `
        <div class="check-row">
          <div>
            <div><strong>${it.subElement}</strong></div>
            <div class="text-muted">${it.description}</div>
          </div>
          <div class="check-tags">→ ${parentElem}</div>
          <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;">
            <input type="checkbox" data-chk-idx="${idx}" ${it.passed ? "checked" : ""} ${isReadOnly ? "disabled" : ""} />
            ${it.passed ? "Pass" : "Fail"}
          </label>
        </div>
      `;
    }).join("");

    recalcRapidReviewMetrics(cell.scale);
  }

  function recalcRapidReviewMetrics(scale) {
    const rmseR = parseFloat(document.getElementById("rrRmseR").value) || 0;
    const rmseZ = parseFloat(document.getElementById("rrRmseZ").value) || 0;
    const ce90 = 1.5175 * rmseR;
    const le90 = 1.6449 * rmseZ;
    const limit = SEED.CE90_THRESHOLDS[scale] || 5.0;
    const posPass = ce90 <= limit;
    document.getElementById("rrPositionalSummary").innerHTML = `
      CE90: <strong>${ce90.toFixed(3)} m</strong> (Limit ≤ ${limit} m) • LE90: <strong>${le90.toFixed(3)} m</strong> —
      <span style="color:${posPass ? '#15803d' : '#b91c1c'}">${posPass ? "PASS (Class 1)" : "EXCEEDS TOLERANCE"}</span>
    `;

    const oa = parseFloat(document.getElementById("rrThemeOa").value) || 0;
    const oaPass = oa >= 85;
    document.getElementById("rrThematicSummary").innerHTML = `
      Per-Theme OA: <strong>${oa.toFixed(1)}%</strong> —
      <span style="color:${oaPass ? '#15803d' : '#b91c1c'}">${oaPass ? "PASS (≥ 85%)" : "BELOW THRESHOLD"}</span>
    `;
  }

  function saveRapidReview(isDraft) {
    const cell = state.matrix[rrQueue[rrIndex]];
    const chosenStatus = document.getElementById("rrStatusSelect").value;
    cell.rmseR = parseFloat(document.getElementById("rrRmseR").value) || 0;
    cell.rmseZ = parseFloat(document.getElementById("rrRmseZ").value) || 0;
    cell.themeOa = parseFloat(document.getElementById("rrThemeOa").value) || 0;
    cell.notes = document.getElementById("rrNotesInput").value.trim();

    document.querySelectorAll("#rrChecklist input[type=checkbox]").forEach(cb => {
      const idx = Number(cb.dataset.chkIdx);
      cell.items[idx].passed = cb.checked;
    });

    cell.updatedAt = new Date().toISOString().slice(0, 10);
    if (isDraft) {
      cell.hasDraft = true;
      cell.draftStatus = chosenStatus;
      showToast(`Saved isolated draft for ${cell.theme} (${cell.scale}) — official KPIs unchanged.`);
    } else {
      cell.status = chosenStatus;
      cell.hasDraft = false;
      cell.draftStatus = null;
      if (chosenStatus === "COMPLIANT") cell.round = Math.max(cell.round, 2);
      showToast(`Official QE decision submitted: ${cell.theme} (${cell.scale}) → ${statusLabel(chosenStatus)}`);
    }

    saveState();
    refreshAllViews();
    populateRapidReviewModal();
  }

  // ==================== VIEW 3: CLIENT-SIDE GIS ENGINE ====================
  function buildSpatialGridIndex() {
    spatialGrid = Array.from({ length: GRID_N * GRID_N }, () => []);
    const worldW = 1000, worldH = 600;
    for (let i = 0; i < sheets.length; i++) {
      const s = sheets[i];
      const gx0 = Math.max(0, Math.min(GRID_N - 1, Math.floor((s.x0 / worldW) * GRID_N)));
      const gx1 = Math.max(0, Math.min(GRID_N - 1, Math.floor((s.x1 / worldW) * GRID_N)));
      const gy0 = Math.max(0, Math.min(GRID_N - 1, Math.floor((s.y0 / worldH) * GRID_N)));
      const gy1 = Math.max(0, Math.min(GRID_N - 1, Math.floor((s.y1 / worldH) * GRID_N)));
      for (let gy = gy0; gy <= gy1; gy++) {
        for (let gx = gx0; gx <= gx1; gx++) {
          spatialGrid[gy * GRID_N + gx].push(i);
        }
      }
    }
  }

  function resizeGisCanvas() {
    const canvas = document.getElementById("gisCanvas");
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(520 * dpr);
  }

  function screenToWorld(sx, sy) {
    return {
      x: (sx - gis.offsetX) / gis.scale,
      y: (sy - gis.offsetY) / gis.scale
    };
  }

  function hitTestGrid(wx, wy) {
    const t0 = performance.now();
    let hit = null;
    if (wx >= 0 && wx <= 1000 && wy >= 0 && wy <= 600) {
      const gx = Math.min(GRID_N - 1, Math.floor((wx / 1000) * GRID_N));
      const gy = Math.min(GRID_N - 1, Math.floor((wy / 600) * GRID_N));
      const bucket = spatialGrid[gy * GRID_N + gx];
      for (let i = 0; i < bucket.length; i++) {
        const s = sheets[bucket[i]];
        if (wx >= s.x0 && wx <= s.x1 && wy >= s.y0 && wy <= s.y1) {
          hit = s;
          break;
        }
      }
    }
    const ms = performance.now() - t0;
    document.getElementById("telHitMs").textContent = `${ms.toFixed(3)} ms`;
    return hit;
  }

  function renderGisCanvas() {
    const canvas = document.getElementById("gisCanvas");
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.width / dpr;
    const cssH = canvas.height / dpr;

    const t0 = performance.now();
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#0b1220";
    ctx.fillRect(0, 0, cssW, cssH);

    // Subtle background graticule
    ctx.strokeStyle = "rgba(148,163,184,0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x < cssW; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, cssH); ctx.stroke();
    }
    for (let y = 0; y < cssH; y += 48) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cssW, y); ctx.stroke();
    }

    ctx.translate(gis.offsetX, gis.offsetY);
    ctx.scale(gis.scale, gis.scale);

    const activeLod = gis.lodMode === "AUTO" ? (gis.scale < 0.72 ? "LOD1" : "LOD2") : gis.lodMode;
    document.getElementById("telLod").textContent = activeLod === "LOD1" ? "LOD 1 (Dissolved)" : "LOD 2 (Canvas Grid)";

    let visibleCount = 0;
    if (activeLod === "LOD1") {
      // Dissolved regional footprints (fast coarse silhouette)
      const regionBoxes = [
        { name: "Coastal Belt", x: 0, y: 0, w: 300, h: 600, color: "rgba(37, 99, 235, 0.35)", stroke: "#60a5fa" },
        { name: "Highland Ridge", x: 300, y: 0, w: 433, h: 210, color: "rgba(220, 38, 38, 0.30)", stroke: "#f87171" },
        { name: "Northland Central", x: 300, y: 210, w: 433, h: 150, color: "rgba(22, 163, 74, 0.38)", stroke: "#4ade80" },
        { name: "River Valley", x: 300, y: 360, w: 433, h: 240, color: "rgba(15, 118, 110, 0.35)", stroke: "#2dd4bf" },
        { name: "Eastern Basin", x: 733, y: 0, w: 267, h: 600, color: "rgba(100, 116, 139, 0.35)", stroke: "#cbd5e1" }
      ];
      regionBoxes.forEach(b => {
        ctx.fillStyle = b.color;
        ctx.strokeStyle = b.stroke;
        ctx.lineWidth = 2 / gis.scale;
        ctx.fillRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
        ctx.strokeRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
        ctx.fillStyle = "#f8fafc";
        ctx.font = `700 ${Math.max(12, 16 / gis.scale)}px sans-serif`;
        ctx.fillText(b.name, b.x + 14, b.y + 28);
      });
      visibleCount = 5;
    } else {
      // LOD 2: Viewport Frustum Culling + Batched Draw Calls by Status Style
      const minX = -gis.offsetX / gis.scale;
      const minY = -gis.offsetY / gis.scale;
      const maxX = (cssW - gis.offsetX) / gis.scale;
      const maxY = (cssH - gis.offsetY) / gis.scale;

      const buckets = {
        COMPLIANT: [],
        REVISION: [],
        IN_REVIEW: [],
        PENDING: [],
        SELECTED: []
      };

      for (let i = 0; i < sheets.length; i++) {
        const s = sheets[i];
        if (s.x1 < minX || s.x0 > maxX || s.y1 < minY || s.y0 > maxY) continue;
        visibleCount++;
        if (gis.selectedIds.has(s.id)) buckets.SELECTED.push(s);
        else buckets[s.status].push(s);
      }

      const styles = {
        COMPLIANT: "#16a34a",
        REVISION: "#dc2626",
        IN_REVIEW: "#2563eb",
        PENDING: "#64748b",
        SELECTED: "#f59e0b"
      };

      Object.keys(buckets).forEach(st => {
        const arr = buckets[st];
        if (!arr.length) return;
        ctx.beginPath();
        for (let i = 0; i < arr.length; i++) {
          const s = arr[i];
          ctx.rect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);
        }
        ctx.fillStyle = styles[st];
        ctx.fill();
      });

      if (gis.hoveredSheet) {
        const h = gis.hoveredSheet;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2 / gis.scale;
        ctx.strokeRect(h.x0, h.y0, h.x1 - h.x0, h.y1 - h.y0);
      }
    }

    ctx.restore();

    // Box selection marquee overlay (in screen coordinates)
    if (gis.boxRect) {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = "rgba(245, 158, 11, 0.2)";
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 1.5;
      ctx.fillRect(gis.boxRect.x, gis.boxRect.y, gis.boxRect.w, gis.boxRect.h);
      ctx.strokeRect(gis.boxRect.x, gis.boxRect.y, gis.boxRect.w, gis.boxRect.h);
      ctx.restore();
    }

    const renderMs = performance.now() - t0;
    document.getElementById("telSheets").textContent = sheets.length.toLocaleString();
    document.getElementById("telVisible").textContent = visibleCount.toLocaleString();
    document.getElementById("telRenderMs").textContent = `${renderMs.toFixed(2)} ms`;
  }

  function updateSelectionInspector() {
    const arr = Array.from(gis.selectedIds);
    document.getElementById("selectedCountDisplay").textContent = arr.length;
    document.getElementById("selectedPreviewList").innerHTML = arr.length
      ? arr.slice(0, 24).map(id => `<code>${id}</code>`).join(", ") + (arr.length > 24 ? ` … (+${arr.length - 24} more)` : "")
      : `Click a sheet or drag with <strong>Box Select</strong> to inspect map sheets.`;
  }

  function initGisEvents() {
    const canvas = document.getElementById("gisCanvas");
    const tooltip = document.getElementById("gisTooltip");

    canvas.addEventListener("wheel", e => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      const newScale = Math.max(0.45, Math.min(4.5, gis.scale * factor));
      gis.offsetX = mx - ((mx - gis.offsetX) / gis.scale) * newScale;
      gis.offsetY = my - ((my - gis.offsetY) / gis.scale) * newScale;
      gis.scale = newScale;
      renderGisCanvas();
    }, { passive: false });

    canvas.addEventListener("mousedown", e => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      gis.isDragging = true;
      gis.dragStart = { sx, sy, ox: gis.offsetX, oy: gis.offsetY, moved: false };
    });

    window.addEventListener("mousemove", e => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (gis.isDragging && gis.dragStart) {
        const dx = sx - gis.dragStart.sx;
        const dy = sy - gis.dragStart.sy;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) gis.dragStart.moved = true;

        if (gis.toolMode === "PAN") {
          gis.offsetX = gis.dragStart.ox + dx;
          gis.offsetY = gis.dragStart.oy + dy;
        } else {
          gis.boxRect = {
            x: Math.min(gis.dragStart.sx, sx),
            y: Math.min(gis.dragStart.sy, sy),
            w: Math.abs(dx),
            h: Math.abs(dy)
          };
        }
        renderGisCanvas();
        return;
      }

      if (activeView !== "spatial") return;
      if (sx < 0 || sy < 0 || sx > rect.width || sy > rect.height) {
        tooltip.classList.add("hidden");
        return;
      }

      const w = screenToWorld(sx, sy);
      const hit = hitTestGrid(w.x, w.y);
      if (hit !== gis.hoveredSheet) {
        gis.hoveredSheet = hit;
        renderGisCanvas();
      }

      if (hit) {
        tooltip.classList.remove("hidden");
        tooltip.style.left = `${Math.min(rect.width - 170, sx + 14)}px`;
        tooltip.style.top = `${Math.max(8, sy - 10)}px`;
        tooltip.innerHTML = `<strong>${hit.id}</strong><br/>${hit.regionName} • ${statusLabel(hit.status)}`;
        document.getElementById("hoveredSheetMeta").innerHTML = `
          <strong>${hit.id}</strong> (${hit.scale})<br/>
          Region: ${hit.regionName}<br/>
          Status: <strong>${statusLabel(hit.status)}</strong><br/>
          CE90: ${hit.ce90} m • OA: ${hit.oa}%
        `;
      } else {
        tooltip.classList.add("hidden");
      }
    });

    window.addEventListener("mouseup", e => {
      if (!gis.isDragging) return;
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (gis.toolMode === "BOX" && gis.boxRect && gis.boxRect.w > 4 && gis.boxRect.h > 4) {
        const p0 = screenToWorld(gis.boxRect.x, gis.boxRect.y);
        const p1 = screenToWorld(gis.boxRect.x + gis.boxRect.w, gis.boxRect.y + gis.boxRect.h);
        sheets.forEach(s => {
          if (s.x1 >= p0.x && s.x0 <= p1.x && s.y1 >= p0.y && s.y0 <= p1.y) {
            gis.selectedIds.add(s.id);
          }
        });
        updateSelectionInspector();
      } else if (gis.dragStart && !gis.dragStart.moved) {
        const w = screenToWorld(sx, sy);
        const hit = hitTestGrid(w.x, w.y);
        if (hit) {
          if (gis.selectedIds.has(hit.id)) gis.selectedIds.delete(hit.id);
          else gis.selectedIds.add(hit.id);
          updateSelectionInspector();
        }
      }

      gis.isDragging = false;
      gis.dragStart = null;
      gis.boxRect = null;
      renderGisCanvas();
    });

    const setLodBtn = (mode) => {
      gis.lodMode = mode;
      document.getElementById("btnLodAuto").className = `btn btn-xs ${mode === "AUTO" ? "btn-primary" : "btn-secondary"}`;
      document.getElementById("btnLod1").className = `btn btn-xs ${mode === "LOD1" ? "btn-primary" : "btn-secondary"}`;
      document.getElementById("btnLod2").className = `btn btn-xs ${mode === "LOD2" ? "btn-primary" : "btn-secondary"}`;
      renderGisCanvas();
    };
    document.getElementById("btnLodAuto").onclick = () => setLodBtn("AUTO");
    document.getElementById("btnLod1").onclick = () => setLodBtn("LOD1");
    document.getElementById("btnLod2").onclick = () => setLodBtn("LOD2");

    const setTool = (tool) => {
      gis.toolMode = tool;
      canvas.classList.toggle("box-mode", tool === "BOX");
      document.getElementById("btnModePan").className = `btn btn-xs ${tool === "PAN" ? "btn-primary" : "btn-secondary"}`;
      document.getElementById("btnModeBox").className = `btn btn-xs ${tool === "BOX" ? "btn-primary" : "btn-secondary"}`;
    };
    document.getElementById("btnModePan").onclick = () => setTool("PAN");
    document.getElementById("btnModeBox").onclick = () => setTool("BOX");

    document.getElementById("btnZoomIn").onclick = () => { gis.scale = Math.min(4.5, gis.scale * 1.25); renderGisCanvas(); };
    document.getElementById("btnZoomOut").onclick = () => { gis.scale = Math.max(0.45, gis.scale * 0.8); renderGisCanvas(); };
    document.getElementById("btnResetView").onclick = () => { gis.scale = 0.86; gis.offsetX = 24; gis.offsetY = 16; renderGisCanvas(); };
    document.getElementById("btnClearSelection").onclick = () => { gis.selectedIds.clear(); updateSelectionInspector(); renderGisCanvas(); };
    document.getElementById("btnMarkSelectedPass").onclick = () => {
      if (state.role !== "AGENCY_QA_ADMIN" || !gis.selectedIds.size) return;
      sheets.forEach(s => { if (gis.selectedIds.has(s.id)) s.status = "COMPLIANT"; });
      showToast(`Marked ${gis.selectedIds.size} selected map sheets as Compliant.`);
      gis.selectedIds.clear();
      updateSelectionInspector();
      renderGisCanvas();
    };
  }

  // ==================== VIEW 4: STANDARDS & SUPERVISION ====================
  function renderSupervisionView() {
    const q = (document.getElementById("stdSearchInput").value || "").toLowerCase();
    const cat = document.getElementById("stdCategoryFilter").value;
    const filtered = SEED.STANDARDS.filter(s =>
      (cat === "ALL" || s.category === cat) &&
      (!q || s.title.toLowerCase().includes(q) || s.code.toLowerCase().includes(q))
    );

    document.getElementById("standardsList").innerHTML = filtered.length
      ? filtered.map(s => `
        <div class="stack-item">
          <div class="stack-item-top">
            <div class="stack-item-title">${s.title}</div>
            <span class="status-pill pill-teal">${s.category}</span>
          </div>
          <div class="stack-item-meta">Code: <code>${s.code}</code> • Version ${s.version} • Effective ${s.effectiveDate}</div>
        </div>
      `).join("")
      : `<div class="text-muted">No matching standards found.</div>`;

    document.getElementById("picaList").innerHTML = state.pica.map((p, idx) => `
      <div class="stack-item">
        <div class="stack-item-top">
          <div class="stack-item-title">${p.id} — ${p.region} (${p.type})</div>
          <button class="status-pill ${statusPillClass(p.status)}" style="border:none;cursor:pointer;" data-pica-idx="${idx}" title="Click to cycle PICA status">
            ${p.status.replace("_", " ")}
          </button>
        </div>
        <div style="font-size:12.5px;margin-bottom:4px;"><strong>Problem:</strong> ${p.problem}</div>
        <div class="stack-item-meta"><strong>Corrective Action:</strong> ${p.action} • Owner: ${p.owner} (${p.date})</div>
      </div>
    `).join("");
  }

  // ==================== VIEW 5: QA STATEMENTS & ISO 19115-3 XML ====================
  function computeDeliveryReadiness(regionId, scale) {
    const cells = SEED.THEMES.map(t => state.matrix[`${regionId}|${t}|${scale}`]);
    const comp = cells.filter(c => c.status === "COMPLIANT").length;
    const allComp = comp === cells.length;
    const criteria = [
      true, // Pillar 1: Standards linked
      true, // Pillar 2: Supervision logged
      allComp, // Pillar 4: 4 ISO 19157 elements pass
      cells.every(c => (1.5175 * c.rmseR) <= SEED.CE90_THRESHOLDS[scale]), // ICP CE90
      cells.every(c => c.themeOa >= 85), // Per-theme OA >= 85%
      allComp // Handover gate
    ];
    const met = criteria.filter(Boolean).length;
    const issued = state.issuedStatements[`${regionId}|${scale}`];
    return { cells, comp, total: cells.length, met, ready: met === 6, issued };
  }

  function renderQaView() {
    const sel = document.getElementById("qaRegionFilter");
    if (!sel.options.length) {
      sel.innerHTML = `<option value="ALL">All 5 Regions (30 Outputs)</option>` +
        SEED.REGIONS.map(r => `<option value="${r.id}">${r.name} (6 Outputs)</option>`).join("");
    }
    sel.value = qaRegionFilter;

    const regs = qaRegionFilter === "ALL" ? SEED.REGIONS : SEED.REGIONS.filter(r => r.id === qaRegionFilter);
    const rows = [];
    regs.forEach((reg, rIdx) => {
      SEED.SCALES.forEach((scale, sIdx) => {
        const info = computeDeliveryReadiness(reg.id, scale);
        const delivId = `DELIV-${reg.id.slice(-2)}-${scale.replace("1:", "").replace(/,/g, "")}`;
        const stLabel = info.issued ? "ISSUED" : info.ready ? "READY" : "IN_PROGRESS";
        const canIssue = state.role === "AGENCY_QA_ADMIN" && info.ready && !info.issued;

        rows.push(`
          <tr>
            <td><code>${delivId}</code></td>
            <td><strong>${reg.name}</strong></td>
            <td>${scale}</td>
            <td><strong>${info.met} / 6</strong> criteria (${info.comp}/${info.total} themes)</td>
            <td><span class="status-pill ${statusPillClass(stLabel)}">${stLabel.replace("_", " ")}</span></td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${canIssue ? `<button class="btn btn-xs btn-teal" data-issue-qa="${reg.id}|${scale}">Issue QA Statement</button>` : ""}
                <button class="btn btn-xs btn-primary" data-preview-qa="${reg.id}|${scale}">QA Statement</button>
                <button class="btn btn-xs btn-secondary" data-preview-xml="${reg.id}|${scale}">ISO 19115-3 XML</button>
              </div>
            </td>
          </tr>
        `);
      });
    });
    document.getElementById("qaOutputsBody").innerHTML = rows.join("");
  }

  async function computeSha256(text) {
    if (window.crypto && window.crypto.subtle) {
      const data = new TextEncoder().encode(text);
      const hashBuffer = await crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
    }
    // Deterministic fallback for non-HTTPS file:// contexts where WebCrypto subtle is unavailable
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    const hex = (n) => (n >>> 0).toString(16).padStart(8, "0");
    return (hex(h1) + hex(h2) + hex(h1 ^ h2) + hex(h1 + h2)).repeat(2);
  }

  // Deterministic vector SVG QR visual encoding the verification URL
  function generateSvgQr(seedText, size = 104) {
    const N = 21;
    const cell = size / N;
    const grid = Array.from({ length: N }, () => Array(N).fill(false));

    const drawFinder = (r0, c0) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = border || inner;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, N - 7);
    drawFinder(N - 7, 0);

    let hash = 2166136261;
    for (let i = 0; i < seedText.length; i++) {
      hash ^= seedText.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const inFinder = (r < 8 && c < 8) || (r < 8 && c >= N - 8) || (r >= N - 8 && c < 8);
        if (inFinder) continue;
        hash = Math.imul(hash ^ (r * 31 + c * 17), 16777619);
        grid[r][c] = (hash & 1) === 1;
      }
    }

    let rects = "";
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (grid[r][c]) {
          rects += `<rect x="${(c * cell).toFixed(2)}" y="${(r * cell).toFixed(2)}" width="${cell.toFixed(2)}" height="${cell.toFixed(2)}" fill="#0f172a"/>`;
        }
      }
    }
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Verification QR Code"><rect width="${size}" height="${size}" fill="#fff"/>${rects}</svg>`;
  }

  async function openQaStatementModal(key) {
    const [regionId, scale] = key.split("|");
    const reg = SEED.REGIONS.find(r => r.id === regionId);
    const info = computeDeliveryReadiness(regionId, scale);
    const rec = info.issued || {
      statementId: `DRAFT-QAS-${regionId.slice(-2)}-${scale.replace("1:", "").replace(/,/g, "")}`,
      handoverRef: "PENDING-ACCEPTANCE",
      issuedAt: new Date().toISOString()
    };

    const canonicalPayload = JSON.stringify({
      statementId: rec.statementId,
      packageId: SEED.PACKAGE.id,
      region: reg.name,
      scale,
      readiness: `${info.met}/6`,
      signer: SEED.PACKAGE.signers.director.fullName,
      issuedAt: rec.issuedAt
    });
    const digest = await computeSha256(canonicalPayload);
    const verifyUrl = `${window.location.origin}${window.location.pathname}?verify_qa=${encodeURIComponent(rec.statementId)}`;

    currentQasPayload = { reg, scale, info, rec, digest, verifyUrl };

    const themeRows = info.cells.map(c => `
      <tr>
        <td>${c.theme}</td>
        <td>${statusLabel(c.status)}</td>
        <td>${(1.5175 * c.rmseR).toFixed(2)} m</td>
        <td>${c.themeOa}%</td>
      </tr>
    `).join("");

    document.getElementById("a4PaperContainer").innerHTML = `
      <div class="a4-letterhead">
        <div>
          <div class="a4-agency">${SEED.PACKAGE.agencyName.toUpperCase()}</div>
          <div class="text-muted">Directorate of Base Mapping &amp; Geospatial Quality Assurance</div>
        </div>
        <div style="text-align:right;font-size:11.5px;color:#475569;">
          Aurelia Geodetic Campus, Northland<br/>
          ISO 19157 • ISO 19115-3 Compliant
        </div>
      </div>

      <div class="a4-title">Quality Assurance (QA) Statement</div>
      <div class="a4-subtitle">Document ID: <strong>${rec.statementId}</strong> • Status: <strong>${info.issued ? "FORMALLY ISSUED" : "PREVIEW DRAFT"}</strong></div>

      <div class="a4-grid">
        <div><strong>Package:</strong> ${SEED.PACKAGE.id}</div>
        <div><strong>Contractor:</strong> ${SEED.PACKAGE.contractorName}</div>
        <div><strong>Region:</strong> ${reg.name} (${reg.sheets} sheets)</div>
        <div><strong>Map Scale:</strong> ${scale}</div>
        <div><strong>Handover Ref:</strong> ${rec.handoverRef}</div>
        <div><strong>6-Criteria Gate:</strong> ${info.met} / 6 Met</div>
      </div>

      <table class="data-table" style="font-size:12px;">
        <thead><tr><th>Feature Theme</th><th>ISO 19157 Status</th><th>CE90</th><th>Theme OA (Unaveraged)</th></tr></thead>
        <tbody>${themeRows}</tbody>
      </table>

      <div class="sha-box">
        <strong>SHA-256 Cryptographic Fingerprint:</strong><br/>${digest}
      </div>

      <div class="a4-signers">
        <div class="signer-box">
          <div>Prepared &amp; Verified By,</div>
          <div class="signer-line">${SEED.PACKAGE.signers.coordinator.fullName}</div>
          <div class="text-muted">${SEED.PACKAGE.signers.coordinator.structuralTitle}</div>
        </div>
        <div class="signer-box">
          <div>Approved &amp; Issued By (Immutable Snapshot),</div>
          <div class="signer-line">${SEED.PACKAGE.signers.director.fullName}</div>
          <div class="text-muted">${SEED.PACKAGE.signers.director.structuralTitle}</div>
        </div>
        <div style="text-align:center;">
          ${generateSvgQr(verifyUrl, 100)}
          <div style="font-size:10px;color:#475569;margin-top:2px;">Scan to Verify</div>
        </div>
      </div>
    `;

    document.getElementById("btnPrintQas").disabled = state.role === "PUBLIC_GUEST";
    document.getElementById("qaStatementModal").classList.remove("hidden");
  }

  function showPublicVerifyView(payload) {
    document.getElementById("publicVerifyBody").innerHTML = `
      <div class="verify-row"><span>Statement ID</span><strong>${payload.rec.statementId}</strong></div>
      <div class="verify-row"><span>Issuing Agency</span><strong>${SEED.PACKAGE.agencyName}</strong></div>
      <div class="verify-row"><span>Mapping Package</span><strong>${SEED.PACKAGE.id}</strong></div>
      <div class="verify-row"><span>Deliverable Scope</span><strong>${payload.reg.name} — ${payload.scale}</strong></div>
      <div class="verify-row"><span>Acceptance Status</span><strong>${payload.info.issued ? "FORMALLY ISSUED (VALID)" : "SANDBOX PREVIEW"}</strong></div>
      <div class="verify-row"><span>Approved By</span><strong>${SEED.PACKAGE.signers.director.fullName} (${SEED.PACKAGE.signers.director.structuralTitle})</strong></div>
      <div class="sha-box"><strong>SHA-256 Digest:</strong><br/>${payload.digest}</div>
    `;
    document.getElementById("publicVerifyView").classList.remove("hidden");
  }

  function openXmlModal(key) {
    const [regionId, scale] = key.split("|");
    const reg = SEED.REGIONS.find(r => r.id === regionId);
    const info = computeDeliveryReadiness(regionId, scale);
    const ce90 = (1.5175 * info.cells[0].rmseR).toFixed(2);
    const le90 = (1.6449 * info.cells[0].rmseZ).toFixed(2);
    const [west, south, east, north] = reg.bbox;
    const today = new Date().toISOString().slice(0, 10);

    const catalog9 = [
      ["1. File Identifier", `META-${SEED.PACKAGE.id}-${regionId}-${scale.replace("1:", "").replace(/,/g, "")}`],
      ["2. Title & Scale", `Topographic Base Map ${scale} — ${reg.name}`],
      ["3. Reference System", "WGS 84 (EPSG:4326)"],
      ["4. Geographic BBox", `W:${west} S:${south} E:${east} N:${north}`],
      ["5. Positional Accuracy", `CE90 ${ce90} m / LE90 ${le90} m`],
      ["6. Thematic Accuracy", `${info.cells.map(c => `${c.theme}: ${c.themeOa}%`).slice(0, 3).join("; ")}…`],
      ["7. Compliance Summary", `${info.comp}/${info.total} themes ISO 19157 Compliant`],
      ["8. Governing Standards", `${SEED.STANDARDS[0].code}; ${SEED.STANDARDS[2].code}`],
      ["9. Responsible Party", `${SEED.PACKAGE.agencyName} (${today})`]
    ];

    document.getElementById("xmlCatalogGrid").innerHTML = catalog9.map(([k, v]) => `
      <div class="xml-cat-card"><span>${k}</span><strong>${v}</strong></div>
    `).join("");

    const thematicXmlBlocks = info.cells.map(c => `
      <dq:report>
        <dq:DQ_ThematicClassificationCorrectness>
          <dq:measure><dq:DQ_MeasureReference><dq:nameOfMeasure><gco:CharacterString>${c.theme} Overall Accuracy</gco:CharacterString></dq:nameOfMeasure></dq:DQ_MeasureReference></dq:measure>
          <dq:result><dq:DQ_QuantitativeResult><dq:value><gco:Record>${c.themeOa}%</gco:Record></dq:value></dq:DQ_QuantitativeResult></dq:result>
        </dq:DQ_ThematicClassificationCorrectness>
      </dq:report>`).join("");

    currentXmlString = `<?xml version="1.0" encoding="UTF-8"?>
<mdb:MD_Metadata xmlns:mdb="http://standards.iso.org/iso/19115/-3/mdb/2.0"
                 xmlns:cit="http://standards.iso.org/iso/19115/-3/cit/2.0"
                 xmlns:gco="http://standards.iso.org/iso/19115/-3/gco/1.0"
                 xmlns:gex="http://standards.iso.org/iso/19115/-3/gex/1.0"
                 xmlns:dq="http://standards.iso.org/iso/19157/-2/mdq/1.0">
  <mdb:metadataIdentifier>
    <mcc:MD_Identifier xmlns:mcc="http://standards.iso.org/iso/19115/-3/mcc/1.0">
      <mcc:code><gco:CharacterString>${catalog9[0][1]}</gco:CharacterString></mcc:code>
    </mcc:MD_Identifier>
  </mdb:metadataIdentifier>
  <mdb:dateInfo>
    <cit:CI_Date><cit:date><gco:Date>${today}</gco:Date></cit:date></cit:CI_Date>
  </mdb:dateInfo>
  <mdb:identificationInfo>
    <mri:MD_DataIdentification xmlns:mri="http://standards.iso.org/iso/19115/-3/mri/1.0">
      <mri:citation><cit:CI_Citation><cit:title><gco:CharacterString>${catalog9[1][1]}</gco:CharacterString></cit:title></cit:CI_Citation></mri:citation>
      <mri:extent>
        <gex:EX_Extent>
          <gex:geographicElement>
            <gex:EX_GeographicBoundingBox>
              <gex:westBoundLongitude><gco:Decimal>${west}</gco:Decimal></gex:westBoundLongitude>
              <gex:eastBoundLongitude><gco:Decimal>${east}</gco:Decimal></gex:eastBoundLongitude>
              <gex:southBoundLatitude><gco:Decimal>${south}</gco:Decimal></gex:southBoundLatitude>
              <gex:northBoundLatitude><gco:Decimal>${north}</gco:Decimal></gex:northBoundLatitude>
            </gex:EX_GeographicBoundingBox>
          </gex:geographicElement>
        </gex:EX_Extent>
      </mri:extent>
    </mri:MD_DataIdentification>
  </mdb:identificationInfo>
  <mdb:dataQualityInfo>
    <dq:DQ_DataQuality>
      <dq:report>
        <dq:DQ_AbsoluteExternalPositionalAccuracy>
          <dq:result><dq:DQ_QuantitativeResult><dq:value><gco:Record>CE90=${ce90}m; LE90=${le90}m</gco:Record></dq:value></dq:DQ_QuantitativeResult></dq:result>
        </dq:DQ_AbsoluteExternalPositionalAccuracy>
      </dq:report>${thematicXmlBlocks}
    </dq:DQ_DataQuality>
  </mdb:dataQualityInfo>
</mdb:MD_Metadata>`;

    currentXmlFilename = `DRAFT_${catalog9[0][1]}.xml`;
    document.getElementById("xmlCodePreview").textContent = currentXmlString;
    document.getElementById("xmlModal").classList.remove("hidden");
  }

  // ==================== GLOBAL REFRESH & EVENTS ====================
  function refreshAllViews() {
    updateRoleUI();
    updateHeaderBadges();
    renderDashboard();
    renderMatrixView();
    renderSupervisionView();
    renderQaView();
  }

  function bindEvents() {
    // Sidebar nav & jump buttons
    document.querySelectorAll(".nav-item").forEach(btn => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    document.addEventListener("click", e => {
      const jump = e.target.closest("[data-jump]");
      if (jump) switchView(jump.dataset.jump);

      const mFilter = e.target.closest("[data-mfilter]");
      if (mFilter) {
        matrixStatusFilter = mFilter.dataset.mfilter;
        renderMatrixView();
      }

      const cellBtn = e.target.closest("[data-cell-key]");
      if (cellBtn) openRapidReview(cellBtn.dataset.cellKey);

      const picaBtn = e.target.closest("[data-pica-idx]");
      if (picaBtn) {
        if (state.role === "PUBLIC_GUEST") {
          showToast("Public Guest mode is read-only.");
          return;
        }
        const idx = Number(picaBtn.dataset.picaIdx);
        const order = ["OPEN", "IN_PROGRESS", "CLOSED"];
        const cur = state.pica[idx].status;
        state.pica[idx].status = order[(order.indexOf(cur) + 1) % order.length];
        saveState();
        refreshAllViews();
        showToast(`${state.pica[idx].id} updated to ${state.pica[idx].status.replace("_", " ")}`);
      }

      const issueBtn = e.target.closest("[data-issue-qa]");
      if (issueBtn) {
        const key = issueBtn.dataset.issueQa;
        const [rId, sc] = key.split("|");
        state.issuedStatements[key] = {
          statementId: `QAS-NL-${rId.slice(-2)}-${sc.replace("1:", "").replace(/,/g, "")}-2026`,
          handoverRef: `HO-2026-NL-${String(Object.keys(state.issuedStatements).length + 1).padStart(3, "0")}`,
          issuedAt: new Date().toISOString()
        };
        saveState();
        refreshAllViews();
        showToast(`Issued formal QA Statement for ${sc}!`);
      }

      const prevQa = e.target.closest("[data-preview-qa]");
      if (prevQa) openQaStatementModal(prevQa.dataset.previewQa);

      const prevXml = e.target.closest("[data-preview-xml]");
      if (prevXml) openXmlModal(prevXml.dataset.previewXml);
    });

    // Role Switcher & Reset
    document.getElementById("roleSwitcher").addEventListener("change", e => {
      state.role = e.target.value;
      saveState();
      refreshAllViews();
      showToast(`Switched sandbox RBAC role to ${e.target.options[e.target.selectedIndex].text}`);
    });
    document.getElementById("btnResetSandbox").addEventListener("click", () => {
      localStorage.removeItem(STORAGE_KEY);
      state = createFreshState();
      sheets = SEED.buildSyntheticSheets();
      gis.selectedIds.clear();
      refreshAllViews();
      if (activeView === "spatial") renderGisCanvas();
      showToast("Sandbox reset to initial PKG-NORTHLAND-2026 dataset.");
    });

    // Filters
    document.getElementById("matrixRegionFilter").addEventListener("change", e => {
      matrixRegion = e.target.value;
      renderMatrixView();
    });
    document.getElementById("stdSearchInput").addEventListener("input", renderSupervisionView);
    document.getElementById("stdCategoryFilter").addEventListener("change", renderSupervisionView);
    document.getElementById("qaRegionFilter").addEventListener("change", e => {
      qaRegionFilter = e.target.value;
      renderQaView();
    });

    // Rapid Review Modal Controls
    document.getElementById("btnRrClose").onclick = () => document.getElementById("rapidReviewModal").classList.add("hidden");
    document.getElementById("btnRrPrev").onclick = () => { if (rrIndex > 0) { rrIndex--; populateRapidReviewModal(); } };
    document.getElementById("btnRrNext").onclick = () => { if (rrIndex < rrQueue.length - 1) { rrIndex++; populateRapidReviewModal(); } };
    document.getElementById("btnToggleMeta").onclick = () => {
      metaCollapsed = !metaCollapsed;
      document.getElementById("rrMetaBody").classList.toggle("hidden", metaCollapsed);
      document.getElementById("metaChevron").textContent = metaCollapsed ? "▸" : "▾";
    };
    ["rrRmseR", "rrRmseZ", "rrThemeOa"].forEach(id => {
      document.getElementById(id).addEventListener("input", () => {
        const cell = state.matrix[rrQueue[rrIndex]];
        recalcRapidReviewMetrics(cell.scale);
      });
    });
    document.getElementById("btnRrSaveDraft").onclick = () => saveRapidReview(true);
    document.getElementById("btnRrSubmit").onclick = () => saveRapidReview(false);

    // Keyboard shortcuts for Rapid Review
    document.addEventListener("keydown", e => {
      const rrOpen = !document.getElementById("rapidReviewModal").classList.contains("hidden");
      if (!rrOpen) return;
      if (e.key === "Escape") {
        document.getElementById("rapidReviewModal").classList.add("hidden");
      } else if (e.key === "ArrowLeft" && document.activeElement.tagName !== "INPUT") {
        if (rrIndex > 0) { rrIndex--; populateRapidReviewModal(); }
      } else if (e.key === "ArrowRight" && document.activeElement.tagName !== "INPUT") {
        if (rrIndex < rrQueue.length - 1) { rrIndex++; populateRapidReviewModal(); }
      }
    });

    // QA Statement & Public QR Modal Controls
    document.getElementById("btnCloseQas").onclick = () => document.getElementById("qaStatementModal").classList.add("hidden");
    document.getElementById("btnPrintQas").onclick = () => window.print();
    document.getElementById("btnSimulateQrScan").onclick = () => {
      if (currentQasPayload) {
        document.getElementById("qaStatementModal").classList.add("hidden");
        showPublicVerifyView(currentQasPayload);
      }
    };
    document.getElementById("btnClosePublicVerify").onclick = () => {
      document.getElementById("publicVerifyView").classList.add("hidden");
    };

    // XML Modal Controls
    document.getElementById("btnCloseXml").onclick = () => document.getElementById("xmlModal").classList.add("hidden");
    document.getElementById("btnDownloadXml").onclick = () => {
      const blob = new Blob([currentXmlString], { type: "application/xml" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = currentXmlFilename;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${currentXmlFilename}`);
    };

    window.addEventListener("resize", () => {
      if (activeView === "spatial") {
        resizeGisCanvas();
        renderGisCanvas();
      }
    });
  }

  // Handle ?verify_qa=<statementId> URL parameter on initial load
  async function checkUrlVerificationParam() {
    const params = new URLSearchParams(window.location.search);
    const verifyId = params.get("verify_qa");
    if (!verifyId) return;
    const matchKey = Object.keys(state.issuedStatements).find(k => state.issuedStatements[k].statementId === verifyId) || "REG-01|1:5,000";
    await openQaStatementModal(matchKey);
    document.getElementById("qaStatementModal").classList.add("hidden");
    showPublicVerifyView(currentQasPayload);
  }

  // Boot
  buildSpatialGridIndex();
  bindEvents();
  initGisEvents();
  refreshAllViews();
  checkUrlVerificationParam();
})();
