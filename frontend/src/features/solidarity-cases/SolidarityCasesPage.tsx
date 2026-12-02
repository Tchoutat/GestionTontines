import { FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarDays, HandHeart, Plus, Trash2 } from 'lucide-react';
import {
  createSolidarityCase,
  deleteSolidarityCase,
  fetchMembers,
  fetchSolidarityCases,
} from '../groups/api';
import { Field } from '../auth/LoginPage';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatDate, formatMoney } from '@/lib/format';

export function SolidarityCasesPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const { user } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ['group', id, 'solidarity-cases'],
    queryFn: () => fetchSolidarityCases(id),
  });
  const { data: members = [] } = useQuery({
    queryKey: ['group', id, 'members'],
    queryFn: () => fetchMembers(id),
  });
  const myMembership = members.find((m: any) => m.userId === user?.id);
  const isOrganizer =
    myMembership?.role === 'ORGANIZER' || user?.platformRole === 'SUPER_ADMIN';

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    amountPerMember: 0,
    dueDate: '',
    penaltyType: 'NONE' as 'NONE' | 'FIXED' | 'PERCENT',
    penaltyValue: 0,
    penaltyPerDay: false,
    beneficiaryMemberId: '',
  });

  const createMutation = useMutation({
    mutationFn: (payload: any) => createSolidarityCase(id, payload),
    onSuccess: () => {
      toast.success('Cas créé');
      setOpen(false);
      setForm({
        title: '',
        description: '',
        amountPerMember: 0,
        dueDate: '',
        penaltyType: 'NONE',
        penaltyValue: 0,
        penaltyPerDay: false,
        beneficiaryMemberId: '',
      });
      qc.invalidateQueries({ queryKey: ['group', id, 'solidarity-cases'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur'),
  });

  const deleteMutation = useMutation({
    mutationFn: (caseId: string) => deleteSolidarityCase(id, caseId),
    onSuccess: () => {
      toast.success('Cas supprimé');
      qc.invalidateQueries({ queryKey: ['group', id, 'solidarity-cases'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur'),
  });

  if (isLoading || !data) return <div className="text-slate-500">Chargement…</div>;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const penaltyRule =
      form.penaltyType === 'NONE'
        ? { type: 'NONE' as const }
        : { type: form.penaltyType, value: Number(form.penaltyValue), perDay: form.penaltyPerDay };
    createMutation.mutate({
      title: form.title,
      description: form.description || undefined,
      amountPerMember: Number(form.amountPerMember),
      dueDate: new Date(form.dueDate).toISOString(),
      penaltyRule,
      beneficiaryMemberId: form.beneficiaryMemberId,
    });
  }

  const activeMembers = members.filter((m: any) => m.status === 'ACTIVE');

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-start justify-between">
        <div>
          <Link to={`/groups/${id}`} className="text-sm text-slate-500 hover:underline">← Retour au groupe</Link>
          <h1 className="text-2xl font-semibold mt-1 flex items-center gap-2">
            <HandHeart size={22} /> Cas de solidarité
          </h1>
          <p className="text-sm text-slate-500">
            Collectes ponctuelles : l'organisateur fixe un montant par membre, une échéance et une règle de pénalité.
          </p>
        </div>
        {isOrganizer && (
          <button className="btn-primary" onClick={() => setOpen(true)}>
            <Plus size={16} className="mr-1" /> Nouveau cas
          </button>
        )}
      </div>

      {data.cases.length === 0 ? (
        <div className="card p-8 text-center text-slate-600">
          Aucun cas de solidarité pour l'instant.
        </div>
      ) : (
        <div className="grid gap-3">
          {data.cases.map((c: any) => (
            <div key={c.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <Link to={`/groups/${id}/solidarity-cases/${c.id}`} className="font-semibold text-base hover:underline">
                      {c.title}
                    </Link>
                    <span className={`badge ${c.status === 'OPEN' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                      {c.status.toLowerCase()}
                    </span>
                  </div>
                  {c.description && <p className="text-sm text-slate-500 mb-2">{c.description}</p>}
                  {c.beneficiary && (
                    <p className="text-sm mb-1">
                      <span className="text-slate-500">Bénéficiaire :</span>{' '}
                      <strong>{c.beneficiary.user.firstName} {c.beneficiary.user.lastName}</strong>
                    </p>
                  )}
                  <div className="flex flex-wrap gap-4 text-xs text-slate-600">
                    <span><CalendarDays size={12} className="inline" /> Échéance : {formatDate(c.dueDate)}</span>
                    <span>Par membre : <strong>{formatMoney(c.amountPerMember, data.currency)}</strong></span>
                    <span>Collecté : <strong className="text-emerald-700">{formatMoney(c.totalPaid, data.currency)}</strong> / {formatMoney(c.totalDue, data.currency)}</span>
                    {c.totalPenalty > 0 && (
                      <span>Pénalités : {formatMoney(c.totalPenalty, data.currency)}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link to={`/groups/${id}/solidarity-cases/${c.id}`} className="btn-secondary text-xs">Détail</Link>
                  {isOrganizer && (
                    <button
                      className="text-rose-600 hover:bg-rose-50 p-2 rounded"
                      title="Supprimer le cas"
                      onClick={() => {
                        if (confirm(`Supprimer définitivement « ${c.title} » ?`)) {
                          deleteMutation.mutate(c.id);
                        }
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-30 p-4">
          <div className="card p-6 w-full max-w-md">
            <h3 className="font-semibold mb-4">Nouveau cas de solidarité</h3>
            <form onSubmit={onSubmit} className="space-y-3">
              <Field label="Titre">
                <input className="input" required minLength={3} maxLength={120} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
              </Field>
              <Field label="Description" hint="Optionnel">
                <textarea className="input" rows={2} maxLength={500} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
              </Field>
              <Field label="Bénéficiaire" hint="Ce membre ne paiera pas pour ce cas">
                <select
                  className="input"
                  required
                  value={form.beneficiaryMemberId}
                  onChange={(e) => setForm((f) => ({ ...f, beneficiaryMemberId: e.target.value }))}
                >
                  <option value="">— Sélectionner —</option>
                  {activeMembers.map((m: any) => (
                    <option key={m.id} value={m.id}>
                      {m.user.firstName} {m.user.lastName}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={`Montant par membre (${data.currency})`}>
                  <input type="number" min={0.01} step="0.01" required className="input" value={form.amountPerMember} onChange={(e) => setForm((f) => ({ ...f, amountPerMember: Number(e.target.value) }))} />
                </Field>
                <Field label="Échéance">
                  <input type="date" required className="input" value={form.dueDate} onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Pénalité de retard">
                  <select className="input" value={form.penaltyType} onChange={(e) => setForm((f) => ({ ...f, penaltyType: e.target.value as any }))}>
                    <option value="NONE">Aucune</option>
                    <option value="FIXED">Montant fixe</option>
                    <option value="PERCENT">Pourcentage</option>
                  </select>
                </Field>
                {form.penaltyType !== 'NONE' && (
                  <Field label={form.penaltyType === 'FIXED' ? `Montant (${data.currency})` : '%'}>
                    <input type="number" min={0} step="0.01" className="input" value={form.penaltyValue} onChange={(e) => setForm((f) => ({ ...f, penaltyValue: Number(e.target.value) }))} />
                  </Field>
                )}
              </div>
              {form.penaltyType !== 'NONE' && (
                <label className="flex items-center gap-2 cursor-pointer text-sm">
                  <input
                    type="checkbox"
                    checked={form.penaltyPerDay}
                    onChange={(e) => setForm((f) => ({ ...f, penaltyPerDay: e.target.checked }))}
                  />
                  Majorer par jour de retard (au lieu d'une pénalité fixe unique)
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Annuler</button>
                <button type="submit" className="btn-primary" disabled={createMutation.isPending || !form.title || !form.amountPerMember || !form.dueDate || !form.beneficiaryMemberId}>
                  {createMutation.isPending ? 'Création…' : 'Créer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
