import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Outlet } from 'react-router-dom';
import { AuthProvider } from '@/modules/identity/context/AuthContext';
import { HomePage } from '@/modules/discovery/pages/HomePage';
import { BookmarkProvider } from '@/modules/bookmarks/context/BookmarkContext';
import { Navbar } from '@/shared/components/Navbar';
import { Footer } from '@/shared/components/Footer';
import { MobileBottomNav } from '@/shared/components/MobileBottomNav';
import { ProtectedRoute } from '@/shared/components/ProtectedRoute';
import { AdminRoute } from '@/shared/components/AdminRoute';
import { ScrollToTop } from '@/shared/components/ScrollToTop';
import { ErrorBoundary } from '@/shared/components/ErrorBoundary';

// Lazy-loaded routes to minimize initial bundle size and optimize FCP/LCP
const SearchPage = lazy(() =>
  import('@/modules/discovery/pages/SearchPage').then((m) => ({ default: m.SearchPage }))
);
const NearbyPage = lazy(() =>
  import('@/modules/discovery/pages/NearbyPage').then((m) => ({ default: m.NearbyPage }))
);
const PlaceDetailPage = lazy(() =>
  import('@/modules/places/pages/PlaceDetailPage').then((m) => ({ default: m.PlaceDetailPage }))
);
const DealsFeedPage = lazy(() =>
  import('@/modules/social/pages/DealsFeedPage').then((m) => ({ default: m.DealsFeedPage }))
);
const SavedPlacesPage = lazy(() =>
  import('@/modules/bookmarks/pages/SavedPlacesPage').then((m) => ({ default: m.SavedPlacesPage }))
);
const NotFoundPage = lazy(() =>
  import('@/shared/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

const LoginPage = lazy(() => import('@/modules/identity/pages/LoginPage'));
const RegisterPage = lazy(() => import('@/modules/identity/pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('@/modules/identity/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/modules/identity/pages/ResetPasswordPage'));
const ProfilePage = lazy(() => import('@/modules/identity/pages/ProfilePage'));
const OAuthCallbackPage = lazy(() => import('@/modules/identity/pages/OAuthCallbackPage'));
const BusinessCreatePage = lazy(() =>
  import('@/modules/identity/pages/BusinessCreatePage').then((m) => ({ default: m.BusinessCreatePage }))
);
const BusinessDashboardPage = lazy(() =>
  import('@/modules/identity/pages/BusinessDashboardPage').then((m) => ({ default: m.BusinessDashboardPage }))
);
const AdminDashboardPage = lazy(() =>
  import('@/modules/identity/pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);

/**
 * Route Transition Fallback (minimal dark obsidian spinner)
 */
function RouteLoadingFallback() {
  return (
    <div className="min-h-[50vh] flex flex-col items-center justify-center text-[#AAA69C]" aria-live="polite">
      <div className="w-8 h-8 border-2 border-white/20 border-t-white rounded-full animate-spin mb-3" />
      <span className="text-xs font-mono text-[#AAA69C]/60">Loading spot...</span>
    </div>
  );
}

/**
 * Public Layout Wrapper
 * Encapsulates consumer headers, bottom navigation, footers, and bookmarks context.
 * Excludes admin portals so back-office tools have 100% full-screen isolation.
 */
function PublicLayout() {
  return (
    <BookmarkProvider>
      <div className="min-h-screen flex flex-col bg-[#0D0D0C] text-[#F5F2EA] font-sans antialiased selection:bg-white/20 selection:text-white">
        <Navbar />
        <main className="flex-1 pb-16 md:pb-0">
          <ErrorBoundary>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
        <Footer />
        <MobileBottomNav />
      </div>
    </BookmarkProvider>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter
        future={{
          v7_startTransition: true,
          v7_relativeSplatPath: true,
        }}
      >
        <ScrollToTop />
        <AuthProvider>
          <Routes>
            {/* ======================================================== */}
            {/* 1. PUBLIC CONSUMER & MERCHANT ROUTES (Public Layout)     */}
            {/* ======================================================== */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/places" element={<SearchPage />} />
              <Route path="/places/:slug" element={<PlaceDetailPage />} />
              <Route path="/deals" element={<DealsFeedPage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/nearby" element={<NearbyPage />} />
              <Route
                path="/saved"
                element={
                  <ProtectedRoute>
                    <SavedPlacesPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/signup" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile/businesses/create"
                element={
                  <ProtectedRoute>
                    <BusinessCreatePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile/businesses/:id"
                element={
                  <ProtectedRoute>
                    <BusinessDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile/businesses/:id/edit"
                element={
                  <ProtectedRoute>
                    <BusinessDashboardPage defaultTab="info" />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            {/* ======================================================== */}
            {/* 2. DEDICATED ADMIN BACK-OFFICE (100% Isolated Layout)    */}
            {/* ======================================================== */}
            <Route
              path="/admin"
              element={
                <AdminRoute>
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <AdminDashboardPage />
                  </Suspense>
                </AdminRoute>
              }
            />
            <Route
              path="/admin/verifications"
              element={
                <AdminRoute>
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <AdminDashboardPage />
                  </Suspense>
                </AdminRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
