import { useEffect } from 'react';
import { AppProvider, useApp } from './state/AppContext';
import { AppShell } from './components/layout/AppShell';
import { routeKey, useRoute, useScrollReset } from './router';
import { OverviewPage } from './pages/OverviewPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { ResourcesPage } from './pages/ResourcesPage';
import { UsagePage } from './pages/UsagePage';
import { IncidentsPage } from './pages/IncidentsPage';
import { ConnectionsPage } from './pages/ConnectionsPage';
import { HelpPage } from './pages/HelpPage';
import { AlertsPage } from './pages/AlertsPage';
import { WelcomeTour } from './components/WelcomeTour';
import { AppRuntime } from './components/AppRuntime';
import { EmptyState } from './components/ui/Ui';

const TITLES: Record<string, string> = {
  overview: 'Overview',
  projects: 'Projects',
  project: 'Project',
  resources: 'Resources',
  usage: 'Usage & limits',
  incidents: 'Incidents',
  connections: 'Connections & settings',
  alerts: 'Smart alerts',
  help: 'Help & guide',
  notFound: 'Not found',
};

function RoutedApp() {
  const { route } = useRoute();
  const { model } = useApp();
  const key = routeKey(route);
  useScrollReset(key);

  const pageTitle =
    route.name === 'project' ? model.projects.find((p) => p.id === route.id)?.name ?? 'Project' : TITLES[route.name] ?? 'Pulse';

  useEffect(() => {
    document.title = `${pageTitle} · Pulse`;
  }, [pageTitle]);

  let page: React.ReactNode;
  switch (route.name) {
    case 'overview':
      page = <OverviewPage />;
      break;
    case 'projects':
      page = <ProjectsPage />;
      break;
    case 'project':
      page = <ProjectDetailPage route={route} />;
      break;
    case 'resources':
      page = <ResourcesPage route={route} />;
      break;
    case 'usage':
      page = <UsagePage route={route} />;
      break;
    case 'incidents':
      page = <IncidentsPage route={route} />;
      break;
    case 'connections':
      page = <ConnectionsPage route={route} />;
      break;
    case 'alerts':
      page = <AlertsPage />;
      break;
    case 'help':
      page = <HelpPage />;
      break;
    default:
      page = (
        <div className="page">
          <div className="card">
            <EmptyState
              icon={<span style={{ fontSize: 20, fontWeight: 700 }}>404</span>}
              title="Page not found"
              action={
                <a className="btn btn-primary" href="#/">
                  <span className="btn-label">Back to Overview</span>
                </a>
              }
            >
              The route you opened doesn’t exist in Pulse. Use the navigation or press Ctrl K to search.
            </EmptyState>
          </div>
        </div>
      );
  }

  return (
    <>
      <AppShell route={route}>{page}</AppShell>
      <WelcomeTour />
      <AppRuntime />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <RoutedApp />
    </AppProvider>
  );
}
