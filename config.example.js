/**
 * GeoQA Suite — Sanitized Configuration Template
 *
 * Copy this file to `config.local.js` (gitignored) and populate it with
 * your own project credentials and organization branding.
 * NEVER commit real API keys, private emails, or production bucket names.
 */

export const APP_CONFIG = {
  // Organization & White-Label Branding
  branding: {
    appName: "GeoQA Suite",
    appSubtitle: "Enterprise Geospatial Quality Assurance Platform",
    organizationName: "Example National Mapping Agency",
    divisionName: "Directorate of Topographic Mapping",
    addressLines: [
      "100 Cartography Boulevard, Science Park",
      "Capital City, 10000",
      "Phone: +00 000 000 0000 | Web: https://example.org"
    ],
    contactEmail: "contact@example.com",
    productionOrigin: "https://your-geoqa-domain.example.com",
    logoLightPath: "./assets/logo-light.png",
    logoDarkPath: "./assets/logo-dark.png"
  },

  // Default Spatial Reference & Quality Standards
  standards: {
    defaultCrsCode: "WGS 84",
    defaultCrsSpace: "EPSG:4326",
    metadataStandardTitle: "ISO 19115-3:2016 / ISO 19157-2",
    metadataStandardEdition: "2016",
    defaultLanguage: "eng",
    defaultCountryCode: "US",
    minThematicOverallAccuracyPct: 85
  },

  // Serverless Cloud Backend (e.g., Firebase v10+ Modular SDK)
  firebase: {
    apiKey: "YOUR_FIREBASE_API_KEY",
    authDomain: "your-project-id.firebaseapp.com",
    projectId: "your-project-id",
    storageBucket: "your-project-id.firebasestorage.app",
    messagingSenderId: "000000000000",
    appId: "1:000000000000:web:0000000000000000000000"
  },

  // Optional OAuth Client ID for explicit account selection
  oauth: {
    googleClientId: "000000000000-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx.apps.googleusercontent.com"
  },

  // Client-Side Performance & Quota Tuning
  performance: {
    staticMasterCacheTtlMs: 30 * 60 * 1000, // 30 minutes
    initialSnapshotTimeoutMs: 4000,
    writeCircuitBreakerDuplicateMs: 3000,
    writeCircuitBreakerMaxPer15s: 20,
    maxConcurrentSpatialUploads: 4
  }
};
