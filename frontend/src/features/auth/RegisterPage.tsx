import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from './AuthProvider';
import { AuthShell, Field } from './LoginPage';

export function RegisterPage() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') ?? '/';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await register({ firstName, lastName, email, password, phone: phone || undefined });
      toast.success('Compte créé');
      navigate(next, { replace: true });
    } catch (err: any) {
      toast.error(err.response?.data?.message ?? 'Erreur lors de la création');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Créer un compte">
      {next.startsWith('/invite/') && (
        <p className="bg-brand-50 border border-brand-100 text-brand-900 text-sm rounded-md p-3 mb-4">
          Créez un compte pour accepter votre invitation. Utilisez l'e-mail destinataire de l'invitation.
        </p>
      )}
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Prénom">
            <input className="input" required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </Field>
          <Field label="Nom">
            <input className="input" required value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </Field>
        </div>
        <Field label="E-mail">
          <input type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Téléphone" hint="Optionnel">
          <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label="Mot de passe" hint="8 caractères minimum">
          <input type="password" required minLength={8} className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <button type="submit" disabled={loading} className="btn-primary w-full">
          {loading ? 'Création…' : 'Créer mon compte'}
        </button>
      </form>
      <p className="text-sm text-slate-500 mt-6 text-center">
        Déjà inscrit ?{' '}
        <Link to={`/login?next=${encodeURIComponent(next)}`} className="text-brand-600 hover:underline">
          Se connecter
        </Link>
      </p>
    </AuthShell>
  );
}
