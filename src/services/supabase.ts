import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { LocalStorage } from '../storage/mmkv';

const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ||
  'https://ojwcrmqznjqvdrgvxqva.supabase.co';
const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9qd2NybXF6bmpxdmRyZ3Z4cXZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg1MTU1NjMsImV4cCI6MjExNDA5MTU2M30.ckTxPEp-oVjXNf62bhMmCIl5YS1UTXqiHSvQueNWxg4';

export const isSupabaseConfigured =
  !SUPABASE_URL.includes('your-project-id') &&
  !SUPABASE_ANON_KEY.includes('your-supabase-anon-key');

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: LocalStorage.supabaseAuthAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
});
