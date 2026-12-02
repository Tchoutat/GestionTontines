import type { QueryClient } from '@tanstack/react-query';

/** Intervalle de rafraîchissement automatique des écrans de paiement. */
export const PAYMENT_REFRESH_MS = 30_000;

/**
 * Après un paiement (saisie, signalement, confirmation, rejet…), recharge tout ce
 * qui en dépend — tableau de bord, positions ouvertes, cotisations du cycle, compte
 * pénalité, cas de solidarité, paiements signalés, notifications — afin que les
 * actions devenues sans objet (« Signaler », « Confirmer », « Enregistrer
 * paiement »…) disparaissent immédiatement.
 */
export function refreshPaymentViews(qc: QueryClient, groupId: string) {
  qc.invalidateQueries({ queryKey: ['group', groupId] });
  qc.invalidateQueries({ queryKey: ['cycle', groupId] });
  qc.invalidateQueries({ queryKey: ['notifications'] });
}
