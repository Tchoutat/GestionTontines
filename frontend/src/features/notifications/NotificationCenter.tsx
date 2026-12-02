import { useState } from 'react';
import { Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

interface NotificationItem {
  id: string;
  subject: string | null;
  type: string;
  readAt: string | null;
  createdAt: string;
  payload: { context?: Record<string, unknown> };
}

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get<NotificationItem[]>('/notifications')).data,
    refetchInterval: 60_000,
  });
  const unread = data.filter((n) => !n.readAt).length;

  const markAllRead = useMutation({
    mutationFn: () => api.post('/notifications/read-all'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markRead = useMutation({
    mutationFn: (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  /** Les notifications liées à un groupe (ex. paiement signalé) ouvrent son tableau de bord. */
  function openNotification(n: NotificationItem) {
    if (!n.readAt) markRead.mutate(n.id);
    const groupId = n.payload?.context?.groupId;
    if (typeof groupId === 'string') {
      setOpen(false);
      navigate(`/groups/${groupId}`);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative p-2 rounded-md hover:bg-slate-100"
        aria-label="Notifications"
      >
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 badge bg-red-500 text-white text-[10px] min-w-[18px] h-[18px] justify-center">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 card p-2 z-20">
          <div className="flex items-center justify-between px-2 py-1">
            <span className="text-sm font-semibold">Notifications</span>
            {unread > 0 && (
              <button className="text-xs text-brand-600 hover:underline" onClick={() => markAllRead.mutate()}>
                Tout marquer lu
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {data.length === 0 && (
              <div className="text-sm text-slate-500 p-4 text-center">Aucune notification</div>
            )}
            {data.map((n) => (
              <button
                type="button"
                key={n.id}
                onClick={() => openNotification(n)}
                className={cn(
                  'block w-full text-left px-3 py-2 border-t border-slate-100 text-sm hover:bg-slate-50',
                  !n.readAt && 'bg-brand-50/60',
                )}
              >
                <div className="font-medium">{n.subject ?? n.type}</div>
                <div className="text-xs text-slate-500">{formatDateTime(n.createdAt)}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
