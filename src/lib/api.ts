import { createApiClient } from '@mana/api-sdk';

export const api = createApiClient({
  baseUrl: import.meta.env.VITE_API_BASE_URL || '/api',
  portal: 'service-provider',
});

