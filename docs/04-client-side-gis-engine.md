# 04 — Client-Side GIS Engine

National-scale mapping programs track **thousands to tens of thousands of individual map sheet polygons** across multiple scales (e.g., 1:5,000 index grids covering entire provinces). Traditional web GIS architectures require maintaining dedicated servers (GeoServer, ArcGIS Enterprise, PostGIS, vector tile pipelines) just to display AOI boundaries and select map sheets for QC evaluation.

GeoQA Suite eliminates that server tier with a **Zero-Backend Client-Side GIS Engine** engineered for smooth interactive performance directly inside a standard desktop or tablet browser.

---

## 1. Ingestion & Normalization Pipeline

Users can upload Area of Interest (AOI) and map-sheet index grids directly from the browser as:
- **Shapefile ZIP archives** (`.zip` containing `.shp`, `.shx`, `.dbf`, `.prj`)
- **GeoJSON** (`.geojson` / `.json`)

```mermaid
flowchart LR
    UP["Upload SHP ZIP\nor GeoJSON"] --> PARSE["Client-Side Parse\n& CRS Check (EPSG:4326)"]
    PARSE --> NORM["Schema Normalization\n(Sheet ID, BBox, Area)"]
    NORM --> LOD1["Async LOD 1\nDissolve & Simplify"]
    NORM --> GZIP["Lossless Gzip\nCompression"]
    LOD1 --> STORE["Object Storage\n(Immutable Revisioned Path)"]
    GZIP --> STORE
    STORE --> META["NoSQL Spatial Metadata\n(Revision, Counts, BBox)"]
```

- **Coordinate Reference System:** All spatial layers are standardized to **WGS 84 (`EPSG:4326`)** for interoperable storage and ISO 19115-3 bounding-box extraction, then pre-projected in memory to **Web Mercator (`EPSG:3857`)** for fast canvas rendering.
- **Zero-Server Parsing:** Parsing, geometry validation, and attribute extraction occur entirely within the browser session; raw files are never sent to an intermediate compute server.

---

## 2. Two-Tier Level-of-Detail (LOD) Rendering

To prevent browser frame drops when viewing national or provincial extents while keeping full geometric fidelity when zoomed into individual map sheets, GeoQA Suite separates rendering into two complementary tiers:

### 2.1 LOD 1 — Async Non-Blocking Dissolved Footprint
- At low zoom levels (regional/national overview), rendering 10,000+ tiny adjacent sheet borders creates visual clutter and wasted draw calls.
- Upon upload, an **asynchronous, non-blocking dissolve worker/chunked loop** yields control back to the main thread periodically so the UI remains responsive and displays a live progress indicator.
- **Optimizations:**
  - **BBox Disjoint Fast-Path:** Skips expensive polygon union operations when two candidate bounding boxes do not intersect.
  - **Douglas-Peucker Simplification:** Reduces vertex counts while preserving macroscopic administrative/AOI silhouettes.
  - **Sliver Cleanup:** Removes microscopic degenerate rings and topological artifacts left behind by slightly misaligned source grids.

### 2.2 LOD 2 — Fast Viewport-Culled HTML5 Canvas
- At medium-to-high zoom levels, standard DOM-based SVG overlays degrade rapidly beyond a few hundred polygons.
- GeoQA Suite renders active map-sheet grids on a **high-DPI HTML5 Canvas** with:
  - **Web Mercator Pre-Projection:** Coordinates are projected once on load into flat typed/numeric arrays (`[x0, y0, x1, y1, ...]`), avoiding repetitive trigonometric `Math.log`/`Math.tan` calls during pan and zoom.
  - **Viewport Frustum Culling:** Every feature caches its pre-computed `[minX, minY, maxX, maxY]` bounding box; features outside the current map viewport are skipped in constant time before issuing any canvas path call.
  - **Batched Draw Calls by Status Style:** Visible features sharing the same fill/stroke style (e.g., *Passed*, *Needs Revision*, *In Review*, *Pending*, *Selected*) are grouped into a single `beginPath()` → multiple `moveTo`/`lineTo` → single `fill()` / `stroke()` pass, minimizing GPU/CPU state changes.

---

## 3. 64×64 Spatial Grid Index (O(1) Hit-Testing)

Hover tooltips, click selection, box selection, and lasso selection must respond in **under 16 ms** (60 FPS) even when 20,000 sheets are loaded.

- **Index Construction:** The layer's overall projected bounding box is subdivided into a uniform **64 × 64 grid** (4,096 cells). Each feature is registered into the list of grid cells overlapped by its bounding box.
- **Query Time:** On `mousemove` or `click`, the cursor's `(x, y)` coordinate maps directly to a single grid cell index via integer division—**O(1) lookup**. Only the handful of polygons inside that cell undergo exact point-in-polygon (ray-casting) testing.
- **Zero External Index Bloat:** The grid index is tiny, builds in milliseconds, and requires no heavy R-tree serialization.

---

## 4. Interactive Selection Tools

When creating a QC submission batch or inspecting QA results, users can select map sheets using:
1. **Single Click / Toggle** — Add or remove individual sheets.
2. **Box Select (Marquee)** — Drag a rectangular bounding box to select all intersecting sheets.
3. **Lasso Select (Freehand Polygon)** — Draw an arbitrary polygon to capture irregular corridors or coastal clusters.
4. **Attribute Filter & Bulk Paste** — Filter by sheet ID, region, or status, or paste a list of sheet IDs directly from a spreadsheet.

---

## 5. Immutable Revisioned Lossless Storage & Lazy Loading

Storing GeoJSON inside NoSQL documents quickly hits document size limits and inflates database read/bandwidth costs. Instead, GeoQA Suite stores spatial payloads in **Cloud Object Storage** using an immutable, revisioned strategy:

- **Lossless Gzip Compression:** Full-precision GeoJSON (LOD 2) and simplified footprints (LOD 1) are compressed with **Gzip** in the browser prior to upload, typically achieving **75–90% payload size reduction** without altering a single coordinate digit.
- **Immutable Revisioned Paths:** Every upload writes to a unique revision path (e.g., `spatial/{packageId}/{layerId}/v{rev}/data.geojson.gz`) with HTTP header `Cache-Control: public, max-age=31536000, immutable`.
  - CDN edge nodes and browser caches serve subsequent loads with **zero re-validation latency**.
  - Older revisions are never overwritten in place, preventing race conditions and stale-cache corruption.
- **4-Way Parallel Upload:** Multi-part or multi-layer uploads execute with bounded concurrency (**4 parallel streams**) to maximize throughput without saturating the browser's network queue or triggering transient failures.
- **Spatial-Filtered Lazy Loading:** On initial load, only lightweight spatial metadata (bounding box, sheet count, revision URL) is read from the NoSQL database. Full LOD 2 Gzip geometry is downloaded **on demand** only when a user opens the corresponding package/layer or zooms into its bounding box.

---

*Previous: [03 — System Architecture](./03-system-architecture.md) | Next: [05 — Data Model & RBAC](./05-data-model-and-rbac.md)*
