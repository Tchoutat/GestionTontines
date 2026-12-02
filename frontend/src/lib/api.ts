import axios, { AxiosError, AxiosRequestConfig } from 'axios';

const baseURL = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api';

export const api = axios.create({
  baseURL,
  withCredentials: true,
});

let accessToken: string | null = sessionStorage.getItem('gct_access');

export function setAccessToken(token: string | null) {
  accessToken = token;
  if (token) sessionStorage.setItem('gct_access', token);
  else sessionStorage.removeItem('gct_access');
}

export function getAccessToken(): string | null {
  return accessToken;
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

async function doRefresh(): Promise<string | null> {
  try {
    const res = await axios.post(`${baseURL}/auth/refresh`, {}, { withCredentials: true });
    setAccessToken(res.data.accessToken);
    return res.data.accessToken;
  } catch {
    setAccessToken(null);
    return null;
  }
}

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as AxiosRequestConfig & { _retry?: boolean };
    const url = original?.url ?? '';
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/refresh') &&
      !url.includes('/auth/register') &&
      // Les routes MFA (verify/setup/activate) utilisent le pendingToken ou un bearer
      // normal ; un 401 ici signifie code/token invalide, pas une session à rafraîchir.
      // Tenter un refresh échoue (pas de cookie posé avant succès MFA) et efface le
      // pendingToken, bloquant définitivement la saisie du code jusqu'à se reconnecter.
      !url.includes('/auth/mfa')
    ) {
      original._retry = true;
      refreshPromise ??= doRefresh();
      const token = await refreshPromise;
      refreshPromise = null;
      if (!token) throw error;
      original.headers = { ...(original.headers ?? {}), Authorization: `Bearer ${token}` };
      return api.request(original);
    }
    throw error;
  },
);
