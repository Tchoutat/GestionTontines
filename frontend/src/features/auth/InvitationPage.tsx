import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { AuthShell } from './LoginPage';
import { useAuth } from './AuthProvider';

interface InvitationPreview {
  email: string;
  group: { id: string; name: string; description?: string };
  expiresAt: string;
}

export function InvitationPage() {
  const { token } = useParams<{ token: string }>();
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!token) return;
    api
      .get<InvitationPreview>(`/invitations/${token}`)
      .then((res) => setPreview(res.data))
      .catch((err) => setError(err.response?.data?.message ?? 'Invitation invalide'));
  }, [token]);

  async function accept() {
    if (!token) return;
    setAccepting(true);
    try {
      await api.post(`/invitations/${token}/accept`);
      toast.success('Invitation acceptée');
      navigate(`/groups/${preview?.group.id}`);
    } catch (err: any) {
      toast.error(err.response?.data?.message ?? "Impossible d'accepter l'invitation");
    } finally {
      setAccepting(false);
    }
  }

  if (error) {
    return (
      <AuthShell title="Invitation invalide">
        <p className="text-sm text-slate-600">{error}</p>
      </AuthShell>
    );
  }

  if (!preview) {
    return <AuthShell title="Chargement…"><div /></AuthShell>;
  }

  const next = encodeURIComponent(`/invite/${token}`);

  return (
    <AuthShell title="Invitation à rejoindre un groupe">
      <p className="text-sm text-slate-700 mb-4">
        Vous êtes invité(e) à rejoindre <strong>{preview.group.name}</strong>.
      </p>
      <p className="text-xs text-slate-500 mb-4">Destinataire : {preview.email}</p>
      {user ? (
        user.email.toLowerCase() === preview.email.toLowerCase() ? (
          <button onClick={accept} disabled={accepting} className="btn-primary w-full">
            {accepting ? 'Acceptation…' : "Accepter l'invitation"}
          </button>
        ) : (
          <p className="text-sm text-red-600">
            Cette invitation est destinée à {preview.email} — vous êtes connecté(e) en tant que {user.email}.
            Déconnectez-vous puis cliquez à nouveau sur le lien.
          </p>
        )
      ) : (
        <div className="space-y-2">
          <Link to={`/login?next=${next}`} className="btn-primary w-full text-center">
            Se connecter
          </Link>
          <Link to={`/register?next=${next}`} className="btn-secondary w-full text-center">
            Créer un compte
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
