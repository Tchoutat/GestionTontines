import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, Users } from 'lucide-react';
import { fetchGroups } from './api';
import { formatMoney, summarizeGroup } from '@/lib/format';
import { useAuth } from '@/features/auth/AuthProvider';

export function GroupListPage() {
  const { data = [], isLoading } = useQuery({ queryKey: ['groups'], queryFn: fetchGroups });
  const { user } = useAuth();
  const canCreateGroup = user?.platformRole === 'ORGANIZER' || user?.platformRole === 'SUPER_ADMIN';
  const isSuperAdmin = user?.platformRole === 'SUPER_ADMIN';

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold">{isSuperAdmin ? 'Tous les groupes' : 'Mes groupes'}</h1>
          {isSuperAdmin && (
            <p className="text-sm text-slate-500">Vue d'administration : tous les groupes de la plateforme.</p>
          )}
        </div>
        {canCreateGroup && (
          <Link to="/groups/new" className="btn-primary">
            <Plus size={16} className="mr-1" /> Nouveau groupe
          </Link>
        )}
      </div>
      {isLoading ? (
        <div className="text-slate-500">Chargement…</div>
      ) : data.length === 0 ? (
        <div className="card p-8 text-center">
          {canCreateGroup ? (
            <>
              <p className="text-slate-600 mb-4">Vous n'avez pas encore de groupe.</p>
              <Link to="/groups/new" className="btn-primary inline-flex">Créer mon premier groupe</Link>
            </>
          ) : (
            <p className="text-slate-600">
              Vous n'appartenez à aucun groupe pour l'instant. Vous recevrez un e-mail dès qu'un organisateur vous invitera.
            </p>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {data.map((g: any) => {
            const isMember = (g.members?.length ?? 0) > 0;
            return (
              <Link key={g.id} to={`/groups/${g.id}`} className="card p-5 hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-2 gap-2">
                  <h2 className="font-semibold text-lg">{g.name}</h2>
                  <div className="flex flex-col items-end gap-1">
                    <span className="badge bg-brand-100 text-brand-700">{g.type === 'ROTATIVE' ? 'Rotative' : 'Capital fixe'}</span>
                    {isSuperAdmin && !isMember && (
                      <span className="badge bg-slate-200 text-slate-600 text-[10px]">Vue admin</span>
                    )}
                  </div>
                </div>
                <p className="text-sm text-slate-500 line-clamp-2">{summarizeGroup(g)}</p>
                {g.description && (
                  <p className="text-xs text-slate-400 line-clamp-2 mt-1">{g.description}</p>
                )}
                <div className="flex items-center gap-4 mt-4 text-sm text-slate-600">
                  <span className="flex items-center gap-1"><Users size={14} /> {g._count.members}</span>
                  <span>{formatMoney(g.contributionAmount, g.currency)}</span>
                  <span className="text-slate-400">{g._count.cycles} cycles</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
