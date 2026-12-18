# 05 — Data Model & RBAC

GeoQA Suite uses a **multi-tenant NoSQL document data model** designed to support multiple concurrent mapping packages, agencies, contractors, and scale tiers without cross-project data leakage.

> **Note:** All identifiers, names, and locations below are **100% synthetic example data** created for architectural illustration.

---

## 1. Collection Hierarchy

```text
/packages/{packageId}                       # Mapping package header, standards repo, AOI & signer roster
/schedules/{packageId}                      # Production milestones & lineage process steps
/qc_items/templates                         # Static master: ISO 19157 QC parameters per scale/category
/feature_catalog/master                     # Static master: Data types & feature class taxonomy
/qc_categories/master                       # Static master: Category definitions & display order
/rbac_roles/{roleId}                        # Static master: Role permission matrices
/users/{uid}                                # User profile, assigned role, and package scope

/history/records/{recordId}                 # Sharded: Individual QC evaluation submissions (Internal & QE)
/supervision/entries/{entryId}              # Sharded: Field supervision, monitoring, & meeting logs
/qa_statements/records/{statementId}        # Sharded: Issued QA Statements with SHA-256 & snapshots
/spatial_metadata/{layerId}                 # Lightweight AOI metadata pointing to immutable Object Storage
```

---

## 2. Representative JSON Schemas (Synthetic Examples)

### 2.1 Package Document (`/packages/PKG-NORTHLAND-2026`)
```json
{
  "id": "PKG-NORTHLAND-2026",
  "code": "PKG-NORTHLAND-2026",
  "name": "National Base Mapping Program — Northland Province 2026",
  "agencyName": "Aurelia National Mapping Agency",
  "contractorName": "GeoCarto Systems Ltd.",
  "status": "ACTIVE",
  "crs": "EPSG:4326",
  "deliverables": [
    {
      "id": "DELIV-NL-01",
      "regionName": "Northland Province",
      "scale": "1:5,000",
      "dataType": "Topographic Base Map 1:5,000",
      "targetSheetCount": 420
    }
  ],
  "standardsRepository": [
    {
      "id": "STD-001",
      "category": "Technical Specification",
      "title": "Topographic Base Map 1:5,000 Data Product Specification v2.1",
      "effectiveDate": "2026-01-15",
      "referenceUrl": "https://example.org/standards/dps-5k-v2.1"
    }
  ],
  "_version": 12,
  "updatedAt": "2026-06-10T09:15:00Z",
  "updatedBy": "uid_admin_01"
}
```

### 2.2 QC Parameter Master Item (inside `/qc_items/templates`)
```json
{
  "id": "QCI-5K-HYD-01",
  "dataType": "Topographic Base Map 1:5,000",
  "category": "Hydrography",
  "subElement": "Topological Consistency",
  "isoElement": "Logical Consistency",
  "description": "No dangles, overshoots, or self-intersections in river network.",
  "measureType": "Percentage",
  "tolerance": 0,
  "unit": "%",
  "method": "Full Database Inspection",
  "order": 1
}
```

### 2.3 Sharded QC History Record (`/history/records/REC-2026-0042`)
```json
{
  "id": "REC-2026-0042",
  "packageId": "PKG-NORTHLAND-2026",
  "deliverableId": "DELIV-NL-01",
  "stage": "INDEPENDENT_QE",
  "round": 2,
  "isDraft": false,
  "isDeleted": false,
  "category": "Hydrography",
  "sheetIds": ["NL-05-001", "NL-05-002", "NL-05-003"],
  "inheritedPassedSheets": ["NL-05-001"],
  "results": [
    {
      "qcItemId": "QCI-5K-HYD-01",
      "measuredValue": 0,
      "status": "PASS",
      "notes": "Verified via automated topology rule check."
    }
  ],
  "positionalAccuracy": {
    "rmseR": 0.42,
    "ce90": 0.637,
    "accuracyClass": "Class 1"
  },
  "thematicAccuracyOA": 94.5,
  "_version": 3,
  "updatedAt": "2026-06-14T14:22:00Z",
  "updatedBy": "uid_evaluator_02"
}
```

### 2.4 Sharded QA Statement Record (`/qa_statements/records/QAS-NL-5K-001`)
```json
{
  "id": "QAS-NL-5K-001",
  "packageId": "PKG-NORTHLAND-2026",
  "deliverableId": "DELIV-NL-01",
  "scale": "1:5,000",
  "status": "ISSUED",
  "issuedAt": "2026-06-20T10:00:00Z",
  "sha256Digest": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "handoverRef": "HO-2026-NL-009",
  "metadataRefUrl": "https://example.org/geoportal/metadata/nl-5k-2026",
  "signerSnapshot": {
    "fullName": "Dr. Elena Vance",
    "structuralTitle": "Director of Base Mapping",
    "isTechnicalDirector": true
  },
  "isDeleted": false,
  "_version": 1
}
```

> **Immutable Signer Snapshots:** Storing `signerSnapshot` directly inside the issued QA Statement ensures that future personnel rotations or title changes in `/users` or `/packages` **never** alter previously issued legal/audit certificates.

---

## 3. Role-Based Access Control (RBAC)

GeoQA Suite enforces a **4-tier RBAC model** across both the UI layer and backend security rules:

| Capability / Module | Super Admin | Agency QA Admin | Contractor Operator | Public / Guest |
| :--- | :---: | :---: | :---: | :---: |
| **System Config & User/Role Management** | Full | None | None | None |
| **QC Parameter Master & Catalogs** | Full | Read / Edit* | Read-only | None |
| **Package & Standards Repository** | Full | Full (Assigned) | Read-only | None |
| **AOI / Spatial Layer Upload** | Full | Full | Upload (Draft/Own) | None |
| **Supervision & Monitoring Logs** | Full | Full | Read-only | None |
| **Internal QC Submission (Pillar 3)** | Full | Read-only | Full (Own Package) | None |
| **Independent QE Evaluation (Pillar 4)** | Full | Full | Read-only | None |
| **Formal Acceptance & QA Statement Issue** | Full | Issue / Sign-off | Read-only | None |
| **Print Official PDF Reports** | Yes | Yes | Restricted / Draft | **No (View-only)** |
| **Public QR Verification (`?verify_qa=`)** | Yes | Yes | Yes | **View-only (2 reads)** |

*\*Configurable per agency governance policy.*

### Key RBAC Safeguards
- **Strict View-Only Public Access:** Unauthenticated visitors opening a QR verification link can inspect the verified QA Statement details and SHA-256 fingerprint, but **print controls and internal navigation are hidden/disabled**.
- **Cross-Package Isolation:** Contractors and Agency QA Admins are scoped to their assigned `packageId` list; attempting to write outside that scope is rejected by backend security rules.
- **Technical Director Gate:** Issuing/signing a final QA Statement is restricted to authorized executive roles flagged with `isTechnicalDirector: true` (or `Super Admin`).

---

*Previous: [04 — Client-Side GIS Engine](./04-client-side-gis-engine.md) | Next: [06 — Security & Deployment](./06-security-and-deployment.md)*
