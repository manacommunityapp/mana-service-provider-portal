import { createApiClient } from '@manacommunityapp/api-sdk';

const unauthorizedListeners = new Set<() => void>();

export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export const api = createApiClient({
  baseUrl: import.meta.env.VITE_API_BASE_URL || '/api',
  portal: 'service-provider',
  onUnauthorized: () => {
    for (const listener of unauthorizedListeners) listener();
  },
});
