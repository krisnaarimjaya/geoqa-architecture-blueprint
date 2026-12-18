# 06 — Security & Deployment

Because GeoQA Suite operates without a custom backend API server, **defense-in-depth** relies on strict backend security rules (NoSQL database & object storage), encrypted transport, environment-isolated configuration, and deterministic PWA cache invalidation.

---

## 1. NoSQL Security Rules Patterns

Never rely solely on frontend UI checks to enforce permissions. Below is a **generic reference pattern** (modeled after Firestore Security Rules syntax) illustrating the core invariants enforced by GeoQA Suite:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function isSignedIn() {
      return request.auth != null;
    }

    function getUserRole() {
      return get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role;
    }

    function isAdmin() {
      return isSignedIn() && getUserRole() in ['SUPER_ADMIN', 'AGENCY_QA_ADMIN'];
    }

    function isValidVersionBump() {
      return request.resource.data._version == resource.data._version + 1;
    }

    // 1. Publicly verifiable QA Statements (read-only for QR verification)
    match /qa_statements/records/{statementId} {
      allow read: if true;
      allow create: if isAdmin() && request.resource.data._version == 1;
      allow update: if isAdmin() && isValidVersionBump();
      allow delete: if false; // Enforce soft-delete only (isDeleted = true)
    }

    // 2. Sharded QC History (OCC + Soft-Delete)
    match /history/records/{recordId} {
      allow read: if isSignedIn();
      allow create: if isSignedIn() && request.resource.data._version == 1;
      allow update: if isSignedIn() && isValidVersionBump();
      allow delete: if false;
    }

    // 3. Static Master Templates (Admin write only)
    match /qc_items/{docId} {
      allow read: if isSignedIn();
      allow write: if isAdmin();
    }

    // 4. Default Deny
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

> **Production Note:** For multi-tenant contractor deployments, extend `allow read` and `allow update` with `packageId` membership checks and verify that contractors cannot modify `stage == 'INDEPENDENT_QE'` documents.

---

## 2. Object Storage Security & CORS Policy

### 2.1 Storage Access Rules
- **Authenticated Read/Write** for spatial payloads (`spatial/{packageId}/{layerId}/v{rev}/data.geojson.gz`), restricted by file size limits and `Content-Type` / `Content-Encoding: gzip`.
- **No In-Place Overwrites:** Because every upload targets a new revision prefix (`v{rev}`), storage rules can deny `delete` and `update` on existing spatial revisions to guarantee immutability.

### 2.2 CORS Configuration (`cors.json`)
To allow the browser-based GIS engine to fetch and decompress `.geojson.gz` files directly from object storage via `fetch()`:

```json
[
  {
    "origin": [
      "https://your-production-domain.example.com",
      "http://localhost:5500"
    ],
    "method": ["GET", "HEAD"],
    "responseHeader": ["Content-Type", "Content-Encoding", "Cache-Control", "ETag"],
    "maxAgeSeconds": 3600
  }
]
```

*Always restrict `origin` to explicit production and local development origins—never use `"*"` in production.*

---

## 3. Environment Configuration (`config.example.js`)

GeoQA Suite keeps **zero secrets in version control**:
1. Copy [`config.example.js`](../config.example.js) to `config.local.js` (or `js/firebase-config.js` depending on your deployment setup).
2. Populate your project's public SDK identifiers (API key, auth domain, project ID, storage bucket, app ID).
3. Confirm `config.local.js` and `.env*` files are listed in [`.gitignore`](../.gitignore).
4. Restrict browser API keys in your cloud console using **HTTP Referrer restrictions** limited strictly to your hosted domain(s).

---

## 4. PWA Offline Caching & Versioned Invalidation

To guarantee that field and office users never run mismatched HTML/JS bundles after a release:
1. Build minified production CSS (e.g., Tailwind CLI `--minify`).
2. Bump the Service Worker cache constant (e.g., `CACHE_NAME = 'geoqa-suite-v1.0.1'`).
3. Append or bump cache-busting query strings on critical script imports where appropriate (`?v=YYYYMMDD_01`).
4. In the Service Worker `activate` event, delete all cache buckets whose name does not match the current `CACHE_NAME`.

---

## 5. Production Deployment Checklist

Before pushing a release to production:

- [ ] **No Secrets Committed:** Verified `git status` and `git diff` contain no `.env`, `config.local.js`, service account JSON, or private keys.
- [ ] **HTML/DOM Integrity:** Verified SPA shell has no unclosed modal/container tags (automated DOM balance check).
- [ ] **CSS Compiled:** Generated minified production stylesheet cleanly.
- [ ] **Cache Bumped:** Incremented Service Worker `CACHE_NAME` and synced SPA entry file if required.
- [ ] **Security Rules Deployed:** Deployed updated NoSQL database rules and Object Storage rules alongside hosting assets.
- [ ] **Corporate TLS Proxy Note:** If deploying from inside a corporate/government network with SSL inspection (custom root CA) using Node.js v22+/v24+, configure `NODE_OPTIONS=--use-system-ca` so the CLI trusts the OS certificate store securely—**never** disable TLS verification with `NODE_TLS_REJECT_UNAUTHORIZED=0`.
- [ ] **Smoke Test:**
  - Confirm flash-free initial dashboard load.
  - Test one QC form edit/save cycle and confirm `_version` increments.
  - Verify public `?verify_qa=<id>` link on a mobile device **without signing in** (confirm view-only mode and no print button).
  - Check database usage metrics after deployment to confirm expected read/write volume.

---

*Previous: [05 — Data Model & RBAC](./05-data-model-and-rbac.md) | Back to [README](../README.md)*
