import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { ToastProvider } from '../components/Toast.tsx'
import { AuthProvider, RequireAuth, RequireVendor } from './auth.tsx'
import { PreferencesProvider, QueryProvider } from './providers.tsx'
import { VendorProvider } from './VendorProvider.tsx'
import { AppShell } from './AppShell.tsx'
import { HomePage } from '../features/discovery/HomePage.tsx'
import { ExplorePage } from '../features/discovery/ExplorePage.tsx'
import { UpdatesPage } from '../features/discovery/UpdatesPage.tsx'
import { NotificationsPage } from '../features/discovery/NotificationsPage.tsx'
import { SearchPage } from '../features/discovery/SearchPage.tsx'
import { SavedPage } from '../features/discovery/SavedPage.tsx'
import { CategoryPage } from '../features/catalogue/CategoryPage.tsx'
import { ProductPage } from '../features/catalogue/ProductPage.tsx'
import { StorePage } from '../features/catalogue/StorePage.tsx'
import { SignInPage, SignUpPage } from '../features/auth/AuthPages.tsx'
import { NotFoundPage } from './pages/NotFoundPage.tsx'
import { LoadingBlock } from '../components/Feedback.tsx'

/* Route-level code splitting: studio, settings, composers and admin load on
   demand so the first paint of Home/Explore ships a smaller bundle. */
// Reels is a full-screen media feed few visits start on: load its code on demand.
const ReelsPage = lazy(() => import('../features/discovery/ReelsPage.tsx').then((m) => ({ default: m.ReelsPage })))
const AccountPage = lazy(() => import('../features/auth/AccountPage.tsx').then((m) => ({ default: m.AccountPage })))
const PostComposerPage = lazy(() => import('../features/social/ComposerPages.tsx').then((m) => ({ default: m.PostComposerPage })))
const StatusComposerPage = lazy(() => import('../features/social/ComposerPages.tsx').then((m) => ({ default: m.StatusComposerPage })))
const StatusViewerPage = lazy(() => import('../features/social/StatusViewerPage.tsx').then((m) => ({ default: m.StatusViewerPage })))
const VendorOnboardingPage = lazy(() => import('../features/vendor/VendorPages.tsx').then((m) => ({ default: m.VendorOnboardingPage })))
const StudioLayout = lazy(() => import('../features/vendor/StudioLayout.tsx').then((m) => ({ default: m.StudioLayout })))
const StudioOverviewPage = lazy(() => import('../features/vendor/StudioOverviewPage.tsx').then((m) => ({ default: m.StudioOverviewPage })))
const StudioStoresPage = lazy(() => import('../features/vendor/StudioStoresPage.tsx').then((m) => ({ default: m.StudioStoresPage })))
const StudioPostsPage = lazy(() => import('../features/vendor/StudioPostsPage.tsx').then((m) => ({ default: m.StudioPostsPage })))
const StoreManagePage = lazy(() => import('../features/vendor/StoreManagePage.tsx').then((m) => ({ default: m.StoreManagePage })))
const ProductsPage = lazy(() => import('../features/vendor/ProductsPage.tsx').then((m) => ({ default: m.ProductsPage })))
const ProductFormPage = lazy(() => import('../features/vendor/ProductFormPage.tsx').then((m) => ({ default: m.ProductFormPage })))
const ForgotPasswordPage = lazy(() => import('../features/auth/RecoveryPages.tsx').then((m) => ({ default: m.ForgotPasswordPage })))
const ActivateAccountPage = lazy(() => import('../features/auth/RecoveryPages.tsx').then((m) => ({ default: m.ActivateAccountPage })))
const GoogleConfirmPage = lazy(() => import('../features/auth/GoogleConfirmPage.tsx').then((m) => ({ default: m.GoogleConfirmPage })))
const VerifyEmailPage = lazy(() => import('../features/auth/EmailVerification.tsx').then((m) => ({ default: m.VerifyEmailPage })))

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<LoadingBlock />}>{children}</Suspense>
}

/** Legacy plural links (old notifications, shared URLs) → canonical routes. */
function LegacyRedirect({ to }: { to: 'product' | 'store' }) {
  const { slug = '' } = useParams()
  return <Navigate to={`/${to}/${slug}`} replace />
}

function App() {
  return (
    <PreferencesProvider>
      <QueryProvider>
        <ToastProvider>
          <AuthProvider>
            <VendorProvider>
              <BrowserRouter>
                <Routes>
                  {/* Auth is intentionally outside the application shell: these are focused,
                      standalone entry screens and must not inherit product navigation. */}
                  <Route path="auth/sign-in" element={<SignInPage />} />
                  <Route path="auth/sign-up" element={<SignUpPage />} />
                  <Route path="auth/forgot-password" element={<Lazy><ForgotPasswordPage /></Lazy>} />
                  {/* Reset links are no longer sent (codes replaced them); old links land on the code flow. */}
                  <Route path="auth/reset-password" element={<Navigate to="/auth/forgot-password" replace />} />
                  <Route path="auth/activate" element={<Lazy><ActivateAccountPage /></Lazy>} />
                  <Route path="auth/google/confirm" element={<Lazy><GoogleConfirmPage /></Lazy>} />
                  <Route path="auth/verify-email" element={<Lazy><VerifyEmailPage /></Lazy>} />
                  <Route element={<AppShell />}>
                    <Route index element={<HomePage />} />
                    <Route path="explore" element={<ExplorePage />} />
                    <Route path="category/:slug" element={<CategoryPage />} />
                    <Route path="product/:slug" element={<ProductPage />} />
                    <Route path="products/:slug" element={<LegacyRedirect to="product" />} />
                    <Route path="store/:slug" element={<StorePage />} />
                    <Route path="stores/:slug" element={<LegacyRedirect to="store" />} />
                    <Route path="search" element={<SearchPage />} />
                    <Route path="updates" element={<UpdatesPage />} />
                    <Route path="reels" element={<Lazy><ReelsPage /></Lazy>} />
                    <Route path="status/:storeId" element={<Lazy><StatusViewerPage /></Lazy>} />
                    <Route path="notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
                    <Route path="saved" element={<RequireAuth><SavedPage /></RequireAuth>} />
                    <Route path="account" element={<RequireAuth><Lazy><AccountPage /></Lazy></RequireAuth>} />
                    <Route path="create/post" element={<RequireAuth><Lazy><PostComposerPage /></Lazy></RequireAuth>} />
                    <Route path="create/status" element={<RequireAuth><Lazy><StatusComposerPage /></Lazy></RequireAuth>} />
                    <Route path="vendor/onboarding" element={<Lazy><VendorOnboardingPage /></Lazy>} />
                    <Route path="vendor" element={<RequireVendor><Lazy><StudioLayout /></Lazy></RequireVendor>}>
                      <Route index element={<Lazy><StudioOverviewPage /></Lazy>} />
                      <Route path="stores" element={<Lazy><StudioStoresPage /></Lazy>} />
                      <Route path="stores/:storeId" element={<Lazy><StoreManagePage /></Lazy>} />
                      <Route path="stores/:storeId/products" element={<Lazy><ProductsPage /></Lazy>} />
                      <Route path="products" element={<Lazy><ProductsPage /></Lazy>} />
                      <Route path="products/new" element={<Lazy><ProductFormPage /></Lazy>} />
                      <Route path="products/:productId" element={<Lazy><ProductFormPage /></Lazy>} />
                      <Route path="posts" element={<Lazy><StudioPostsPage /></Lazy>} />
                    </Route>
                    <Route path="*" element={<NotFoundPage />} />
                  </Route>
                </Routes>
              </BrowserRouter>
            </VendorProvider>
          </AuthProvider>
        </ToastProvider>
      </QueryProvider>
    </PreferencesProvider>
  )
}

export default App
