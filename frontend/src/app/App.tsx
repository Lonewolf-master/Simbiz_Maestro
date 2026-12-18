import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '../components/Toast.tsx'
import { AuthProvider, RequireAuth, RequireVendor } from './auth.tsx'
import { AppShell } from './AppShell.tsx'
import { HomePage } from '../features/discovery/HomePage.tsx'
import { ExplorePage } from '../features/discovery/ExplorePage.tsx'
import { SearchPage } from '../features/discovery/SearchPage.tsx'
import { SavedPage } from '../features/discovery/SavedPage.tsx'
import { CategoryPage } from '../features/catalogue/CategoryPage.tsx'
import { ProductPage } from '../features/catalogue/ProductPage.tsx'
import { StorePage } from '../features/catalogue/StorePage.tsx'
import { SignInPage, SignUpPage, ForgotPasswordPage, ResetPasswordPage } from '../features/auth/AuthPages.tsx'
import { AccountPage } from '../features/auth/AccountPage.tsx'
import { VendorOnboardingPage, VendorStudioPage } from '../features/vendor/VendorPages.tsx'
import { NotFoundPage } from './pages/NotFoundPage.tsx'

function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<HomePage />} />
              <Route path="explore" element={<ExplorePage />} />
              <Route path="category/:slug" element={<CategoryPage />} />
              <Route path="product/:slug" element={<ProductPage />} />
              <Route path="store/:slug" element={<StorePage />} />
              <Route path="search" element={<SearchPage />} />
              <Route path="saved" element={<RequireAuth><SavedPage /></RequireAuth>} />
              <Route path="account" element={<RequireAuth><AccountPage /></RequireAuth>} />
              <Route path="vendor/onboarding" element={<VendorOnboardingPage />} />
              <Route path="vendor/*" element={<RequireVendor><VendorStudioPage /></RequireVendor>} />
              <Route path="auth/sign-in" element={<SignInPage />} />
              <Route path="auth/sign-up" element={<SignUpPage />} />
              <Route path="auth/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="auth/reset-password" element={<ResetPasswordPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  )
}

export default App
