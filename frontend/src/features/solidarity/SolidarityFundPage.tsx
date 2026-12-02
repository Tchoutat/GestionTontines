import { FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowDownCircle, ArrowUpCircle, HandHeart, Wallet } from 'lucide-react';
import { addSolidarityMovement, fetchSolidarityFund } from '../groups/api';
import { Field } from '../auth/LoginPage';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatDateTime, formatMoney } from '@/lib/format';

export function SolidarityFundPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const { user } = useAuth();

  const { data: fund, isLoading } = useQuery({
    queryKey: ['group', id, 'solidarity-fund'],
    queryFn: () => fetchSolidarityFund(id),
  });

  const myMembership = fund?.byMember?.find((m: any) => m.user.id === user?.id);
  const isOrganizer =
    myMembership?.role === 'ORGANIZER' || user?.platformRole === 'SUPER_ADMIN';

  const [showAdd, setShowAdd] = useState<null | 'CREDIT' | 'DEBIT'>(null);
  const [amount, setAmount] = useState<number | ''>('');
  const [reason, setReason] = useState('');
  const [memberId, setMemberId] = useState<string>('');

  const addMutation = useMutation({
    mutationFn: (payload: any) => addSolidarityMovement(id, payload),
    onSuccess: () => {
      toast.success('Mouvement enregistré');
      setShowAdd(null);
      setAmount('');
      setReason('');
      setMemberId('');
      qc.invalidateQueries({ queryKey: ['group', id, 'solidarity-fund'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur'),
  });

  if (isLoading || !fund) return <div className="text-slate-500">Chargement…</div>;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!showAdd || typeof amount !== 'number') return;
    addMutation.mutate({ kind: showAdd, amount, reason, memberId: memberId || undefined });
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <Link to={`/groups/${id}`} className="text-sm text-slate-500 hover:underline">← Retour au groupe</Link>
        <h1 className="text-2xl font-semibold mt-1 flex items-center gap-2">
          <HandHeart size={22} /> Fonds de solidarité
        </h1>
        <p className="text-sm text-slate-500">
          {fund.solidarityPercent > 0
            ? `Alimentation automatique : ${fund.solidarityPercent} % des cotisations payées.`
            : `Aucun pourcentage automatique configuré (à régler dans les paramètres du groupe).`}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Kpi title="Solde disponible" value={formatMoney(fund.balance, fund.currency)} icon={<Wallet size={18} />} accent />
        <Kpi title="Auto (% cotisations)" value={formatMoney(fund.autoCredits, fund.currency)} icon={<ArrowUpCircle size={18} />} />
        <Kpi title="Crédits manuels" value={formatMoney(fund.manualCredits, fund.currency)} icon={<ArrowUpCircle size={18} />} />
        <Kpi title="Aides versées" value={formatMoney(fund.debits, fund.currency)} icon={<ArrowDownCircle size={18} />} />
      </div>

      {isOrganizer && (
        <div className="flex gap-2">
          <button className="btn-primary" onClick={() => { setShowAdd('CREDIT'); setAmount(''); setReason(''); setMemberId(''); }}>
            <ArrowUpCircle size={16} className="mr-1" /> Ajouter au fonds
          </button>
          <button className="btn-secondary" onClick={() => { setShowAdd('DEBIT'); setAmount(''); setReason(''); setMemberId(''); }}>
            <ArrowDownCircle size={16} className="mr-1" /> Verser une aide
          </button>
        </div>
      )}

      <div className="card p-5">
        <h2 className="font-semibold mb-3">Détail par membre</h2>
        <p className="text-xs text-slate-500 mb-3">
          Pour chaque membre du groupe : sa contribution au fonds (automatique + manuelle), les aides reçues, et son solde net.
        </p>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-500 uppercase">
            <tr>
              <th className="py-2">Membre</th>
              <th className="text-right">Contribution auto</th>
              <th className="text-right">Crédits manuels</th>
              <th className="text-right">Total apporté</th>
              <th className="text-right">Aides reçues</th>
              <th className="text-right">Net</th>
            </tr>
          </thead>
          <tbody>
            {fund.byMember.map((m: any) => (
              <tr key={m.memberId} className="border-t">
                <td className="py-2">
                  <div>{m.user.firstName} {m.user.lastName}</div>
                  <div className="text-xs text-slate-500">{m.user.email}</div>
                </td>
                <td className="text-right">{formatMoney(m.contribAuto, fund.currency)}</td>
                <td className="text-right">{formatMoney(m.contribManual, fund.currency)}</td>
                <td className="text-right font-medium">{formatMoney(m.contribTotal, fund.currency)}</td>
                <td className="text-right">{m.aidReceived > 0 ? <span className="text-rose-700">{formatMoney(m.aidReceived, fund.currency)}</span> : formatMoney(0, fund.currency)}</td>
                <td className={`text-right font-semibold ${m.net < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{formatMoney(m.net, fund.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold mb-3">Historique des mouvements manuels</h2>
        {fund.movements.length === 0 ? (
          <p className="text-sm text-slate-500">Aucun mouvement enregistré.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500 uppercase">
              <tr>
                <th className="py-2">Type</th>
                <th>Montant</th>
                <th>Motif</th>
                <th>Membre concerné</th>
                <th>Par</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {fund.movements.map((m: any) => (
                <tr key={m.id} className="border-t">
                  <td className="py-2">
                    <span className={`badge ${m.kind === 'CREDIT' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                      {m.kind === 'CREDIT' ? '+ ajout' : '− aide'}
                    </span>
                  </td>
                  <td>{formatMoney(m.amount, fund.currency)}</td>
                  <td className="max-w-md truncate" title={m.reason}>{m.reason}</td>
                  <td>{m.member ? `${m.member.user.firstName} ${m.member.user.lastName}` : <span className="text-slate-400">—</span>}</td>
                  <td>{m.performedBy.firstName} {m.performedBy.lastName}</td>
                  <td>{formatDateTime(m.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-30 p-4">
          <div className="card p-6 w-full max-w-md">
            <h3 className="font-semibold mb-4">
              {showAdd === 'CREDIT' ? 'Ajouter un crédit au fonds' : 'Verser une aide'}
            </h3>
            <form onSubmit={onSubmit} className="space-y-3">
              <Field label={`Montant (${fund.currency})`}>
                <input
                  type="number" min={0.01} step="0.01" className="input" required
                  value={amount} onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))}
                />
              </Field>
              <Field label="Motif" hint={showAdd === 'CREDIT' ? 'Ex : don exceptionnel, ajustement comptable' : 'Ex : maladie, sinistre, urgence familiale'}>
                <textarea className="input" rows={2} required minLength={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
              <Field label={showAdd === 'DEBIT' ? 'Bénéficiaire' : 'Membre concerné'} hint={showAdd === 'DEBIT' ? 'Choisissez le membre qui reçoit l\'aide' : 'Optionnel'}>
                <select className="input" value={memberId} onChange={(e) => setMemberId(e.target.value)} required={showAdd === 'DEBIT'}>
                  <option value="">— Aucun —</option>
                  {fund.byMember.map((m: any) => (
                    <option key={m.memberId} value={m.memberId}>
                      {m.user.firstName} {m.user.lastName}
                    </option>
                  ))}
                </select>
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
    </div>
  );
}

function Kpi({ title, value, icon, accent }: { title: string; value: React.ReactNode; icon: React.ReactNode; accent?: boolean }) {
  return (
    <div className={`card p-4 ${accent ? 'border-brand-200 bg-brand-50/40' : ''}`}>
      <div className="flex items-center justify-between text-slate-500 text-sm">
        <span>{title}</span>
        <span>{icon}</span>
      </div>
      <div className="text-xl font-semibold mt-2">{value}</div>
    </div>
  );
}
