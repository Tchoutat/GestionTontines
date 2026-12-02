import { FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from './AuthProvider';
import { AuthShell, Field } from './LoginPage';

export function MfaPage() {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const { verifyMfa } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') ?? '/';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await verifyMfa(code);
      navigate(next, { replace: true });
    } catch (err: any) {
      toast.error(err.response?.data?.message ?? 'Code invalide');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Validation à deux facteurs">
      <p className="text-sm text-slate-600 mb-4">
        Ouvrez votre application d'authentification et entrez le code à 6 chiffres.
      </p>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Code MFA">
          <input
            inputMode="numeric"
            pattern="\d{6}"
            maxLength={6}
            required
            className="input tracking-widest text-center text-lg font-mono"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
        </Field>
        <button type="submit" disabled={loading || code.length !== 6} className="btn-primary w-full">
          {loading ? 'Vérification…' : 'Valider'}
        </button>
      </form>
    </AuthShell>
  );
}
