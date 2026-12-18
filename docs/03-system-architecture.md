# 03 — System Architecture

GeoQA Suite is built as a **serverless, cloud-native Single Page Application (SPA) and Progressive Web App (PWA)**. By shifting UI rendering, spatial processing, and XML generation to the client browser while relying on managed cloud services for persistence, authentication, and object storage, the platform achieves enterprise reliability with minimal infrastructure overhead.

---

## 1. High-Level Architecture

```mermaid
flowchart TB
    subgraph Client["Client Browser (SPA / PWA)"]
        UI["Modular UI & Router\n(Tailwind CSS, State Store)"]
        GIS["Client-Side GIS Engine\n(LOD Canvas, 64x64 Grid Index)"]
        SYNC["Sync & Concurrency Layer\n(OCC, Circuit Breaker, TTL Cache)"]
        SW["Service Worker\n(Versioned Offline Shell)"]
    end

    subgraph Cloud["Managed Serverless Cloud"]
        AUTH["Identity & Auth\n(OAuth / Email-Password + RBAC)"]
        DB["NoSQL Document DB\n(Sharded Subcollections)"]
        OBJ["Object Storage\n(Immutable Gzip GeoJSON & Files)"]
        CDN["Static Hosting / Global CDN\n(HTTPS, Cache Headers)"]
    end

    UI <--> SYNC
    UI <--> GIS
    SW <--> UI
    Client <-->|"HTTPS / TLS"| CDN
    SYNC <-->|"SDK / Security Rules"| DB
    SYNC <-->|"JWT / Session"| AUTH
    GIS <-->|"Parallel Up/Down + Cache"| OBJ
```

---

## 2. Core Reliability & Concurrency Patterns

### 2.1 Subcollection Sharding (Anti-1 MB Document Limit)
Managed NoSQL document databases typically enforce a strict **1 MiB maximum document size**. Storing an entire mapping program's QC history or supervision logs inside a single monolithic array leads to sudden write failures at scale.

GeoQA Suite isolates growing collections into **dedicated sharded subcollections** (one document per record/entity, e.g., `history/records/{recordId}`, `supervision/entries/{entryId}`, `qa_statements/records/{statementId}`), paired with compact summary/index documents where appropriate. This guarantees constant-time single-record updates and linear horizontal scaling.

### 2.2 Dual-Layer Optimistic Concurrency Control (OCC)
To prevent silent overwrites when multiple reviewers inspect the same package or QC record simultaneously:

1. **Client-Side Layer:** Every mutable document carries an integer `_version` field (and `updatedAt` / `updatedBy` metadata). Before committing an update, the client verifies that its loaded `_version` matches the latest server state.
2. **Server-Side Security Rule Layer:** Database security rules enforce **monotonic `_version` increments** (`request.resource.data._version == resource.data._version + 1`), rejecting stale writes even from buggy or offline clients.
3. **Conflict Resolution UI:** When a conflict occurs, the user is presented with a clear concurrency-conflict modal rather than silently losing work.

### 2.3 Transactional Multi-User Draft Merge
For collaborative batch records where multiple reviewers may update independent fields or items concurrently, writes execute inside **atomic transactions** that read the latest remote document, merge non-overlapping item keys deterministically, and increment `_version` atomically.

### 2.4 Client-Side Write Circuit Breaker
To protect against runaway retry loops or accidental state-mutation storms (which can exhaust daily write quotas):
- A lightweight **write circuit breaker** tracks write frequency per collection/document within a sliding window.
- If an abnormal burst is detected, redundant writes are throttled/short-circuited and logged for diagnostics without corrupting local state.

### 2.5 Batch Count Monotonicity & Soft Deletes
- Sequential identifiers (e.g., evaluation round numbers, batch submission counters) are derived monotonically so deletions or concurrent edits never reuse a previously issued identifier.
- Historical records are **soft-deleted** (`isDeleted: true`, `deletedAt`, `deletedBy`) rather than hard-removed, preserving full auditability and allowing recovery from accidental deletion.

---

## 3. Startup Sequence & Flash-Free Boot

A common UX flaw in reactive cloud SPAs is the **"double-render flash"**, where the page briefly renders `0%` progress from stale local storage or an incomplete cache before jumping to live server numbers a second later.

GeoQA Suite eliminates this via a coordinated parallel boot sequence:

```mermaid
sequenceDiagram
    participant B as Browser
    participant O as Boot Overlay
    participant S as LocalStorage TTL Cache
    participant DB as NoSQL Cloud DB

    B->>O: Show #appInitialBootOverlay
    B->>B: Wait for SDK ready event
    par Static Master Data
        B->>S: Check 30-min TTL cache
        alt Cache Hit
            S-->>B: Return cached masters (0 reads)
        else Cache Miss
            B->>DB: One-time get() static masters
            DB-->>S: Persist with timestamp
        end
    and Core Realtime Listeners
        B->>DB: Attach 6 core onSnapshot listeners
        DB-->>B: Initial snapshot payloads
    end
    B->>B: Promise.allSettled(waitForInitialCoreSnapshots)
    B->>B: Render dashboard once with consistent totals
    B->>O: Fade out #appInitialBootOverlay
```

---

## 4. Database Read-Quota Optimization Strategy

Naively attaching `onSnapshot` listeners to every collection—and also running an initial `get()` on boot—causes severe read amplification (especially during rapid page refreshes or when anonymous users scan QR codes).

GeoQA Suite implements **four targeted optimizations** that reduce daily database read volume by an estimated **80–90%**:

| Optimization | Mechanism | Impact |
| :--- | :--- | :--- |
| **1. Eliminate Boot Double-Read** | Removed redundant `loadFromDatabase()` calls on startup; rely solely on the initial delivery from realtime listeners + `waitForInitialCoreSnapshots()`. | Cuts initial boot reads in **half** immediately. |
| **2. 6 Core Realtime Listeners** | Keep persistent listeners only on actively mutating core operational collections (e.g., packages, schedules, active QC history, AOI metadata). | Eliminates background chatter from rarely changing collections. |
| **3. 30-Min TTL Static Master Cache** | Load rarely modified reference data (QC parameter templates, feature catalogs, QC categories, RBAC role definitions, category sort maps) once via `get()` and cache in `localStorage` for 30 minutes (explicitly invalidated on admin edits). | **0 database reads** for static masters across reloads within the TTL window. |
| **4. Route-Based Lazy Loading** | Defer loading heavy auxiliary modules (e.g., Supervision/Monitoring logs and QA Statement archives) until the user actually navigates to those routes. | Saves hundreds of reads per session for users who only open the Dashboard or QC forms. |
| **5. Lightweight Public QR Verify Mode** | When loaded with `?verify_qa=<id>` by an unauthenticated visitor, skip the entire app boot and fetch only the target **QA Statement** + its parent **Package** metadata (**2 reads total**). If the user later clicks "Open Full App / Sign In", `resumeDeferredAppBoot()` hydrates the full workspace seamlessly. | Protects production quotas from viral/high-volume public QR code scans. |

---

## 5. Offline Resilience & Versioned PWA Caching

- A dedicated **Service Worker** caches the static application shell (HTML, compiled minified CSS, JavaScript modules, and icons) using an explicit, versioned cache name (e.g., `geoqa-suite-v1.0.0`).
- During every deployment, the cache version string is bumped so returning browsers cleanly purge stale assets and activate the updated bundle without manual cache clearing.
- Local state snapshots allow users to inspect recently loaded views safely during brief connectivity drops, while strict OCC rules prevent conflicting writes upon reconnection.

---

*Previous: [02 — ISO 19157 QA Framework](./02-iso-19157-qa-framework.md) | Next: [04 — Client-Side GIS Engine](./04-client-side-gis-engine.md)*
