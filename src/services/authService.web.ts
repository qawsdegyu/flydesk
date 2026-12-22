import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { HomeLocation, Profile } from '../types';

export function configureGoogleSignIn(): void {
  // Web uses Supabase OAuth redirect directly
}

export interface GoogleAuthResult {
  session: Session | null;
  googleName: string | null;
  cancelled?: boolean;
}

export async function signInWithGoogle(): Promise<GoogleAuthResult> {
  const redirectTo =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : undefined;

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
    },
  });

  if (error) throw error;
  return { session: null, googleName: null };
}

export async function signOutFromSkyDesk(): Promise<void> {
  await supabase.auth.signOut();
}

export async function fetchMyProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  return (data as Profile | null) ?? null;
}

export async function createPassportProfile(params: {
  userId: string;
  username?: string;
  fullName: string;
  avatarId: string;
  location: HomeLocation;
  referredByPassport?: string | null;
}): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .insert({
      id: params.userId,
      username: params.username?.trim().toLowerCase() || undefined,
      full_name: params.fullName.trim(),
      avatar_id: params.avatarId,
      home_lat: params.location.lat,
      home_lng: params.location.lng,
      home_city: params.location.city,
      referred_by_passport: params.referredByPassport ?? null,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data as Profile;
}

export async function updateProfileLocation(
  userId: string,
  location: HomeLocation
): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .update({
      home_lat: location.lat,
      home_lng: location.lng,
      home_city: location.city,
    })
    .eq('id', userId)
    .select('*')
    .single();

  if (error) return null;
  return data as Profile;
}
