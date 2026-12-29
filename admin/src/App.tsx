import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { PreferencesProvider, SessionProvider } from './lib/providers.tsx'
import { createQueryClient } from './lib/query.ts'
import { PERMISSIONS, useCan, useSession } from './lib/session.ts'
import { ToastProvider } from './components/ToastProvider.tsx'
import { Empty, Loading } from './components/ui.tsx'
import { SignInPage } from './auth/SignInPage.tsx'
import { ActivatePage, ForgotPasswordPage } from './auth/RecoveryPages.tsx'
import { Shell } from './shell/Shell.tsx'
import { Wordmark } from '@simbiz/ui-theme/wordmark'

const OverviewPage = lazy(() => import('./pages/OverviewPage.tsx'))
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage.tsx'))
const UsersPage = lazy(() => import('./pages/UsersPage.tsx'))
const UserDetailPage = lazy(() => import('./pages/UserDetailPage.tsx'))
const StaffPage = lazy(() => import('./pages/StaffPage.tsx'))
const ReportsPage = lazy(() => import('./pages/ReportsPage.tsx'))
const MediaPage = lazy(() => import('./pages/MediaPage.tsx'))
const SecurityPage = lazy(() => import('./pages/SecurityPage.tsx'))
const AuditPage = lazy(() => import('./pages/AuditPage.tsx'))
const StoresPage = lazy(() => import('./pages/StoresPage.tsx'))
const CataloguePage = lazy(() => import('./pages/CataloguePage.tsx'))
const SettingsPage = lazy(() => import('./pages/SettingsPage.tsx'))
const AppearancePage = lazy(() => import('./pages/AppearancePage.tsx'))
const AccountPage = lazy(() => import('./pages/AccountPage.tsx'))
const ComingSoonPage = lazy(() => import('./pages/ComingSoonPage.tsx'))

function Page({ children, permission }: { children: ReactNode; permission?: string }) {
  const can = useCan()
  if (permission !== undefined && !can(permission)) {
    return (
      <Empty icon="lock" title="You don’t have access to this page">
        Your role does not include it. Ask the Super Admin if you need it.
      </Empty>
    )
  }
  return <Suspense fallback={<Loading rows={6} />}>{children}</Suspense>
}

function Home() {
  const can = useCan()
  return can(PERMISSIONS.analytics) ? <Page><OverviewPage /></Page> : <Navigate to="/account" replace />
}

function SignedInRoutes() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Home />} />
        <Route path="analytics" element={<Page permission={PERMISSIONS.analytics}><AnalyticsPage /></Page>} />
        <Route path="users" element={<Page permission={PERMISSIONS.usersView}><UsersPage /></Page>} />
        <Route path="users/:id" element={<Page permission={PERMISSIONS.usersView}><UserDetailPage /></Page>} />
        <Route path="staff" element={<Page permission={PERMISSIONS.staff}><StaffPage /></Page>} />
        <Route path="reports" element={<Page permission={PERMISSIONS.moderation}><ReportsPage /></Page>} />
        <Route path="media" element={<Page permission={PERMISSIONS.media}><MediaPage /></Page>} />
        <Route path="security" element={<Page permission={PERMISSIONS.security}><SecurityPage /></Page>} />
        <Route path="audit" element={<Page permission={PERMISSIONS.audit}><AuditPage /></Page>} />
        <Route path="stores" element={<Page permission={PERMISSIONS.stores}><StoresPage /></Page>} />
        <Route path="catalogue" element={<Page permission={PERMISSIONS.catalogue}><CataloguePage /></Page>} />
        <Route path="settings" element={<Page permission={PERMISSIONS.config}><SettingsPage /></Page>} />
        <Route path="ambassadors" element={<Page permission={PERMISSIONS.staff}><ComingSoonPage /></Page>} />
        <Route path="appearance" element={<Page><AppearancePage /></Page>} />
        <Route path="account" element={<Page><AccountPage /></Page>} />
        <Route path="sign-in" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Empty icon="search" title="Page not found">Check the address or use the menu.</Empty>} />
      </Route>
    </Routes>
  )
}

function SignedOutRoutes() {
  const location = useLocation()
  return (
    <Routes>
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/activate" element={<ActivatePage />} />
      <Route path="*" element={<Navigate to="/sign-in" replace state={location.state} />} />
    </Routes>
  )
}

function Routing({ onSignedOut }: { onSignedOut: () => void }) {
  const { state } = useSession()
  const signedOut = state.status === 'signed_out'
  // Nothing loaded for one person stays in memory for the next.
  useEffect(() => {
    if (signedOut) onSignedOut()
  }, [signedOut, onSignedOut])
  if (state.status === 'loading') {
    return (
      <div className="boot" role="status">
        <Wordmark className="boot__mark" />
        <span className="visually-hidden">Loading the admin portal…</span>
      </div>
    )
  }
  return state.status === 'signed_in' ? <SignedInRoutes /> : <SignedOutRoutes />
}

export default function App() {
  const [queryClient] = useState(createQueryClient)
  const clearData = useCallback(() => queryClient.clear(), [queryClient])
  return (
    <PreferencesProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <SessionProvider>
            <BrowserRouter>
              <Routing onSignedOut={clearData} />
            </BrowserRouter>
          </SessionProvider>
        </ToastProvider>
      </QueryClientProvider>
    </PreferencesProvider>
  )
}
