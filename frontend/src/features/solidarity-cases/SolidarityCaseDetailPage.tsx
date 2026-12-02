import { FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PAYMENT_REFRESH_MS, refreshPaymentViews } from '@/lib/refresh';
import { CalendarDays, CheckCircle2, HandHeart, Lock } from 'lucide-react';
import {
  closeSolidarityCase,
  fetchMembers,
  fetchSolidarityCase,
  recordCasePayment,
} from '../groups/api';
import { Field } from '../auth/LoginPage';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatDate, formatMoney } from '@/lib/format';

export function SolidarityCaseDetailPage() {
  const { id = '', caseId = '' } = useParams();
  const qc = useQueryClient();
  const { user } = useAuth();

  const { data: c, isLoading } = useQuery({
    queryKey: ['group', id, 'solidarity-cases', caseId],
    queryFn: () => fetchSolidarityCase(id, caseId),
    refetchInterval: PAYMENT_REFRESH_MS,
  });
  const { data: members = [] } = useQuery({
    queryKey: ['group', id, 'members'],
    queryFn: () => fetchMembers(id),
  });

  const myMembership = members.find((m: any) => m.userId === user?.id);
  const isOrganizer =
    myMembership?.role === 'ORGANIZER' || user?.platformRole === 'SUPER_ADMIN';
  const canRecord = isOrganizer || myMembership?.role === 'TREASURER';

  const [payingId, setPayingId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState<number | ''>('');
  const [payDate, setPayDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [payNotes, setPayNotes] = useState('');

  const payMutation = useMutation({
    mutationFn: (payload: { contributionId: string; amount: number; paidAt?: string; notes?: string }) =>
      recordCasePayment(id, caseId, payload.contributionId, {
        amount: payload.amount,
        paidAt: payload.paidAt,
        notes: payload.notes,
      }),
    onSuccess: () => {
      toast.success('Paiement enregistré');
      setPayingId(null);
      setPayAmount('');
      setPayNotes('');
      setPayDate(new Date().toISOString().slice(0, 10));
      refreshPaymentViews(qc, id);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message ?? 'Erreur');
      refreshPaymentViews(qc, id);
    },
  });

  const closeMutation = useMutation({
    mutationFn: () => closeSolidarityCase(id, caseId),
    onSuccess: () => {
      toast.success('Cas clôturé');
      qc.invalidateQueries({ queryKey: ['group', id, 'solidarity-cases', caseId] });
      qc.invalidateQueries({ queryKey: ['group', id, 'solidarity-cases'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur'),
  });

  if (isLoading || !c) return <div className="text-slate-500">Chargement…</div>;

  // Décomposition : principal (revient au bénéficiaire) vs pénalité (alimente le compte pénalité du groupe).
  let principalDue = 0, principalPaid = 0, penaltyApplied = 0, penaltyPaid = 0;
  for (const x of c.contributions) {
    const due = Number(x.amountDue);
    const paid = Number(x.amountPaid);
    const pen = Number(x.penaltyApplied);
    principalDue += due;
    principalPaid += Math.min(due, paid);
    penaltyApplied += pen;
    penaltyPaid += Math.max(0, Math.min(pen, paid - due));
  }
  const beneficiaryRemaining = principalDue - principalPaid;
  const penaltyRemaining = penaltyApplied - penaltyPaid;
  const totalDue = principalDue + penaltyApplied;
  const totalPaid = principalPaid + penaltyPaid;
  const rule = c.penaltyRule ?? { type: 'NONE' };

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!payingId || typeof payAmount !== 'number') return;
    payMutation.mutate({
      contributionId: payingId,
      amount: payAmount,
      paidAt: payDate ? new Date(payDate).toISOString() : undefined,
      notes: payNotes || undefined,
    });
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link to={`/groups/${id}/solidarity-cases`} className="text-sm text-slate-500 hover:underline">← Liste des cas</Link>
          <h1 className="text-2xl font-semibold mt-1 flex items-center gap-2">
            <HandHeart size={22} /> {c.title}
            <span className={`badge ${c.status === 'OPEN' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
              {c.status.toLowerCase()}
            </span>
          </h1>
          {c.description && <p className="text-sm text-slate-500 mt-1">{c.description}</p>}
        </div>
        {isOrganizer && c.status === 'OPEN' && (
          <button className="btn-secondary" onClick={() => closeMutation.mutate()} disabled={closeMutation.isPending}>
            <Lock size={16} className="mr-1" /> Clôturer
          </button>
        )}
      </div>

      {c.beneficiary && (
        <div className="card p-4 border-brand-200 bg-brand-50/40">
          <div className="text-xs text-brand-900 uppercase font-semibold mb-1">Bénéficiaire</div>
          <div className="font-semibold text-lg">
            {c.beneficiary.user.firstName} {c.beneficiary.user.lastName}
          </div>
          <div className="text-xs text-slate-600">{c.beneficiary.user.email}</div>
          <p className="text-xs text-slate-500 mt-2">
            Ce membre ne paie pas pour ce cas — il reçoit le principal collecté auprès des autres
            membres. Les pénalités éventuelles alimentent le compte de pénalité du groupe.
          </p>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="card p-4 border-brand-200 bg-brand-50/40">
          <div className="text-xs text-brand-900 uppercase font-semibold mb-2">
            Pour le bénéficiaire (principal)
          </div>
          <div className="text-2xl font-semibold">
            {formatMoney(principalPaid, c.currency)}
            <span className="text-base text-slate-500 font-normal"> / {formatMoney(principalDue, c.currency)}</span>
          </div>
          {beneficiaryRemaining > 0 && (
            <div className="text-sm text-rose-700 mt-1">
              Reste à collecter pour le bénéficiaire : {formatMoney(beneficiaryRemaining, c.currency)}
            </div>
          )}
        </div>
        <div className="card p-4 border-amber-300 bg-amber-50/40">
          <div className="text-xs text-amber-900 uppercase font-semibold mb-2">
            Pour le compte de pénalité du groupe
          </div>
          <div className="text-2xl font-semibold text-amber-900">
            {formatMoney(penaltyPaid, c.currency)}
            <span className="text-base text-amber-800 font-normal"> / {formatMoney(penaltyApplied, c.currency)}</span>
          </div>
          {penaltyRemaining > 0 && (
            <div className="text-sm text-amber-800 mt-1">
              Reste à recouvrer en pénalité : {formatMoney(penaltyRemaining, c.currency)}
            </div>
          )}
          {penaltyApplied === 0 && (
            <div className="text-sm text-slate-500 mt-1">Aucune pénalité appliquée pour l'instant.</div>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3 text-sm">
        <Kpi title="Par membre" value={formatMoney(c.amountPerMember, c.currency)} />
        <Kpi title="Échéance" value={formatDate(c.dueDate)} icon={<CalendarDays size={16} />} />
        <Kpi title="Total collecté" value={`${formatMoney(totalPaid, c.currency)} / ${formatMoney(totalDue, c.currency)}`} accent />
      </div>

      <div className="card p-4">
        <h2 className="font-semibold mb-2">Règle de pénalité</h2>
        <p className="text-sm text-slate-600">
          {rule.type === 'NONE' && 'Aucune pénalité en cas de retard.'}
          {rule.type === 'FIXED' && (
            <>
              Montant fixe : <strong>{formatMoney(rule.value, c.currency)}</strong>
              {rule.perDay ? ' par jour de retard.' : " ajouté si paiement après l'échéance."}
            </>
          )}
          {rule.type === 'PERCENT' && (
            <>
              {rule.value} % du montant dû{rule.perDay ? ' par jour de retard.' : " ajouté si paiement après l'échéance."}
            </>
          )}
        </p>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
            <tr>
              <th className="p-3">Membre</th>
              <th>Dû</th>
              <th>Pénalité</th>
              <th>Payé</th>
              <th>Reste</th>
              <th>Statut</th>
              <th>Date paiement</th>
              {canRecord && c.status === 'OPEN' && <th className="text-right pr-3">Action</th>}
            </tr>
          </thead>
          <tbody>
            {c.contributions.map((cb: any) => {
              const due = Number(cb.amountDue);
              const pen = Number(cb.penaltyApplied);
              const paid = Number(cb.amountPaid);
              const rem = due + pen - paid;
              return (
                <tr key={cb.id} className="border-t">
                  <td className="p-3">
                    <div className="font-medium">{cb.member.user.firstName} {cb.member.user.lastName}</div>
                    <div className="text-xs text-slate-500">{cb.member.user.email}</div>
                  </td>
                  <td>{formatMoney(due, c.currency)}</td>
                  <td>{formatMoney(pen, c.currency)}</td>
                  <td className="text-emerald-700">{formatMoney(paid, c.currency)}</td>
                  <td className={rem > 0 ? 'text-rose-700 font-medium' : ''}>{formatMoney(rem, c.currency)}</td>
                  <td>
                    <span className={`badge ${
                      cb.status === 'PAID' ? 'bg-emerald-100 text-emerald-700'
                      : cb.status === 'LATE' ? 'bg-red-100 text-red-700'
                      : cb.status === 'PARTIAL' ? 'bg-amber-100 text-amber-700'
                      : 'bg-slate-100 text-slate-600'
                    }`}>
                      {cb.status.toLowerCase()}
                    </span>
                  </td>
                  <td>{cb.paidAt ? formatDate(cb.paidAt) : <span className="text-slate-400">—</span>}</td>
                  {canRecord && c.status === 'OPEN' && (
                    <td className="text-right pr-3">
                      {rem > 0 ? (
                        <button
                          className="text-brand-600 hover:underline text-xs"
                          onClick={() => {
                            setPayingId(cb.id);
                            setPayAmount(rem);
                            setPayDate(new Date().toISOString().slice(0, 10));
                            setPayNotes('');
                          }}
                        >
                          Enregistrer paiement
                        </button>
                      ) : (
                        <CheckCircle2 size={14} className="inline text-emerald-600" />
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {payingId && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-30 p-4">
          <div className="card p-6 w-full max-w-md">
            <h3 className="font-semibold mb-4">Enregistrer un paiement</h3>
            <form onSubmit={onSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label={`Montant (${c.currency})`}>
                  <input type="number" min={0.01} step="0.01" required className="input" value={payAmount} onChange={(e) => setPayAmount(e.target.value === '' ? '' : Number(e.target.value))} />
                </Field>
                <Field label="Date du paiement">
                  <input type="date" required max={new Date().toISOString().slice(0, 10)} className="input" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
                </Field>
              </div>
              <Field label="Notes" hint="Optionnel">
                <textarea className="input" rows={2} value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
              </Field>
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-secondary" onClick={() => setPayingId(null)}>Annuler</button>
                <button type="submit" className="btn-primary" disabled={!payAmount || payMutation.isPending}>
                  {payMutation.isPending ? 'Enregistrement…' : 'Valider'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Kpi({ title, value, icon, accent, warn }: { title: string; value: React.ReactNode; icon?: React.ReactNode; accent?: boolean; warn?: boolean }) {
  const tone = warn ? 'border-amber-300 bg-amber-50/60' : accent ? 'border-brand-200 bg-brand-50/40' : '';
  return (
    <div className={`card p-4 ${tone}`}>
      <div className={`flex items-center justify-between text-sm ${warn ? 'text-amber-800' : 'text-slate-500'}`}>
        <span>{title}</span>
        <span>{icon}</span>
      </div>
      <div className={`text-lg font-semibold mt-2 ${warn ? 'text-amber-900' : ''}`}>{value}</div>
    </div>
  );
}
