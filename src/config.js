/**
 * Centralized API configuration.
 *
 * Production: the API lives on api.socraseek.com (same registrable domain as the frontend, so
 * the HttpOnly session cookies are first-party and work in Safari).
 * Development: the Vite proxy forwards /api -> the Rust backend (no path rewriting, the backend
 * already serves everything under /api/v1).
 */
export const API_ORIGIN = import.meta.env.DEV
  ? '' // same-origin through the Vite proxy
  : import.meta.env.VITE_API_ORIGIN || 'https://api.socraseek.com'

export const API_URL = `${API_ORIGIN}/api/v1`
