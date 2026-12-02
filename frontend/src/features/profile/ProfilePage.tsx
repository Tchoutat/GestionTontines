import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Field } from '../auth/LoginPage';

export function ProfilePage() {
  const qc = useQueryClient();
  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: async () => (await api.get('/me')).data,
  });

  const [firstName, setFirstName] = useState(me?.firstName ?? '');
  const [lastName, setLastName] = useState(me?.lastName ?? '');
  const [phone, setPhone] = useState(me?.phone ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [mfaSetup, setMfaSetup] = useState<{ qrDataUrl: string; secret: string } | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  const updateMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.patch('/me', payload),
    onSuccess: () => { toast.success('Profil mis à jour'); qc.invalidateQueries({ queryKey: ['me'] }); },
  });
  const passwordMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post('/me/password', payload),
    onSuccess: () => { toast.success('Mot de passe changé'); setCurrentPassword(''); setNewPassword(''); },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur'),
  });
  const mfaSetupMutation = useMutation({
    mutationFn: () => api.post('/auth/mfa/setup').then((r) => r.data),
    onSuccess: (data) => setMfaSetup(data),
  });
  const mfaActivateMutation = useMutation({
    mutationFn: (token: string) => api.post('/auth/mfa/activate', { token }),
    onSuccess: () => { toast.success('MFA activée'); setMfaSetup(null); setMfaCode(''); qc.invalidateQueries({ queryKey: ['me'] }); },
    onError: () => toast.error('Code MFA invalide'),
  });

  function onSubmitProfile(e: FormEvent) {
    e.preventDefault();
    updateMutation.mutate({ firstName, lastName, phone: phone || undefined });
  }
  function onSubmitPassword(e: FormEvent) {
    e.preventDefault();
    passwordMutation.mutate({ currentPassword, newPassword });
  }

  if (!me) return <div>Chargement…</div>;

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Mon profil</h1>

      <form onSubmit={onSubmitProfile} className="card p-6 space-y-4">
        <h2 className="font-semibold">Informations personnelles</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Prénom"><input className="input" value={firstName || me.firstName} onChange={(e) => setFirstName(e.target.value)} /></Field>
          <Field label="Nom"><input className="input" value={lastName || me.lastName} onChange={(e) => setLastName(e.target.value)} /></Field>
        </div>
        <Field label="E-mail"><input className="input" value={me.email} disabled /></Field>
        <Field label="Téléphone"><input className="input" value={phone || me.phone || ''} onChange={(e) => setPhone(e.target.value)} /></Field>
        <div className="text-right">
          <button className="btn-primary" disabled={updateMutation.isPending}>Enregistrer</button>
        </div>
      </form>

      <form onSubmit={onSubmitPassword} className="card p-6 space-y-4">
        <h2 className="font-semibold">Changer mon mot de passe</h2>
        <Field label="Mot de passe actuel">
          <input type="password" className="input" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
        </Field>
        <Field label="Nouveau mot de passe" hint="8 caractères minimum">
          <input type="password" minLength={8} className="input" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        </Field>
        <div className="text-right">
          <button className="btn-primary" disabled={passwordMutation.isPending}>Changer</button>
        </div>
      </form>

      <div className="card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Double authentification (MFA)</h2>
          <span className={`badge ${me.mfaEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
            {me.mfaEnabled ? 'Activée' : 'Désactivée'}
          </span>
        </div>
        {!me.mfaEnabled && !mfaSetup && (
          <button className="btn-secondary" onClick={() => mfaSetupMutation.mutate()}>
            Activer la MFA
          </button>
        )}
        {mfaSetup && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">Scannez ce QR code avec Google Authenticator, Authy, 1Password, etc.</p>
            <img src={mfaSetup.qrDataUrl} alt="QR MFA" className="border p-2 w-40 h-40" />
            <p className="text-xs text-slate-500 break-all">Secret : <code>{mfaSetup.secret}</code></p>
            <Field label="Code à 6 chiffres">
              <input className="input tracking-widest font-mono" inputMode="numeric" maxLength={6}
                value={mfaCode} onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))} />
            </Field>
            <button
              disabled={mfaCode.length !== 6 || mfaActivateMutation.isPending}
              onClick={() => mfaActivateMutation.mutate(mfaCode)}
              className="btn-primary"
            >
              Activer
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
