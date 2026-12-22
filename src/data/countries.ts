import type { Country } from '../types';
import { calculateHaversineKm } from '../utils/flightMath';

export const COUNTRIES: Country[] = [
  // MENA & Arab World
  { code: 'SA', nameAr: 'السعودية', nameEn: 'Saudi Arabia', capitalAr: 'الرياض', iata: 'RUH', lat: 24.7136, lng: 46.6753, region: 'MENA', stampColor: '#10B981', mottoAr: 'أرض الحرمين والمستقبل' },
  { code: 'AE', nameAr: 'الإمارات', nameEn: 'UAE', capitalAr: 'دبي', iata: 'DXB', lat: 25.2048, lng: 55.2708, region: 'MENA', stampColor: '#38BDF8', mottoAr: 'بوابة العالم الذكية' },
  { code: 'EG', nameAr: 'مصر', nameEn: 'Egypt', capitalAr: 'القاهرة', iata: 'CAI', lat: 30.0444, lng: 31.2357, region: 'MENA', stampColor: '#F59E0B', mottoAr: 'أم الدنيا والحضارة' },
  { code: 'JO', nameAr: 'الأردن', nameEn: 'Jordan', capitalAr: 'عمّان', iata: 'AMM', lat: 31.9454, lng: 35.9284, region: 'MENA', stampColor: '#EF4444', mottoAr: 'البتراء الوردية' },
  { code: 'PS', nameAr: 'فلسطين', nameEn: 'Palestine', capitalAr: 'القدس', iata: 'JRS', lat: 31.7683, lng: 35.2137, region: 'MENA', stampColor: '#16A34A', mottoAr: 'زهرة المدائن' },
  { code: 'QA', nameAr: 'قطر', nameEn: 'Qatar', capitalAr: 'الدوحة', iata: 'DOH', lat: 25.2854, lng: 51.531, region: 'MENA', stampColor: '#A855F7', mottoAr: 'لؤلؤة الخليج' },
  { code: 'KW', nameAr: 'الكويت', nameEn: 'Kuwait', capitalAr: 'الكويت', iata: 'KWI', lat: 29.3759, lng: 47.9774, region: 'MENA', stampColor: '#06B6D4', mottoAr: 'أبراج النور' },
  { code: 'BH', nameAr: 'البحرين', nameEn: 'Bahrain', capitalAr: 'المنامة', iata: 'BAH', lat: 26.2285, lng: 50.586, region: 'MENA', stampColor: '#EF4444', mottoAr: 'لؤلؤة الخليج الهادئة' },
  { code: 'OM', nameAr: 'عُمان', nameEn: 'Oman', capitalAr: 'مسقط', iata: 'MCT', lat: 23.588, lng: 58.3829, region: 'MENA', stampColor: '#14B8A6', mottoAr: 'أصالة البحر والجبل' },
  { code: 'YE', nameAr: 'اليمن', nameEn: 'Yemen', capitalAr: 'صنعاء', iata: 'SAH', lat: 15.3694, lng: 44.191, region: 'MENA', stampColor: '#DC2626', mottoAr: 'أرض الحضارات العريقة' },
  { code: 'SY', nameAr: 'سوريا', nameEn: 'Syria', capitalAr: 'دمشق', iata: 'DAM', lat: 33.5138, lng: 36.2765, region: 'MENA', stampColor: '#10B981', mottoAr: 'عراقة الياسمين والعلم' },
  { code: 'IQ', nameAr: 'العراق', nameEn: 'Iraq', capitalAr: 'بغداد', iata: 'BGW', lat: 33.3152, lng: 44.3661, region: 'MENA', stampColor: '#F97316', mottoAr: 'بلاد الرافدين' },
  { code: 'LB', nameAr: 'لبنان', nameEn: 'Lebanon', capitalAr: 'بيروت', iata: 'BEY', lat: 33.8938, lng: 35.5018, region: 'MENA', stampColor: '#16A34A', mottoAr: 'أرض الأرز' },
  { code: 'LY', nameAr: 'ليبيا', nameEn: 'Libya', capitalAr: 'طرابلس', iata: 'TIP', lat: 32.8872, lng: 13.1913, region: 'MENA', stampColor: '#10B981', mottoAr: 'عروس المتوسط' },
  { code: 'TN', nameAr: 'تونس', nameEn: 'Tunisia', capitalAr: 'تونس', iata: 'TUN', lat: 36.8065, lng: 10.1815, region: 'MENA', stampColor: '#F43F5E', mottoAr: 'تونس الخضراء' },
  { code: 'DZ', nameAr: 'الجزائر', nameEn: 'Algeria', capitalAr: 'الجزائر', iata: 'ALG', lat: 36.7538, lng: 3.0588, region: 'MENA', stampColor: '#22C55E', mottoAr: 'بوابة المتوسط' },
  { code: 'MA', nameAr: 'المغرب', nameEn: 'Morocco', capitalAr: 'الرباط', iata: 'CMN', lat: 33.9716, lng: -6.8498, region: 'MENA', stampColor: '#E11D48', mottoAr: 'مملكة الأطلس' },
  { code: 'MR', nameAr: 'موريتانيا', nameEn: 'Mauritania', capitalAr: 'نواكشوط', iata: 'NKC', lat: 18.0735, lng: -15.9582, region: 'MENA', stampColor: '#16A34A', mottoAr: 'بلد المليون شاعر' },
  { code: 'SD', nameAr: 'السودان', nameEn: 'Sudan', capitalAr: 'الخرطوم', iata: 'KRT', lat: 15.5007, lng: 32.5599, region: 'MENA', stampColor: '#14B8A6', mottoAr: 'مقرن النيلين' },
  { code: 'SO', nameAr: 'الصومال', nameEn: 'Somalia', capitalAr: 'مقديشو', iata: 'MGQ', lat: 2.0469, lng: 45.3182, region: 'MENA', stampColor: '#38BDF8', mottoAr: 'قرن أفريقيا المشرق' },
  { code: 'DJ', nameAr: 'جيبوتي', nameEn: 'Djibouti', capitalAr: 'جيبوتي', iata: 'JIB', lat: 11.5721, lng: 43.1456, region: 'MENA', stampColor: '#0EA5E9', mottoAr: 'ملتقى البحرين' },
  { code: 'TR', nameAr: 'تركيا', nameEn: 'Turkey', capitalAr: 'إسطنبول', iata: 'IST', lat: 41.0082, lng: 28.9784, region: 'MENA', stampColor: '#EF4444', mottoAr: 'جسر القارتين' },
  { code: 'IR', nameAr: 'إيران', nameEn: 'Iran', capitalAr: 'طهران', iata: 'IKA', lat: 35.6892, lng: 51.389, region: 'MENA', stampColor: '#22C55E', mottoAr: 'قبة الفيروز والعلوم' },

  // Europe
  { code: 'GB', nameAr: 'بريطانيا', nameEn: 'United Kingdom', capitalAr: 'لندن', iata: 'LHR', lat: 51.5074, lng: -0.1278, region: 'Europe', stampColor: '#3B82F6', mottoAr: 'مدينة الضباب والعلم' },
  { code: 'IE', nameAr: 'أيرلندا', nameEn: 'Ireland', capitalAr: 'دبلن', iata: 'DUB', lat: 53.3498, lng: -6.2603, region: 'Europe', stampColor: '#10B981', mottoAr: 'الجزيرة الزمردية' },
  { code: 'FR', nameAr: 'فرنسا', nameEn: 'France', capitalAr: 'باريس', iata: 'CDG', lat: 48.8566, lng: 2.3522, region: 'Europe', stampColor: '#6366F1', mottoAr: 'عاصمة النور والفن' },
  { code: 'DE', nameAr: 'ألمانيا', nameEn: 'Germany', capitalAr: 'برلين', iata: 'BER', lat: 52.52, lng: 13.405, region: 'Europe', stampColor: '#EAB308', mottoAr: 'هندسة الإتقان' },
  { code: 'IT', nameAr: 'إيطاليا', nameEn: 'Italy', capitalAr: 'روما', iata: 'FCO', lat: 41.9028, lng: 12.4964, region: 'Europe', stampColor: '#22C55E', mottoAr: 'المدينة الخالدة' },
  { code: 'ES', nameAr: 'إسبانيا', nameEn: 'Spain', capitalAr: 'مدريد', iata: 'MAD', lat: 40.4168, lng: -3.7038, region: 'Europe', stampColor: '#F59E0B', mottoAr: 'شمس الأندلس' },
  { code: 'PT', nameAr: 'البرتغال', nameEn: 'Portugal', capitalAr: 'لشبونة', iata: 'LIS', lat: 38.7223, lng: -9.1393, region: 'Europe', stampColor: '#10B981', mottoAr: 'ساحل المحيط الأطلسي' },
  { code: 'CH', nameAr: 'سويسرا', nameEn: 'Switzerland', capitalAr: 'زيورخ', iata: 'ZRH', lat: 47.3769, lng: 8.5417, region: 'Europe', stampColor: '#EF4444', mottoAr: 'قمم الألب الهادئة' },
  { code: 'NL', nameAr: 'هولندا', nameEn: 'Netherlands', capitalAr: 'أمستردام', iata: 'AMS', lat: 52.3676, lng: 4.9041, region: 'Europe', stampColor: '#F97316', mottoAr: 'أرض القنوات والزهور' },
  { code: 'BE', nameAr: 'بلجيكا', nameEn: 'Belgium', capitalAr: 'بروكسل', iata: 'BRU', lat: 50.8503, lng: 4.3517, region: 'Europe', stampColor: '#F59E0B', mottoAr: 'قلب أوروبا النابض' },
  { code: 'DK', nameAr: 'الدنمارك', nameEn: 'Denmark', capitalAr: 'كوبنهاغن', iata: 'CPH', lat: 55.6761, lng: 12.5683, region: 'Europe', stampColor: '#EF4444', mottoAr: 'تصميم البساطة الشمالية' },
  { code: 'SE', nameAr: 'السويد', nameEn: 'Sweden', capitalAr: 'ستوكهولم', iata: 'ARN', lat: 59.3293, lng: 18.0686, region: 'Europe', stampColor: '#38BDF8', mottoAr: 'جواهر الشمال' },
  { code: 'NO', nameAr: 'النرويج', nameEn: 'Norway', capitalAr: 'أوسلو', iata: 'OSL', lat: 59.9139, lng: 10.7522, region: 'Europe', stampColor: '#0EA5E9', mottoAr: 'أرض الشفق القطبي' },
  { code: 'FI', nameAr: 'فنلندا', nameEn: 'Finland', capitalAr: 'هلسنكي', iata: 'HEL', lat: 60.1699, lng: 24.9384, region: 'Europe', stampColor: '#7DD3FC', mottoAr: 'أرض الألف بحيرة' },
  { code: 'IS', nameAr: 'آيسلندا', nameEn: 'Iceland', capitalAr: 'ريكيافيك', iata: 'KEF', lat: 64.1466, lng: -21.9426, region: 'Europe', stampColor: '#67E8F9', mottoAr: 'أرض الجليد والنار' },
  { code: 'GR', nameAr: 'اليونان', nameEn: 'Greece', capitalAr: 'أثينا', iata: 'ATH', lat: 37.9838, lng: 23.7275, region: 'Europe', stampColor: '#0284C7', mottoAr: 'مهد الفلسفة' },
  { code: 'AT', nameAr: 'النمسا', nameEn: 'Austria', capitalAr: 'فيينا', iata: 'VIE', lat: 48.2082, lng: 16.3738, region: 'Europe', stampColor: '#F43F5E', mottoAr: 'عاصمة الموسيقى الكلاسيكية' },
  { code: 'PL', nameAr: 'بولندا', nameEn: 'Poland', capitalAr: 'وارسو', iata: 'WAW', lat: 52.2297, lng: 21.0122, region: 'Europe', stampColor: '#FB7185', mottoAr: 'قلب وسط أوروبا' },
  { code: 'CZ', nameAr: 'التشيك', nameEn: 'Czechia', capitalAr: 'براغ', iata: 'PRG', lat: 50.0755, lng: 14.4378, region: 'Europe', stampColor: '#818CF8', mottoAr: 'مدينة المائة برج' },
  { code: 'HU', nameAr: 'المجر', nameEn: 'Hungary', capitalAr: 'بودابست', iata: 'BUD', lat: 47.4979, lng: 19.0402, region: 'Europe', stampColor: '#22C55E', mottoAr: 'لؤلؤة الدانوب' },
  { code: 'RO', nameAr: 'رومانيا', nameEn: 'Romania', capitalAr: 'بوخارست', iata: 'OTP', lat: 44.4268, lng: 26.1025, region: 'Europe', stampColor: '#F59E0B', mottoAr: 'جبال الكاربات الخضراء' },
  { code: 'BG', nameAr: 'بلغاريا', nameEn: 'Bulgaria', capitalAr: 'صوفيا', iata: 'SOF', lat: 42.6977, lng: 23.3219, region: 'Europe', stampColor: '#10B981', mottoAr: 'وادي الورد والبلقان' },
  { code: 'HR', nameAr: 'كرواتيا', nameEn: 'Croatia', capitalAr: 'زغرب', iata: 'ZAG', lat: 45.815, lng: 15.9819, region: 'Europe', stampColor: '#38BDF8', mottoAr: 'ساحل الأدرياتيكي الساحر' },
  { code: 'RS', nameAr: 'صربيا', nameEn: 'Serbia', capitalAr: 'بلغراد', iata: 'BEG', lat: 44.7866, lng: 20.4489, region: 'Europe', stampColor: '#6366F1', mottoAr: 'ملتقى الأنهار العريقة' },
  { code: 'UA', nameAr: 'أوكرانيا', nameEn: 'Ukraine', capitalAr: 'كييف', iata: 'KBP', lat: 50.4501, lng: 30.5234, region: 'Europe', stampColor: '#EAB308', mottoAr: 'السهول الذهبية الشاسعة' },
  { code: 'BY', nameAr: 'بيلاروسيا', nameEn: 'Belarus', capitalAr: 'مينسك', iata: 'MSQ', lat: 53.9006, lng: 27.559, region: 'Europe', stampColor: '#16A34A', mottoAr: 'غابات أوروبا الهادئة' },
  { code: 'LT', nameAr: 'ليتوانيا', nameEn: 'Lithuania', capitalAr: 'فيلنيوس', iata: 'VNO', lat: 54.6872, lng: 25.2797, region: 'Europe', stampColor: '#F59E0B', mottoAr: 'سحر البلطيق' },
  { code: 'LV', nameAr: 'لاتفيا', nameEn: 'Latvia', capitalAr: 'ريغا', iata: 'RIX', lat: 56.9496, lng: 24.1052, region: 'Europe', stampColor: '#E11D48', mottoAr: 'لؤلؤة خليج ريغا' },
  { code: 'EE', nameAr: 'إستونيا', nameEn: 'Estonia', capitalAr: 'تالين', iata: 'TLL', lat: 59.437, lng: 24.7536, region: 'Europe', stampColor: '#38BDF8', mottoAr: 'المجتمع الرقمي الشمالي' },
  { code: 'RU', nameAr: 'روسيا', nameEn: 'Russia', capitalAr: 'موسكو', iata: 'SVO', lat: 55.7558, lng: 37.6173, region: 'Europe', stampColor: '#3B82F6', mottoAr: 'أفق القارة الشاسعة' },

  // Asia
  { code: 'JP', nameAr: 'اليابان', nameEn: 'Japan', capitalAr: 'طوكيو', iata: 'HND', lat: 35.6762, lng: 139.6503, region: 'Asia', stampColor: '#F43F5E', mottoAr: 'كوكب المستقبل والساكورا' },
  { code: 'KR', nameAr: 'كوريا الجنوبية', nameEn: 'South Korea', capitalAr: 'سيول', iata: 'ICN', lat: 37.5665, lng: 126.978, region: 'Asia', stampColor: '#38BDF8', mottoAr: 'إيقاع الابتكار' },
  { code: 'CN', nameAr: 'الصين', nameEn: 'China', capitalAr: 'بكين', iata: 'PEK', lat: 39.9042, lng: 116.4074, region: 'Asia', stampColor: '#EF4444', mottoAr: 'سور الحكمة العظيم' },
  { code: 'TW', nameAr: 'تايوان', nameEn: 'Taiwan', capitalAr: 'تايبيه', iata: 'TPE', lat: 25.033, lng: 121.5654, region: 'Asia', stampColor: '#3B82F6', mottoAr: 'جزيرة الرقائق والقمم' },
  { code: 'SG', nameAr: 'سنغافورة', nameEn: 'Singapore', capitalAr: 'سنغافورة', iata: 'SIN', lat: 1.3521, lng: 103.8198, region: 'Asia', stampColor: '#10B981', mottoAr: 'مدينة الحدائق السماوية' },
  { code: 'MY', nameAr: 'ماليزيا', nameEn: 'Malaysia', capitalAr: 'كوالالمبور', iata: 'KUL', lat: 3.139, lng: 101.6869, region: 'Asia', stampColor: '#F59E0B', mottoAr: 'تنوع آسيا الساحر' },
  { code: 'TH', nameAr: 'تايلاند', nameEn: 'Thailand', capitalAr: 'بانكوك', iata: 'BKK', lat: 13.7563, lng: 100.5018, region: 'Asia', stampColor: '#A855F7', mottoAr: 'أرض الابتسامة' },
  { code: 'ID', nameAr: 'إندونيسيا', nameEn: 'Indonesia', capitalAr: 'جاكرتا', iata: 'CGK', lat: -6.2088, lng: 106.8456, region: 'Asia', stampColor: '#F97316', mottoAr: 'أرخبيل الجزر الاستوائية' },
  { code: 'IN', nameAr: 'الهند', nameEn: 'India', capitalAr: 'نيودلهي', iata: 'DEL', lat: 28.6139, lng: 77.209, region: 'Asia', stampColor: '#FB923C', mottoAr: 'أرض الألوان والتكنولوجيا' },
  { code: 'PK', nameAr: 'باكستان', nameEn: 'Pakistan', capitalAr: 'إسلام آباد', iata: 'ISB', lat: 33.6844, lng: 73.0479, region: 'Asia', stampColor: '#22C55E', mottoAr: 'قمم الكاراكورام' },
  { code: 'AF', nameAr: 'أفغانستان', nameEn: 'Afghanistan', capitalAr: 'كابول', iata: 'KBL', lat: 34.5553, lng: 69.2075, region: 'Asia', stampColor: '#10B981', mottoAr: 'قمم هندوكوش الشامخة' },
  { code: 'BD', nameAr: 'بنغلاديش', nameEn: 'Bangladesh', capitalAr: 'دكا', iata: 'DAC', lat: 23.8103, lng: 90.4125, region: 'Asia', stampColor: '#16A34A', mottoAr: 'دلتا الأنهار الخضراء' },
  { code: 'LK', nameAr: 'سريلانكا', nameEn: 'Sri Lanka', capitalAr: 'كولومبو', iata: 'CMB', lat: 6.9271, lng: 79.8612, region: 'Asia', stampColor: '#F59E0B', mottoAr: 'جوهرة المحيط الهندي' },
  { code: 'NP', nameAr: 'نيبال', nameEn: 'Nepal', capitalAr: 'كاتماندو', iata: 'KTM', lat: 27.7172, lng: 85.324, region: 'Asia', stampColor: '#EF4444', mottoAr: 'سقف العالم والهيمالايا' },
  { code: 'MV', nameAr: 'المالديف', nameEn: 'Maldives', capitalAr: 'ماليه', iata: 'MLE', lat: 4.1755, lng: 73.5093, region: 'Asia', stampColor: '#06B6D4', mottoAr: 'جنة المحيط الهندي' },
  { code: 'VN', nameAr: 'فيتنام', nameEn: 'Vietnam', capitalAr: 'هانوي', iata: 'HAN', lat: 21.0278, lng: 105.8342, region: 'Asia', stampColor: '#EF4444', mottoAr: 'خليج التنين الصاعد' },
  { code: 'PH', nameAr: 'الفلبين', nameEn: 'Philippines', capitalAr: 'مانيلا', iata: 'MNL', lat: 14.5995, lng: 120.9842, region: 'Asia', stampColor: '#38BDF8', mottoAr: 'لؤلؤة بحر الشرق' },
  { code: 'KH', nameAr: 'كمبوديا', nameEn: 'Cambodia', capitalAr: 'بنوم بنه', iata: 'PNH', lat: 11.5564, lng: 104.9282, region: 'Asia', stampColor: '#3B82F6', mottoAr: 'معابد أنغكور المهيبة' },
  { code: 'MM', nameAr: 'ميانمار', nameEn: 'Myanmar', capitalAr: 'يانغون', iata: 'RGN', lat: 16.8409, lng: 96.1735, region: 'Asia', stampColor: '#EAB308', mottoAr: 'الأرض الذهبية' },
  { code: 'LA', nameAr: 'لاوس', nameEn: 'Laos', capitalAr: 'فيينتيان', iata: 'VTE', lat: 17.9757, lng: 102.6331, region: 'Asia', stampColor: '#14B8A6', mottoAr: 'هدوء نهر الميكونغ' },
  { code: 'MN', nameAr: 'منغوليا', nameEn: 'Mongolia', capitalAr: 'أولان باتور', iata: 'UBN', lat: 47.8864, lng: 106.9057, region: 'Asia', stampColor: '#38BDF8', mottoAr: 'سماء السهوب الزرقاء' },
  { code: 'KZ', nameAr: 'كازاخستان', nameEn: 'Kazakhstan', capitalAr: 'أستانا', iata: 'NQZ', lat: 51.1694, lng: 71.4491, region: 'Asia', stampColor: '#38BDF8', mottoAr: 'سهوب السماء المفتوحة' },
  { code: 'UZ', nameAr: 'أوزبكستان', nameEn: 'Uzbekistan', capitalAr: 'طشقند', iata: 'TAS', lat: 41.2995, lng: 69.2401, region: 'Asia', stampColor: '#06B6D4', mottoAr: 'مآذن سمرقند وبخارى' },
  { code: 'AZ', nameAr: 'أذربيجان', nameEn: 'Azerbaijan', capitalAr: 'باكو', iata: 'GYD', lat: 40.4093, lng: 49.8671, region: 'Asia', stampColor: '#38BDF8', mottoAr: 'أرض النار وبحر قزوين' },
  { code: 'GE', nameAr: 'جورجيا', nameEn: 'Georgia', capitalAr: 'تبليسي', iata: 'TBS', lat: 41.7151, lng: 44.8271, region: 'Asia', stampColor: '#E11D48', mottoAr: 'لؤلؤة القوقاز' },

  // Americas & Polar North
  { code: 'US', nameAr: 'الولايات المتحدة', nameEn: 'United States', capitalAr: 'نيويورك', iata: 'JFK', lat: 40.7128, lng: -74.006, region: 'Americas', stampColor: '#3B82F6', mottoAr: 'أفق الفرص اللامحدود' },
  { code: 'CA', nameAr: 'كندا', nameEn: 'Canada', capitalAr: 'تورونتو', iata: 'YYZ', lat: 43.6532, lng: -79.3832, region: 'Americas', stampColor: '#EF4444', mottoAr: 'أرض ورقة القيقب' },
  { code: 'GL', nameAr: 'جرينلاند', nameEn: 'Greenland', capitalAr: 'نوك', iata: 'GOH', lat: 64.1814, lng: -51.6941, region: 'Americas', stampColor: '#67E8F9', mottoAr: 'قمم الجليد القطبية' },
  { code: 'MX', nameAr: 'المكسيك', nameEn: 'Mexico', capitalAr: 'مكسيكو سيتي', iata: 'MEX', lat: 19.4326, lng: -99.1332, region: 'Americas', stampColor: '#10B981', mottoAr: 'تراث المايا والأنوار' },
  { code: 'CU', nameAr: 'كوبا', nameEn: 'Cuba', capitalAr: 'هافانا', iata: 'HAV', lat: 23.1136, lng: -82.3666, region: 'Americas', stampColor: '#3B82F6', mottoAr: 'لؤلؤة الكاريبي' },
  { code: 'JM', nameAr: 'جامايكا', nameEn: 'Jamaica', capitalAr: 'كينغستون', iata: 'KIN', lat: 18.0179, lng: -76.8099, region: 'Americas', stampColor: '#22C55E', mottoAr: 'جزيرة الشمس والإيقاع' },
  { code: 'DO', nameAr: 'الدومينيكان', nameEn: 'Dominican Republic', capitalAr: 'سانتو دومينغو', iata: 'SDQ', lat: 18.4861, lng: -69.9312, region: 'Americas', stampColor: '#38BDF8', mottoAr: 'ساحل الكاريبي الذهبي' },
  { code: 'CR', nameAr: 'كوستاريكا', nameEn: 'Costa Rica', capitalAr: 'سان خوسيه', iata: 'SJO', lat: 9.9281, lng: -84.0907, region: 'Americas', stampColor: '#10B981', mottoAr: 'الغابات المطيرة الهادئة' },
  { code: 'PA', nameAr: 'بنما', nameEn: 'Panama', capitalAr: 'بنما سيتي', iata: 'PTY', lat: 8.9824, lng: -79.5199, region: 'Americas', stampColor: '#0EA5E9', mottoAr: 'جسر المحيطين' },
  { code: 'CO', nameAr: 'كولومبيا', nameEn: 'Colombia', capitalAr: 'بوغوتا', iata: 'BOG', lat: 4.711, lng: -74.0721, region: 'Americas', stampColor: '#EAB308', mottoAr: 'أرض القهوة والزمرد' },
  { code: 'VE', nameAr: 'فنزويلا', nameEn: 'Venezuela', capitalAr: 'كاراكاس', iata: 'CCS', lat: 10.4806, lng: -66.9036, region: 'Americas', stampColor: '#F59E0B', mottoAr: 'شلالات آنجل العظيمة' },
  { code: 'EC', nameAr: 'الإكوادور', nameEn: 'Ecuador', capitalAr: 'كيتو', iata: 'UIO', lat: -0.1807, lng: -78.4678, region: 'Americas', stampColor: '#FACC15', mottoAr: 'خط الاستواء وجزر غالاباغوس' },
  { code: 'PE', nameAr: 'بيرو', nameEn: 'Peru', capitalAr: 'ليما', iata: 'LIM', lat: -12.0464, lng: -77.0428, region: 'Americas', stampColor: '#DC2626', mottoAr: 'أسرار ماتشو بيتشو' },
  { code: 'BR', nameAr: 'البرازيل', nameEn: 'Brazil', capitalAr: 'ريو دي جانيرو', iata: 'GIG', lat: -22.9068, lng: -43.1729, region: 'Americas', stampColor: '#22C55E', mottoAr: 'قلب الأمازون النابض' },
  { code: 'BO', nameAr: 'بوليفيا', nameEn: 'Bolivia', capitalAr: 'لاباز', iata: 'LPB', lat: -16.4897, lng: -68.1193, region: 'Americas', stampColor: '#16A34A', mottoAr: 'مرآة السماء في الأنديز' },
  { code: 'PY', nameAr: 'باراغواي', nameEn: 'Paraguay', capitalAr: 'أسونسيون', iata: 'ASU', lat: -25.2637, lng: -57.5759, region: 'Americas', stampColor: '#EF4444', mottoAr: 'قلب أمريكا الجنوبية' },
  { code: 'UY', nameAr: 'أوروغواي', nameEn: 'Uruguay', capitalAr: 'مونتيفيديو', iata: 'MVD', lat: -34.9011, lng: -56.1645, region: 'Americas', stampColor: '#38BDF8', mottoAr: 'ساحل الريو الهادئ' },
  { code: 'AR', nameAr: 'الأرجنتين', nameEn: 'Argentina', capitalAr: 'بوينس آيرس', iata: 'EZE', lat: -34.6037, lng: -58.3816, region: 'Americas', stampColor: '#38BDF8', mottoAr: 'أرض الفضة والأنديز' },
  { code: 'CL', nameAr: 'تشيلي', nameEn: 'Chile', capitalAr: 'سانتياغو', iata: 'SCL', lat: -33.4489, lng: -70.6693, region: 'Americas', stampColor: '#F43F5E', mottoAr: 'سماء أتاكاما الصافية' },

  // Africa
  { code: 'SN', nameAr: 'السنغال', nameEn: 'Senegal', capitalAr: 'داكار', iata: 'DSS', lat: 14.7167, lng: -17.4677, region: 'Africa', stampColor: '#22C55E', mottoAr: 'بوابة غرب أفريقيا' },
  { code: 'ML', nameAr: 'مالي', nameEn: 'Mali', capitalAr: 'باماكو', iata: 'BKO', lat: 12.6392, lng: -8.0029, region: 'Africa', stampColor: '#EAB308', mottoAr: 'مخطوطات تمبكتو الخالدة' },
  { code: 'CI', nameAr: 'ساحل العاج', nameEn: 'Ivory Coast', capitalAr: 'أبيدجان', iata: 'ABJ', lat: 5.36, lng: -4.0083, region: 'Africa', stampColor: '#F97316', mottoAr: 'بوابة الأطلسي الأفريقي' },
  { code: 'GH', nameAr: 'غانا', nameEn: 'Ghana', capitalAr: 'أكرا', iata: 'ACC', lat: 5.6037, lng: -0.187, region: 'Africa', stampColor: '#F59E0B', mottoAr: 'نجم الساحل الذهبي' },
  { code: 'NG', nameAr: 'نيجيريا', nameEn: 'Nigeria', capitalAr: 'لاغوس', iata: 'LOS', lat: 6.5244, lng: 3.3792, region: 'Africa', stampColor: '#16A34A', mottoAr: 'طاقة أفريقيا المتجددة' },
  { code: 'NE', nameAr: 'النيجر', nameEn: 'Niger', capitalAr: 'نيامي', iata: 'NIM', lat: 13.5116, lng: 2.1254, region: 'Africa', stampColor: '#F97316', mottoAr: 'صحراء التينيري الواسعة' },
  { code: 'TD', nameAr: 'تشاد', nameEn: 'Chad', capitalAr: 'نجامينا', iata: 'NDJ', lat: 12.1348, lng: 15.0557, region: 'Africa', stampColor: '#3B82F6', mottoAr: 'قلب الصحراء الأفريقية' },
  { code: 'CM', nameAr: 'الكاميرون', nameEn: 'Cameroon', capitalAr: 'ياوندي', iata: 'NSI', lat: 3.848, lng: 11.5021, region: 'Africa', stampColor: '#10B981', mottoAr: 'أفريقيا المصغرة' },
  { code: 'CD', nameAr: 'الكونغو الديمقراطية', nameEn: 'DR Congo', capitalAr: 'كينشاسا', iata: 'FIH', lat: -4.4419, lng: 15.2663, region: 'Africa', stampColor: '#38BDF8', mottoAr: 'قلب الغابات المطيرة' },
  { code: 'ET', nameAr: 'إثيوبيا', nameEn: 'Ethiopia', capitalAr: 'أديس أبابا', iata: 'ADD', lat: 8.9806, lng: 38.7578, region: 'Africa', stampColor: '#EAB308', mottoAr: 'موطن القهوة والهضاب' },
  { code: 'KE', nameAr: 'كينيا', nameEn: 'Kenya', capitalAr: 'نيروبي', iata: 'NBO', lat: -1.2921, lng: 36.8219, region: 'Africa', stampColor: '#F59E0B', mottoAr: 'سفاري الأفق الذهبي' },
  { code: 'UG', nameAr: 'أوغندا', nameEn: 'Uganda', capitalAr: 'كمبالا', iata: 'EBB', lat: 0.3476, lng: 32.5825, region: 'Africa', stampColor: '#EAB308', mottoAr: 'لؤلؤة أفريقيا ومنبع النيل' },
  { code: 'RW', nameAr: 'رواندا', nameEn: 'Rwanda', capitalAr: 'كيغالي', iata: 'KGL', lat: -1.9403, lng: 30.0606, region: 'Africa', stampColor: '#38BDF8', mottoAr: 'أرض الألف تلة' },
  { code: 'TZ', nameAr: 'تنزانيا', nameEn: 'Tanzania', capitalAr: 'دار السلام', iata: 'DAR', lat: -6.7924, lng: 39.2083, region: 'Africa', stampColor: '#06B6D4', mottoAr: 'قمم كليمنجارو وزنجبار' },
  { code: 'AO', nameAr: 'أنغولا', nameEn: 'Angola', capitalAr: 'لواندا', iata: 'LAD', lat: -8.839, lng: 13.2894, region: 'Africa', stampColor: '#EF4444', mottoAr: 'ساحل الأطلسي الجنوبي' },
  { code: 'ZM', nameAr: 'زامبيا', nameEn: 'Zambia', capitalAr: 'لوساكا', iata: 'LUN', lat: -15.3875, lng: 28.3228, region: 'Africa', stampColor: '#16A34A', mottoAr: 'شلالات فيكتوريا المهيبة' },
  { code: 'ZW', nameAr: 'زيمبابوي', nameEn: 'Zimbabwe', capitalAr: 'هراري', iata: 'HRE', lat: -17.8252, lng: 31.0335, region: 'Africa', stampColor: '#EAB308', mottoAr: 'أطلال الحضارة الحجرية' },
  { code: 'MZ', nameAr: 'موزمبيق', nameEn: 'Mozambique', capitalAr: 'مابوتو', iata: 'MPM', lat: -25.9692, lng: 32.5732, region: 'Africa', stampColor: '#14B8A6', mottoAr: 'سواحل المحيط الهندي' },
  { code: 'NA', nameAr: 'ناميبيا', nameEn: 'Namibia', capitalAr: 'ويندهوك', iata: 'WDH', lat: -22.5609, lng: 17.0658, region: 'Africa', stampColor: '#F59E0B', mottoAr: 'كثبان ناميب والتقاء البحر' },
  { code: 'BW', nameAr: 'بوتسوانا', nameEn: 'Botswana', capitalAr: 'غابورون', iata: 'GBE', lat: -24.6282, lng: 25.9231, region: 'Africa', stampColor: '#38BDF8', mottoAr: 'دلتا أوكافانغو الفريدة' },
  { code: 'ZA', nameAr: 'جنوب أفريقيا', nameEn: 'South Africa', capitalAr: 'كيب تاون', iata: 'CPT', lat: -33.9249, lng: 18.4241, region: 'Africa', stampColor: '#10B981', mottoAr: 'ملتقى المحيطين' },
  { code: 'MG', nameAr: 'مدغشقر', nameEn: 'Madagascar', capitalAr: 'أنتاناناريفو', iata: 'TNR', lat: -18.8792, lng: 47.5079, region: 'Africa', stampColor: '#16A34A', mottoAr: 'جزيرة التنوع الفريد' },
  { code: 'MU', nameAr: 'موريشيوس', nameEn: 'Mauritius', capitalAr: 'بورت لويس', iata: 'MRU', lat: -20.1609, lng: 57.5012, region: 'Africa', stampColor: '#06B6D4', mottoAr: 'لؤلؤة المحيط الهندي' },
  { code: 'SC', nameAr: 'سيشل', nameEn: 'Seychelles', capitalAr: 'فيكتوريا', iata: 'SEZ', lat: -4.6191, lng: 55.4513, region: 'Africa', stampColor: '#38BDF8', mottoAr: 'جزر الجرانيت الفيروزية' },

  // Oceania & Polar South
  { code: 'AU', nameAr: 'أستراليا', nameEn: 'Australia', capitalAr: 'سيدني', iata: 'SYD', lat: -33.8688, lng: 151.2093, region: 'Oceania', stampColor: '#0EA5E9', mottoAr: 'أرض المرجان والجنوب' },
  { code: 'NZ', nameAr: 'نيوزيلندا', nameEn: 'New Zealand', capitalAr: 'أوكلاند', iata: 'AKL', lat: -36.8485, lng: 174.7633, region: 'Oceania', stampColor: '#34D399', mottoAr: 'أرض السحابة البيضاء' },
  { code: 'PG', nameAr: 'بابوا غينيا الجديدة', nameEn: 'Papua New Guinea', capitalAr: 'بورت مورسبي', iata: 'POM', lat: -9.4438, lng: 147.1803, region: 'Oceania', stampColor: '#F59E0B', mottoAr: 'غابات المحيط البكر' },
  { code: 'FJ', nameAr: 'فيجي', nameEn: 'Fiji', capitalAr: 'سوفا', iata: 'NAN', lat: -18.1416, lng: 178.4419, region: 'Oceania', stampColor: '#38BDF8', mottoAr: 'جزر المحيط الهادئ' },
  { code: 'US-HI', nameAr: 'جزر هاواي', nameEn: 'Hawaii', capitalAr: 'هونولولو', iata: 'HNL', lat: 21.3069, lng: -157.8583, region: 'Oceania', stampColor: '#06B6D4', mottoAr: 'وسط المحيط الهادئ' },
  { code: 'AQ', nameAr: 'القارة القطبية الجنوبية', nameEn: 'Antarctica', capitalAr: 'محطة ماكموردو', iata: 'NZM', lat: -77.8419, lng: 166.6863, region: 'Oceania', stampColor: '#93C5FD', mottoAr: 'أقصى جنوب كوكب الأرض' },
];

/** Key global hubs prioritized when the globe is zoomed out to prevent overlapping labels */
export const MAJOR_GLOBE_HUB_CODES = new Set<string>([
  'SA', 'EG', 'AE', 'MA', 'TR', 'GB', 'FR', 'DE', 'IT', 'ES', 'RU',
  'JP', 'CN', 'IN', 'SG', 'ID', 'KR', 'US', 'CA', 'GL', 'MX', 'BR',
  'AR', 'CO', 'ZA', 'KE', 'NG', 'ET', 'AU', 'NZ', 'US-HI', 'AQ',
]);

export function findCountryByCode(code: string): Country | undefined {
  return COUNTRIES.find((c) => c.code.toUpperCase() === code.toUpperCase());
}

/**
 * Finds the nearest country to a tapped (lat, lng) coordinate on the 3D Globe.
 */
export function findNearestCountry(lat: number, lng: number): Country {
  let best = COUNTRIES[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const country of COUNTRIES) {
    const dist = calculateHaversineKm(lat, lng, country.lat, country.lng);
    if (dist < bestDist) {
      bestDist = dist;
      best = country;
    }
  }
  return best;
}

/**
 * Simplified low-poly coastline polylines ([lat, lng][]) for rendering luminous
 * vector continents directly onto the Three.js 3D Globe with zero external network textures.
 */
export const CONTINENT_OUTLINES: [number, number][][] = [
  // Africa
  [
    [35.8, -5.8], [36.8, 10.2], [32.9, 13.2], [31.2, 32.3], [22.0, 36.8],
    [11.8, 43.3], [11.9, 51.3], [2.0, 45.3], [-4.0, 39.7], [-15.0, 40.7],
    [-25.9, 32.6], [-34.0, 25.6], [-34.4, 18.4], [-22.5, 14.5], [-12.0, 13.7],
    [-5.0, 11.8], [4.0, 9.7], [6.4, 3.4], [5.0, -3.5], [10.0, -14.0],
    [15.0, -17.4], [21.0, -17.0], [27.5, -13.2], [35.8, -5.8],
  ],
  // Europe
  [
    [36.0, -5.5], [38.7, -9.2], [43.5, -9.0], [43.4, -1.8], [48.4, -4.5],
    [51.0, 2.5], [53.5, 8.6], [57.7, 10.6], [59.9, 10.7], [64.0, 10.0],
    [70.0, 20.0], [70.5, 31.0], [66.0, 40.0], [60.0, 30.0], [54.5, 18.5],
    [45.0, 38.0], [41.0, 29.0], [38.0, 23.7], [40.5, 18.0], [45.5, 13.5],
    [43.8, 7.5], [41.4, 2.2], [36.0, -5.5],
  ],
  // UK & Ireland
  [
    [50.1, -5.5], [53.4, -3.1], [58.5, -5.0], [57.6, -1.8], [52.9, 1.7],
    [51.0, 1.3], [50.1, -5.5],
  ],
  // Asia & Middle East
  [
    [41.0, 29.0], [36.5, 36.0], [31.2, 34.2], [27.5, 35.5], [13.0, 43.3],
    [16.0, 52.5], [22.5, 59.8], [26.2, 56.3], [29.9, 48.5], [25.2, 62.0],
    [22.5, 69.0], [8.1, 77.5], [16.0, 81.2], [22.3, 91.8], [16.5, 97.5],
    [1.3, 103.8], [10.0, 105.0], [16.0, 108.2], [22.3, 114.2], [31.2, 121.5],
    [39.0, 118.0], [37.5, 126.9], [43.0, 134.0], [53.0, 141.0], [60.0, 165.0],
    [66.5, 179.0], [72.0, 140.0], [73.0, 105.0], [70.0, 70.0], [68.0, 50.0],
    [55.0, 60.0], [45.0, 50.0], [41.5, 41.5], [41.0, 29.0],
  ],
  // Japan
  [
    [31.5, 130.5], [34.5, 135.5], [35.7, 139.8], [41.0, 141.3], [43.5, 145.0],
    [41.5, 140.0], [36.5, 136.5], [33.5, 130.0], [31.5, 130.5],
  ],
  // North America
  [
    [70.0, -160.0], [61.0, -165.0], [58.0, -137.0], [48.5, -124.5], [38.0, -123.0],
    [32.5, -117.1], [23.0, -110.0], [16.0, -95.0], [9.0, -83.0], [9.0, -78.0],
    [18.0, -88.0], [21.5, -87.0], [21.5, -97.5], [29.5, -94.5], [25.2, -80.2],
    [35.0, -75.5], [41.0, -70.0], [47.0, -60.0], [53.0, -56.0], [60.0, -65.0],
    [64.0, -82.0], [69.0, -105.0], [70.0, -135.0], [70.0, -160.0],
  ],
  // Greenland
  [
    [60.0, -44.0], [66.0, -53.5], [76.0, -68.0], [82.0, -35.0], [74.0, -20.0],
    [66.0, -37.0], [60.0, -44.0],
  ],
  // South America
  [
    [11.0, -75.0], [10.5, -62.0], [5.0, -52.0], [-1.0, -48.5], [-6.0, -35.0],
    [-22.9, -43.2], [-34.6, -58.4], [-42.0, -65.0], [-54.8, -68.0], [-52.0, -74.0],
    [-33.5, -71.7], [-18.0, -71.0], [-5.0, -81.0], [4.0, -77.5], [11.0, -75.0],
  ],
  // Australia
  [
    [-12.5, 130.8], [-12.0, 142.5], [-20.0, 148.5], [-28.0, 153.5], [-37.5, 150.0],
    [-38.0, 141.0], [-32.0, 133.0], [-34.0, 115.0], [-22.0, 114.0], [-16.0, 123.5],
    [-12.5, 130.8],
  ],
  // New Zealand
  [
    [-35.0, 173.5], [-38.0, 178.0], [-41.5, 175.0], [-46.0, 167.5], [-42.5, 171.0],
    [-38.0, 174.5], [-35.0, 173.5],
  ],
];
