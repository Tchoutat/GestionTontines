import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error: any) => {
        if (error?.response?.status === 401 || error?.response?.status === 403) return false;
        return failureCount < 2;
      },
      staleTime: 30_000,
      // Recharge les données en revenant sur l'onglet : un paiement validé entre-temps
      // par un autre utilisateur est ainsi pris en compte sans recharger la page.
      refetchOnWindowFocus: true,
    },
  },
});
