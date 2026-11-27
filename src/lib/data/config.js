import { backendConfiguration } from './backend-config.js';

export const backendConfig = backendConfiguration({
  VITE_DATA_MODE: import.meta.env.VITE_DATA_MODE,
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY
});
