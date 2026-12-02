import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Banknote, CalendarClock, CheckCircle2, FileText, PlayCircle } from 'lucide-react';
import {
  confirmDistribution,
  fetchCycle,
  openCycle,
  previewDistribution,
  recordPayment,
  updateCycle,
} from '../groups/api';
import { formatDate, formatMoney } from '@/lib/format';
import { Field } from '../auth/LoginPage';
import { PAYMENT_REFRESH_MS, refreshPaymentViews } from '@/lib/refresh';
import { pendingByTarget, useDeclarations } from '../payments/PaymentDeclarations';

export function CyclePage() {
  const { id = '', cycleId = '' } = useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const { data: cycle } = useQuery({
    queryKey: ['cycle', id, cycleId],
    queryFn: () => fetchCycle(id, cycleId),
    refetchInterval: PAYMENT_REFRESH_MS,
  });
  const { data: declarations = [] } = useDeclarations(id);
  const pendingDeclared = pendingByTarget(declarations);

  const [payingMemberId, setPayingMemberId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<number | ''>('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [paymentDate, setPaymentDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [preview, setPreview] = useState<any>(null);
  const [showDatesModal, setShowDatesModal] = useState(false);
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');

  const openMutation = useMutation({
    mutationFn: () => openCycle(id, cycleId),
    onSuccess: () => {
      toast.success('Cycle ouvert');
      qc.invalidateQueries({ queryKey: ['cycle', id, cycleId] });
    },
  });

  const datesMutation = useMutation({
    mutationFn: (payload: { startDate?: string; endDate?: string }) =>
      updateCycle(id, cycleId, payload),
    onSuccess: () => {
      toast.success("Échéance mise à jour");
      setShowDatesModal(false);
      qc.invalidateQueries({ queryKey: ['cycle', id, cycleId] });
      qc.invalidateQueries({ queryKey: ['group', id, 'cycles'] });
      qc.invalidateQueries({ queryKey: ['group', id, 'dashboard'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur'),
  });

  const payMutation = useMutation({
    mutationFn: (payload: { memberId: string; amount: number; notes?: string; paidAt?: string }) =>
      recordPayment(id, cycleId, payload.memberId, {
        amount: payload.amount,
        notes: payload.notes,
        paidAt: payload.paidAt,
      }),
    onSuccess: () => {
      toast.success('Cotisation enregistrée');
      setPayingMemberId(null);
      setPaymentAmount('');
      setPaymentNotes('');
      setPaymentDate(new Date().toISOString().slice(0, 10));
      refreshPaymentViews(qc, id);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message ?? 'Erreur');
      refreshPaymentViews(qc, id);
    },
  });

  const previewMutation = useMutation({
    mutationFn: () => previewDistribution(id, cycleId),
    onSuccess: (data) => setPreview(data),
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur'),
  });

  const confirmMutation = useMutation({
    mutationFn: (token: string) => confirmDistribution(id, cycleId, token),
    onSuccess: () => {
      toast.success('Distribution effectuée');
      setPreview(null);
      refreshPaymentViews(qc, id);
    },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur'),
  });

  if (!cycle) return <div className="text-slate-500">Chargement…</div>;

  const group = cycle.group;
  const hasContributions = cycle.contributions.length > 0;
  const allPaid = hasContributions && cycle.contributions.every((c: any) => c.status === 'PAID');
  const role: string | null = cycle.currentUserRole ?? null;
  const canRecordPayment = role === 'ORGANIZER' || role === 'TREASURER';
  const canOpenCycle = role === 'ORGANIZER' || role === 'TREASURER';
  const canDistribute = role === 'ORGANIZER';
  const canEditDates =
    role === 'ORGANIZER' && cycle.status !== 'DISTRIBUTED' && cycle.status !== 'CLOSED';

  return (
    <div className="space-y-6">
      <button onClick={() => navigate(`/groups/${id}`)} className="text-sm text-slate-500 hover:underline">
        ← Retour au groupe
      </button>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Cycle {cycle.number}</h1>
          <p className="text-sm text-slate-500">
            {formatDate(cycle.startDate)} → {formatDate(cycle.endDate)} • {cycle.status}
          </p>
        </div>
        <div className="flex gap-2">
          {canEditDates && (
            <button
              className="btn-secondary"
              onClick={() => {
                setEditStart(new Date(cycle.startDate).toISOString().slice(0, 10));
                setEditEnd(new Date(cycle.endDate).toISOString().slice(0, 10));
                setShowDatesModal(true);
              }}
            >
              <CalendarClock size={16} className="mr-1" /> Modifier l'échéance
            </button>
          )}
          {cycle.status === 'SCHEDULED' && canOpenCycle && (
            <button className="btn-secondary" onClick={() => openMutation.mutate()}>
              <PlayCircle size={16} className="mr-1" /> Ouvrir le cycle
            </button>
          )}
          {allPaid && cycle.status !== 'DISTRIBUTED' && cycle.beneficiary && canDistribute && (
            <button className="btn-primary" onClick={() => previewMutation.mutate()}>
              <Banknote size={16} className="mr-1" /> Distribuer
            </button>
          )}
        </div>
      </div>

      {cycle.beneficiary && (
        <div className="card p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500 uppercase">Bénéficiaire du cycle</div>
            <div className="font-semibold">{cycle.beneficiary.user.firstName} {cycle.beneficiary.user.lastName}</div>
          </div>
          {cycle.status === 'DISTRIBUTED' && (
            <span className="badge bg-emerald-100 text-emerald-700"><CheckCircle2 size={14} className="mr-1" /> Distribué</span>
          )}
        </div>
      )}

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
            <tr>
              <th className="p-3">Membre</th>
              <th>Dû</th>
              <th>Payé</th>
              <th className="text-right">Total pénalité</th>
              <th className="text-right">Déjà payé</th>
              <th className="text-right">À payer</th>
              <th>Statut</th>
              <th className="pr-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {cycle.contributions.length === 0 && (
              <tr><td colSpan={8} className="p-6 text-center text-slate-500">Aucune cotisation. Ouvrez le cycle pour générer les lignes.</td></tr>
            )}
            {cycle.contributions.map((c: any) => {
              const due = Number(c.amountDue);
              const amountPaid = Number(c.amountPaid);
              const penaltyApplied = Number(c.penaltyApplied);
              const penaltyPaid = Math.max(0, Math.min(penaltyApplied, amountPaid - due));
              const penaltyRemaining = penaltyApplied - penaltyPaid;
              const totalRemaining = Math.round((due + penaltyApplied - amountPaid) * 100) / 100;
              const settled = c.status === 'PAID' || c.status === 'WAIVED' || totalRemaining <= 0;
              const declared = pendingDeclared[c.id] ?? 0;
              return (
              <tr key={c.id} className="border-t">
                <td className="p-3">
                  <div className="font-medium">{c.member.user.firstName} {c.member.user.lastName}</div>
                  <div className="text-xs text-slate-500">{c.member.user.email}</div>
                </td>
                <td>{formatMoney(c.amountDue, group.currency)}</td>
                <td>{formatMoney(c.amountPaid, group.currency)}</td>
                <td className="text-right">{formatMoney(penaltyApplied, group.currency)}</td>
                <td className="text-right text-emerald-700">{formatMoney(penaltyPaid, group.currency)}</td>
                <td className={`text-right font-semibold ${penaltyRemaining > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {formatMoney(penaltyRemaining, group.currency)}
                </td>
                <td>
                  <ContribBadge status={c.status} />
                  {!settled && declared > 0 && (
                    <div className="text-[11px] text-amber-700 mt-1">{formatMoney(declared, group.currency)} signalé, à valider</div>
                  )}
                </td>
                <td className="pr-3 text-right">
                  {settled ? (
                    <span className="text-xs text-emerald-700">Réglé</span>
                  ) : canRecordPayment && (
                    <button
                      className="text-brand-600 hover:underline text-xs disabled:text-slate-400 disabled:no-underline"
                      disabled={payMutation.isPending}
                      onClick={() => {
                        setPayingMemberId(c.memberId);
                        setPaymentAmount(totalRemaining);
                      }}
                    >
                      Enregistrer paiement
                    </button>
                  )}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {payingMemberId && (
        <Modal title="Enregistrer un paiement" onClose={() => setPayingMemberId(null)}>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Montant (${group.currency})`}>
                <input type="number" min={0.01} step="0.01" className="input" value={paymentAmount} onChange={(e) => setPaymentAmount(e.target.value === '' ? '' : Number(e.target.value))} />
              </Field>
              <Field label="Date du paiement" hint="Sert au calcul des pénalités">
                <input
                  type="date"
                  className="input"
                  value={paymentDate}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setPaymentDate(e.target.value)}
                />
              </Field>
            </div>
            <Field label="Notes" hint="Optionnel">
              <textarea className="input" rows={2} value={paymentNotes} onChange={(e) => setPaymentNotes(e.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setPayingMemberId(null)}>Annuler</button>
              <button
                disabled={!paymentAmount || !paymentDate || payMutation.isPending}
                className="btn-primary"
                onClick={() => {
                  if (!payingMemberId || typeof paymentAmount !== 'number') return;
                  payMutation.mutate({
                    memberId: payingMemberId,
                    amount: paymentAmount,
                    notes: paymentNotes || undefined,
                    paidAt: paymentDate ? new Date(paymentDate).toISOString() : undefined,
                  });
                }}
              >
                Valider
              </button>
            </div>
          </div>
        </Modal>
      )}

      {showDatesModal && (
        <Modal title={`Modifier l'échéance — Cycle ${cycle.number}`} onClose={() => setShowDatesModal(false)}>
          <div className="space-y-3">
            <p className="text-xs text-slate-500">
              L'échéance sert au calcul des pénalités de retard. Modifier ces dates ne ré-évalue
              pas les paiements déjà saisis (audit immuable).
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date de début">
                <input
                  type="date"
                  className="input"
                  value={editStart}
                  onChange={(e) => setEditStart(e.target.value)}
                />
              </Field>
              <Field label="Échéance">
                <input
                  type="date"
                  className="input"
                  value={editEnd}
                  onChange={(e) => setEditEnd(e.target.value)}
                />
              </Field>
            </div>
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setShowDatesModal(false)}>
                Annuler
              </button>
              <button
                disabled={!editStart || !editEnd || editEnd <= editStart || datesMutation.isPending}
                className="btn-primary"
                onClick={() =>
                  datesMutation.mutate({
                    startDate: new Date(editStart).toISOString(),
                    endDate: new Date(editEnd).toISOString(),
                  })
                }
              >
                Enregistrer
              </button>
            </div>
          </div>
        </Modal>
      )}

      {preview && (
        <Modal title="Confirmer la distribution" onClose={() => setPreview(null)}>
          <div className="space-y-3">
            <p className="text-sm">Vous êtes sur le point de distribuer :</p>
            <div className="bg-slate-50 p-3 rounded text-sm">
              <div>Bénéficiaire : <strong>{preview.beneficiary.firstName} {preview.beneficiary.lastName}</strong></div>
              <div>Montant : <strong>{formatMoney(preview.amount, preview.currency)}</strong></div>
            </div>
            <p className="text-xs text-slate-500 flex items-start gap-1">
              <FileText size={14} className="mt-0.5" /> Cette action est irréversible et générera un certificat de distribution.
            </p>
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setPreview(null)}>Annuler</button>
              <button
                disabled={confirmMutation.isPending}
                className="btn-primary"
                onClick={() => confirmMutation.mutate(preview.confirmationToken)}
              >
                Confirmer
              </button>
            </div>
          </div>
        </Modal>
      )}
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

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-30 p-4">
      <div className="card p-6 w-full max-w-md">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold">{title}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}
