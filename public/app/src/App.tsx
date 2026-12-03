import { Navigate, Route, BrowserRouter as Router, Routes } from 'react-router-dom';
import { AuthGuard } from './components/auth/AuthGuard';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AgentProvider } from './context/AgentContext';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { ThemeProvider } from './context/ThemeContext';
import AgentProfilePage from './pages/AgentProfilePage';
import CredentialsPage from './pages/CredentialsPage';
import DashboardPage from './pages/DashboardPage';
import DeveloperDocsPage from './pages/DeveloperDocsPage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import NotFoundPage from './pages/NotFoundPage';
import RegisterAgentPage from './pages/RegisterAgentPage';
import SettingsPage from './pages/SettingsPage';
import SignupPage from './pages/SignupPage';
import ResourceDirectoryPage from './pages/ResourceDirectoryPage';

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <NotificationProvider>
          <AuthProvider>
            <AgentProvider>
              <Router>
                <Routes>
                  {/* Public Routes */}
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/signup" element={<SignupPage />} />
                  <Route path="/docs" element={<DeveloperDocsPage />} />
                  <Route path="/developers" element={<DeveloperDocsPage />} />

                  {/* Protected Controller Platform Routes */}
                  <Route
                    path="/dashboard"
                    element={
                      <AuthGuard>
                        <DashboardPage />
                      </AuthGuard>
                    }
                  />
                  <Route
                    path="/agents"
                    element={
                      <AuthGuard>
                        <DashboardPage />
                      </AuthGuard>
                    }
                  />
                  <Route
                    path="/agents/new"
                    element={
                      <AuthGuard>
                        <RegisterAgentPage />
                      </AuthGuard>
                    }
                  />
                  <Route
                    path="/dashboard/agents/new"
                    element={
                      <AuthGuard>
                        <RegisterAgentPage />
                      </AuthGuard>
                    }
                  />
                  <Route
                    path="/agents/:id"
                    element={
                      <AuthGuard>
                        <AgentProfilePage />
                      </AuthGuard>
                    }
                  />
                  <Route
                    path="/settings"
                    element={
                      <AuthGuard>
                        <SettingsPage />
                      </AuthGuard>
                    }
                  />
                  <Route
                    path="/platforms"
                    element={<AuthGuard><Navigate to="/dashboard/credentials?section=apps" replace /></AuthGuard>}
                  />
                  <Route
                    path="/networks"
                    element={<AuthGuard><Navigate to="/agents" replace /></AuthGuard>}
                  />
                  <Route
                    path="/dashboard/credentials"
                    element={<AuthGuard><CredentialsPage /></AuthGuard>}
                  />
                  <Route
                    path="/credentials"
                    element={<AuthGuard><CredentialsPage /></AuthGuard>}
                  />
                  <Route
                    path="/activity"
                    element={<AuthGuard><ResourceDirectoryPage /></AuthGuard>}
                  />
                  <Route
                    path="/inboxes"
                    element={<AuthGuard><ResourceDirectoryPage /></AuthGuard>}
                  />

                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Router>
            </AgentProvider>
          </AuthProvider>
        </NotificationProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
