import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutGrid, LogOut, UserCircle } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthProvider';
import { NotificationCenter } from '@/features/notifications/NotificationCenter';
import { cn } from '@/lib/cn';

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen">
      <aside className="w-60 bg-brand-900 text-white flex flex-col">
        <div className="px-6 py-5 border-b border-white/10">
          <Link to="/" className="text-lg font-semibold">GCT</Link>
          <div className="text-xs text-white/60">Gestion de Tontines</div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          <NavItem to="/groups" icon={<LayoutGrid size={16} />}>Mes groupes</NavItem>
          <NavItem to="/me" icon={<UserCircle size={16} />}>Mon profil</NavItem>
        </nav>
        <div className="p-3 border-t border-white/10">
          <button onClick={handleLogout} className="flex items-center gap-2 text-sm text-white/80 hover:text-white w-full">
            <LogOut size={16} /> Déconnexion
          </button>
        </div>
      </aside>
      <div className="flex-1 flex flex-col bg-slate-50">
        <header className="h-14 flex items-center justify-end gap-3 px-6 border-b bg-white">
          <NotificationCenter />
          <div className="flex items-center gap-2 text-sm">
            <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-xs font-semibold">
              {user?.firstName?.[0]}{user?.lastName?.[0]}
            </div>
            <div className="hidden md:flex flex-col leading-tight">
              <span>{user?.firstName} {user?.lastName}</span>
              <span className="text-xs text-slate-500">{user?.email}</span>
            </div>
          </div>
        </header>
        <main className="flex-1 p-6 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function NavItem({ to, icon, children }: { to: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-2 px-3 py-2 rounded-md text-sm text-white/80 hover:bg-white/10',
          isActive && 'bg-white/15 text-white',
        )
      }
    >
      {icon}
      {children}
    </NavLink>
  );
}
