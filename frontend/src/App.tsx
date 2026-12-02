import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './features/auth/AuthProvider';
import { LoginPage } from './features/auth/LoginPage';
import { RegisterPage } from './features/auth/RegisterPage';
import { MfaPage } from './features/auth/MfaPage';
import { InvitationPage } from './features/auth/InvitationPage';
import { AppLayout } from './components/AppLayout';
import { GroupListPage } from './features/groups/GroupListPage';
import { GroupWizardPage } from './features/groups/GroupWizardPage';
import { GroupDashboardPage } from './features/groups/GroupDashboardPage';
import { GroupSettingsPage } from './features/groups/GroupSettingsPage';
import { PenaltyAccountPage } from './features/penalty/PenaltyAccountPage';
import { SolidarityFundPage } from './features/solidarity/SolidarityFundPage';
import { CashAccountsPage } from './features/cash-account/CashAccountsPage';
import { SolidarityCasesPage } from './features/solidarity-cases/SolidarityCasesPage';
import { SolidarityCaseDetailPage } from './features/solidarity-cases/SolidarityCaseDetailPage';
import { MembersPage } from './features/members/MembersPage';
import { CyclePage } from './features/cycles/CyclePage';
import { ProfilePage } from './features/profile/ProfilePage';

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center text-slate-500">
        Chargement…
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <RegisterPage />} />
      <Route path="/mfa" element={<MfaPage />} />
      <Route path="/invite/:token" element={<InvitationPage />} />

      <Route element={user ? <AppLayout /> : <Navigate to="/login" replace />}>
        <Route path="/" element={<Navigate to="/groups" replace />} />
        <Route path="/groups" element={<GroupListPage />} />
        <Route
          path="/groups/new"
          element={
            user && (user.platformRole === 'ORGANIZER' || user.platformRole === 'SUPER_ADMIN') ? (
              <GroupWizardPage />
            ) : (
              <Navigate to="/groups" replace />
            )
          }
        />
        <Route path="/groups/:id" element={<GroupDashboardPage />} />
        <Route path="/groups/:id/settings" element={<GroupSettingsPage />} />
        <Route path="/groups/:id/penalty" element={<PenaltyAccountPage />} />
        <Route path="/groups/:id/solidarity" element={<SolidarityFundPage />} />
        <Route path="/groups/:id/cash-accounts" element={<CashAccountsPage />} />
        <Route path="/groups/:id/solidarity-cases" element={<SolidarityCasesPage />} />
        <Route path="/groups/:id/solidarity-cases/:caseId" element={<SolidarityCaseDetailPage />} />
        <Route path="/groups/:id/members" element={<MembersPage />} />
        <Route path="/groups/:id/cycles/:cycleId" element={<CyclePage />} />
        <Route path="/me" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
