import { FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertCircle, PiggyBank } from 'lucide-react';
import { addCashMovement, fetchCashAccountDetail, fetchCashAccounts } from '../groups/api';
import { Field } from '../auth/LoginPage';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatDateTime, formatMoney } from '@/lib/format';
import { DeclarePaymentModal, type DeclareTarget } from '@/features/payments/PaymentDeclarations';

export function CashAccountsPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const { user } = useAuth();

  const { data: overview, isLoading } = useQuery({
    queryKey: ['group', id, 'cash-accounts'],
    queryFn: () => fetchCashAccounts(id),
  });

  const myMember = overview?.members?.find((m: any) => m.user.id === user?.id);
  const isOrganizer =
    myMember?.role === 'ORGANIZER' || user?.platformRole === 'SUPER_ADMIN';
  const isTreasurer = myMember?.role === 'TREASURER';
  // Comme pour les cotisations : seul le trésorier ou l'organisateur approvisionne
  // directement ; un simple membre doit signaler son paiement pour validation.
  const canFund = isOrganizer || isTreasurer;

  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState<null | 'CREDIT' | 'DEBIT'>(null);
  const [amount, setAmount] = useState<number | ''>('');
  const [reason, setReason] = useState('');
  const [declareTarget, setDeclareTarget] = useState<DeclareTarget | null>(null);

  const { data: detail } = useQuery({
    queryKey: ['group', id, 'cash-accounts', selectedMemberId],
    queryFn: () => fetchCashAccountDetail(id, selectedMemberId!),
    enabled: !!selectedMemberId,
  });

  const addMutation = useMutation({
    mutationFn: (payload: { memberId: string; kind: 'CREDIT' | 'DEBIT'; amount: number; reason: string }) =>
      addCashMovement(id, payload.memberId, { kind: payload.kind, amount: payload.amount, reason: payload.reason }),
    onSuccess: () => {
      toast.success('Mouvement enregistré');
      setShowAdd(null);
      setAmount('');
      setReason('');
      qc.invalidateQueries({ queryKey: ['group', id, 'cash-accounts'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur'),
  });

  if (isLoading || !overview) return <div className="text-slate-500">Chargement…</div>;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedMemberId || !showAdd || typeof amount !== 'number') return;
    addMutation.mutate({ memberId: selectedMemberId, kind: showAdd, amount, reason });
  }

  const belowMinimum = overview.members.filter((m: any) => m.belowMinimum && m.status === 'ACTIVE');

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <Link to={`/groups/${id}`} className="text-sm text-slate-500 hover:underline">← Retour au groupe</Link>
        <h1 className="text-2xl font-semibold mt-1 flex items-center gap-2">
          <PiggyBank size={22} /> Fonds de caisse des membres
        </h1>
        <p className="text-sm text-slate-500">
          Minimum requis par membre :{' '}
          <strong>{formatMoney(overview.minimum, overview.currency)}</strong>
          {overview.minimum > 0
            ? ` — les assistances sont prélevées sur le fond de caisse de chaque membre.`
            : ` (non défini — configurez-le dans les paramètres du groupe).`}
        </p>
      </div>

      {belowMinimum.length > 0 && (
        <div className="card p-4 border-amber-300 bg-amber-50">
          <div className="flex items-center gap-2 text-amber-900 font-semibold mb-2">
            <AlertCircle size={18} /> {belowMinimum.length} membre(s) sous le minimum
          </div>
          <ul className="text-sm space-y-1 text-amber-900">
            {belowMinimum.map((m: any) => (
              <li key={m.memberId}>
                {m.user.firstName} {m.user.lastName} — solde {formatMoney(m.balance, overview.currency)},
                manque {formatMoney(m.shortfall, overview.currency)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card p-5">
        <h2 className="font-semibold mb-3">Soldes par membre</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-500 uppercase">
            <tr>
              <th className="py-2">Membre</th>
              <th className="text-right">Crédits</th>
              <th className="text-right">Débits</th>
              <th className="text-right">Solde</th>
              <th className="text-right">Manque</th>
              <th>Dernier mouvement</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {overview.members.map((m: any) => {
              const isSelf = m.user.id === user?.id;
              return (
                <tr key={m.memberId} className="border-t">
                  <td className="py-2">
                    <button
                      className="text-left hover:underline"
                      onClick={() => setSelectedMemberId(m.memberId === selectedMemberId ? null : m.memberId)}
                    >
                      <div className="font-medium">{m.user.firstName} {m.user.lastName}</div>
                      <div className="text-xs text-slate-500">{m.user.email}</div>
                    </button>
                  </td>
                  <td className="text-right text-emerald-700">{formatMoney(m.credits, overview.currency)}</td>
                  <td className="text-right text-rose-700">{formatMoney(m.debits, overview.currency)}</td>
                  <td className={`text-right font-semibold ${m.belowMinimum ? 'text-amber-700' : 'text-slate-900'}`}>
                    {formatMoney(m.balance, overview.currency)}
                  </td>
                  <td className="text-right">
                    {m.shortfall > 0 ? (
                      <span className="badge bg-amber-100 text-amber-800">{formatMoney(m.shortfall, overview.currency)}</span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td>{m.lastMovementAt ? formatDateTime(m.lastMovementAt) : <span className="text-slate-400">—</span>}</td>
                  <td className="text-right space-x-1">
                    {canFund && (
                      <button
                        className="text-xs text-brand-600 hover:underline"
                        onClick={() => {
                          setSelectedMemberId(m.memberId);
                          setShowAdd('CREDIT');
                          setAmount(m.shortfall > 0 ? m.shortfall : '');
                          setReason('');
                        }}
                      >
                        Approvisionner
                      </button>
                    )}
                    {!canFund && isSelf && (
                      <button
                        className="text-xs text-brand-600 hover:underline"
                        onClick={() =>
                          setDeclareTarget({
                            kind: 'CASH_ACCOUNT_TOPUP',
                            label: 'Fond de caisse',
                            available: m.shortfall > 0 ? m.shortfall : 0,
                          })
                        }
                      >
                        Signaler un paiement
                      </button>
                    )}
                    {isOrganizer && (
                      <button
                        className="text-xs text-rose-700 hover:underline"
                        onClick={() => {
                          setSelectedMemberId(m.memberId);
                          setShowAdd('DEBIT');
                          setAmount('');
                          setReason('');
                        }}
                      >
                        Verser une aide
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {detail && (
        <div className="card p-5">
          <h2 className="font-semibold mb-3">
            Détail des mouvements — {detail.member.user.firstName} {detail.member.user.lastName}
          </h2>
          <div className="text-sm text-slate-600 mb-3">
            Solde actuel : <strong>{formatMoney(detail.balance, detail.currency)}</strong>
            {' '}— minimum : {formatMoney(detail.minimum, detail.currency)}
            {detail.belowMinimum && (
              <span className="ml-2 badge bg-amber-100 text-amber-800">
                Manque {formatMoney(detail.shortfall, detail.currency)}
              </span>
            )}
          </div>
          {detail.movements.length === 0 ? (
            <p className="text-sm text-slate-500">Aucun mouvement.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500 uppercase">
                <tr>
                  <th className="py-2">Type</th>
                  <th>Montant</th>
                  <th>Motif</th>
                  <th>Par</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {detail.movements.map((mv: any) => (
                  <tr key={mv.id} className="border-t">
                    <td className="py-2">
                      <span className={`badge ${mv.kind === 'CREDIT' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                        {mv.kind === 'CREDIT' ? '+ approv.' : '− aide'}
                      </span>
                    </td>
                    <td>{formatMoney(mv.amount, detail.currency)}</td>
                    <td className="max-w-md truncate" title={mv.reason}>{mv.reason}</td>
                    <td>{mv.performedBy.firstName} {mv.performedBy.lastName}</td>
                    <td>{formatDateTime(mv.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {showAdd && selectedMemberId && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-30 p-4">
          <div className="card p-6 w-full max-w-md">
            <h3 className="font-semibold mb-4">
              {showAdd === 'CREDIT' ? 'Approvisionner le fond de caisse' : 'Verser une aide depuis le fond de caisse'}
            </h3>
            <form onSubmit={onSubmit} className="space-y-3">
              <Field label={`Montant (${overview.currency})`}>
                <input
                  type="number" min={0.01} step="0.01" className="input" required
                  value={amount} onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))}
                />
              </Field>
              <Field label="Motif" hint={showAdd === 'CREDIT' ? 'Ex : régularisation, dépôt mensuel' : 'Ex : maladie, sinistre — assistance'}>
                <textarea className="input" rows={2} required minLength={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="btn-secondary" onClick={() => setShowAdd(null)}>Annuler</button>
                <button type="submit" disabled={!amount || !reason || addMutation.isPending} className={showAdd === 'CREDIT' ? 'btn-primary' : 'btn-danger'}>
                  {addMutation.isPending ? 'Enregistrement…' : 'Valider'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {declareTarget && (
        <DeclarePaymentModal
          groupId={id}
          currency={overview.currency}
          target={declareTarget}
          onClose={() => setDeclareTarget(null)}
        />
      )}
    </div>
  );
}
