import { Navigate, Outlet, RouterProvider, createBrowserRouter } from 'react-router-dom';
import { CenterSpinner } from './components/ui/Spinner';
import { useAuth } from './context/AuthContext';
import { CampusProvider } from './context/CampusContext';
import { UiProvider } from './context/UiContext';
import { LoginPage } from './pages/LoginPage';
import { MapPage } from './pages/MapPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';
import { AdminHomePage } from './pages/admin/AdminHomePage';
import { FloorEditorPage } from './pages/admin/FloorEditorPage';
import { StaffPage } from './pages/admin/StaffPage';
import { UsersPage } from './pages/admin/UsersPage';

/** Показывает вход, подтверждение почты или приложение. */
function AuthGate() {
  const auth = useAuth();
  if (auth.configError) {
    return <div className="center-fill pad24 center-text">Сервер недоступен: {auth.configError}</div>;
  }
  if (!auth.service || auth.initializing) return <CenterSpinner />;
  if (!auth.user) return <LoginPage />;
  if (!auth.emailVerified) return <VerifyEmailPage />;
  return (
    // ключ по uid — при смене аккаунта данные загружаются заново
    <CampusProvider key={auth.user.uid}>
      <UiProvider>
        <Outlet />
      </UiProvider>
    </CampusProvider>
  );
}

function AdminOnly() {
  const auth = useAuth();
  return auth.user?.isAdmin ? <Outlet /> : <Navigate to="/" replace />;
}

const router = createBrowserRouter([
  {
    element: <AuthGate />,
    children: [
      { path: '/', element: <MapPage /> },
      {
        path: '/admin',
        element: <AdminOnly />,
        children: [
          { index: true, element: <AdminHomePage /> },
          { path: 'floors/:level', element: <FloorEditorPage /> },
          { path: 'staff', element: <StaffPage /> },
          { path: 'users', element: <UsersPage /> },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} future={{ v7_startTransition: true }} />;
}
