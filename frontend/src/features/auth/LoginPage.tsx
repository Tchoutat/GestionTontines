import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from './AuthProvider';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') ?? '/';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const result = await login(email, password);
      if (result.mfaRequired) navigate(`/mfa?next=${encodeURIComponent(next)}`);
      else navigate(next, { replace: true });
    } catch (err: any) {
      toast.error(err.response?.data?.message ?? 'Identifiants incorrects');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Se connecter">
      {next.startsWith('/invite/') && (
        <p className="bg-brand-50 border border-brand-100 text-brand-900 text-sm rounded-md p-3 mb-4">
          Connectez-vous pour accepter votre invitation.
        </p>
      )}
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="E-mail">
          <input type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </Field>
        <Field label="Mot de passe">
          <input type="password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </Field>
        <button type="submit" disabled={loading} className="btn-primary w-full">
          {loading ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>
      <p className="text-sm text-slate-500 mt-6 text-center">
        Pas encore de compte ?{' '}
        <Link to={`/register?next=${encodeURIComponent(next)}`} className="text-brand-600 hover:underline">
          Créer un compte
        </Link>
      </p>
    </AuthShell>
  );
}

export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-brand-900 to-brand-700 p-4">
      <div className="card w-full max-w-md p-8">
        <div className="text-center mb-6">
          <div className="text-2xl font-bold text-brand-900">GCT</div>
          <div className="text-sm text-slate-500">Gestion de Tontines</div>
        </div>
        <h1 className="text-xl font-semibold mb-6 text-center">{title}</h1>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="text-xs text-slate-500 mt-1 block">{hint}</span>}
    </label>
  );
}
