import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const routes = [
  {
    path: '/',
    name: 'Home',
    component: () => import('@/views/HomeView.vue'),
  },
  {
    path: '/dashboard',
    name: 'Dashboard',
    component: () => import('@/views/DashboardView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/profile',
    name: 'Profile',
    component: () => import('@/views/UserProfile.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/components/LoginForm.vue'),
    meta: { requiresGuest: true },
  },
  {
    path: '/register',
    name: 'Register',
    component: () => import('@/components/RegisterForm.vue'),
    meta: { requiresGuest: true },
  },
  {
    path: '/pricing',
    name: 'Pricing',
    component: () => import('@/views/PricingView.vue'),
  },
  {
    path: '/forgot-password',
    name: 'PasswordResetRequest',
    component: () => import('@/components/PasswordResetRequest.vue'),
    meta: { requiresGuest: true },
  },
  { path: '/password-reset', redirect: '/forgot-password' },
  {
    // Link in the reset e-mail: /reset-password?token=...
    path: '/reset-password',
    name: 'PasswordResetConfirm',
    component: () => import('@/components/PasswordResetConfirm.vue'),
  },
  {
    path: '/verify-email-prompt',
    name: 'EmailVerificationPrompt',
    component: () => import('@/components/EmailVerificationPrompt.vue'),
    meta: { requiresGuest: true },
  },
  {
    // Link in the verification e-mail: /verify-email?token=...
    path: '/verify-email',
    name: 'EmailVerification',
    component: () => import('@/components/EmailVerification.vue'),
  },
  { path: '/resend-verification', redirect: '/verify-email-prompt' },
  {
    path: '/upload',
    name: 'FileUpload',
    component: () => import('@/components/FileUpload.vue'),
    meta: { requiresAuth: true },
  },
  { path: '/documents', redirect: '/dashboard' },
  {
    path: '/sets/:id',
    name: 'Set',
    component: () => import('@/views/SetView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/sets/:id/study',
    name: 'Study',
    component: () => import('@/views/StudyView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/sets/:id/test',
    name: 'Test',
    component: () => import('@/views/TestView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/sets/:id/voice',
    name: 'Voice',
    component: () => import('@/views/VoiceView.vue'),
    meta: { requiresAuth: true },
  },
  { path: '/quiz/:id', redirect: (to) => `/sets/${to.params.id}/test` },
  { path: '/flashcards/:id', redirect: (to) => `/sets/${to.params.id}/study` },
  {
    path: '/payment/success',
    name: 'PaymentSuccess',
    component: () => import('@/views/PaymentSuccess.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/browse',
    name: 'Browse',
    component: () => import('@/views/BrowseDocumentsView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/admin',
    name: 'Admin',
    component: () => import('@/views/AdminView.vue'),
    meta: { requiresAuth: true, requiresAdmin: true },
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  // Wait for the first /auth/me so a page refresh does not bounce a logged-in user to /login.
  if (!auth.authReady) await auth.initializeAuth()

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { path: '/login', query: { next: to.fullPath } }
  }
  // The server enforces this too (403); this only keeps non-admins from seeing an empty page.
  if (to.meta.requiresAdmin && !auth.user?.is_admin) {
    return { path: '/dashboard' }
  }
  if (to.meta.requiresGuest && auth.isAuthenticated) {
    return { path: '/dashboard' }
  }
  return true
})

export default router