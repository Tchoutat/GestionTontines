import { FormEvent, Fragment, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PAYMENT_REFRESH_MS, refreshPaymentViews } from '@/lib/refresh';
import { ArrowDownCircle, ArrowUpCircle, ChevronDown, ChevronRight, ShieldAlert, Wallet } from 'lucide-react';
import {
  addPenaltyMovement,
  fetchCycles,
  fetchMembers,
  fetchPenaltyAccount,
  payManualPenalty,
  recordPayment,
} from '../groups/api';
import { Field } from '../auth/LoginPage';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';

export function PenaltyAccountPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const { user } = useAuth();

  const { data: account, isLoading } = useQuery({
    queryKey: ['group', id, 'penalty-account'],
    queryFn: () => fetchPenaltyAccount(id),
    refetchInterval: PAYMENT_REFRESH_MS,
  });
  const { data: members = [] } = useQuery({
    queryKey: ['group', id, 'members'],
    queryFn: () => fetchMembers(id),
  });

  const { data: cycles = [] } = useQuery({
    queryKey: ['group', id, 'cycles'],
    queryFn: () => fetchCycles(id),
  });

  const myMembership = members.find((m: any) => m.userId === user?.id);
  const isOrganizer =
    myMembership?.role === 'ORGANIZER' || user?.platformRole === 'SUPER_ADMIN';
  const canRecordPenaltyPayment =
    isOrganizer || myMembership?.role === 'TREASURER';

  const [showAdd, setShowAdd] = useState<null | 'CREDIT' | 'DEBIT'>(null);
  const [amount, setAmount] = useState<number | ''>('');
  const [reason, setReason] = useState('');
  const [memberId, setMemberId] = useState<string>('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const [payPenaltyCtx, setPayPenaltyCtx] = useState<null | (
    | {
        source: 'CONTRIBUTION';
        memberName: string;
        label: string;
        cycleId: string;
        memberIdOnContribution: string;
        maxAmount: number;
      }
    | {
        source: 'MANUAL';
        memberName: string;
        label: string;
        movementId: string;
        maxAmount: number;
      }
  )>(null);
  const [penaltyAmount, setPenaltyAmount] = useState<number | ''>('');
  const [penaltyDate, setPenaltyDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [penaltyNotes, setPenaltyNotes] = useState('');

  const addMutation = useMutation({
    mutationFn: (payload: any) => addPenaltyMovement(id, payload),
    onSuccess: () => {
      toast.success('Mouvement enregistré');
      setShowAdd(null);
      setAmount('');
      setReason('');
      setMemberId('');
      qc.invalidateQueries({ queryKey: ['group', id, 'penalty-account'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur'),
  });

  const penaltyPayMutation = useMutation({
    mutationFn: (payload: {
      source: 'CONTRIBUTION' | 'MANUAL';
      cycleId?: string;
      memberId?: string;
      movementId?: string;
      amount: number;
      paidAt?: string;
      notes?: string;
    }) => {
      if (payload.source === 'CONTRIBUTION') {
        return recordPayment(id, payload.cycleId!, payload.memberId!, {
          amount: payload.amount,
          paidAt: payload.paidAt,
          notes: payload.notes,
        });
      }
      return payManualPenalty(id, payload.movementId!, {
        amount: payload.amount,
        paidAt: payload.paidAt,
        notes: payload.notes,
      });
    },
    onSuccess: () => {
      toast.success('Paiement de pénalité enregistré');
      setPayPenaltyCtx(null);
      setPenaltyAmount('');
      setPenaltyNotes('');
      setPenaltyDate(new Date().toISOString().slice(0, 10));
      refreshPaymentViews(qc, id);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message ?? 'Erreur');
      refreshPaymentViews(qc, id);
    },
  });

  if (isLoading || !account) return <div className="text-slate-500">Chargement…</div>;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!showAdd || typeof amount !== 'number') return;
    addMutation.mutate({
      kind: showAdd,
      amount,
      reason,
      memberId: memberId || undefined,
    });
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <Link to={`/groups/${id}`} className="text-sm text-slate-500 hover:underline">← Retour au groupe</Link>
        <h1 className="text-2xl font-semibold mt-1 flex items-center gap-2">
          <ShieldAlert size={22} /> Compte de pénalité
        </h1>
        <p className="text-sm text-slate-500">
          Suivi des pénalités collectées et des mouvements gérés par l'organisateur.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <KpiCard
          title="Pénalités payées"
          value={formatMoney(account.totalPaid, account.currency)}
          icon={<ArrowUpCircle size={18} />}
          hint="Montant déjà encaissé"
          accent
        />
        <KpiCard
          title="Pénalités ouvertes"
          value={formatMoney(account.totalOpen, account.currency)}
          icon={<ShieldAlert size={18} />}
          hint="Reste à collecter"
          warn
        />
        <KpiCard
          title="Total appliqué"
          value={formatMoney(account.totalApplied, account.currency)}
          icon={<Wallet size={18} />}
          hint="Somme : payées + ouvertes"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <KpiCard title="Pénalités auto" value={formatMoney(account.autoCredits, account.currency)} icon={<ArrowUpCircle size={18} />} hint="Appliquées sur cotisations" />
        <KpiCard title="Crédits manuels" value={formatMoney(account.manualCredits, account.currency)} icon={<ArrowUpCircle size={18} />} hint="Ajoutés par l'organisateur" />
        <KpiCard title="Débits du compte" value={formatMoney(account.debits, account.currency)} icon={<ArrowDownCircle size={18} />} hint="Retraits / remboursements" />
      </div>

      {isOrganizer && (
        <div className="flex gap-2">
          <button className="btn-primary" onClick={() => { setShowAdd('CREDIT'); setAmount(''); setReason(''); setMemberId(''); }}>
            <ArrowUpCircle size={16} className="mr-1" /> Ajouter une pénalité manuelle
          </button>
          <button className="btn-secondary" onClick={() => { setShowAdd('DEBIT'); setAmount(''); setReason(''); setMemberId(''); }}>
            <ArrowDownCircle size={16} className="mr-1" /> Enregistrer un retrait
          </button>
        </div>
      )}

      <div className="card p-5">
        <h2 className="font-semibold mb-3">Aperçu par membre</h2>
        <p className="text-xs text-slate-500 mb-3">
          Pour chaque membre du groupe : total des pénalités appliquées, déjà payé, restant à payer
          et date du dernier règlement de pénalité. Cliquez pour déplier le détail par cycle.
        </p>
        {account.byMember.filter((m: any) => m.totalApplied > 0).length === 0 ? (
          <p className="text-sm text-slate-500">Aucun membre n'a encore reçu de pénalité.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500 uppercase">
              <tr>
                <th className="py-2 w-6"></th>
                <th>Membre</th>
                <th className="text-right">Total pénalité</th>
                <th className="text-right">Déjà payé</th>
                <th className="text-right">À payer</th>
                <th>Dernier paiement</th>
              </tr>
            </thead>
            <tbody>
              {account.byMember
                .filter((m: any) => m.totalApplied > 0)
                .map((m: any) => {
                  const isOpen = !!expanded[m.memberId];
                  return (
                    <Fragment key={m.memberId}>
                      <tr
                        className="border-t hover:bg-slate-50 cursor-pointer"
                        onClick={() => setExpanded((e) => ({ ...e, [m.memberId]: !e[m.memberId] }))}
                      >
                        <td className="py-2 text-slate-400">
                          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </td>
                        <td>
                          <div>{m.user.firstName} {m.user.lastName}</div>
                          <div className="text-xs text-slate-500">{m.user.email}</div>
                        </td>
                        <td className="text-right">{formatMoney(m.totalApplied, account.currency)}</td>
                        <td className="text-right text-emerald-700">{formatMoney(m.totalPaid, account.currency)}</td>
                        <td className={`text-right font-semibold ${m.totalRemaining > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {formatMoney(m.totalRemaining, account.currency)}
                        </td>
                        <td>{m.lastPaidAt ? formatDateTime(m.lastPaidAt) : <span className="text-slate-400">—</span>}</td>
                      </tr>
                      {isOpen && (
                        <tr key={`${m.memberId}-details`} className="bg-slate-50">
                          <td></td>
                          <td colSpan={5} className="py-2 pr-3">
                            <table className="w-full text-xs">
                              <thead className="text-left text-[10px] text-slate-500 uppercase">
                                <tr>
                                  <th className="py-1">Source</th>
                                  <th>Référence</th>
                                  <th className="text-right">Pénalité</th>
                                  <th className="text-right">Payé</th>
                                  <th className="text-right">Restant</th>
                                  <th>Date paiement</th>
                                  <th>Statut</th>
                                  {canRecordPenaltyPayment && <th className="text-right">Action</th>}
                                </tr>
                              </thead>
                              <tbody>
                                {m.details.map((d: any) => {
                                  const isManual = d.source === 'MANUAL';
                                  const isCase = d.source === 'CASE';
                                  const isContribution = d.source === 'CONTRIBUTION';
                                  const cycle = isContribution ? cycles.find((c: any) => c.number === d.cycleNumber) : null;
                                  const key = isManual ? d.movementId : isCase ? d.caseContributionId : d.contributionId;
                                  // Les pénalités CASE se règlent par le paiement de la contribution du cas
                                  // (donc pas d'action directe ici, juste affichage).
                                  const canPay =
                                    canRecordPenaltyPayment &&
                                    d.penaltyRemaining > 0 &&
                                    (isManual || isContribution) &&
                                    (isManual || !!cycle);
                                  return (
                                    <tr key={key} className="border-t">
                                      <td className="py-1">
                                        <span className={`badge text-[10px] ${
                                          isManual ? 'bg-violet-100 text-violet-700'
                                          : isCase ? 'bg-rose-100 text-rose-700'
                                          : 'bg-slate-100 text-slate-700'
                                        }`}>
                                          {isManual ? 'manuelle' : isCase ? 'cas solid.' : 'cotisation'}
                                        </span>
                                      </td>
                                      <td>
                                        {isManual ? (
                                          <span title={d.reason}>{d.reason.length > 40 ? d.reason.slice(0, 40) + '…' : d.reason}</span>
                                        ) : isCase ? (
                                          <span title={d.caseTitle}>
                                            {d.caseTitle.length > 30 ? d.caseTitle.slice(0, 30) + '…' : d.caseTitle}
                                            {' — '}{formatDate(d.caseDueDate)}
                                          </span>
                                        ) : (
                                          <>Cycle {d.cycleNumber} — {formatDate(d.cycleEndDate)}</>
                                        )}
                                      </td>
                                      <td className="text-right">{formatMoney(d.penaltyApplied, account.currency)}</td>
                                      <td className="text-right text-emerald-700">{formatMoney(d.penaltyPaid, account.currency)}</td>
                                      <td className={`text-right ${d.penaltyRemaining > 0 ? 'text-rose-700' : ''}`}>
                                        {formatMoney(d.penaltyRemaining, account.currency)}
                                      </td>
                                      <td>{d.paidAt ? formatDate(d.paidAt) : <span className="text-slate-400">—</span>}</td>
                                      <td>
                                        <span className={`badge ${d.status === 'PAID' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                          {d.status.toLowerCase()}
                                        </span>
                                      </td>
                                      {canRecordPenaltyPayment && (
                                        <td className="text-right">
                                          {canPay ? (
                                            <button
                                              className="text-brand-600 hover:underline"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                if (isManual) {
                                                  setPayPenaltyCtx({
                                                    source: 'MANUAL',
                                                    memberName: `${m.user.firstName} ${m.user.lastName}`,
                                                    label: `pénalité manuelle — ${d.reason}`,
                                                    movementId: d.movementId,
                                                    maxAmount: d.penaltyRemaining,
                                                  });
                                                } else {
                                                  setPayPenaltyCtx({
                                                    source: 'CONTRIBUTION',
                                                    memberName: `${m.user.firstName} ${m.user.lastName}`,
                                                    label: `cycle ${d.cycleNumber}`,
                                                    cycleId: cycle!.id,
                                                    memberIdOnContribution: m.memberId,
                                                    maxAmount: d.penaltyRemaining,
                                                  });
                                                }
                                                setPenaltyAmount(d.penaltyRemaining);
                                                setPenaltyDate(new Date().toISOString().slice(0, 10));
                                                setPenaltyNotes('');
                                              }}
                                            >
                                              Enregistrer paiement
                                            </button>
                                          ) : (
                                            <span className="text-slate-400">—</span>
                                          )}
                                        </td>
                                      )}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
            </tbody>
          </table>
        )}
      </div>

      <div className="card p-5">
        <h2 className="font-semibold mb-3">Mouvements manuels</h2>
        {account.movements.length === 0 ? (
          <p className="text-sm text-slate-500">Aucun mouvement enregistré.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500 uppercase">
              <tr>
                <th className="py-2">Type</th>
                <th>Montant</th>
                <th>Motif</th>
                <th>Membre lié</th>
                <th>Par</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {account.movements.map((m: any) => (
                <tr key={m.id} className="border-t">
                  <td className="py-2">
                    <span className={`badge ${m.kind === 'CREDIT' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                      {m.kind === 'CREDIT' ? '+ crédit' : '− débit'}
                    </span>
                  </td>
                  <td>{formatMoney(m.amount, account.currency)}</td>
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

      {payPenaltyCtx && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-30 p-4">
          <div className="card p-6 w-full max-w-md">
            <h3 className="font-semibold mb-2">Paiement de pénalité</h3>
            <p className="text-sm text-slate-600 mb-4">
              <strong>{payPenaltyCtx.memberName}</strong> — {payPenaltyCtx.label}
              <span className="block text-xs text-slate-500 mt-1">
                Pénalité restant à régler : {formatMoney(payPenaltyCtx.maxAmount, account.currency)}
              </span>
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!payPenaltyCtx || typeof penaltyAmount !== 'number') return;
                if (payPenaltyCtx.source === 'MANUAL') {
                  penaltyPayMutation.mutate({
                    source: 'MANUAL',
                    movementId: payPenaltyCtx.movementId,
                    amount: penaltyAmount,
                    paidAt: penaltyDate ? new Date(penaltyDate).toISOString() : undefined,
                    notes: penaltyNotes || undefined,
                  });
                } else {
                  penaltyPayMutation.mutate({
                    source: 'CONTRIBUTION',
                    cycleId: payPenaltyCtx.cycleId,
                    memberId: payPenaltyCtx.memberIdOnContribution,
                    amount: penaltyAmount,
                    paidAt: penaltyDate ? new Date(penaltyDate).toISOString() : undefined,
                    notes: penaltyNotes ? `Paiement pénalité — ${penaltyNotes}` : 'Paiement pénalité',
                  });
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <Field label={`Montant (${account.currency})`}>
                  <input
                    type="number" min={0.01} step="0.01" max={payPenaltyCtx.maxAmount}
                    className="input" required
                    value={penaltyAmount}
                    onChange={(e) => setPenaltyAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  />
                </Field>
                <Field label="Date du paiement">
                  <input
                    type="date" className="input" required
                    max={new Date().toISOString().slice(0, 10)}
                    value={penaltyDate}
                    onChange={(e) => setPenaltyDate(e.target.value)}
                  />
                </Field>
              </div>
              <Field label="Notes" hint="Optionnel">
                <textarea className="input" rows={2} value={penaltyNotes} onChange={(e) => setPenaltyNotes(e.target.value)} />
              </Field>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="btn-secondary" onClick={() => setPayPenaltyCtx(null)}>Annuler</button>
                <button
                  type="submit"
                  disabled={!penaltyAmount || !penaltyDate || penaltyPayMutation.isPending}
                  className="btn-primary"
                >
                  {penaltyPayMutation.isPending ? 'Enregistrement…' : 'Valider'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-30 p-4">
          <div className="card p-6 w-full max-w-md">
            <h3 className="font-semibold mb-4">
              {showAdd === 'CREDIT' ? 'Ajouter une pénalité manuelle' : 'Enregistrer un retrait'}
            </h3>
            <form onSubmit={onSubmit} className="space-y-3">
              <Field label={`Montant (${account.currency})`}>
                <input
                  type="number" min={0.01} step="0.01" className="input" required
                  value={amount} onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))}
                />
              </Field>
              <Field label="Motif" hint={showAdd === 'CREDIT' ? 'Ex : avertissement, sanction conseil' : 'Ex : remboursement, transfert vers fonds de solidarité'}>
                <textarea className="input" rows={2} required minLength={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
              <Field label="Membre concerné" hint="Optionnel">
                <select className="input" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
                  <option value="">— Aucun —</option>
                  {members.map((m: any) => (
                    <option key={m.id} value={m.id}>{m.user.firstName} {m.user.lastName}</option>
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

function KpiCard({ title, value, icon, hint, accent, warn }: { title: string; value: React.ReactNode; icon: React.ReactNode; hint?: string; accent?: boolean; warn?: boolean }) {
  const tone = warn
    ? 'border-amber-300 bg-amber-50/60'
    : accent
    ? 'border-brand-200 bg-brand-50/40'
    : '';
  return (
    <div className={`card p-4 ${tone}`}>
      <div className={`flex items-center justify-between text-sm ${warn ? 'text-amber-800' : 'text-slate-500'}`}>
        <span>{title}</span>
        <span>{icon}</span>
      </div>
      <div className={`text-xl font-semibold mt-2 ${warn ? 'text-amber-900' : ''}`}>{value}</div>
      {hint && <div className={`text-xs mt-1 ${warn ? 'text-amber-700' : 'text-slate-500'}`}>{hint}</div>}
    </div>
  );
}
