import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import { fetchGroup, fetchMembers, updateGroup } from './api';
import { Field } from '../auth/LoginPage';
import { useAuth } from '@/features/auth/AuthProvider';

type PenaltyType = 'NONE' | 'FIXED' | 'PERCENT' | 'EXCLUDE_AFTER';

export function GroupSettingsPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();

  const { data: group } = useQuery({ queryKey: ['group', id], queryFn: () => fetchGroup(id) });
  const { data: members = [] } = useQuery({ queryKey: ['group', id, 'members'], queryFn: () => fetchMembers(id) });

  const myMembership = members.find((m: any) => m.userId === user?.id);
  const isOrganizer =
    myMembership?.role === 'ORGANIZER' || user?.platformRole === 'SUPER_ADMIN';

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [drawMode, setDrawMode] = useState<'RANDOM' | 'MANUAL'>('RANDOM');
  const [penaltyType, setPenaltyType] = useState<PenaltyType>('NONE');
  const [penaltyValue, setPenaltyValue] = useState<number>(0);
  const [penaltyPerDay, setPenaltyPerDay] = useState<boolean>(false);
  const [maxLates, setMaxLates] = useState<number>(3);
  const [solidarityPercent, setSolidarityPercent] = useState<number>(0);
  const [cashAccountMinimum, setCashAccountMinimum] = useState<number>(0);

  useEffect(() => {
    if (!group) return;
    setName(group.name);
    setDescription(group.description ?? '');
    setDrawMode((group.drawMode as 'RANDOM' | 'MANUAL') ?? 'RANDOM');
    const rule = group.penaltyRule ?? { type: 'NONE' };
    setPenaltyType(rule.type ?? 'NONE');
    setPenaltyValue(Number(rule.value ?? 0));
    setPenaltyPerDay(Boolean(rule.perDay ?? false));
    setMaxLates(Number(rule.maxLates ?? 3));
    setSolidarityPercent(Number(group.solidarityPercent ?? 0));
    setCashAccountMinimum(Number(group.cashAccountMinimum ?? 0));
  }, [group]);

  const mutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => updateGroup(id, payload),
    onSuccess: () => {
      toast.success('Paramètres enregistrés');
      qc.invalidateQueries({ queryKey: ['group', id] });
      qc.invalidateQueries({ queryKey: ['groups'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur'),
  });

  if (!group) return <div className="text-slate-500">Chargement…</div>;

  if (!isOrganizer) {
    return (
      <div className="card p-6 max-w-xl">
        <p className="text-sm text-slate-700">
          Seul l'organisateur du groupe peut modifier les paramètres.
        </p>
        <Link to={`/groups/${id}`} className="btn-secondary mt-4 inline-flex">Retour</Link>
      </div>
    );
  }

  function buildPenaltyRule() {
    switch (penaltyType) {
      case 'NONE':
        return { type: 'NONE' };
      case 'FIXED':
      case 'PERCENT':
        return { type: penaltyType, value: Number(penaltyValue), perDay: penaltyPerDay };
      case 'EXCLUDE_AFTER':
        return { type: 'EXCLUDE_AFTER', maxLates: Number(maxLates) };
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    mutation.mutate({
      name,
      description: description || undefined,
      drawMode,
      penaltyRule: buildPenaltyRule(),
      solidarityPercent: Number(solidarityPercent),
      cashAccountMinimum: Number(cashAccountMinimum),
    });
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <button onClick={() => navigate(`/groups/${id}`)} className="text-sm text-slate-500 hover:underline">
          ← Retour au groupe
        </button>
        <h1 className="text-2xl font-semibold mt-1">Paramètres du groupe</h1>
        <p className="text-sm text-slate-500">{group.name}</p>
      </div>

      <form onSubmit={onSubmit} className="card p-6 space-y-4">
        <h2 className="font-semibold">Informations</h2>
        <Field label="Nom du groupe">
          <input className="input" required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Description">
          <textarea className="input" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>

        <div className="border-t pt-4 mt-2">
          <h2 className="font-semibold mb-3">Règles de pénalité</h2>
          <p className="text-xs text-slate-500 mb-3">
            Appliquées automatiquement sur les cotisations payées après l'échéance du cycle.
          </p>
          <Field label="Type de pénalité">
            <select className="input" value={penaltyType} onChange={(e) => setPenaltyType(e.target.value as PenaltyType)}>
              <option value="NONE">Aucune</option>
              <option value="FIXED">Montant fixe</option>
              <option value="PERCENT">Pourcentage du montant dû</option>
              <option value="EXCLUDE_AFTER">Exclusion après N retards</option>
            </select>
          </Field>
          {penaltyType === 'FIXED' && (
            <Field label={`Montant (${group.currency})`}>
              <input
                type="number" min={0} step="0.01" className="input"
                value={penaltyValue}
                onChange={(e) => setPenaltyValue(Number(e.target.value))}
              />
            </Field>
          )}
          {penaltyType === 'PERCENT' && (
            <Field label="Pourcentage (%)" hint="Ex : 5 pour 5 % du montant dû">
              <input
                type="number" min={0} max={100} step="0.01" className="input"
                value={penaltyValue}
                onChange={(e) => setPenaltyValue(Number(e.target.value))}
              />
            </Field>
          )}
          {(penaltyType === 'FIXED' || penaltyType === 'PERCENT') && (
            <label className="flex items-start gap-2 cursor-pointer mt-2">
              <input
                type="checkbox"
                className="mt-1"
                checked={penaltyPerDay}
                onChange={(e) => setPenaltyPerDay(e.target.checked)}
              />
              <span className="text-sm">
                <span className="font-medium">Majorer par jour de retard</span>
                <span className="block text-xs text-slate-600 mt-0.5">
                  Le montant ci-dessus est multiplié par le nombre de jours écoulés depuis l'échéance,
                  au lieu d'être appliqué une seule fois.
                </span>
              </span>
            </label>
          )}
          {penaltyType === 'EXCLUDE_AFTER' && (
            <Field label="Nombre de retards avant exclusion">
              <input
                type="number" min={1} max={20} step="1" className="input"
                value={maxLates}
                onChange={(e) => setMaxLates(Number(e.target.value))}
              />
            </Field>
          )}
        </div>

        <div className="border-t pt-4 mt-2">
          <h2 className="font-semibold mb-3">Fond de caisse par membre</h2>
          <p className="text-xs text-slate-500 mb-3">
            Solde minimum que chaque membre doit maintenir sur son fond de caisse personnel.
            Les assistances seront prélevées sur ce solde ; en dessous du minimum, le membre doit
            l'approvisionner.
          </p>
          <Field label={`Minimum requis par membre (${group.currency})`} hint="0 pour désactiver le contrôle">
            <input
              type="number" min={0} step="0.01" className="input"
              value={cashAccountMinimum}
              onChange={(e) => setCashAccountMinimum(Number(e.target.value))}
            />
          </Field>
        </div>

        <div className="border-t pt-4 mt-2">
          <h2 className="font-semibold mb-3">Fonds de solidarité</h2>
          <p className="text-xs text-slate-500 mb-3">
            Pourcentage prélevé automatiquement sur chaque paiement de cotisation pour alimenter le fonds de solidarité du groupe.
          </p>
          <Field label="Pourcentage (%)" hint="0 pour désactiver l'alimentation automatique">
            <input
              type="number" min={0} max={50} step="0.01" className="input"
              value={solidarityPercent}
              onChange={(e) => setSolidarityPercent(Number(e.target.value))}
            />
          </Field>
        </div>

        <div className="border-t pt-4 mt-2">
          <h2 className="font-semibold mb-3">Tirage</h2>
          <Field label="Mode de tirage">
            <select className="input" value={drawMode} onChange={(e) => setDrawMode(e.target.value as 'RANDOM' | 'MANUAL')}>
              <option value="RANDOM">Tirage au sort</option>
              <option value="MANUAL">Sélection manuelle</option>
            </select>
          </Field>
          <p className="text-xs text-slate-500 mt-2">
            Le mode est utilisé uniquement lors du prochain tirage. Les ordres déjà attribués ne changent pas.
          </p>
        </div>

        <div className="flex justify-end pt-4 border-t">
          <button type="submit" className="btn-primary" disabled={mutation.isPending}>
            <Save size={16} className="mr-1" />
            {mutation.isPending ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </div>
  );
}
