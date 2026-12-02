import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from 'recharts';
import { Users, CalendarDays, TrendingUp, Wallet, Trash2, AlertTriangle, Settings, ShieldAlert, HandHeart, PiggyBank, CheckCircle2, Send } from 'lucide-react';
import { deleteGroup, fetchCycles, fetchDashboard, fetchGroup, fetchMembers, fetchMyContributions, fetchMyOpenPositions } from './api';
import { formatDate, formatMoney, summarizeGroup } from '@/lib/format';
import { useAuth } from '@/features/auth/AuthProvider';
import { PAYMENT_REFRESH_MS } from '@/lib/refresh';
import {
  DeclarePaymentModal,
  MyDeclarationsCard,
  PendingDeclarationsCard,
  pendingByTarget,
  useDeclarations,
  type DeclareTarget,
} from '@/features/payments/PaymentDeclarations';

export function GroupDashboardPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmName, setConfirmName] = useState('');
  const [declareTarget, setDeclareTarget] = useState<DeclareTarget | null>(null);

  const { data: group } = useQuery({ queryKey: ['group', id], queryFn: () => fetchGroup(id) });
  const { data: dashboard } = useQuery({ queryKey: ['group', id, 'dashboard'], queryFn: () => fetchDashboard(id), refetchInterval: PAYMENT_REFRESH_MS });
  const { data: cycles = [] } = useQuery({ queryKey: ['group', id, 'cycles'], queryFn: () => fetchCycles(id), refetchInterval: PAYMENT_REFRESH_MS });
  const { data: members = [] } = useQuery({ queryKey: ['group', id, 'members'], queryFn: () => fetchMembers(id) });
  const myMembership = members.find((m: any) => m.userId === user?.id);
  const isOrganizer =
    myMembership?.role === 'ORGANIZER' || user?.platformRole === 'SUPER_ADMIN';
  const isReviewer = isOrganizer || myMembership?.role === 'TREASURER';

  const { data: myContributions = [] } = useQuery({
    queryKey: ['group', id, 'my-contributions'],
    queryFn: () => fetchMyContributions(id),
    enabled: !!myMembership,
    refetchInterval: PAYMENT_REFRESH_MS,
  });
  const { data: openPositions } = useQuery({
    queryKey: ['group', id, 'my-open-positions'],
    queryFn: () => fetchMyOpenPositions(id),
    enabled: !!myMembership,
    refetchInterval: PAYMENT_REFRESH_MS,
  });

  const { data: declarations = [] } = useDeclarations(id, !!myMembership || isReviewer);
  const myDeclarations = declarations.filter((d: any) => d.member?.userId === user?.id);
  const pendingDeclared = pendingByTarget(myDeclarations);

  const deleteMutation = useMutation({
    mutationFn: () => deleteGroup(id),
    onSuccess: () => {
      toast.success(`Groupe "${group?.name}" supprimé`);
      qc.invalidateQueries({ queryKey: ['groups'] });
      navigate('/groups');
    },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur de suppression'),
  });

  if (!group || !dashboard) return <div className="text-slate-500">Chargement…</div>;

  const chartData = cycles.map((c: any) => ({
    cycle: `C${c.number}`,
    cotisations: Number(c.totalPaid ?? 0),
    du: Number(c.totalDue ?? 0),
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{group.name}</h1>
          <p className="text-sm text-slate-500">{summarizeGroup(group)}</p>
          {group.description && <p className="text-xs text-slate-400 mt-1">{group.description}</p>}
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link to={`/groups/${id}/members`} className="btn-secondary">Membres</Link>
          <Link to={`/groups/${id}/penalty`} className="btn-secondary">
            <ShieldAlert size={16} className="mr-1" /> Compte pénalité
          </Link>
          <Link to={`/groups/${id}/solidarity`} className="btn-secondary">
            <HandHeart size={16} className="mr-1" /> Solidarité
          </Link>
          <Link to={`/groups/${id}/solidarity-cases`} className="btn-secondary">
            <HandHeart size={16} className="mr-1" /> Cas solidarité
          </Link>
          <Link to={`/groups/${id}/cash-accounts`} className="btn-secondary">
            <PiggyBank size={16} className="mr-1" /> Fonds de caisse
          </Link>
          {isOrganizer && (
            <Link to={`/groups/${id}/settings`} className="btn-secondary">
              <Settings size={16} className="mr-1" /> Paramètres
            </Link>
          )}
          {isOrganizer && (
            <button
              onClick={() => { setConfirmName(''); setShowDeleteModal(true); }}
              className="btn-danger"
              title="Supprimer définitivement le groupe"
            >
              <Trash2 size={16} className="mr-1" /> Supprimer
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Kpi title="Membres actifs" value={dashboard.members.active} icon={<Users size={18} />} />
        <Kpi
          title={dashboard.currentCycle ? `Cycle ${dashboard.currentCycle.number} — collecté` : 'Cycle en cours'}
          value={
            dashboard.currentCycle
              ? `${formatMoney(dashboard.currentCycle.totalPaid, group.currency)} / ${formatMoney(dashboard.currentCycle.totalDue, group.currency)}`
              : '—'
          }
          icon={<CalendarDays size={18} />}
        />
        <Kpi
          title="Total cotisé (groupe)"
          value={formatMoney(dashboard.totalContributed, group.currency)}
          icon={<Wallet size={18} />}
        />
        <Kpi title="Total distribué" value={formatMoney(dashboard.totalDistributed, group.currency)} icon={<TrendingUp size={18} />} />
      </div>

      {isReviewer && (
        <PendingDeclarationsCard groupId={id} currency={group.currency} declarations={declarations} currentUserId={user?.id} />
      )}

      {openPositions && (
        <div className="card p-5">
          <h2 className="font-semibold mb-4">Mes positions ouvertes</h2>
          {openPositions.totalOpen === 0 && openPositions.cashShortfall === 0 ? (
            <p className="text-sm text-emerald-700 flex items-center gap-2">
              <CheckCircle2 size={16} /> Aucune position ouverte, vous êtes à jour.
            </p>
          ) : (
            <ul className="text-sm divide-y">
              {openPositions.cycleContributions.map((c: any) => (
                <OpenLine
                  key={c.contributionId}
                  label={<>Cotisation cycle {c.cycleNumber} <span className="text-slate-400">— échéance {formatDate(c.dueDate)}</span></>}
                  remaining={c.remaining}
                  pending={pendingDeclared[c.contributionId] ?? 0}
                  currency={openPositions.currency}
                  onDeclare={(available) =>
                    setDeclareTarget({ kind: 'CONTRIBUTION', targetId: c.contributionId, label: `Cotisation du cycle ${c.cycleNumber}`, available })
                  }
                />
              ))}
              {openPositions.solidarityCases.map((c: any) => (
                <OpenLine
                  key={c.contributionId}
                  label={<>Cas de solidarité « {c.title} » <span className="text-slate-400">— échéance {formatDate(c.dueDate)}</span></>}
                  remaining={c.remaining}
                  pending={pendingDeclared[c.contributionId] ?? 0}
                  currency={openPositions.currency}
                  onDeclare={(available) =>
                    setDeclareTarget({ kind: 'SOLIDARITY_CASE', targetId: c.contributionId, label: `Cas de solidarité « ${c.title} »`, available })
                  }
                />
              ))}
              {openPositions.manualPenalties.map((p: any) => (
                <OpenLine
                  key={p.movementId}
                  label={<>Pénalité — {p.reason}</>}
                  remaining={p.remaining}
                  pending={pendingDeclared[p.movementId] ?? 0}
                  currency={openPositions.currency}
                  onDeclare={(available) =>
                    setDeclareTarget({ kind: 'MANUAL_PENALTY', targetId: p.movementId, label: `Pénalité « ${p.reason} »`, available })
                  }
                />
              ))}
              {openPositions.cashShortfall > 0 && (
                <OpenLine
                  label="Fond de caisse sous le minimum requis"
                  remaining={openPositions.cashShortfall}
                  pending={pendingDeclared['CASH_ACCOUNT_TOPUP'] ?? 0}
                  currency={openPositions.currency}
                  onDeclare={(available) =>
                    setDeclareTarget({ kind: 'CASH_ACCOUNT_TOPUP', label: 'Fond de caisse', available })
                  }
                />
              )}
              <li className="py-2 flex items-center justify-between font-semibold">
                <span>Total dû (hors fond de caisse)</span>
                <span>{formatMoney(openPositions.totalOpen, openPositions.currency)}</span>
              </li>
            </ul>
          )}
        </div>
      )}

      {myMembership && (
        <MyDeclarationsCard groupId={id} currency={group.currency} declarations={myDeclarations} />
      )}

      {declareTarget && (
        <DeclarePaymentModal
          groupId={id}
          currency={group.currency}
          target={declareTarget}
          onClose={() => setDeclareTarget(null)}
        />
      )}

      {myContributions.length > 0 && (
        <div className="card p-5">
          <h2 className="font-semibold mb-4">Mes cotisations</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500 uppercase">
              <tr>
                <th className="py-2">Cycle</th>
                <th>Période</th>
                <th>Dû</th>
                <th>Payé</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {myContributions.map((c: any) => (
                <tr key={c.id} className="border-t">
                  <td className="py-2">{c.cycle.number}</td>
                  <td>{formatDate(c.cycle.startDate)} → {formatDate(c.cycle.endDate)}</td>
                  <td>{formatMoney(c.amountDue, group.currency)}</td>
                  <td>{formatMoney(c.amountPaid, group.currency)}</td>
                  <td><ContribBadge status={c.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card p-5">
        <h2 className="font-semibold mb-4">Évolution des cotisations</h2>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="cycle" stroke="#64748b" />
              <YAxis stroke="#64748b" tickFormatter={(v) => formatMoney(v, group.currency)} />
              <Tooltip formatter={(v: number) => formatMoney(v, group.currency)} />
              <Bar dataKey="du" name="Dû" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
              <Bar dataKey="cotisations" name="Payé" fill="#4f46e5" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold mb-4">Cycles</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-500 uppercase">
            <tr>
              <th className="py-2">#</th>
              <th>Période</th>
              <th>Statut</th>
              <th>Bénéficiaire</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {cycles.map((c: any) => (
              <tr key={c.id} className="border-t">
                <td className="py-2">{c.number}</td>
                <td>{formatDate(c.startDate)} → {formatDate(c.endDate)}</td>
                <td><StatusBadge status={c.status} /></td>
                <td>{c.beneficiary ? `${c.beneficiary.user.firstName} ${c.beneficiary.user.lastName}` : <span className="text-slate-400">—</span>}</td>
                <td className="text-right">
                  <Link to={`/groups/${id}/cycles/${c.id}`} className="text-brand-600 hover:underline text-sm">Ouvrir</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-30 p-4">
          <div className="card p-6 w-full max-w-md">
            <div className="flex items-center gap-2 mb-3 text-red-600">
              <AlertTriangle size={20} />
              <h3 className="font-semibold">Supprimer le groupe</h3>
            </div>
            <p className="text-sm text-slate-700 mb-2">
              Cette action <strong>supprime définitivement</strong> le groupe et toutes ses données :
              membres, cycles, cotisations, distributions, invitations.
            </p>
            <p className="text-sm text-slate-700 mb-4">
              Pour confirmer, saisissez le nom du groupe : <code className="bg-slate-100 px-1 rounded">{group.name}</code>
            </p>
            <input
              type="text"
              className="input mb-4"
              autoFocus
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              placeholder={group.name}
            />
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setShowDeleteModal(false)}>
                Annuler
              </button>
              <button
                className="btn-danger"
                disabled={confirmName !== group.name || deleteMutation.isPending}
                onClick={() => deleteMutation.mutate()}
              >
                <Trash2 size={16} className="mr-1" />
                {deleteMutation.isPending ? 'Suppression…' : 'Supprimer définitivement'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function OpenLine({
  label,
  remaining,
  pending,
  currency,
  onDeclare,
}: {
  label: React.ReactNode;
  remaining: number;
  pending: number;
  currency: string;
  onDeclare: (available: number) => void;
}) {
  const available = Math.round((remaining - pending) * 100) / 100;
  return (
    <li className="py-2 flex items-center justify-between gap-3">
      <span>
        {label}
        {pending > 0 && (
          <span className="block text-xs text-amber-700">
            {formatMoney(pending, currency)} signalé — en attente de validation
          </span>
        )}
      </span>
      <span className="flex items-center gap-3 shrink-0">
        <span className="font-medium text-amber-700">{formatMoney(remaining, currency)}</span>
        {available > 0 && (
          <button type="button" className="btn-secondary !py-1 !px-2 text-xs" onClick={() => onDeclare(available)}>
            <Send size={14} className="mr-1" /> Signaler un paiement
          </button>
        )}
      </span>
    </li>
  );
}

function Kpi({ title, value, icon }: { title: string; value: React.ReactNode; icon: React.ReactNode }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between text-slate-500 text-sm">
        <span>{title}</span>
        <span>{icon}</span>
      </div>
      <div className="text-xl font-semibold mt-2">{value}</div>
    </div>
  );
}

function ContribBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    PAID: 'bg-emerald-100 text-emerald-700',
    PARTIAL: 'bg-amber-100 text-amber-700',
    PENDING: 'bg-slate-100 text-slate-600',
    LATE: 'bg-red-100 text-red-700',
    WAIVED: 'bg-slate-200 text-slate-500',
  };
  return <span className={`badge ${colors[status] ?? 'bg-slate-100'}`}>{status.toLowerCase()}</span>;
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    SCHEDULED: 'bg-slate-100 text-slate-600',
    OPEN: 'bg-blue-100 text-blue-700',
    COLLECTING: 'bg-amber-100 text-amber-700',
    READY_FOR_DISTRIBUTION: 'bg-purple-100 text-purple-700',
    DISTRIBUTED: 'bg-emerald-100 text-emerald-700',
    CLOSED: 'bg-slate-100 text-slate-500',
  };
  return <span className={`badge ${colors[status] ?? 'bg-slate-100 text-slate-600'}`}>{status.replace('_', ' ').toLowerCase()}</span>;
}
