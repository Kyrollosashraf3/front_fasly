import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The API lives on the FastAPI server (port 9001 - back_fasly settings.PORT and
// START_Fasly.bat). In dev we proxy the handful of route prefixes it exposes
// so the browser stays same-origin and CORS never enters the picture.
// Anything else (VITE_API_BASE) is for prod.
const API_TARGET = process.env.VITE_API_TARGET || 'http://127.0.0.1:9001'

// Person + assignment architecture: the backend exposes /persons and
// /user-assignments; /boys and /teachers no longer exist.
const apiPrefixes = [
  '/auth',
  '/persons',
  '/user-assignments',
  '/roles',
  '/classes',
  '/attendance',
  '/follow-ups',
  '/teacher-checks',
  '/groups',
  '/teams',
  '/team-members',
  '/dashboard',
  '/trips',
  '/trip-attendance',
  '/subscriptions',
  '/tasks',
  '/task-values',
  '/notifications',
  '/churches',
  '/locations',
  '/seed',
  // Confession appointments + teaching aids.
  '/visit-fathers',
  '/visit-slots',
  '/visit-requests',
  '/visits',
  '/inventory',
  // Class plan + lesson library (الفقرات وتوزيعاتها).
  '/lessons',
  '/lesson-types',
  '/lesson-assigns',
  '/plan',
  '/missions',
  // SaaS packages + subscriptions, service years / promotions, «مراجع».
  '/saas',
  '/service-years',
  '/promotions',
  '/reference-folders',
  // Wallet, boy account, face recognition and stored images.
  '/wallet',
  '/boy',
  '/face',
  '/images',
]

const proxy = Object.fromEntries(
  apiPrefixes.map((p) => [p, { target: API_TARGET, changeOrigin: true }]),
)

export default defineConfig({
  plugins: [react()],
  // The SPA is served from its own origin (vite dev :5173 / any static host);
  // the hash router never changes the document URL, so '/' is always the root.
  base: '/',
  server: {
    port: 5173,
    proxy,
  },
  preview: {
    port: 5174,
    proxy,
  },
  build: {
    // Standalone frontend - output stays inside front_fasly (dist/).
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
})
