import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, Clock, Send, X } from 'lucide-react';
import {
  cancelPaymentDeclaration,
  confirmPaymentDeclaration,
  declarePayment,
  listPaymentDeclarations,
  rejectPaymentDeclaration,
  type PaymentMode,
} from '../groups/api';
import { Field } from '../auth/LoginPage';
import { formatDate, formatMoney } from '@/lib/format';
import { PAYMENT_REFRESH_MS, refreshPaymentViews } from '@/lib/refresh';

export const MODE_LABELS: Record<PaymentMode, string> = {
  MANUAL: 'Espèces / en main propre',
  BANK_TRANSFER: 'Virement bancaire',
  MOBILE_MONEY: 'Mobile Money',
  CARD: 'Carte',
};

const STATUS: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'En attente de validation', cls: 'bg-amber-100 text-amber-700' },
  CONFIRMED: { label: 'Confirmé', cls: 'bg-emerald-100 text-emerald-700' },
  REJECTED: { label: 'Rejeté', cls: 'bg-red-100 text-red-700' },
  CANCELLED: { label: 'Annulé', cls: 'bg-slate-100 text-slate-500' },
};

export interface DeclareTarget {
  kind: 'CONTRIBUTION' | 'MANUAL_PENALTY' | 'CASH_ACCOUNT_TOPUP' | 'SOLIDARITY_CASE';
  /** Non applicable pour CASH_ACCOUNT_TOPUP (ne vise aucune dette préexistante). */
  targetId?: string;
  label: string;
  /**
   * Reste à payer, déjà diminué des paiements signalés en attente. Pour
   * CASH_ACCOUNT_TOPUP, sert seulement de montant suggéré : l'approvisionnement
   * du fond de caisse n'est pas plafonné à cette valeur.
   */
  available: number;
}

const errMsg = (err: any, fallback = 'Erreur') => {
  const m = err?.response?.data?.message;
  return Array.isArray(m) ? m.join(' — ') : m ?? fallback;
};

export function useDeclarations(groupId: string, enabled = true) {
  return useQuery({
    queryKey: ['group', groupId, 'payment-declarations'],
    queryFn: () => listPaymentDeclarations(groupId),
    enabled,
    refetchInterval: PAYMENT_REFRESH_MS,
  });
}

/** Somme des paiements signalés encore en attente, par cotisation / pénalité / cas de solidarité / fond de caisse. */
export function pendingByTarget(declarations: any[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of declarations) {
    if (d.status !== 'PENDING') continue;
    const key = d.contributionId ?? d.penaltyMovementId ?? d.solidarityCaseContributionId ?? 'CASH_ACCOUNT_TOPUP';
    out[key] = (out[key] ?? 0) + Number(d.amount);
  }
  return out;
}

/** Reste dû sur la cotisation / pénalité / cas de solidarité visé par un signalement (null si inconnu). */
function targetRemaining(d: any): number | null {
  if (d.kind === 'CONTRIBUTION' && d.contribution) {
    const c = d.contribution;
    if (c.status === 'PAID' || c.status === 'WAIVED') return 0;
    return Math.round((Number(c.amountDue) + Number(c.penaltyApplied) - Number(c.amountPaid)) * 100) / 100;
  }
  if (d.kind === 'MANUAL_PENALTY' && d.penaltyMovement) {
    return Math.round((Number(d.penaltyMovement.amount) - Number(d.penaltyMovement.paidAmount)) * 100) / 100;
  }
  if (d.kind === 'SOLIDARITY_CASE' && d.solidarityCaseContribution) {
    const sc = d.solidarityCaseContribution;
    return Math.round((Number(sc.amountDue) + Number(sc.penaltyApplied) - Number(sc.amountPaid)) * 100) / 100;
  }
  return null;
}

function declarationLabel(d: any): string {
  if (d.kind === 'CONTRIBUTION') return `Cotisation cycle ${d.contribution?.cycle?.number ?? '?'}`;
  if (d.kind === 'MANUAL_PENALTY') return `Pénalité — ${d.penaltyMovement?.reason ?? ''}`;
  if (d.kind === 'SOLIDARITY_CASE') return `Cas de solidarité — ${d.solidarityCaseContribution?.solidarityCase?.title ?? ''}`;
  return 'Fond de caisse';
}

// ---------------------------------------------------------------------------
// Membre : formulaire de signalement
// ---------------------------------------------------------------------------
export function DeclarePaymentModal({
  groupId,
  currency,
  target,
  onClose,
}: {
  groupId: string;
  currency: string;
  target: DeclareTarget;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);
  const [amount, setAmount] = useState(String(target.available));
  const [mode, setMode] = useState<PaymentMode>('MOBILE_MONEY');
  const [paidAt, setPaidAt] = useState(today);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');

  // L'approvisionnement du fond de caisse n'est pas plafonné : un membre peut
  // vouloir déposer plus que le simple manque par rapport au minimum requis.
  const hasCap = target.kind !== 'CASH_ACCOUNT_TOPUP';

  const mutation = useMutation({
    mutationFn: () =>
      declarePayment(groupId, {
        kind: target.kind,
        ...(target.kind === 'CONTRIBUTION' && { contributionId: target.targetId }),
        ...(target.kind === 'MANUAL_PENALTY' && { penaltyMovementId: target.targetId }),
        ...(target.kind === 'SOLIDARITY_CASE' && { solidarityCaseContributionId: target.targetId }),
        amount: Number(amount),
        mode,
        paidAt,
        reference: reference || undefined,
        note: note || undefined,
      }),
    onSuccess: () => {
      toast.success('Paiement signalé — le trésorier et l’organisateur ont été prévenus');
      refreshPaymentViews(qc, groupId);
      onClose();
    },
    onError: (err: any) => {
      toast.error(errMsg(err));
      refreshPaymentViews(qc, groupId);
    },
  });

  const value = Number(amount);
  const invalid = !(value > 0) || (hasCap && value > target.available + 0.0001);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!invalid) mutation.mutate();
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-30 p-4" role="dialog" aria-modal="true">
      <form onSubmit={submit} className="card p-6 w-full max-w-md space-y-4">
        <div>
          <h3 className="font-semibold text-lg">Signaler un paiement</h3>
          <p className="text-sm text-slate-500">
            {target.label}
            {hasCap ? (
              <> — reste à signaler : <strong>{formatMoney(target.available, currency)}</strong></>
            ) : (
              <> — aucun plafond, déclarez le montant réellement déposé</>
            )}
          </p>
        </div>
        <Field label={`Montant payé (${currency})`}>
          <input
            type="number"
            step="0.01"
            min="0.01"
            max={hasCap ? target.available : undefined}
            className="input"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            autoFocus
            required
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Mode de paiement">
            <select className="input" value={mode} onChange={(e) => setMode(e.target.value as PaymentMode)}>
              {Object.entries(MODE_LABELS).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </Field>
          <Field label="Date du paiement">
            <input type="date" className="input" value={paidAt} max={today} onChange={(e) => setPaidAt(e.target.value)} required />
          </Field>
        </div>
        <Field label="Référence (facultatif)" hint="N° de transaction Mobile Money, référence du virement…">
          <input className="input" maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <Field label="Message (facultatif)">
          <textarea className="input" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <p className="text-xs text-slate-500">
          Le paiement ne sera comptabilisé qu’après confirmation par le trésorier ou l’organisateur.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn-primary" disabled={invalid || mutation.isPending}>
            <Send size={16} className="mr-1" /> {mutation.isPending ? 'Envoi…' : 'Signaler'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Membre : historique de ses signalements
// ---------------------------------------------------------------------------
export function MyDeclarationsCard({ groupId, currency, declarations }: { groupId: string; currency: string; declarations: any[] }) {
  const qc = useQueryClient();
  const cancel = useMutation({
    mutationFn: (id: string) => cancelPaymentDeclaration(groupId, id),
    onSuccess: () => {
      toast.success('Signalement annulé');
      refreshPaymentViews(qc, groupId);
    },
    onError: (err: any) => {
      toast.error(errMsg(err));
      refreshPaymentViews(qc, groupId);
    },
  });

  if (declarations.length === 0) return null;
  return (
    <div className="card p-5">
      <h2 className="font-semibold mb-4">Mes paiements signalés</h2>
      <ul className="text-sm divide-y">
        {declarations.slice(0, 10).map((d) => (
          <li key={d.id} className="py-2 flex items-start justify-between gap-3">
            <div>
              <div className="font-medium">
                {declarationLabel(d)} — {formatMoney(d.amount, currency)}
              </div>
              <div className="text-xs text-slate-500">
                {MODE_LABELS[d.mode as PaymentMode] ?? d.mode} • payé le {formatDate(d.paidAt)}
                {d.reference && <> • réf. {d.reference}</>}
              </div>
              {d.status === 'REJECTED' && d.rejectionReason && (
                <div className="text-xs text-red-600 mt-1">Motif du rejet : {d.rejectionReason}</div>
              )}
              {d.status === 'CANCELLED' && d.rejectionReason && (
                <div className="text-xs text-slate-500 mt-1">{d.rejectionReason}</div>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className={`badge ${STATUS[d.status]?.cls}`}>{STATUS[d.status]?.label ?? d.status}</span>
              {d.status === 'PENDING' && (
                <button
                  className="text-xs text-slate-500 hover:text-red-600 hover:underline"
                  disabled={cancel.isPending}
                  onClick={() => cancel.mutate(d.id)}
                >
                  Annuler
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Trésorier / organisateur : paiements à valider
// ---------------------------------------------------------------------------
export function PendingDeclarationsCard({
  groupId,
  currency,
  declarations,
  currentUserId,
}: {
  groupId: string;
  currency: string;
  declarations: any[];
  currentUserId?: string;
}) {
  const qc = useQueryClient();
  const [rejecting, setRejecting] = useState<any | null>(null);
  const [reason, setReason] = useState('');

  const pending = declarations.filter((d) => d.status === 'PENDING');

  const confirm = useMutation({
    mutationFn: (id: string) => confirmPaymentDeclaration(groupId, id),
    onSuccess: () => {
      toast.success('Paiement confirmé et enregistré');
      refreshPaymentViews(qc, groupId);
    },
    onError: (err: any) => {
      toast.error(errMsg(err));
      refreshPaymentViews(qc, groupId);
    },
  });
  const reject = useMutation({
    mutationFn: () => rejectPaymentDeclaration(groupId, rejecting.id, reason.trim()),
    onSuccess: () => {
      toast.success('Paiement rejeté — le membre a été prévenu');
      setRejecting(null);
      setReason('');
      refreshPaymentViews(qc, groupId);
    },
    onError: (err: any) => {
      toast.error(errMsg(err));
      setRejecting(null);
      refreshPaymentViews(qc, groupId);
    },
  });

  return (
    <div className="card p-5 border-amber-300">
      <h2 className="font-semibold mb-4 flex items-center gap-2">
        <Clock size={18} className="text-amber-600" /> Paiements signalés à valider
        <span className="badge bg-amber-100 text-amber-700">{pending.length}</span>
      </h2>
      {pending.length === 0 ? (
        <p className="text-sm text-slate-500">Aucun paiement en attente de validation.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-500 uppercase">
            <tr>
              <th className="py-2">Membre</th>
              <th>Objet</th>
              <th>Montant</th>
              <th>Paiement</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {pending.map((d) => {
              const own = d.member?.user?.id === currentUserId;
              const remaining = targetRemaining(d);
              const settled = remaining !== null && remaining <= 0;
              const tooMuch = remaining !== null && !settled && Number(d.amount) > remaining + 0.0001;
              const busy = confirm.isPending || reject.isPending;
              return (
                <tr key={d.id} className="border-t align-top">
                  <td className="py-2">
                    {d.member.user.firstName} {d.member.user.lastName}
                    <div className="text-xs text-slate-400">signalé le {formatDate(d.createdAt)}</div>
                  </td>
                  <td className="py-2">{declarationLabel(d)}</td>
                  <td className="py-2 font-medium">{formatMoney(d.amount, currency)}</td>
                  <td className="py-2 text-xs text-slate-600">
                    {MODE_LABELS[d.mode as PaymentMode] ?? d.mode}
                    <br />le {formatDate(d.paidAt)}
                    {d.reference && <><br />réf. {d.reference}</>}
                    {d.note && <div className="italic text-slate-500 mt-1">« {d.note} »</div>}
                  </td>
                  <td className="py-2 text-right whitespace-nowrap">
                    {settled ? (
                      <span className="text-xs text-emerald-700">Déjà réglé</span>
                    ) : own ? (
                      <span className="text-xs text-slate-400">Votre paiement — à valider par un autre responsable</span>
                    ) : (
                      <div className="inline-flex gap-2">
                        <button
                          className="btn-primary !py-1 !px-2 text-xs"
                          disabled={busy || tooMuch}
                          title={tooMuch ? `Montant supérieur au reste dû (${formatMoney(remaining, currency)})` : undefined}
                          onClick={() => confirm.mutate(d.id)}
                        >
                          <Check size={14} className="mr-1" /> Confirmer
                        </button>
                        <button
                          className="btn-secondary !py-1 !px-2 text-xs"
                          disabled={busy}
                          onClick={() => { setRejecting(d); setReason(''); }}
                        >
                          <X size={14} className="mr-1" /> Rejeter
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {rejecting && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-30 p-4" role="dialog" aria-modal="true">
          <form
            className="card p-6 w-full max-w-md space-y-4"
            onSubmit={(e) => { e.preventDefault(); if (reason.trim().length >= 3) reject.mutate(); }}
          >
            <h3 className="font-semibold">Rejeter le paiement signalé</h3>
            <p className="text-sm text-slate-600">
              {rejecting.member.user.firstName} {rejecting.member.user.lastName} — {declarationLabel(rejecting)} —{' '}
              {formatMoney(rejecting.amount, currency)}
            </p>
            <Field label="Motif (communiqué au membre)">
              <textarea
                className="input"
                rows={3}
                autoFocus
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex. : aucun virement reçu à cette date"
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setRejecting(null)}>Annuler</button>
              <button type="submit" className="btn-danger" disabled={reason.trim().length < 3 || reject.isPending}>
                Rejeter
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
