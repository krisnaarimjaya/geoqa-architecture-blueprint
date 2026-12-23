// Synthetic Dataset for GeoQA Suite Interactive Architecture Sandbox
// 100% fictitious entities — zero real agency data, credentials, or production code.

window.GEOQA_SEED = (() => {
  const PACKAGE = {
    id: "PKG-NORTHLAND-2026",
    name: "National Base Mapping Program — Northland Province 2026",
    agencyName: "Aurelia National Mapping Agency",
    contractorName: "GeoCarto Systems Ltd.",
    crs: "EPSG:4326",
    bbox: { west: 12.10, south: 44.20, east: 14.90, north: 46.10 },
    signers: {
      coordinator: {
        fullName: "Marcus Thorne, M.Sc.",
        structuralTitle: "Lead Geospatial Quality Coordinator"
      },
      director: {
        fullName: "Dr. Elena Vance",
        structuralTitle: "Director of Base Mapping",
        isTechnicalDirector: true
      }
    }
  };

  const REGIONS = [
    { id: "REG-01", name: "Northland Central", sheets: 520, bbox: [12.70, 44.85, 13.70, 45.55] },
    { id: "REG-02", name: "Coastal Belt", sheets: 460, bbox: [12.10, 44.20, 13.10, 45.20] },
    { id: "REG-03", name: "Highland Ridge", sheets: 490, bbox: [13.20, 45.35, 14.45, 46.10] },
    { id: "REG-04", name: "River Valley", sheets: 480, bbox: [13.55, 44.30, 14.55, 45.25] },
    { id: "REG-05", name: "Eastern Basin", sheets: 450, bbox: [14.15, 44.60, 14.90, 45.75] }
  ];

  const SCALES = ["1:5,000", "1:10,000", "1:25,000", "1:50,000", "1:250,000", "1:1,000,000"];

  const THEMES = [
    "Hydrography",
    "Transportation",
    "Buildings",
    "Elevation",
    "Land Cover",
    "Utilities",
    "Boundaries"
  ];

  // Deterministic 1-to-1 ISO 19157 Sub-Element -> Parent Quality Element mapping
  const ISO_SUB_TO_ELEMENT = {
    "Commission": "Completeness",
    "Omission": "Completeness",
    "Conceptual Consistency": "Logical Consistency",
    "Domain Consistency": "Logical Consistency",
    "Format Consistency": "Logical Consistency",
    "Topological Consistency": "Logical Consistency",
    "Absolute or External Accuracy": "Positional Accuracy",
    "Relative or Internal Accuracy": "Positional Accuracy",
    "Gridded Data Position Accuracy": "Positional Accuracy",
    "Classification Correctness": "Thematic Accuracy",
    "Non-Quantitative Attribute Correctness": "Thematic Accuracy",
    "Quantitative Attribute Accuracy": "Thematic Accuracy"
  };

  const CE90_THRESHOLDS = {
    "1:5,000": 1.0,
    "1:10,000": 2.0,
    "1:25,000": 5.0,
    "1:50,000": 10.0,
    "1:250,000": 50.0,
    "1:1,000,000": 200.0
  };

  const STANDARDS = [
    {
      id: "STD-001",
      category: "Regulation",
      code: "ANMA-REG-2025-03",
      title: "National Spatial Data Quality & ISO 19157 Compliance Standard",
      effectiveDate: "2025-09-01",
      version: "v3.0"
    },
    {
      id: "STD-002",
      category: "ToR",
      code: "TOR-NL-2026-01",
      title: "Terms of Reference — Multi-Scale Topographic Base Mapping (Northland)",
      effectiveDate: "2026-01-10",
      version: "v1.2"
    },
    {
      id: "STD-003",
      category: "DPS",
      code: "DPS-TOPO-5K-2026",
      title: "Topographic Base Map 1:5,000 Data Product Specification",
      effectiveDate: "2026-01-15",
      version: "v2.1"
    },
    {
      id: "STD-004",
      category: "Technical Specification",
      code: "SPEC-ICP-ACC-04",
      title: "Independent Check Point (ICP) Positional Accuracy Testing Protocol",
      effectiveDate: "2026-02-01",
      version: "v1.4"
    },
    {
      id: "STD-005",
      category: "SOP",
      code: "SOP-META-19115-3",
      title: "Automated ISO 19115-3 / ISO 19157-2 Metadata Authoring Procedure",
      effectiveDate: "2026-02-20",
      version: "v1.0"
    }
  ];

  const PICA_LOGS = [
    {
      id: "PICA-2026-01",
      date: "2026-03-14",
      region: "Coastal Belt",
      type: "Field Supervision",
      problem: "Undershoot topology gaps detected on tidal drainage channels along Coastal Belt 1:5,000 tiles.",
      action: "Apply automated snap-tolerance rule (0.25m) and re-run topology batch before Round 2.",
      owner: "GeoCarto Systems Ltd.",
      status: "CLOSED"
    },
    {
      id: "PICA-2026-02",
      date: "2026-04-22",
      region: "Highland Ridge",
      type: "Technical Monitoring",
      problem: "DTM contour crossings found in steep alpine valleys (>45° slope) affecting LE90.",
      action: "Re-process LiDAR ground classification and re-verify against 18 highland ICP benchmarks.",
      owner: "GeoCarto Systems Ltd.",
      status: "IN_PROGRESS"
    },
    {
      id: "PICA-2026-03",
      date: "2026-05-19",
      region: "River Valley",
      type: "Monthly Coordination",
      problem: "Road class attribute domain mismatch between 1:10,000 and 1:25,000 generalized layers.",
      action: "Align lookup table to ANMA Feature Catalog v2.1 and regenerate cross-scale edge matching.",
      owner: "Agency QA & Contractor",
      status: "OPEN"
    },
    {
      id: "PICA-2026-04",
      date: "2026-06-04",
      region: "Northland Central",
      type: "Pre-Handover Audit",
      problem: "Missing lineage processStep timestamps on 4 draft XML metadata records.",
      action: "Use GeoQA Suite automated ISO 19115-3 draft XML generator directly from verified schedule.",
      owner: "Agency QA Admin",
      status: "CLOSED"
    }
  ];

  const SCURVE_MONTHS = [
    { label: "Jan", planned: 10, internal: 8, qe: 4 },
    { label: "Feb", planned: 22, internal: 20, qe: 14 },
    { label: "Mar", planned: 38, internal: 36, qe: 26 },
    { label: "Apr", planned: 56, internal: 54, qe: 43 },
    { label: "May", planned: 74, internal: 72, qe: 61 },
    { label: "Jun", planned: 88, internal: 85, qe: 74 },
    { label: "Jul", planned: 100, internal: 92, qe: 81 }
  ];

  function buildInitialMatrix() {
    const cells = {};
    REGIONS.forEach((reg, rIdx) => {
      THEMES.forEach((theme, tIdx) => {
        SCALES.forEach((scale, sIdx) => {
          const key = `${reg.id}|${theme}|${scale}`;
          const seed = (rIdx * 17 + tIdx * 11 + sIdx * 7) % 10;
          let status = "COMPLIANT";
          if (rIdx === 0 && sIdx === 0) {
            // Make Northland Central 1:5,000 100% Compliant so user can test Issued QA Statement immediately
            status = "COMPLIANT";
          } else if (rIdx === 0 && sIdx === 1) {
            status = "COMPLIANT";
          } else if (seed === 1 || seed === 6) {
            status = "REVISION";
          } else if (seed === 2 || seed === 8) {
            status = "IN_REVIEW";
          } else if (seed === 9 && rIdx >= 3) {
            status = "PENDING";
          }

          const limit = CE90_THRESHOLDS[scale];
          const rmseR = Number((limit * (status === "REVISION" ? 0.72 : 0.42)).toFixed(2));
          const rmseZ = Number((limit * (status === "REVISION" ? 0.68 : 0.38)).toFixed(2));
          const themeOa = status === "REVISION" ? 81.4 : Number((89.5 + ((rIdx + tIdx + sIdx) % 9)).toFixed(1));

          cells[key] = {
            key,
            regionId: reg.id,
            regionName: reg.name,
            theme,
            scale,
            round: status === "COMPLIANT" ? 2 : 1,
            status,
            hasDraft: false,
            draftStatus: null,
            rmseR,
            rmseZ,
            themeOa,
            notes: status === "REVISION"
              ? "Minor topological dangles & attribute code mismatch flagged in Round 1."
              : status === "COMPLIANT"
              ? "All ISO 19157 parameters verified within specification tolerance."
              : "Awaiting independent evaluator verification.",
            items: [
              {
                id: "CHK-1",
                subElement: "Omission",
                description: `Missing ${theme.toLowerCase()} features against reference orthophoto (≤ 1.0%)`,
                passed: status !== "REVISION"
              },
              {
                id: "CHK-2",
                subElement: "Topological Consistency",
                description: "Zero self-intersections, overshoots, or unclosed polygon rings (0%)",
                passed: status !== "REVISION"
              },
              {
                id: "CHK-3",
                subElement: "Domain Consistency",
                description: "All feature codes & attributes conform to ANMA Feature Catalog v2.1",
                passed: true
              },
              {
                id: "CHK-4",
                subElement: "Classification Correctness",
                description: "Per-theme confusion matrix Overall Accuracy ≥ 85.0%",
                passed: themeOa >= 85
              }
            ],
            updatedAt: "2026-06-18"
          };
        });
      });
    });
    return cells;
  }

  // Generate 2,400 synthetic map-sheet polygons (60 cols x 40 rows) for HTML5 Canvas GIS Engine
  function buildSyntheticSheets() {
    const sheets = [];
    const cols = 60;
    const rows = 40;
    const w = 1000 / cols;
    const h = 600 / rows;
    let idNum = 1;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Assign region spatially across the canvas
        let regionIdx = 0;
        if (c < 18) regionIdx = 1; // Coastal Belt (west)
        else if (r < 14 && c >= 18 && c < 44) regionIdx = 2; // Highland Ridge (north)
        else if (c >= 44) regionIdx = 4; // Eastern Basin (east)
        else if (r >= 24) regionIdx = 3; // River Valley (south)
        else regionIdx = 0; // Northland Central (center)

        const reg = REGIONS[regionIdx];
        const x0 = c * w + 1;
        const y0 = r * h + 1;
        const x1 = (c + 1) * w - 1;
        const y1 = (r + 1) * h - 1;

        const hash = (r * 31 + c * 17 + regionIdx * 13) % 20;
        let status = "COMPLIANT";
        if (regionIdx === 0) {
          status = hash === 0 ? "IN_REVIEW" : "COMPLIANT";
        } else if (hash <= 2) {
          status = "REVISION";
        } else if (hash <= 5) {
          status = "IN_REVIEW";
        } else if (hash === 6 && regionIdx >= 3) {
          status = "PENDING";
        }

        const code = `NL-${String(regionIdx + 1).padStart(2, "0")}-${String(idNum).padStart(4, "0")}`;
        sheets.push({
          id: code,
          regionId: reg.id,
          regionName: reg.name,
          scale: "1:5,000",
          x0, y0, x1, y1,
          status,
          ce90: Number((0.45 + (hash % 5) * 0.12).toFixed(2)),
          oa: Number((86 + (hash % 12)).toFixed(1))
        });
        idNum++;
      }
    }
    return sheets;
  }

  return {
    PACKAGE,
    REGIONS,
    SCALES,
    THEMES,
    ISO_SUB_TO_ELEMENT,
    CE90_THRESHOLDS,
    STANDARDS,
    PICA_LOGS,
    SCURVE_MONTHS,
    buildInitialMatrix,
    buildSyntheticSheets
  };
})();
