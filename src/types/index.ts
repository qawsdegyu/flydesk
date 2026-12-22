export type BlockerMode = 'WHITELIST' | 'BLACKLIST';

export type BreakPresetId = '50_10' | '25_5' | 'continuous';

export interface BreakPreset {
  id: BreakPresetId;
  labelAr: string;
  descriptionAr: string;
  studyMinutes: number;
  breakMinutes: number;
}

export interface Profile {
  id: string;
  username?: string;
  full_name: string;
  avatar_id: string;
  passport_number: string;
  passport_edition: number;
  home_lat: number;
  home_lng: number;
  home_city: string;
  daily_minutes: number;
  last_daily_reset: string;
  weekly_minutes: number;
  last_weekly_reset: string;
  total_minutes: number;
  total_flights: number;
  total_km: number;
  xp_points: number;
  current_streak: number;
  last_study_date: string | null;
  streak_shield_active: boolean;
  daily_ace_badges: number;
  daily_goal_minutes?: number;
  is_pro?: boolean;
  pro_expires_at?: string | null;
  referrals_count?: number;
  is_admin?: boolean;
  created_at: string;
}

export interface Stamp {
  id: string;
  user_id: string;
  country_code: string;
  country_name: string;
  duration_minutes: number;
  distance_km: number;
  passport_edition: number;
  earned_at: string;
}

export type FlightStatus = 'in_progress' | 'paused_transit' | 'completed' | 'aborted';

export interface FlightSession {
  id: string;
  user_id: string;
  country_code: string;
  country_name: string;
  total_minutes: number;
  completed_minutes: number;
  distance_km: number;
  status: FlightStatus;
  room_code: string | null;
  seat_number: string | null;
  study_subject?: string;
  subject_minutes?: Record<string, number>;
  total_legs: number;
  completed_legs: number;
  reward_claimed: boolean;
  created_at: string;
  completed_at: string | null;
}

export interface Country {
  code: string;
  nameAr: string;
  nameEn: string;
  capitalAr: string;
  iata: string;
  lat: number;
  lng: number;
  region: 'MENA' | 'Europe' | 'Asia' | 'Americas' | 'Africa' | 'Oceania';
  stampColor: string;
  mottoAr: string;
}

export type AppCategory = 'social' | 'game' | 'video' | 'study' | 'other';

export interface InstalledApp {
  packageName: string;
  appName: string;
  category: AppCategory;
  iconBase64: string;
}

export interface BlockerSettings {
  mode: BlockerMode;
  whitelistPackages: string[];
  blacklistPackages: string[];
}

export interface StudentPreferences {
  notificationsEnabled: boolean;
  persistentCountdownNotification: boolean;
  alertTwoHoursRemaining: boolean;
  alertOneHourRemaining: boolean;
  alertThirtyMinutesRemaining: boolean;
  alertFifteenMinutesRemaining: boolean;
  alertOnLanding: boolean;
  dailyStreakReminder: boolean;
  googleMapsEnabled: boolean;
  autoDetectLocationOnStart: boolean;
}

export interface ScheduledFlightReminder {
  id: string;
  countryCode: string;
  countryName: string;
  departureTimestamp: number;
  notificationIds: string[];
}

export interface HomeLocation {
  lat: number;
  lng: number;
  city: string;
  updatedAt: number;
}

export interface FlightSegment {
  type: 'study' | 'break';
  durationSeconds: number;
  index: number;
}

export interface ActiveFlight {
  sessionId: string;
  country: Country;
  originLat: number;
  originLng: number;
  originCity: string;
  distanceKm: number;
  totalFlightMinutes: number;
  currentLegMinutes: number;
  totalLegs: number;
  currentLegIndex: number; // 1-based
  breakPreset: BreakPresetId;
  segments: FlightSegment[];
  startedAt: number;
  flightEndTimestamp: number;
  blockerMode: BlockerMode;
  blockerPackages: string[];
  roomCode: string;
  seatNumber: string;
  aircraftName: string;
  studySubject: string;
  studySubjects?: string[];
  activeSubjectIndex?: number;
  subjectSeconds?: Record<string, number>;
  roomVisibility?: 'public' | 'private';
}

export interface TransitFlightLocal {
  sessionId: string;
  country: Country;
  distanceKm: number;
  totalMinutes: number;
  completedMinutes: number;
  totalLegs: number;
  completedLegs: number;
  legDurations: number[];
  createdAt: number;
}

export interface FlightCompletionResult {
  already_completed: boolean;
  session_id: string;
  status: FlightStatus;
  stamp_id: string | null;
  xp_earned: number;
  daily_minutes: number;
  weekly_minutes: number;
  total_minutes: number;
  total_flights: number;
  total_km: number;
  xp_points: number;
  current_streak: number;
  passport_edition: number;
  stamps_in_edition: number;
  can_renew_passport: boolean;
}

export interface PendingFlightSync {
  localId: string;
  sessionId: string | null;
  countryCode: string;
  countryName: string;
  totalMinutes: number;
  legMinutes: number;
  distanceKm: number;
  totalLegs: number;
  isFinalLeg: boolean;
  roomCode: string | null;
  studySubject?: string;
  subjectMinutes?: Record<string, number>;
  completedAt: number;
}

export type LeaderboardPeriod = 'daily' | 'weekly' | 'all_time';

export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  username?: string;
  full_name: string;
  avatar_id: string;
  passport_edition: number;
  minutes: number;
  total_flights: number;
  daily_ace_badges: number;
  current_streak: number;
}

export interface CoPilotRoom {
  room_code: string;
  host_user_id: string;
  origin_city?: string;
  country_code: string;
  country_name: string;
  aircraft_name?: string;
  max_seats?: number;
  total_minutes: number;
  distance_km: number;
  break_preset: BreakPresetId;
  status: 'boarding' | 'in_flight' | 'landed' | 'cancelled';
  departure_at?: string;
  estimated_arrival_at?: string | null;
  created_at: string;
}

export type PeerStudyLiveStatus =
  | 'studying'
  | 'break'
  | 'paused'
  | 'completed'
  | 'aborted';

export interface CoPilotParticipant {
  user_id: string;
  username?: string;
  full_name: string;
  avatar_id: string;
  passport_edition: number;
  status: FlightStatus;
  live_status?: PeerStudyLiveStatus;
  study_subject?: string;
  completed_minutes?: number;
  joined_at?: string;
  seat_number: string | null;
}

export interface PublicStudyRoom {
  room_code: string;
  host_user_id: string;
  host_username?: string;
  host_name: string;
  host_avatar_id: string;
  origin_city: string;
  country_code: string;
  country_name: string;
  aircraft_name: string;
  study_subject: string;
  total_minutes: number;
  distance_km: number;
  break_preset: BreakPresetId;
  max_seats: number;
  status: 'boarding' | 'in_flight' | 'landed' | 'cancelled';
  created_at: string;
  active_count: number;
  studying_count: number;
  break_count: number;
  finished_count: number;
  stopped_count: number;
}

export interface AircraftPassenger {
  session_id: string;
  user_id: string;
  seat_number: string | null;
  status: FlightStatus;
  live_status?: PeerStudyLiveStatus;
  study_subject?: string;
  completed_minutes?: number;
  username?: string;
  full_name: string;
  avatar_id: string;
  passport_edition: number;
  joined_at: string;
}

export interface AircraftManifest {
  room_code: string;
  host_user_id: string;
  host_name: string;
  host_avatar_id: string;
  host_passport_edition: number;
  origin_city: string;
  country_code: string;
  country_name: string;
  aircraft_name: string;
  max_seats: number;
  total_minutes: number;
  distance_km: number;
  break_preset: BreakPresetId;
  status: 'boarding' | 'in_flight' | 'landed' | 'cancelled';
  departure_at: string;
  estimated_arrival_at: string | null;
  passengers: AircraftPassenger[];
}

export type AmbientSoundId = 'none' | 'cabin' | 'rain' | 'white_noise' | 'cafe' | 'library';

export interface PassportEditionTheme {
  edition: number;
  titleAr: string;
  subtitleAr: string;
  coverPrimary: string;
  coverSecondary: string;
  borderAccent: string;
  foilColor: string;
  badgeBg: string;
  badgeText: string;
}

export type AdPlacement =
  | 'home_top'
  | 'home_banner'
  | 'landing_card'
  | 'website_hero'
  | 'all';

export interface SponsoredAd {
  id: string;
  title: string;
  subtitle: string;
  image_url: string;
  cta_text: string;
  target_url: string;
  placement: AdPlacement;
  badge_label: string;
  accent_color: string;
  priority: number;
  is_active: boolean;
  show_to_pro: boolean;
  starts_at: string;
  ends_at: string | null;
  impressions_count: number;
  clicks_count: number;
  created_at: string;
}

export interface CreateSponsoredAdInput {
  title: string;
  subtitle: string;
  image_url?: string;
  cta_text: string;
  target_url: string;
  placement: AdPlacement;
  badge_label?: string;
  accent_color?: string;
  priority?: number;
  is_active?: boolean;
  show_to_pro?: boolean;
}

export type DownloadPlatformKey =
  | 'android'
  | 'windows'
  | 'mac'
  | 'ios'
  | 'tablet'
  | 'custom';

export type DownloadActionType = 'external_url' | 'desktop_app';

export interface AppDownloadLink {
  id: string;
  platform_key: DownloadPlatformKey;
  title: string;
  subtitle: string;
  badge_text: string;
  action_type: DownloadActionType;
  download_url: string;
  is_enabled: boolean;
  sort_order: number;
  created_at?: string;
}

export interface CreateDownloadLinkInput {
  platform_key: DownloadPlatformKey;
  title: string;
  subtitle?: string;
  badge_text?: string;
  action_type: DownloadActionType;
  download_url: string;
  is_enabled?: boolean;
  sort_order?: number;
}
