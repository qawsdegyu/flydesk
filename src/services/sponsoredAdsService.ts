import type { RealtimeChannel } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './supabase';
import type {
  AdPlacement,
  CreateSponsoredAdInput,
  SponsoredAd,
} from '../types';

// Local interactive demo seed (used only when Supabase isn't configured yet / Demo Mode)
let demoAdsStore: SponsoredAd[] = [
  {
    id: 'demo-ad-1',
    title: 'منصة التفوق الجامعي — خصم 40% لطلاب SkyDesk',
    subtitle: 'احصل على ملخصات واختبارات تجريبية شاملة للقدرات والتحصيلي ومواد الجامعة.',
    image_url: '',
    cta_text: 'احصل على الخصم',
    target_url: 'https://skydesk.app',
    placement: 'home_banner',
    badge_label: 'إعلان ممول',
    accent_color: '#F59E0B',
    priority: 100,
    is_active: true,
    show_to_pro: false,
    starts_at: new Date().toISOString(),
    ends_at: null,
    impressions_count: 1420,
    clicks_count: 138,
    created_at: new Date().toISOString(),
  },
];

const localListeners = new Set<() => void>();
function notifyLocalListeners() {
  localListeners.forEach((fn) => fn());
}

export async function fetchActiveSponsoredAds(
  placement: AdPlacement,
  useDemoFallback = false
): Promise<SponsoredAd[]> {
  if (!isSupabaseConfigured || useDemoFallback) {
    return demoAdsStore
      .filter(
        (ad) =>
          ad.is_active &&
          (ad.placement === placement || ad.placement === 'all')
      )
      .sort((a, b) => b.priority - a.priority);
  }

  try {
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('sponsored_ads')
      .select('*')
      .eq('is_active', true)
      .in('placement', [placement, 'all'])
      .lte('starts_at', nowIso)
      .or(`ends_at.is.null,ends_at.gte.${nowIso}`)
      .order('priority', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(5);

    if (error) throw error;
    return (data as SponsoredAd[]) ?? [];
  } catch {
    return [];
  }
}

export async function fetchAllSponsoredAdsForAdmin(
  useDemoFallback = false
): Promise<SponsoredAd[]> {
  if (!isSupabaseConfigured || useDemoFallback) {
    return [...demoAdsStore].sort((a, b) => b.priority - a.priority);
  }

  const { data, error } = await supabase
    .from('sponsored_ads')
    .select('*')
    .order('priority', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data as SponsoredAd[]) ?? [];
}

export async function createSponsoredAd(
  input: CreateSponsoredAdInput,
  userId?: string,
  useDemoFallback = false
): Promise<SponsoredAd> {
  if (!isSupabaseConfigured || useDemoFallback) {
    const created: SponsoredAd = {
      id: `demo-ad-${Date.now()}`,
      title: input.title.trim(),
      subtitle: input.subtitle.trim(),
      image_url: input.image_url?.trim() ?? '',
      cta_text: input.cta_text.trim() || 'تصفح الآن',
      target_url: input.target_url.trim(),
      placement: input.placement,
      badge_label: input.badge_label?.trim() || 'إعلان ممول',
      accent_color: input.accent_color || '#F59E0B',
      priority: input.priority ?? 10,
      is_active: input.is_active ?? true,
      show_to_pro: input.show_to_pro ?? false,
      starts_at: new Date().toISOString(),
      ends_at: null,
      impressions_count: 0,
      clicks_count: 0,
      created_at: new Date().toISOString(),
    };
    demoAdsStore = [created, ...demoAdsStore];
    notifyLocalListeners();
    return created;
  }

  const { data, error } = await supabase
    .from('sponsored_ads')
    .insert({
      title: input.title.trim(),
      subtitle: input.subtitle.trim(),
      image_url: input.image_url?.trim() ?? '',
      cta_text: input.cta_text.trim() || 'تعرّف على المزيد',
      target_url: input.target_url.trim(),
      placement: input.placement,
      badge_label: input.badge_label?.trim() || 'إعلان ممول',
      accent_color: input.accent_color || '#F59E0B',
      priority: input.priority ?? 10,
      is_active: input.is_active ?? true,
      show_to_pro: input.show_to_pro ?? false,
      created_by: userId ?? null,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data as SponsoredAd;
}

export async function updateSponsoredAd(
  adId: string,
  patch: Partial<SponsoredAd>,
  useDemoFallback = false
): Promise<void> {
  if (!isSupabaseConfigured || useDemoFallback || adId.startsWith('demo-ad-')) {
    demoAdsStore = demoAdsStore.map((a) =>
      a.id === adId ? { ...a, ...patch } : a
    );
    notifyLocalListeners();
    return;
  }

  const { error } = await supabase
    .from('sponsored_ads')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', adId);

  if (error) throw error;
}

export async function deleteSponsoredAd(
  adId: string,
  useDemoFallback = false
): Promise<void> {
  if (!isSupabaseConfigured || useDemoFallback || adId.startsWith('demo-ad-')) {
    demoAdsStore = demoAdsStore.filter((a) => a.id !== adId);
    notifyLocalListeners();
    return;
  }

  const { error } = await supabase
    .from('sponsored_ads')
    .delete()
    .eq('id', adId);

  if (error) throw error;
}

export async function trackSponsoredAdImpression(
  adId: string,
  useDemoFallback = false
): Promise<void> {
  if (!isSupabaseConfigured || useDemoFallback || adId.startsWith('demo-ad-')) {
    demoAdsStore = demoAdsStore.map((a) =>
      a.id === adId ? { ...a, impressions_count: a.impressions_count + 1 } : a
    );
    return;
  }
  try {
    await supabase.rpc('record_sponsored_ad_impression', { p_ad_id: adId });
  } catch {}
}

export async function trackSponsoredAdClick(
  adId: string,
  useDemoFallback = false
): Promise<void> {
  if (!isSupabaseConfigured || useDemoFallback || adId.startsWith('demo-ad-')) {
    demoAdsStore = demoAdsStore.map((a) =>
      a.id === adId ? { ...a, clicks_count: a.clicks_count + 1 } : a
    );
    notifyLocalListeners();
    return;
  }
  try {
    await supabase.rpc('record_sponsored_ad_click', { p_ad_id: adId });
  } catch {}
}

let sponsoredAdsChannelSeq = 0;

export function subscribeSponsoredAdsChanges(
  onUpdate: () => void,
  useDemoFallback = false
): () => void {
  if (!isSupabaseConfigured || useDemoFallback) {
    localListeners.add(onUpdate);
    return () => {
      localListeners.delete(onUpdate);
    };
  }

  let channel: RealtimeChannel | null = null;
  try {
    channel = supabase
      .channel(`skydesk-sponsored-ads-live-${++sponsoredAdsChannelSeq}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sponsored_ads' },
        () => onUpdate()
      )
      .subscribe();
  } catch {
    return () => {};
  }

  return () => {
    if (channel) {
      void supabase.removeChannel(channel);
    }
  };
}
