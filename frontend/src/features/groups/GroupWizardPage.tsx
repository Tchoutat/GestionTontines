import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Field } from '../auth/LoginPage';
import { createGroup } from './api';

export function GroupWizardPage() {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: '',
    description: '',
    currency: 'EUR',
    contributionAmount: 100,
    periodicity: 'MONTHLY',
    startDate: new Date().toISOString().slice(0, 10),
    plannedCycles: 5,
    drawMode: 'RANDOM',
    penaltyType: 'NONE' as 'NONE' | 'FIXED' | 'PERCENT',
    penaltyValue: 0,
    penaltyPerDay: false,
    organizerIsContributor: true,
  });
  const navigate = useNavigate();

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const penaltyRule =
        form.penaltyType === 'NONE'
          ? { type: 'NONE' }
          : { type: form.penaltyType, value: Number(form.penaltyValue), perDay: form.penaltyPerDay };
      const res = await createGroup({
        name: form.name,
        description: form.description || undefined,
        type: 'ROTATIVE',
        currency: form.currency,
        contributionAmount: Number(form.contributionAmount),
        periodicity: form.periodicity,
        startDate: new Date(form.startDate).toISOString(),
        plannedCycles: Number(form.plannedCycles),
        drawMode: form.drawMode,
        penaltyRule,
        organizerIsContributor: form.organizerIsContributor,
      });
      toast.success('Groupe créé');
      navigate(`/groups/${res.id}`);
    } catch (err: any) {
      toast.error(err.response?.data?.message ?? 'Erreur de création');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-semibold mb-2">Nouveau groupe de tontine</h1>
      <p className="text-sm text-slate-500 mb-6">Étape {step} sur 3</p>
      <form onSubmit={onSubmit} className="card p-6 space-y-4">
        {step === 1 && (
          <>
            <Field label="Nom du groupe">
              <input className="input" required value={form.name} onChange={(e) => update('name', e.target.value)} />
            </Field>
            <Field label="Description" hint="Optionnel">
              <textarea className="input" rows={3} value={form.description} onChange={(e) => update('description', e.target.value)} />
            </Field>
            <div className="border border-slate-200 rounded-md p-3 bg-slate-50">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={form.organizerIsContributor}
                  onChange={(e) => update('organizerIsContributor', e.target.checked)}
                />
                <span className="text-sm">
                  <span className="font-medium">Je participe aussi en tant que membre cotisant</span>
                  <span className="block text-xs text-slate-600 mt-0.5">
                    Décochez si vous administrez seulement le groupe : vous ne cotiserez pas et ne recevrez pas de tour dans la rotation.
                  </span>
                </span>
              </label>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Devise">
                <select className="input" value={form.currency} onChange={(e) => update('currency', e.target.value)}>
                  {['EUR', 'XOF', 'XAF', 'USD', 'GBP'].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
              <Field label="Montant par cycle">
                <input type="number" min={1} step="0.01" className="input" value={form.contributionAmount} onChange={(e) => update('contributionAmount', Number(e.target.value))} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Périodicité">
                <select className="input" value={form.periodicity} onChange={(e) => update('periodicity', e.target.value)}>
                  <option value="WEEKLY">Hebdomadaire</option>
                  <option value="BIWEEKLY">Bimensuelle</option>
                  <option value="MONTHLY">Mensuelle</option>
                  <option value="QUARTERLY">Trimestrielle</option>
                </select>
              </Field>
              <Field label="Nombre de cycles">
                <input type="number" min={2} max={60} className="input" value={form.plannedCycles} onChange={(e) => update('plannedCycles', Number(e.target.value))} />
              </Field>
            </div>
            <Field label="Date de démarrage">
              <input type="date" className="input" value={form.startDate} onChange={(e) => update('startDate', e.target.value)} />
            </Field>
          </>
        )}

        {step === 3 && (
          <>
            <Field label="Mode de tirage">
              <select className="input" value={form.drawMode} onChange={(e) => update('drawMode', e.target.value)}>
                <option value="RANDOM">Tirage au sort</option>
                <option value="MANUAL">Sélection manuelle</option>
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Pénalités">
                <select className="input" value={form.penaltyType} onChange={(e) => update('penaltyType', e.target.value as any)}>
                  <option value="NONE">Aucune</option>
                  <option value="FIXED">Montant fixe</option>
                  <option value="PERCENT">Pourcentage</option>
                </select>
              </Field>
              {form.penaltyType !== 'NONE' && (
                <Field label={form.penaltyType === 'FIXED' ? 'Montant' : 'Pourcentage (%)'}>
                  <input type="number" min={0} step="0.01" className="input" value={form.penaltyValue} onChange={(e) => update('penaltyValue', Number(e.target.value))} />
                </Field>
              )}
            </div>
            {form.penaltyType !== 'NONE' && (
              <label className="flex items-center gap-2 cursor-pointer text-sm">
                <input
                  type="checkbox"
                  checked={form.penaltyPerDay}
                  onChange={(e) => update('penaltyPerDay', e.target.checked)}
                />
                Majorer par jour de retard (au lieu d'une pénalité fixe unique)
              </label>
            )}
            <div className="bg-slate-50 p-4 rounded-md text-sm">
              <p className="font-medium mb-1">Récapitulatif</p>
              <ul className="text-slate-600 space-y-1">
                <li>Nom : {form.name}</li>
                <li>{form.contributionAmount} {form.currency} × {form.plannedCycles} cycles — {form.periodicity.toLowerCase()}</li>
                <li>Démarrage : {form.startDate}</li>
                <li>Votre rôle : {form.organizerIsContributor ? 'organisateur cotisant (vous participez à la rotation)' : 'organisateur seul (administration uniquement, vous ne cotisez pas)'}</li>
              </ul>
            </div>
          </>
        )}

        <div className="flex justify-between pt-4 border-t">
          {step > 1 ? (
            <button type="button" onClick={() => setStep(step - 1)} className="btn-secondary">Précédent</button>
          ) : <span />}
          {step < 3 ? (
            <button type="button" onClick={() => setStep(step + 1)} disabled={step === 1 && !form.name} className="btn-primary">
              Suivant
            </button>
          ) : (
            <button type="submit" disabled={loading} className="btn-primary">
              {loading ? 'Création…' : 'Créer le groupe'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
