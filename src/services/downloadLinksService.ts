import { isSupabaseConfigured, supabase } from './supabase';
import { LocalStorage } from '../storage/mmkv';
import type { AppDownloadLink, CreateDownloadLinkInput } from '../types';

export const DEFAULT_DOWNLOAD_LINKS: AppDownloadLink[] = [
  {
    id: 'dl-android-default',
    platform_key: 'android',
    title: 'تنزيل للأندرويد (Google Play)',
    subtitle: 'النسخة الكاملة لهواتف أندرويد مع قفل التطبيقات المشتتة',
    badge_text: 'متاح الآن',
    action_type: 'external_url',
    download_url: 'https://play.google.com/store/apps/details?id=com.skydesk.app',
    is_enabled: true,
    sort_order: 1,
  },
  {
    id: 'dl-windows-default',
    platform_key: 'windows',
    title: 'تطبيق الكمبيوتر (Microsoft Windows)',
    subtitle: 'تثبيت وتشغيل مباشر للابتوب والكمبيوتر — يعمل أوفلاين',
    badge_text: 'Windows 10/11',
    action_type: 'desktop_app',
    download_url: '/app/',
    is_enabled: true,
    sort_order: 2,
  },
  {
    id: 'dl-mac-default',
    platform_key: 'mac',
    title: 'تطبيق ماك بوك (MacBook)',
    subtitle: 'تشغيل وإضافة إلى شريط Dock على أجهزة Mac',
    badge_text: 'macOS',
    action_type: 'desktop_app',
    download_url: '/app/',
    is_enabled: true,
    sort_order: 3,
  },
  {
    id: 'dl-ios-default',
    platform_key: 'ios',
    title: 'تنزيل للآيفون والآيباد (App Store)',
    subtitle: 'متوفر عبر متجر Apple App Store',
    badge_text: 'iOS',
    action_type: 'external_url',
    download_url: 'https://apps.apple.com/app/skydesk',
    is_enabled: false,
    sort_order: 4,
  },
];

export async function fetchAllDownloadLinksForAdmin(
  isDemoMode: boolean
): Promise<AppDownloadLink[]> {
  if (isDemoMode || !isSupabaseConfigured) {
    return LocalStorage.getAdminDownloadLinks<AppDownloadLink[]>(DEFAULT_DOWNLOAD_LINKS);
  }
  const { data, error } = await supabase
    .from('app_download_links')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) throw error;
  const rows = (data as AppDownloadLink[]) ?? [];
  return rows.length > 0 ? rows : DEFAULT_DOWNLOAD_LINKS;
}

export async function fetchActivePublicDownloadLinks(): Promise<AppDownloadLink[]> {
  if (!isSupabaseConfigured) {
    return LocalStorage.getAdminDownloadLinks<AppDownloadLink[]>(
      DEFAULT_DOWNLOAD_LINKS
    ).filter((l) => l.is_enabled);
  }
  const { data, error } = await supabase
    .from('app_download_links')
    .select('*')
    .eq('is_enabled', true)
    .order('sort_order', { ascending: true });

  if (error || !data) {
    return DEFAULT_DOWNLOAD_LINKS.filter((l) => l.is_enabled);
  }
  return data as AppDownloadLink[];
}

export async function createDownloadLink(
  input: CreateDownloadLinkInput,
  isDemoMode: boolean
): Promise<AppDownloadLink> {
  const cleanedUrl = input.download_url.trim();
  const payload = {
    platform_key: input.platform_key,
    title: input.title.trim(),
    subtitle: (input.subtitle ?? '').trim(),
    badge_text: (input.badge_text ?? '').trim(),
    action_type: input.action_type,
    download_url: cleanedUrl || (input.action_type === 'desktop_app' ? '/app/' : 'https://'),
    is_enabled: input.is_enabled ?? true,
    sort_order: input.sort_order ?? 10,
  };

  if (isDemoMode || !isSupabaseConfigured) {
    const current = LocalStorage.getAdminDownloadLinks<AppDownloadLink[]>(
      DEFAULT_DOWNLOAD_LINKS
    );
    const created: AppDownloadLink = {
      ...payload,
      id: `dl-${Date.now()}`,
      created_at: new Date().toISOString(),
    };
    const next = [...current, created].sort((a, b) => a.sort_order - b.sort_order);
    LocalStorage.saveAdminDownloadLinks(next);
    return created;
  }

  const { data, error } = await supabase
    .from('app_download_links')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw error;
  return data as AppDownloadLink;
}

export async function updateDownloadLink(
  id: string,
  patch: Partial<CreateDownloadLinkInput>,
  isDemoMode: boolean
): Promise<void> {
  if (isDemoMode || !isSupabaseConfigured) {
    const current = LocalStorage.getAdminDownloadLinks<AppDownloadLink[]>(
      DEFAULT_DOWNLOAD_LINKS
    );
    const next = current
      .map((item) => (item.id === id ? { ...item, ...patch } : item))
      .sort((a, b) => a.sort_order - b.sort_order);
    LocalStorage.saveAdminDownloadLinks(next);
    return;
  }

  const { error } = await supabase
    .from('app_download_links')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id);

  if (error) throw error;
}

export async function deleteDownloadLink(
  id: string,
  isDemoMode: boolean
): Promise<void> {
  if (isDemoMode || !isSupabaseConfigured) {
    const current = LocalStorage.getAdminDownloadLinks<AppDownloadLink[]>(
      DEFAULT_DOWNLOAD_LINKS
    );
    LocalStorage.saveAdminDownloadLinks(current.filter((item) => item.id !== id));
    return;
  }

  const { error } = await supabase
    .from('app_download_links')
    .delete()
    .eq('id', id);

  if (error) throw error;
}
