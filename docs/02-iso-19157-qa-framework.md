# 02 — ISO 19157 QA Framework (The 6-Pillar Lifecycle)

GeoQA Suite operationalizes **ISO 19157** (Geographic Information — Data Quality) and **ISO 19115-3 / ISO 19157-2** (Metadata & Quality XML Implementation) through a disciplined **6-Pillar End-to-End Quality Assurance Lifecycle**.

Rather than treating quality control as a single pass/fail checkpoint at the end of a contract, the framework links upstream specifications, in-process supervision, internal QC, independent evaluation, formal acceptance, and downstream metadata into one traceable chain of evidence.

---

## 1. The 6-Pillar Lifecycle

```mermaid
flowchart LR
    P1["Pillar 1\nStandards &\nSpecifications"] --> P2["Pillar 2\nProcess Supervision\n& Monitoring"]
    P2 --> P3["Pillar 3\nInternal QC\n(Contractor)"]
    P3 --> P4["Pillar 4\nIndependent QE\n(ISO 19157)"]
    P4 --> P5["Pillar 5\nFormal Acceptance\n& Handover"]
    P5 --> P6["Pillar 6\nMetadata &\nQA Statement"]
    P4 -. "Revision Loop\n(Carry-Over)" .-> P3
```

### Pillar 1 — Standards & Specifications Repository
- Centralized registry of governing documents per mapping package: **Regulations**, **Terms of Reference (ToR)**, **Technical Specifications**, **Data Product Specifications (DPS)**, **SOPs**, and **Circulars/Addenda**.
- Each entry stores document category, effective date, version, and external reference link, sorted deterministically by category and recency.
- Directly cited inside both the **QA Statement** and the generated **ISO 19115-3 XML Metadata** (`dq:evaluationMethod` / `mrl:source` / `cit:CI_Citation`).

### Pillar 2 — Process Supervision & Monitoring
- Captures preventive QA activities performed *during* production: field supervision logs, technical monitoring visits, and coordination meeting minutes.
- Tracks **PICA (Problem Identification & Corrective Action)** items, attendance/stakeholders, executive summaries, and supporting evidence links.
- Prevents systemic production errors from surfacing only at final delivery.

### Pillar 3 — Internal Quality Control (Contractor Gate)
- Before submitting any batch of map sheets to the contracting agency, the contractor runs a full internal QC against the exact same **ISO 19157 QC Parameter Master**.
- **Strict Draft Isolation:** Draft QC forms are isolated from official progress dashboards, executive reports, and acceptance percentages until explicitly finalized and submitted.

### Pillar 4 — Independent Quality Evaluation (ISO 19157)
- Agency QA evaluators independently test submitted deliverables per **Region × Scale × Data Category × Round**.
- Supports **multi-round revision cycles** with **carry-over inheritance**: when a deliverable enters Round 2, previously passed parameters and passed spatial sheets are cleanly preserved while only flagged defects are re-evaluated.
- **Rapid Review Mode:** Coordinators can click any cell in the **Compliance Matrix** (e.g., *Hydrography — 1:5,000 — Northland Province*) to open the exact QC form as an overlay directly on the dashboard, step through the review queue with keyboard shortcuts (`←` / `→` / `Esc`), and keep metadata headers collapsed across transitions.

### Pillar 5 — Formal Acceptance & Handover
- Acceptance is tracked strictly at the **Deliverable × Scale** granularity (e.g., 5 regions × 6 scale/product tiers = 30 distinct delivery outputs), preventing partial approvals from inflating headline readiness.
- A deliverable reaches **Accepted / Ready for Sign-Off** only when **100% of required compliance matrix cells** meet their configured tolerances.
- Records formal handover certificate numbers, approval dates, and attached verification links.

### Pillar 6 — Standardized Metadata & Verifiable QA Statement
- **Automated Draft XML Metadata:** Compiles verified ISO 19157 results, positional accuracy metrics, thematic accuracy per layer, spatial bounding boxes, sheet counts, production schedule lineage (`processStep`), and Pillar 1 reference citations into a well-formed **ISO 19115-3 / ISO 19157-2** XML draft ready for minimal manual refinement.
- **Verifiable QA Statement (A4 PDF):** Printable certificate summarizing all 6 pillars, embedded with:
  - A **SHA-256 cryptographic digest** computed over the canonical statement payload.
  - An **inline SVG QR code** linking to a lightweight, mobile-responsive **public verification view** (`?verify_qa=<recordId>`).
  - **Immutable signer snapshots** capturing the approving director's name, title, and timestamp at the moment of issuance.

---

## 2. ISO 19157 Quality Elements & Sub-Elements

To eliminate human classification errors, every QC parameter is configured by choosing an **ISO 19157 Sub-Element**, which automatically and deterministically maps **1-to-1** to its parent **Quality Element** (no manual override dropdown that could produce contradictory tags such as `Omission → Logical Consistency`).

| ISO 19157 Quality Element | Mapped Sub-Elements | Typical Measure & Tolerance |
| :--- | :--- | :--- |
| **Completeness** | `Commission`, `Omission` | Percentage of excess/missing features (`≤ X%`) |
| **Logical Consistency** | `Conceptual Consistency`, `Domain Consistency`, `Format Consistency`, `Topological Consistency` | Percentage of non-compliant features (`0%` or `≤ X%`) |
| **Positional Accuracy** | `Absolute or External Accuracy`, `Relative or Internal Accuracy`, `Gridded Data Position Accuracy` | **CE90** (horizontal, meters) / **LE90** (vertical, meters) computed from RMSE |
| **Thematic Accuracy** | `Classification Correctness`, `Non-Quantitative Attribute Correctness`, `Quantitative Attribute Accuracy` | **Overall Accuracy (OA)** (`≥ X%`) from confusion matrix or attribute sampling |

---

## 3. Core Quantitative Rules

### 3.1 Positional Accuracy (CE90 & LE90)
Computed directly from independent Ground Control Point (GCP) / Independent Check Point (ICP) residuals:

- Horizontal RMSE: $\text{RMSE}_r = \sqrt{\frac{1}{n}\sum_{i=1}^{n}\left(\Delta x_i^2 + \Delta y_i^2\right)}$
- Circular Error 90%: $\text{CE90} = 1.5175 \times \text{RMSE}_r$
- Vertical RMSE: $\text{RMSE}_z = \sqrt{\frac{1}{n}\sum_{i=1}^{n}\Delta z_i^2}$
- Linear Error 90%: $\text{LE90} = 1.6449 \times \text{RMSE}_z$

Results are automatically evaluated against the configured accuracy class threshold for the target map scale (e.g., 1:5,000 Class 1, Class 2, or Class 3).

### 3.2 Strict Per-Theme Thematic Accuracy (No Averaging)
In topographic mapping, averaging a 99% accuracy score on *Buildings* with a 65% score on *Hydrography* produces an artificial 82% headline figure that conceals a critical defect. GeoQA Suite **never averages Overall Accuracy (OA) across distinct themes**. Each feature category is evaluated, displayed, and exported to XML metadata independently.

### 3.3 Matrix-First Overall Status Aggregation
Headline statuses on Executive Reports and Spatial Dashboards are aggregated from **all active compliance matrix cells** for a given deliverable, using unambiguous labels (e.g., `Compliant 67% • 6 Revisions`) rather than ambiguous percentages that leave readers unsure whether `67%` means "passing" or "needs revision."

### 3.4 Strict Draft Isolation & Inline-Edit Safety
- **Drafts vs. Official Records:** Draft submissions are excluded from completion percentages, KPI cards, and QA Statement eligibility.
- **Transactional Inline Editing:** Editing a QC parameter template inline captures a snapshot of the row before mutation; canceling or switching rows restores the exact original state with zero leaked changes.

---

*Previous: [01 — Executive Overview](./01-executive-overview.md) | Next: [03 — System Architecture](./03-system-architecture.md)*
