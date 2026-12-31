// Places for the sample data: Malaysia's states and federal territories with a few towns each, and the APAC markets
// with their ISO 3166 and ISO 4217 codes. Places are public geography, not people.

import type { NonEmptyList } from "./sample-random";

/** A Malaysian state or federal territory, its two- or three-letter code, its region and some of its towns. */
export interface SampleState {
  readonly code: string;
  readonly name: string;
  readonly region: SampleMalaysianRegion;
  readonly towns: NonEmptyList<string>;
}

/** Malaysia's regions, as a retail or field-service team splits the country. */
export type SampleMalaysianRegion = "Central" | "Northern" | "Southern" | "East Coast" | "East Malaysia";

/** The regions, in the order a report lists them. */
export const MALAYSIAN_REGIONS: NonEmptyList<SampleMalaysianRegion> = [
  "Central",
  "Northern",
  "Southern",
  "East Coast",
  "East Malaysia",
];

/** Malaysia's 13 states and 3 federal territories. */
export const MALAYSIAN_STATES: NonEmptyList<SampleState> = [
  { code: "KUL", name: "Kuala Lumpur", region: "Central", towns: ["Bukit Bintang", "Cheras", "Kepong", "Bangsar"] },
  { code: "SGR", name: "Selangor", region: "Central", towns: ["Shah Alam", "Petaling Jaya", "Klang", "Subang Jaya"] },
  { code: "PJY", name: "Putrajaya", region: "Central", towns: ["Presint 8", "Presint 15"] },
  { code: "NSN", name: "Negeri Sembilan", region: "Central", towns: ["Seremban", "Nilai", "Port Dickson"] },
  { code: "PNG", name: "Penang", region: "Northern", towns: ["George Town", "Bayan Lepas", "Butterworth"] },
  { code: "KDH", name: "Kedah", region: "Northern", towns: ["Alor Setar", "Sungai Petani", "Kulim"] },
  { code: "PLS", name: "Perlis", region: "Northern", towns: ["Kangar", "Arau"] },
  { code: "PRK", name: "Perak", region: "Northern", towns: ["Ipoh", "Taiping", "Teluk Intan"] },
  { code: "JHR", name: "Johor", region: "Southern", towns: ["Johor Bahru", "Batu Pahat", "Muar", "Kluang"] },
  { code: "MLK", name: "Melaka", region: "Southern", towns: ["Melaka City", "Alor Gajah", "Jasin"] },
  { code: "PHG", name: "Pahang", region: "East Coast", towns: ["Kuantan", "Temerloh", "Bentong"] },
  { code: "TRG", name: "Terengganu", region: "East Coast", towns: ["Kuala Terengganu", "Kemaman", "Dungun"] },
  { code: "KTN", name: "Kelantan", region: "East Coast", towns: ["Kota Bharu", "Pasir Mas", "Tanah Merah"] },
  { code: "SBH", name: "Sabah", region: "East Malaysia", towns: ["Kota Kinabalu", "Sandakan", "Tawau"] },
  { code: "SWK", name: "Sarawak", region: "East Malaysia", towns: ["Kuching", "Miri", "Sibu", "Bintulu"] },
  { code: "LBN", name: "Labuan", region: "East Malaysia", towns: ["Victoria"] },
];

/** An APAC market: its name, ISO 3166-1 alpha-2 code, ISO 4217 currency and a flag emoji for an avatar cell. */
export interface SampleMarket {
  readonly iso2: string;
  readonly name: string;
  readonly currency: string;
  readonly flag: string;
  readonly cities: NonEmptyList<string>;
}

/** Twelve APAC markets, Malaysia first. */
export const APAC_MARKETS: NonEmptyList<SampleMarket> = [
  { iso2: "MY", name: "Malaysia", currency: "MYR", flag: "🇲🇾", cities: ["Kuala Lumpur", "Penang", "Johor Bahru"] },
  { iso2: "SG", name: "Singapore", currency: "SGD", flag: "🇸🇬", cities: ["Singapore"] },
  { iso2: "ID", name: "Indonesia", currency: "IDR", flag: "🇮🇩", cities: ["Jakarta", "Surabaya", "Bandung"] },
  { iso2: "TH", name: "Thailand", currency: "THB", flag: "🇹🇭", cities: ["Bangkok", "Chiang Mai", "Phuket"] },
  { iso2: "PH", name: "Philippines", currency: "PHP", flag: "🇵🇭", cities: ["Manila", "Cebu", "Davao"] },
  { iso2: "VN", name: "Vietnam", currency: "VND", flag: "🇻🇳", cities: ["Ho Chi Minh City", "Hanoi", "Da Nang"] },
  { iso2: "JP", name: "Japan", currency: "JPY", flag: "🇯🇵", cities: ["Tokyo", "Osaka", "Fukuoka"] },
  { iso2: "KR", name: "South Korea", currency: "KRW", flag: "🇰🇷", cities: ["Seoul", "Busan"] },
  { iso2: "AU", name: "Australia", currency: "AUD", flag: "🇦🇺", cities: ["Sydney", "Melbourne", "Perth"] },
  { iso2: "NZ", name: "New Zealand", currency: "NZD", flag: "🇳🇿", cities: ["Auckland", "Wellington"] },
  { iso2: "IN", name: "India", currency: "INR", flag: "🇮🇳", cities: ["Mumbai", "Bengaluru", "Chennai"] },
  { iso2: "HK", name: "Hong Kong", currency: "HKD", flag: "🇭🇰", cities: ["Hong Kong"] },
];
