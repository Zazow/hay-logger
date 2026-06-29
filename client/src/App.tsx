import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './state/store';
import { Spinner } from './ui/kit';
import LoginPage from './pages/LoginPage';
import OnboardingWizard from './pages/OnboardingWizard';
import EntryPage from './pages/EntryPage';
import DemoPage from './pages/DemoPage';
import DashboardPage from './pages/DashboardPage';
import ReportPage from './pages/ReportPage';
import SettingsPage from './pages/SettingsPage';
import { AntihistamineFab } from './components/AntihistamineFab';

const NAV = [
  { to: '/', label: 'Today', icon: '📝', end: true },
  { to: '/insights', label: 'Insights', icon: '📊' },
  { to: '/report', label: 'Report', icon: '📄' },
  { to: '/settings', label: 'Settings', icon: '⚙️' },
];

function Shell() {
  const location = useLocation();
  const isReport = location.pathname === '/report';
  return (
    <div className="mx-auto flex min-h-full max-w-2xl flex-col">
      <main className="flex-1 px-4 pb-28 pt-4 safe-top">
        <Routes>
          <Route path="/" element={<EntryPage />} />
          <Route path="/insights" element={<DashboardPage />} />
          <Route path="/report" element={<ReportPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {!isReport && <AntihistamineFab />}

      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 backdrop-blur safe-bottom">
        <div className="mx-auto grid max-w-2xl grid-cols-4">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2.5 text-xs ${isActive ? 'text-accent' : 'text-muted'}`
              }
            >
              <span className="text-lg">{n.icon}</span>
              {n.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  const { loading, authenticated, settings } = useApp();
  const { pathname } = useLocation();

  // Dev-only visual harness with fake data — outside the auth gate.
  if (pathname === '/__demo') return <DemoPage />;

  if (loading) return <Spinner label="Loading…" />;
  if (!authenticated) return <LoginPage />;
  if (settings && !settings.onboardingComplete) return <OnboardingWizard />;

  return <Shell />;
}
