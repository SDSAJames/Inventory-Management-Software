import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Fragment, Suspense } from 'react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { DbProvider } from './hooks/useDb';
import { ToastProvider } from './hooks/useToast';
import AppShell from './components/AppShell';
import LockScreen from './components/LockScreen';
import AdminRoute from './components/AdminRoute';
import BrandLogo from './components/BrandLogo';
import { appRoutes } from './appRoutes';

function AppContent() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="lockscreen-root">
        <div className="lockscreen-card session-loading" role="status">
          <div className="lockscreen-logo-badge"><BrandLogo className="lockscreen-logo-svg" /></div>
          <div className="lockscreen-spinner" aria-hidden="true" />
          <span>Verifying session…</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LockScreen />;
  }

  return (
    <HashRouter>
      <AppShell>
        <Suspense fallback={<div className="route-loading" role="status">Loading page…</div>}>
          <Routes>
            {appRoutes.map(({ path, aliases, Page, pageProps, adminOnly }) => {
              const page = <Page key={path} {...pageProps} />;
              return <Fragment key={path}>
                <Route path={path} element={adminOnly ? <AdminRoute>{page}</AdminRoute> : page} />
                {aliases?.map((alias) => <Route key={alias} path={alias} element={<Navigate to={path} replace />} />)}
              </Fragment>;
            })}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AppShell>
    </HashRouter>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <DbProvider>
        <ToastProvider>
          <AppContent />
        </ToastProvider>
      </DbProvider>
    </AuthProvider>
  );
}
