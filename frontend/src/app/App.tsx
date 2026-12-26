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
import { ReelsPage } from '../features/discovery/ReelsPage.tsx'
import { SearchPage } from '../features/discovery/SearchPage.tsx'
import { SavedPage } from '../features/discovery/SavedPage.tsx'
import { CategoryPage } from '../features/catalogue/CategoryPage.tsx'
import { ProductPage } from '../features/catalogue/ProductPage.tsx'
import { StorePage } from '../features/catalogue/StorePage.tsx'
import { SignInPage, SignUpPage, ForgotPasswordPage, ResetPasswordPage } from '../features/auth/AuthPages.tsx'
import { AccountPage } from '../features/auth/AccountPage.tsx'
import { PostComposerPage, StatusComposerPage } from '../features/social/ComposerPages.tsx'
import { StatusViewerPage } from '../features/social/StatusViewerPage.tsx'
import { VendorOnboardingPage } from '../features/vendor/VendorPages.tsx'
import { StudioLayout } from '../features/vendor/StudioLayout.tsx'
import { StudioOverviewPage } from '../features/vendor/StudioOverviewPage.tsx'
import { StudioStoresPage } from '../features/vendor/StudioStoresPage.tsx'
import { StudioPostsPage } from '../features/vendor/StudioPostsPage.tsx'
import { StoreManagePage } from '../features/vendor/StoreManagePage.tsx'
import { ProductsPage } from '../features/vendor/ProductsPage.tsx'
import { ProductFormPage } from '../features/vendor/ProductFormPage.tsx'
import { TaxonomyAdminPage } from '../features/admin/TaxonomyAdminPage.tsx'
import { NotFoundPage } from './pages/NotFoundPage.tsx'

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
                  <Route path="auth/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="auth/reset-password" element={<ResetPasswordPage />} />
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
                    <Route path="reels" element={<ReelsPage />} />
                    <Route path="status/:storeId" element={<StatusViewerPage />} />
                    <Route path="notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
                    <Route path="saved" element={<RequireAuth><SavedPage /></RequireAuth>} />
                    <Route path="account" element={<RequireAuth><AccountPage /></RequireAuth>} />
                    <Route path="create/post" element={<RequireAuth><PostComposerPage /></RequireAuth>} />
                    <Route path="create/status" element={<RequireAuth><StatusComposerPage /></RequireAuth>} />
                    <Route path="vendor/onboarding" element={<VendorOnboardingPage />} />
                    <Route path="vendor" element={<RequireVendor><StudioLayout /></RequireVendor>}>
                      <Route index element={<StudioOverviewPage />} />
                      <Route path="stores" element={<StudioStoresPage />} />
                      <Route path="stores/:storeId" element={<StoreManagePage />} />
                      <Route path="stores/:storeId/products" element={<ProductsPage />} />
                      <Route path="products" element={<ProductsPage />} />
                      <Route path="products/new" element={<ProductFormPage />} />
                      <Route path="products/:productId" element={<ProductFormPage />} />
                      <Route path="posts" element={<StudioPostsPage />} />
                    </Route>
                    <Route path="admin/categories" element={<TaxonomyAdminPage />} />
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
