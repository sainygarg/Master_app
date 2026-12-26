import React, { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { UnifiedAuthProvider, useUnifiedAuth } from './core/auth/UnifiedAuthContext';
import { ToastAlertProvider } from './core/context/ToastAlertContext';
import { ThemeProvider } from './core/context/ThemeContext';
import { STAGES } from './Systems/order-to-delivery/types/stages';
import {
  ALL_CHECKLIST_PAGE_IDS,
  ALL_PAGE_IDS,
  ALL_PURCHASE_PAGE_IDS,
  canUserAccessChecklistPage,
  canUserAccessPage,
  canUserAccessPurchasePage,
  canUserAccessStage,
  isApexAdmin
} from './Systems/order-to-delivery/utils/userAuthService';
import MasterShell from './core/layout/MasterShell';
import { LoginPage } from './Systems/order-to-delivery/components/LoginPage';
const PublicEnquiry = lazy(() => import('./Systems/Hr.System/src/pages/PublicEnquiry'));
const PublicJoining = lazy(() => import('./Systems/Hr.System/src/pages/PublicJoining'));

const loadDashboard = () => import('./core/pages/MasterExecutiveDashboard');
const loadProfile = () => import('./core/pages/ProfilePage');
const loadPC = () => import('./Systems/pc/ProductionControlView');
const loadKarigarReport = () => import('./Systems/karigar-report/KarigarReportView');
const loadPurchase = () => import('./Systems/purchase/PurchaseApp');
const loadWhatsApp = () => import('./Systems/whatsapp/WhatsAppApp');
const loadHr = () => import('./Systems/Hr.System/src/App');
const loadOTD = () => import('./Systems/order-to-delivery/OrderToDeliveryApp');
const loadChecklist = () => import('./Systems/checklist-delegation/ChecklistDelegationApp');

const MasterExecutiveDashboard = lazy(loadDashboard);
const ProfilePage = lazy(loadProfile);
const ProductionControlView = lazy(loadPC);
const KarigarReportView = lazy(loadKarigarReport);
const PurchaseApp = lazy(loadPurchase);
const WhatsAppApp = lazy(loadWhatsApp);
const HrApp = lazy(loadHr);
const OrderToDeliveryApp = lazy(loadOTD);
const ChecklistDelegationApp = lazy(loadChecklist);

function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[400px]">
      <div className="w-7 h-7 border-3 border-[#DECDB8] border-t-[#5B172E] rounded-full animate-spin" />
    </div>
  );
}

export function getDefaultLandingRoute(user) {
  if (!user) return '/login';
  if (isApexAdmin(user)) return '/dashboard';
  if (canUserAccessPage(user, 'dashboard')) return '/dashboard';

  // Check first allowed checklist page
  const allowedChecklist = ALL_CHECKLIST_PAGE_IDS.find((p) => canUserAccessChecklistPage(user, p.id));
  if (allowedChecklist) return allowedChecklist.id;

  // Check PC
  if (canUserAccessPage(user, 'pc')) return '/pc';

  // Check Karigar Report
  if (canUserAccessPage(user, 'karigar-report')) return '/karigar-report';

  // Check Order to Delivery
  if (canUserAccessPage(user, 'orders')) return '/order-to-delivery/orders';
  if (canUserAccessPage(user, 'design-sheet')) return '/order-to-delivery/design-sheet';
  const allowedStage = STAGES.find((s) => canUserAccessStage(user, s.id));
  if (allowedStage) return `/order-to-delivery/stages/${allowedStage.id}`;

  // Check Purchase
  const allowedPurchase = ALL_PURCHASE_PAGE_IDS.find((p) => canUserAccessPurchasePage(user, p.id));
  if (allowedPurchase) return allowedPurchase.id;

  // Check Settings
  if (canUserAccessPage(user, 'settings')) return '/settings';

  return '/no-access';
}

// Reusable RBAC ProtectedRoute component
export function ProtectedRoute({ children, requiredPageId, requiredStageId, requiredChecklistPageId }) {
  const { isAuthenticated, user } = useUnifiedAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const defaultLanding = getDefaultLandingRoute(user);

  if (requiredPageId && !isApexAdmin(user) && !canUserAccessPage(user, requiredPageId)) {
    return <Navigate to={defaultLanding} replace />;
  }

  if (requiredStageId && !isApexAdmin(user) && !canUserAccessStage(user, requiredStageId)) {
    return <Navigate to={defaultLanding} replace />;
  }

  if (requiredChecklistPageId && !isApexAdmin(user) && !canUserAccessChecklistPage(user, requiredChecklistPageId)) {
    return <Navigate to={defaultLanding} replace />;
  }

  return children;
}

// The checklist app declares absolute routes (/checklist/...), so it must be
// mounted at the router root; a "/checklist/*" parent would strip the prefix and
// make every page fall through to its "/checklist/*" redirect (blank page).
const CHECKLIST_PREFIXES = ['/checklist'];
function ChecklistGate() {
  const { pathname } = useLocation();
  const isChecklist = CHECKLIST_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'));
  return isChecklist ? <ChecklistDelegationApp /> : <Navigate to="/dashboard" replace />;
}

function AppRoutes() {
  const { isAuthenticated, user, login, logout } = useUnifiedAuth();
  const { pathname } = useLocation();

  // Background-preload only the route chunks this user is permitted to access
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    const preload = () => {
      const admin = isApexAdmin(user);
      if (admin || canUserAccessPage(user, 'dashboard')) loadDashboard();
      if (admin || canUserAccessPage(user, 'pc')) loadPC();
      if (admin || canUserAccessPage(user, 'karigar-report')) loadKarigarReport();
      if (admin || ALL_PURCHASE_PAGE_IDS.some((p) => canUserAccessPurchasePage(user, p.id))) loadPurchase();
      if (
        admin ||
        canUserAccessPage(user, 'orders') ||
        canUserAccessPage(user, 'design-sheet') ||
        canUserAccessPage(user, 'settings') ||
        STAGES.some((s) => canUserAccessStage(user, s.id))
      ) {
        loadOTD();
      }
      if (admin || ALL_CHECKLIST_PAGE_IDS.some((p) => canUserAccessChecklistPage(user, p.id))) loadChecklist();
      loadProfile();
    };
    const timer = setTimeout(preload, 300);
    return () => clearTimeout(timer);
  }, [isAuthenticated, user]);

  // Public QR Candidate Enquiry Form (no login required)
  if (pathname === '/public/enquiry') {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FAF6F0] text-sm text-stone-500">Loading form...</div>}>
        <PublicEnquiry />
      </Suspense>
    );
  }
  if (pathname === '/public/joining') {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FAF6F0] text-sm text-stone-500">Loading form...</div>}>
        <PublicJoining />
      </Suspense>
    );
  }

  // Guests always land on /login
  if (!isAuthenticated) {
    if (pathname !== '/login') return <Navigate to="/login" replace />;
    return <LoginPage onLogin={login} />;
  }
  // Signed-in users have no reason to be on /login
  if (pathname === '/login') return <Navigate to={getDefaultLandingRoute(user)} replace />;

  // RBAC: a user with nothing granted gets no pages at all
  const hasAnyAccess =
    isApexAdmin(user) ||
    ALL_CHECKLIST_PAGE_IDS.some((p) => canUserAccessChecklistPage(user, p.id)) ||
    ALL_PURCHASE_PAGE_IDS.some((p) => canUserAccessPurchasePage(user, p.id)) ||
    ALL_PAGE_IDS.some((p) => canUserAccessPage(user, p.id)) ||
    STAGES.some((s) => canUserAccessStage(user, s.id));
  if (!hasAnyAccess) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-bold text-[#431021] mb-2">No access assigned</h1>
        <p className="text-sm text-stone-500 max-w-sm mb-6">
          Your account has no pages enabled yet. Please ask an administrator to grant you access.
        </p>
        <button
          type="button"
          onClick={logout}
          className="px-5 py-2.5 rounded-xl bg-[#5B172E] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
        >
          Log out
        </button>
      </div>
    );
  }

  return (
    <Routes>
      {/* 1. Default Root & Main Landing Page: Dashboard or user's default */}
      <Route path="/" element={<Navigate to={getDefaultLandingRoute(user)} replace />} />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute requiredPageId="dashboard">
            <MasterExecutiveDashboard />
          </ProtectedRoute>
        }
      />

      {/* My Profile (opened from the header avatar) */}
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        }
      />

      {/* System 1: PC (Production Control) */}
      <Route
        path="/pc"
        element={
          <ProtectedRoute requiredPageId="pc">
            <ProductionControlView />
          </ProtectedRoute>
        }
      />

      {/* System: Karigar Report (Placed after PC) */}
      <Route
        path="/karigar-report"
        element={
          <ProtectedRoute requiredPageId="karigar-report">
            <KarigarReportView />
          </ProtectedRoute>
        }
      />

      {/* System: Purchase */}
      <Route
        path="/purchase/*"
        element={
          <ProtectedRoute>
            <PurchaseApp />
          </ProtectedRoute>
        }
      />

      {/* System: WhatsApp */}
      <Route
        path="/whatsapp/*"
        element={
          <ProtectedRoute>
            <WhatsAppApp />
          </ProtectedRoute>
        }
      />

      {/* System: HR System */}
      <Route
        path="/hr/*"
        element={
          <ProtectedRoute>
            <HrApp />
          </ProtectedRoute>
        }
      />

      {/* System 2: Order to Delivery & Master Hub Settings */}
      <Route
        path="/settings"
        element={
          <ProtectedRoute requiredPageId="settings">
            <OrderToDeliveryApp />
          </ProtectedRoute>
        }
      />
      <Route path="/order-to-delivery/settings" element={<Navigate to="/settings" replace />} />
      <Route
        path="/order-to-delivery/*"
        element={
          <ProtectedRoute>
            <OrderToDeliveryApp />
          </ProtectedRoute>
        }
      />

      {/* System 3: Checklist & Delegation (/checklist/*); anything else falls back to Dashboard */}
      <Route
        path="*"
        element={
          <ProtectedRoute>
            <ChecklistGate />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

function RootShell() {
  const { pathname } = useLocation();
  if (pathname === '/public/enquiry') {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FAF6F0] text-sm text-stone-500">Loading form...</div>}>
        <PublicEnquiry />
      </Suspense>
    );
  }
  if (pathname === '/public/joining') {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FAF6F0] text-sm text-stone-500">Loading form...</div>}>
        <PublicJoining />
      </Suspense>
    );
  }
  return (
    <MasterShell>
      <Suspense fallback={null}>
        <AppRoutes />
      </Suspense>
    </MasterShell>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <UnifiedAuthProvider>
        <ToastAlertProvider>
          <RootShell />
        </ToastAlertProvider>
      </UnifiedAuthProvider>
    </ThemeProvider>
  );
}

export default App;
