import { FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Mail, Shuffle, Trash2, UserPlus } from 'lucide-react';
import {
  drawOrder,
  fetchMembers,
  invite,
  type InvitableRole,
  listPendingInvitations,
  revokeInvitation,
  updateMember,
} from '../groups/api';
import { Field } from '../auth/LoginPage';
import { formatDate } from '@/lib/format';
import { useAuth } from '@/features/auth/AuthProvider';

export function MembersPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<InvitableRole>('MEMBER');
  const { user } = useAuth();

  const { data = [] } = useQuery({ queryKey: ['group', id, 'members'], queryFn: () => fetchMembers(id) });
  const myMembership = data.find((m: any) => m.userId === user?.id);
  const isOrganizer =
    myMembership?.role === 'ORGANIZER' || user?.platformRole === 'SUPER_ADMIN';
  const { data: pendingInvitations = [] } = useQuery({
    queryKey: ['group', id, 'invitations'],
    queryFn: () => listPendingInvitations(id),
  });

  const inviteMutation = useMutation({
    mutationFn: (email: string) => invite(id, email, inviteRole),
    onSuccess: () => {
      toast.success(`Invitation envoyée à ${inviteEmail}`);
      setInviteEmail('');
      setInviteRole('MEMBER');
      qc.invalidateQueries({ queryKey: ['group', id, 'invitations'] });
    },
    onError: (err: any) =>
      toast.error(err.response?.data?.message ?? `Erreur (${err.response?.status ?? 'réseau'})`),
  });

  const revokeMutation = useMutation({
    mutationFn: (invitationId: string) => revokeInvitation(id, invitationId),
    onSuccess: () => {
      toast.success('Invitation annulée');
      qc.invalidateQueries({ queryKey: ['group', id, 'invitations'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur'),
  });

  const drawMutation = useMutation({
    mutationFn: () => drawOrder(id, 'RANDOM'),
    onSuccess: () => {
      toast.success('Ordre tiré au sort');
      qc.invalidateQueries({ queryKey: ['group', id] });
      qc.invalidateQueries({ queryKey: ['group', id, 'cycles'] });
      qc.invalidateQueries({ queryKey: ['group', id, 'members'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur tirage'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ memberId, payload }: { memberId: string; payload: Record<string, unknown> }) =>
      updateMember(id, memberId, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['group', id, 'members'] }),
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Erreur'),
  });

  function onInvite(e: FormEvent) {
    e.preventDefault();
    if (!inviteEmail) return;
    inviteMutation.mutate(inviteEmail);
  }

  const orderAssigned = data.some((m: any) => m.beneficiaryOrder != null);

  return (
    <div className="space-y-6">
      <div>
        <Link to={`/groups/${id}`} className="text-sm text-slate-500 hover:underline">← Retour au groupe</Link>
      </div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Membres</h1>
        {isOrganizer && (
          <button
            disabled={orderAssigned || drawMutation.isPending}
            onClick={() => drawMutation.mutate()}
            className="btn-primary"
          >
            <Shuffle size={16} className="mr-1" />
            {orderAssigned ? 'Ordre déjà tiré' : "Tirer l'ordre des bénéficiaires"}
          </button>
        )}
      </div>

      {isOrganizer && (
        <form onSubmit={onInvite} className="card p-4 flex gap-3 items-end">
          <Field label="Inviter par e-mail">
            <input type="email" className="input" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="email@exemple.com" />
          </Field>
          <Field label="Rôle">
            <select className="input" value={inviteRole} onChange={(e) => setInviteRole(e.target.value as InvitableRole)}>
              <option value="MEMBER">Membre</option>
              <option value="TREASURER">Trésorier</option>
              <option value="AUDITOR">Auditeur</option>
            </select>
          </Field>
          <button type="submit" disabled={!inviteEmail || inviteMutation.isPending} className="btn-primary">
            <UserPlus size={16} className="mr-1" /> Inviter
          </button>
        </form>
      )}

      {pendingInvitations.length > 0 && (
        <div className="card p-4">
          <h2 className="font-semibold mb-3 flex items-center gap-2"><Mail size={16} /> Invitations en attente ({pendingInvitations.length})</h2>
          <ul className="divide-y">
            {pendingInvitations.map((inv: any) => (
              <li key={inv.id} className="py-2 flex items-center justify-between text-sm">
                <div>
                  <div className="font-medium">
                    {inv.email}{' '}
                    <span className="badge bg-slate-100 text-slate-700 ml-1">{roleLabel(inv.role)}</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Envoyée par {inv.inviter.firstName} {inv.inviter.lastName} • Expire le {formatDate(inv.expiresAt)}
                  </div>
                </div>
                {isOrganizer && (
                  <button
                    onClick={() => revokeMutation.mutate(inv.id)}
                    className="text-xs text-red-600 hover:underline flex items-center gap-1"
                  >
                    <Trash2 size={12} /> Annuler
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="text-xs text-slate-500 mt-3">
            En développement, les e-mails sont capturés par MailHog : <a href="http://localhost:8025" target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">http://localhost:8025</a>
          </p>
        </div>
      )}

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
            <tr>
              <th className="p-3">Membre</th>
              <th>Rôle</th>
              <th>Statut</th>
              <th>Ordre</th>
              <th>Rejoint</th>
              <th className="text-right pr-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {data.map((m: any) => (
              <tr key={m.id} className="border-t">
                <td className="p-3">
                  <div className="font-medium flex items-center gap-2">
                    {m.user.firstName} {m.user.lastName}
                    {!m.isContributor && (
                      <span className="badge bg-amber-100 text-amber-800" title="Ce membre n'est pas cotisant et ne participe pas au tirage">
                        Admin seul
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">{m.user.email}</div>
                </td>
                <td>
                  {isOrganizer ? (
                    <select
                      className="input max-w-[140px] py-1"
                      disabled={m.role === 'ORGANIZER'}
                      value={m.role}
                      onChange={(e) => updateMutation.mutate({ memberId: m.id, payload: { role: e.target.value } })}
                    >
                      <option value="ORGANIZER">Organisateur</option>
                      <option value="TREASURER">Trésorier</option>
                      <option value="MEMBER">Membre</option>
                      <option value="AUDITOR">Auditeur</option>
                    </select>
                  ) : (
                    <span className="badge bg-slate-100 text-slate-700">{roleLabel(m.role)}</span>
                  )}
                </td>
                <td>
                  <span className={`badge ${m.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-700'}`}>
                    {m.status.toLowerCase()}
                  </span>
                </td>
                <td>{m.beneficiaryOrder ?? <span className="text-slate-400">—</span>}</td>
                <td>{formatDate(m.joinedAt)}</td>
                <td className="text-right pr-3">
                  {isOrganizer && m.role !== 'ORGANIZER' && m.status === 'ACTIVE' && (
                    <button
                      onClick={() => updateMutation.mutate({ memberId: m.id, payload: { status: 'SUSPENDED', suspensionReason: 'Suspension manuelle' } })}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Suspendre
                    </button>
                  )}
                  {isOrganizer && m.status === 'SUSPENDED' && (
                    <button
                      onClick={() => updateMutation.mutate({ memberId: m.id, payload: { status: 'ACTIVE' } })}
                      className="text-xs text-emerald-600 hover:underline"
                    >
                      Réactiver
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function roleLabel(role: string): string {
  switch (role) {
    case 'ORGANIZER':
      return 'Organisateur';
    case 'TREASURER':
      return 'Trésorier';
    case 'AUDITOR':
      return 'Auditeur';
    default:
      return 'Membre';
  }
}
