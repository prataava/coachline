// COACHLINE — Merge data riset manual menjadi database.json (Impl-1).
//
// Cara pakai (dari ~/workspace/coachline):
//   npx tsx scripts/merge-research-data.ts
//
// Membaca semua file *-squads-*.json di
// ~/workspace/coachline-research/data/ (SATU file = SATU liga), memvalidasi
// tiap file, lalu menulis src/lib/data/database.json.
//
// Menambah liga baru = tambah satu file JSON liga dengan format yang sama
// + jalankan ulang script ini. TIDAK ada data pemain/klub yang dikarang:
// pemain tanpa nama atau tanpa posisi yang valid (GK/DF/MF/FW) DIBUANG dan
// dicatat di laporan validasi di bawah.
//
// Format file liga yang diharapkan:
//   { "league": "La Liga", "country": "Spanyol", "season": "2026/27",
//     "clubs": [ { "club": "Real Madrid", "source": "...",
//                  "sourceUrl": "https://...", "asOf": "2026-09-03",
//                  "players": [ { "name", "position": "GK"|"DF"|"MF"|"FW",
//                                 "detail", "number", "nationality",
//                                 "dob", "age" } ] } ] }
//
// Nilai GAME per klub (bukan fakta — lihat DATA-COVERAGE.md):
// reputasi/keuangan/fasilitas/target dewan/rival dihitung dari aturan di
// bawah (basis per liga + daftar klub elite + jitter hash deterministik).
// Nama stadion hanya diisi untuk klub yang tercantum di STADIUMS (nama
// stadion yang umum diketahui publik); sisanya "" — JANGAN menebak stadion.

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { estimateAttributes } from "../src/lib/data/attributes";
import type {
  Club,
  DataProvenance,
  League,
  Player,
  PlayerDatabase,
  PositionCode,
} from "../src/lib/data/types";

const __dirname = dirname(fileURLToPath(import.meta.url));
const RESEARCH_DIR = join(__dirname, "..", "..", "coachline-research", "data");
const OUTPUT_PATH = join(__dirname, "..", "src", "lib", "data", "database.json");

// Tanggal referensi untuk menghitung umur dari tanggal lahir bila field
// "age" tidak terisi (tanggal pengumpulan riset, 30 Nov 2026).
const AGE_REFERENCE = new Date("2026-11-30T00:00:00Z");

// ---------------------------------------------------------------------------
// Util
// ---------------------------------------------------------------------------

function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Jitter deterministik min..max dari sebuah kunci. */
function jitter(key: string, min: number, max: number): number {
  const span = max - min + 1;
  return min + (hashString(key) % span);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function ageFromDob(dob: string): number {
  const birth = new Date(`${dob}T00:00:00Z`);
  let age = AGE_REFERENCE.getUTCFullYear() - birth.getUTCFullYear();
  const monthDiff = AGE_REFERENCE.getUTCMonth() - birth.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && AGE_REFERENCE.getUTCDate() < birth.getUTCDate())
  ) {
    age -= 1;
  }
  return age;
}

// ---------------------------------------------------------------------------
// Aturan nilai GAME per klub (didokumentasikan di DATA-COVERAGE.md)
// ---------------------------------------------------------------------------

interface LeagueGameConfig {
  baseReputation: number;
  baseFinances: number;
  baseFacilities: number;
}

/**
 * Basis nilai game per liga. Liga baru yang belum ada di peta ini memakai
 * nilai default (55/55/55) + peringatan di laporan — sesuaikan manual bila
 * perlu, JANGAN mengarang data pemain untuk menaikkan nilai.
 */
const LEAGUE_GAME_CONFIG: Record<string, LeagueGameConfig> = {
  "premier-league": { baseReputation: 84, baseFinances: 74, baseFacilities: 76 },
  bundesliga: { baseReputation: 82, baseFinances: 72, baseFacilities: 74 },
  "primeira-liga": { baseReputation: 70, baseFinances: 62, baseFacilities: 64 },
  "la-liga": { baseReputation: 80, baseFinances: 70, baseFacilities: 72 },
  "serie-a": { baseReputation: 78, baseFinances: 68, baseFacilities: 70 },
  "ligue-1": { baseReputation: 76, baseFinances: 68, baseFacilities: 70 },
  eredivisie: { baseReputation: 68, baseFinances: 60, baseFacilities: 64 },
  "campeonato-brasileiro-serie-a": { baseReputation: 66, baseFinances: 58, baseFacilities: 60 },
  "saudi-pro-league": { baseReputation: 64, baseFinances: 80, baseFacilities: 66 },
  mls: { baseReputation: 62, baseFinances: 65, baseFacilities: 68 },
  "j1-league": { baseReputation: 58, baseFinances: 60, baseFacilities: 62 },
  "k-league-1": { baseReputation: 56, baseFinances: 58, baseFacilities: 60 },
  "liga-1-indonesia": { baseReputation: 48, baseFinances: 45, baseFacilities: 48 },
};
const DEFAULT_GAME_CONFIG: LeagueGameConfig = {
  baseReputation: 55,
  baseFinances: 55,
  baseFacilities: 55,
};

/** Reputasi game klub elite (menimpa basis liga). */
const ELITE_REPUTATION: Record<string, number> = {
  // Premier League
  "Manchester City": 95,
  Liverpool: 93,
  Arsenal: 92,
  Chelsea: 88,
  "Manchester United": 88,
  "Tottenham Hotspur": 84,
  "Newcastle United": 83,
  "Aston Villa": 82,
  "Brighton & Hove Albion": 76,
  "Nottingham Forest": 74,
  Brentford: 74,
  "Crystal Palace": 73,
  Fulham: 72,
  Everton: 72,
  Bournemouth: 72,
  "Leeds United": 72,
  Sunderland: 70,
  "Coventry City": 66,
  "Ipswich Town": 64,
  "Hull City": 62,
  // Bundesliga
  "Bayern München": 94,
  "Borussia Dortmund": 88,
  "Bayer Leverkusen": 86,
  "RB Leipzig": 84,
  "Eintracht Frankfurt": 80,
  "VfB Stuttgart": 78,
  "Borussia Mönchengladbach": 74,
  "SC Freiburg": 74,
  "Schalke 04": 74,
  "TSG Hoffenheim": 72,
  "Union Berlin": 72,
  "Werder Bremen": 72,
  "Hamburger SV": 72,
  "1. FC Köln": 70,
  "Mainz 05": 70,
  "FC Augsburg": 68,
  "SV Elversberg": 62,
  "SC Paderborn": 62,
  // Primeira Liga
  Benfica: 86,
  Porto: 86,
  "Sporting CP": 86,
  Braga: 78,
  "Vitória Guimarães": 72,
  "Famalicão": 68,
  "Gil Vicente": 66,
  "Estoril Praia": 66,
  "Rio Ave": 64,
  Moreirense: 64,
  "Santa Clara": 62,
  Arouca: 62,
  "Casa Pia": 62,
  "Marítimo": 62,
  "Estrela da Amadora": 60,
  Nacional: 60,
  "Académico de Viseu": 60,
  Alverca: 60,
  // La Liga
  "Real Madrid": 96,
  Barcelona: 95,
  "Atlético Madrid": 88,
  "Athletic Club": 82,
  Villarreal: 82,
  Sevilla: 80,
  "Real Sociedad": 80,
  "Real Betis": 79,
  // Serie A
  Inter: 90,
  Juventus: 89,
  Napoli: 88,
  "AC Milan": 87,
  Roma: 84,
  Atalanta: 84,
  Lazio: 82,
  Fiorentina: 78,
  Bologna: 78,
  Torino: 74,
  Genoa: 72,
  Como: 72,
  Parma: 70,
  Udinese: 70,
  Sassuolo: 70,
  Cagliari: 68,
  Lecce: 68,
  Monza: 66,
  Venezia: 64,
  Frosinone: 64,
  // Ligue 1
  "Paris Saint-Germain": 92,
  "Olympique de Marseille": 81,
  "AS Monaco": 81,
  "Olympique Lyonnais": 80,
  "LOSC Lille": 78,
  "RC Lens": 76,
  "Stade Rennais": 76,
  "OGC Nice": 74,
  "RC Strasbourg": 74,
  // Eredivisie
  Ajax: 84,
  "PSV Eindhoven": 84,
  Feyenoord: 82,
  "AZ Alkmaar": 76,
  "FC Twente": 74,
  "FC Utrecht": 72,
  "Go Ahead Eagles": 68,
  "SC Heerenveen": 68,
  "Sparta Rotterdam": 66,
  "NEC Nijmegen": 66,
  "FC Groningen": 64,
  "Fortuna Sittard": 62,
  "PEC Zwolle": 62,
  "ADO Den Haag": 62,
  "Willem II": 62,
  "SC Cambuur": 60,
  "Excelsior Rotterdam": 60,
  Telstar: 58,
  // Brasileirão
  Flamengo: 82,
  Palmeiras: 82,
  Corinthians: 78,
  "São Paulo": 78,
  "Atlético Mineiro": 76,
  Botafogo: 76,
  Internacional: 76,
  Grêmio: 74,
  Santos: 74,
  Fluminense: 74,
  Cruzeiro: 74,
  "Vasco da Gama": 72,
  "Red Bull Bragantino": 72,
  Bahia: 70,
  "Athletico Paranaense": 70,
  Coritiba: 68,
  Chapecoense: 66,
  Mirassol: 66,
  Vitória: 66,
  Remo: 62,
  // Saudi Pro League
  "Al-Hilal": 84,
  "Al-Nassr": 82,
  "Al-Ittihad": 80,
  "Al-Ahli": 78,
  "Al-Qadsiah": 74,
  "Al-Ettifaq": 72,
  "Al-Shabab": 72,
  "Al-Taawoun": 70,
  "Neom SC": 68,
  "Al-Fateh": 66,
  "Al-Khaleej": 66,
  "Al-Riyadh": 64,
  "Al-Fayha": 64,
  "Al-Hazem": 62,
  Abha: 62,
  "Al-Faisaly": 62,
  "Al-Diriyah": 60,
  // MLS
  "Inter Miami CF": 78,
  "Los Angeles FC": 74,
  "LA Galaxy": 72,
  "Atlanta United FC": 70,
  // J1 / K League 1
  "Jeonbuk Hyundai Motors": 74,
  "Ulsan HD": 74,
  "Kawasaki Frontale": 72,
  "Sanfrecce Hiroshima": 72,
  "Pohang Steelers": 70,
  "FC Tokyo": 68,
  "Cerezo Osaka": 68,
  "Kashiwa Reysol": 66,
  "Avispa Fukuoka": 64,
  "Incheon United": 64,
  "Jeju SK": 64,
  "Daejeon Hana Citizen": 64,
  "Gangwon FC": 64,
  "Gwangju FC": 62,
  "Gimcheon Sangmu": 62,
  "JEF United Chiba": 62,
  "Fagiano Okayama": 60,
  "Nagoya Grampus": 68,
  "FC Machida Zelvia": 66,
  "Mito Hollyhock": 58,
  "Seattle Sounders FC": 72,
  "Toronto FC": 68,
  "Sporting Kansas City": 68,
  "San Jose Earthquakes": 66,
  "St. Louis City SC": 66,
  "San Diego FC": 66,
  "Vancouver Whitecaps FC": 66,
  "Urawa Red Diamonds": 74,
  "Vissel Kobe": 72,
  "Yokohama F. Marinos": 70,
  "Gamba Osaka": 70,
  "Kashima Antlers": 70,
  "FC Seoul": 68,
  "Persib Bandung": 62,
  "Persija Jakarta": 62,
  "FC Anyang": 60,
  "Bucheon FC 1995": 58,
};

/** Stadion — HANYA nama yang umum diketahui publik. Kosong = tidak diisi. */
const STADIUMS: Record<string, string> = {
  // La Liga
  Alavés: "Estadio de Mendizorroza",
  "Athletic Club": "San Mamés",
  "Atlético Madrid": "Riyadh Air Metropolitano",
  Barcelona: "Spotify Camp Nou",
  "Real Betis": "Estadio Benito Villamarín",
  "Celta Vigo": "Estadio de Balaídos",
  "Deportivo A Coruña": "Estadio de Riazor",
  Elche: "Estadio Martínez Valero",
  Espanyol: "RCDE Stadium",
  Getafe: "Coliseum",
  Levante: "Estadi Ciutat de València",
  Málaga: "Estadio La Rosaleda",
  Osasuna: "Estadio El Sadar",
  "Racing Santander": "Campos de Sport de El Sardinero",
  "Rayo Vallecano": "Estadio de Vallecas",
  "Real Madrid": "Estadio Santiago Bernabéu",
  "Real Sociedad": "Reale Arena",
  Sevilla: "Estadio Ramón Sánchez-Pizjuán",
  Valencia: "Estadio de Mestalla",
  Villarreal: "Estadio de la Cerámica",
  // Ligue 1
  "Paris Saint-Germain": "Parc des Princes",
  "Olympique de Marseille": "Stade Vélodrome",
  "AS Monaco": "Stade Louis II",
  "Olympique Lyonnais": "Groupama Stadium",
  "LOSC Lille": "Stade Pierre-Mauroy",
  "Stade Rennais": "Roazhon Park",
  "RC Strasbourg": "Stade de la Meinau",
  "OGC Nice": "Allianz Riviera",
  "Paris FC": "Stade Jean-Bouin",
  "RC Lens": "Stade Bollaert-Delelis",
  "Stade Brestois": "Stade Francis-Le Blé",
  "Toulouse FC": "Stadium de Toulouse",
  "AJ Auxerre": "Stade de l'Abbé-Deschamps",
  "Angers SCO": "Stade Raymond-Kopa",
  "FC Lorient": "Stade du Moustoir",
  "Le Havre AC": "Stade Océane",
  "Le Mans FC": "Stade Marie-Marvingt",
  "ESTAC Troyes": "Stade de l'Aube",
  // MLS
  "LA Galaxy": "Dignity Health Sports Park",
  "Los Angeles FC": "BMO Stadium",
  "Atlanta United FC": "Mercedes-Benz Stadium",
  "Austin FC": "Q2 Stadium",
  "Inter Miami CF": "Chase Stadium",
  "Charlotte FC": "Bank of America Stadium",
  "Chicago Fire FC": "Soldier Field",
  "FC Cincinnati": "TQL Stadium",
  "Columbus Crew": "Lower.com Field",
  "D.C. United": "Audi Field",
  "Houston Dynamo FC": "Shell Energy Stadium",
  "Minnesota United FC": "Allianz Field",
  "CF Montréal": "Stade Saputo",
  "Nashville SC": "GEODIS Park",
  "New England Revolution": "Gillette Stadium",
  "New York City FC": "Yankee Stadium",
  "New York Red Bulls": "Sports Illustrated Stadium",
  "Orlando City SC": "Inter&Co Stadium",
  "Philadelphia Union": "Subaru Park",
  "Colorado Rapids": "Dick's Sporting Goods Park",
  "FC Dallas": "Toyota Stadium",
  "Portland Timbers": "Providence Park",
  "Real Salt Lake": "America First Field",
  // Liga 1 Indonesia
  "Persib Bandung": "Stadion Si Jalak Harupat",
  "Persija Jakarta": "Jakarta International Stadium",
  "Persebaya Surabaya": "Stadion Gelora Bung Tomo",
  "Arema FC": "Stadion Kanjuruhan",
  "Bali United": "Stadion Kapten I Wayan Dipta",
  "Borneo FC Samarinda": "Stadion Segiri",
  "Persita Tangerang": "Stadion Indomilk Arena",
  "PSM Makassar": "Stadion Gelora B.J. Habibie",
  "Madura United": "Stadion Gelora Bangkalan",
  "Persik Kediri": "Stadion Brawijaya",
  "Persijap Jepara": "Stadion Gelora Bumi Kartini",
  "PSIM Yogyakarta": "Stadion Mandala Krida",
  "PSS Sleman": "Stadion Maguwoharjo",
  // J1 / K League 1
  "Kashima Antlers": "Kashima Soccer Stadium",
  "Cerezo Osaka": "Yodoko Sakura Stadium",
  "Kawasaki Frontale": "Kawasaki Todoroki Stadium",
  "Sanfrecce Hiroshima": "Edion Peace Wing Hiroshima",
  "FC Tokyo": "Ajinomoto Stadium",
  "Avispa Fukuoka": "Best Denki Stadium",
  "Fagiano Okayama": "City Light Stadium",
  "JEF United Chiba": "Fukuda Denshi Arena",
  "Kashiwa Reysol": "Sankyo Frontier Kashiwa Stadium",
  "Daejeon Hana Citizen": "Daejeon World Cup Stadium",
  "Gangwon FC": "Gangneung Stadium",
  "Gimcheon Sangmu": "Gimcheon Stadium",
  "Gwangju FC": "Gwangju Football Stadium",
  "Incheon United": "Incheon Football Stadium",
  "Jeju SK": "Jeju World Cup Stadium",
  "Jeonbuk Hyundai Motors": "Jeonju World Cup Stadium",
  "Pohang Steelers": "Pohang Steel Yard",
  "Ulsan HD": "Ulsan Munsu Football Stadium",
  "Urawa Red Diamonds": "Saitama Stadium 2002",
  "Yokohama F. Marinos": "Nissan Stadium",
  "Vissel Kobe": "Noevir Stadium Kobe",
  "Gamba Osaka": "Panasonic Stadium Suita",
  "FC Seoul": "Seoul World Cup Stadium",
  "FC Anyang": "Anyang Stadium",
  "FC Machida Zelvia": "Machida GION Stadium",
  "Mito Hollyhock": "K's Denki Stadium Mito",
  "Nagoya Grampus": "Toyota Stadium",
  "San Diego FC": "Snapdragon Stadium",
  "San Jose Earthquakes": "PayPal Park",
  "Seattle Sounders FC": "Lumen Field",
  "Sporting Kansas City": "Children's Mercy Park",
  "St. Louis City SC": "CITYPARK",
  "Toronto FC": "BMO Field",
  "Vancouver Whitecaps FC": "BC Place",
  "Bucheon FC 1995": "Bucheon Stadium",
  // Premier League
  Arsenal: "Emirates Stadium",
  "Aston Villa": "Villa Park",
  Bournemouth: "Vitality Stadium",
  Brentford: "Gtech Community Stadium",
  "Brighton & Hove Albion": "American Express Stadium",
  Chelsea: "Stamford Bridge",
  "Coventry City": "Coventry Building Society Arena",
  "Crystal Palace": "Selhurst Park",
  Everton: "Hill Dickinson Stadium",
  Fulham: "Craven Cottage",
  "Hull City": "MKM Stadium",
  "Ipswich Town": "Portman Road",
  "Leeds United": "Elland Road",
  Liverpool: "Anfield",
  "Manchester City": "Etihad Stadium",
  "Manchester United": "Old Trafford",
  "Newcastle United": "St James' Park",
  "Nottingham Forest": "City Ground",
  Sunderland: "Stadium of Light",
  "Tottenham Hotspur": "Tottenham Hotspur Stadium",
  // Serie A
  "AC Milan": "San Siro",
  Atalanta: "Gewiss Stadium",
  Bologna: "Stadio Renato Dall'Ara",
  Cagliari: "Unipol Domus",
  Como: "Stadio Giuseppe Sinigaglia",
  Fiorentina: "Stadio Artemio Franchi",
  Frosinone: "Stadio Benito Stirpe",
  Genoa: "Stadio Luigi Ferraris",
  Inter: "San Siro",
  Juventus: "Allianz Stadium",
  Lazio: "Stadio Olimpico",
  Lecce: "Stadio Via del Mare",
  Monza: "U-Power Stadium",
  Napoli: "Stadio Diego Armando Maradona",
  Parma: "Stadio Ennio Tardini",
  Roma: "Stadio Olimpico",
  Sassuolo: "Mapei Stadium",
  Torino: "Stadio Olimpico Grande Torino",
  Udinese: "Bluenergy Stadium",
  Venezia: "Stadio Pier Luigi Penzo",
  // Eredivisie
  Ajax: "Johan Cruijff ArenA",
  "PSV Eindhoven": "Philips Stadion",
  Feyenoord: "De Kuip",
  "AZ Alkmaar": "AFAS Stadion",
  "FC Twente": "De Grolsch Veste",
  "FC Utrecht": "Stadion Galgenwaard",
  "SC Heerenveen": "Abe Lenstra Stadion",
  "Sparta Rotterdam": "Het Kasteel",
  "Go Ahead Eagles": "De Adelaarshorst",
  "NEC Nijmegen": "Goffertstadion",
  "Fortuna Sittard": "Fortuna Sittard Stadion",
  "PEC Zwolle": "MAC³PARK Stadion",
  "FC Groningen": "Euroborg",
  "ADO Den Haag": "Bingoal Stadion",
  "SC Cambuur": "Kooi Stadion",
  "Excelsior Rotterdam": "Stadion Woudestein",
  Telstar: "711 Stadion",
  "Willem II": "Koning Willem II Stadion",
  // Brasileirão
  "Athletico Paranaense": "Ligga Arena",
  "Atlético Mineiro": "Arena MRV",
  Bahia: "Arena Fonte Nova",
  Botafogo: "Estádio Nilton Santos",
  Chapecoense: "Arena Condá",
  Corinthians: "Neo Química Arena",
  Coritiba: "Estádio Couto Pereira",
  Cruzeiro: "Mineirão",
  Flamengo: "Maracanã",
  Fluminense: "Maracanã",
  Grêmio: "Arena do Grêmio",
  Internacional: "Beira-Rio",
  Mirassol: "Estádio José Maria de Campos Maia",
  Palmeiras: "Allianz Parque",
  "Red Bull Bragantino": "Estádio Nabi Abi Chedid",
  Remo: "Estádio Evandro Almeida",
  Santos: "Vila Belmiro",
  "São Paulo": "MorumBIS",
  "Vasco da Gama": "Estádio São Januário",
  Vitória: "Barradão",
  // Bundesliga
  "FC Augsburg": "WWK Arena",
  "Bayern München": "Allianz Arena",
  "Borussia Dortmund": "Signal Iduna Park",
  "SV Elversberg": "Waldstadion Kaiserlinde",
  "Eintracht Frankfurt": "Deutsche Bank Park",
  "SC Freiburg": "Europa-Park Stadion",
  "Borussia Mönchengladbach": "Borussia-Park",
  "TSG Hoffenheim": "PreZero Arena",
  "Hamburger SV": "Volksparkstadion",
  "1. FC Köln": "RheinEnergieStadion",
  "RB Leipzig": "Red Bull Arena",
  "Bayer Leverkusen": "BayArena",
  "Mainz 05": "MEWA Arena",
  "SC Paderborn": "Home Deluxe Arena",
  "Schalke 04": "Veltins-Arena",
  "VfB Stuttgart": "MHPArena",
  "Union Berlin": "Stadion An der Alten Försterei",
  "Werder Bremen": "Weserstadion",
  // Primeira Liga
  Benfica: "Estádio da Luz",
  Porto: "Estádio do Dragão",
  "Sporting CP": "Estádio José Alvalade",
  Braga: "Estádio Municipal de Braga",
  "Vitória Guimarães": "Estádio D. Afonso Henriques",
  "Famalicão": "Estádio Municipal de Famalicão",
  "Gil Vicente": "Estádio Cidade de Barcelos",
  "Estoril Praia": "Estádio António Coimbra da Mota",
  Moreirense: "Parque Joaquim de Almeida Freitas",
  Arouca: "Estádio Municipal de Arouca",
  "Casa Pia": "Estádio Municipal de Rio Maior",
  "Rio Ave": "Estádio dos Arcos",
  "Estrela da Amadora": "Estádio José Gomes",
  Nacional: "Estádio da Madeira",
  "Santa Clara": "Estádio de São Miguel",
  "Académico de Viseu": "Estádio do Fontelo",
  Alverca: "Complexo Desportivo do FC Alverca",
  "Marítimo": "Estádio do Marítimo",
  // Saudi Pro League (hanya yang umum diketahui; sisanya dikosongkan)
  "Al-Ahli": "Alinma Bank Stadium",
  "Al-Ettifaq": "Al-Ettifaq Club Stadium",
  "Al-Fateh": "Prince Abdullah bin Jalawi Stadium",
  "Al-Hazem": "Al-Hazem Club Stadium",
  "Al-Hilal": "Kingdom Arena",
  "Al-Ittihad": "Alinma Bank Stadium",
  "Al-Khaleej": "Prince Mohamed bin Fahd Stadium",
  "Al-Nassr": "Al-Awwal Park",
  "Al-Qadsiah": "Prince Saud bin Jalawi Stadium",
  "Al-Riyadh": "Prince Faisal bin Fahd Stadium",
  "Al-Shabab": "Al-Shabab Club Stadium",
  "Al-Taawoun": "King Abdullah Sport City Stadium",
};

/** Rival utama (label game; boleh menyebut klub di luar database). */
const RIVALS: Record<string, string> = {
  // Bundesliga
  "Bayern München": "Borussia Dortmund",
  "Borussia Dortmund": "Bayern München",
  "Schalke 04": "Borussia Dortmund",
  "Borussia Mönchengladbach": "1. FC Köln",
  "1. FC Köln": "Borussia Mönchengladbach",
  "Hamburger SV": "Werder Bremen",
  "Werder Bremen": "Hamburger SV",
  "Union Berlin": "Hertha BSC",
  "Eintracht Frankfurt": "Mainz 05",
  "Mainz 05": "Eintracht Frankfurt",
  "Bayer Leverkusen": "1. FC Köln",
  "TSG Hoffenheim": "VfB Stuttgart",
  "VfB Stuttgart": "SC Freiburg",
  "SC Freiburg": "VfB Stuttgart",
  // Primeira Liga
  Benfica: "Porto",
  Porto: "Benfica",
  "Sporting CP": "Benfica",
  Braga: "Vitória Guimarães",
  "Vitória Guimarães": "Braga",
  "Marítimo": "Nacional",
  Nacional: "Marítimo",
  "Rio Ave": "Gil Vicente",
  "Gil Vicente": "Rio Ave",
  // Premier League
  Arsenal: "Tottenham Hotspur",
  "Tottenham Hotspur": "Arsenal",
  Liverpool: "Manchester United",
  "Manchester United": "Liverpool",
  "Manchester City": "Manchester United",
  Chelsea: "Arsenal",
  Everton: "Liverpool",
  "Newcastle United": "Sunderland",
  Sunderland: "Newcastle United",
  "Aston Villa": "Birmingham City",
  "Leeds United": "Manchester United",
  Brentford: "Fulham",
  Fulham: "Chelsea",
  "Crystal Palace": "Brighton & Hove Albion",
  "Brighton & Hove Albion": "Crystal Palace",
  "Ipswich Town": "Norwich City",
  // La Liga
  "Real Madrid": "Barcelona",
  Barcelona: "Real Madrid",
  "Atlético Madrid": "Real Madrid",
  Sevilla: "Real Betis",
  "Real Betis": "Sevilla",
  "Athletic Club": "Real Sociedad",
  "Real Sociedad": "Athletic Club",
  Valencia: "Levante",
  Levante: "Valencia",
  "Celta Vigo": "Deportivo A Coruña",
  "Deportivo A Coruña": "Celta Vigo",
  Espanyol: "Barcelona",
  Villarreal: "Valencia",
  // Serie A
  "AC Milan": "Inter",
  Inter: "AC Milan",
  Juventus: "Inter",
  Roma: "Lazio",
  Lazio: "Roma",
  Napoli: "Juventus",
  Torino: "Juventus",
  Genoa: "Sampdoria",
  Fiorentina: "Juventus",
  // Ligue 1
  "Paris Saint-Germain": "Olympique de Marseille",
  "Olympique de Marseille": "Paris Saint-Germain",
  "Olympique Lyonnais": "AS Saint-Étienne",
  "LOSC Lille": "RC Lens",
  "RC Lens": "LOSC Lille",
  "OGC Nice": "AS Monaco",
  "AS Monaco": "OGC Nice",
  "Paris FC": "Paris Saint-Germain",
  // Eredivisie
  Ajax: "Feyenoord",
  Feyenoord: "Ajax",
  "PSV Eindhoven": "Ajax",
  "SC Heerenveen": "SC Cambuur",
  "SC Cambuur": "SC Heerenveen",
  "Sparta Rotterdam": "Feyenoord",
  "FC Groningen": "SC Heerenveen",
  "Excelsior Rotterdam": "Feyenoord",
  // Brasileirão
  Flamengo: "Fluminense",
  Fluminense: "Flamengo",
  Corinthians: "Palmeiras",
  Palmeiras: "Corinthians",
  "São Paulo": "Corinthians",
  Santos: "São Paulo",
  "Atlético Mineiro": "Cruzeiro",
  Cruzeiro: "Atlético Mineiro",
  Grêmio: "Internacional",
  Internacional: "Grêmio",
  Bahia: "Vitória",
  Vitória: "Bahia",
  Botafogo: "Flamengo",
  "Vasco da Gama": "Flamengo",
  "Athletico Paranaense": "Coritiba",
  Coritiba: "Athletico Paranaense",
  // Saudi Pro League
  "Al-Hilal": "Al-Nassr",
  "Al-Nassr": "Al-Hilal",
  "Al-Ittihad": "Al-Ahli",
  "Al-Ahli": "Al-Ittihad",
  "Al-Ettifaq": "Al-Qadsiah",
  "Al-Qadsiah": "Al-Ettifaq",
  "Al-Shabab": "Al-Hilal",
  // MLS
  "LA Galaxy": "Los Angeles FC",
  "Los Angeles FC": "LA Galaxy",
  "New York City FC": "New York Red Bulls",
  "New York Red Bulls": "New York City FC",
  "Orlando City SC": "Inter Miami CF",
  "Inter Miami CF": "Orlando City SC",
  "Columbus Crew": "FC Cincinnati",
  "FC Cincinnati": "Columbus Crew",
  "Portland Timbers": "Seattle Sounders FC",
  "Seattle Sounders FC": "Portland Timbers",
  "San Jose Earthquakes": "LA Galaxy",
  "Toronto FC": "CF Montréal",
  "CF Montréal": "Toronto FC",
  "Sporting Kansas City": "St. Louis City SC",
  "St. Louis City SC": "Sporting Kansas City",
  "Vancouver Whitecaps FC": "Seattle Sounders FC",
  "FC Machida Zelvia": "FC Tokyo",
  // Liga 1 Indonesia
  "Persib Bandung": "Persija Jakarta",
  "Persija Jakarta": "Persib Bandung",
  "Persebaya Surabaya": "Arema FC",
  "Arema FC": "Persebaya Surabaya",
  // J1 / K League 1
  "Kashima Antlers": "Urawa Red Diamonds",
  "Urawa Red Diamonds": "Kashima Antlers",
  "Vissel Kobe": "Gamba Osaka",
  "Gamba Osaka": "Cerezo Osaka",
  "Cerezo Osaka": "Gamba Osaka",
  "Kawasaki Frontale": "FC Tokyo",
  "FC Tokyo": "Tokyo Verdy",
  "Jeonbuk Hyundai Motors": "Ulsan HD",
  "Ulsan HD": "Jeonbuk Hyundai Motors",
  "Pohang Steelers": "Ulsan HD",
  "Incheon United": "FC Seoul",
  "FC Seoul": "Suwon Samsung Bluewings",
};

/** Target dewan (game) berdasarkan reputasi klub. */
function boardTarget(reputation: number, leagueId: string): string {
  if (leagueId === "mls") {
    if (reputation >= 75) return "Lolos ke playoff dan bersaing memperebutkan gelar";
    if (reputation >= 60) return "Lolos ke playoff";
    return "Finis di papan tengah";
  }
  if (reputation >= 90) return "Menjuarai liga";
  if (reputation >= 80) return "Finis di 4 besar";
  if (reputation >= 70) return "Finis di papan atas";
  if (reputation >= 60) return "Finis di papan tengah atas";
  if (reputation >= 50) return "Finis di papan tengah, hindari degradasi";
  return "Hindari degradasi";
}

// ---------------------------------------------------------------------------
// Validasi + merge
// ---------------------------------------------------------------------------

interface RawPlayer {
  name?: unknown;
  position?: unknown;
  detail?: unknown;
  number?: unknown;
  nationality?: unknown;
  dob?: unknown;
  age?: unknown;
}

interface RawClub {
  club?: unknown;
  source?: unknown;
  sourceUrl?: unknown;
  asOf?: unknown;
  unverified?: unknown;
  players?: unknown;
}

interface RawLeagueFile {
  league?: unknown;
  country?: unknown;
  season?: unknown;
  collected?: unknown;
  collectedAt?: unknown;
  clubs?: unknown;
}

const VALID_POSITIONS: PositionCode[] = ["GK", "DF", "MF", "FW"];

const report = {
  filesRead: 0,
  playersDropped: [] as string[],
  clubsWithNoPlayers: [] as string[],
  clubsMissingSource: [] as string[],
  leaguesWithoutGameConfig: [] as string[],
  playersNoDobNoAge: 0,
  playersNoNationality: 0,
  playersNoNumber: 0,
};

function main(): void {
  const files = readdirSync(RESEARCH_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort();
  if (files.length === 0) {
    throw new Error(`Tidak ada file JSON di ${RESEARCH_DIR}`);
  }

  const leagues: League[] = [];
  const clubs: Club[] = [];
  const players: Player[] = [];
  const usedPlayerIds = new Set<string>();

  for (const file of files) {
    const raw: RawLeagueFile = JSON.parse(
      readFileSync(join(RESEARCH_DIR, file), "utf-8"),
    );
    report.filesRead += 1;

    if (
      typeof raw.league !== "string" ||
      typeof raw.country !== "string" ||
      typeof raw.season !== "string" ||
      !Array.isArray(raw.clubs)
    ) {
      throw new Error(
        `${file}: struktur tidak valid — butuh { league, country, season, clubs[] }`,
      );
    }
    const leagueId = slugify(raw.league);
    const collected =
      typeof raw.collectedAt === "string"
        ? raw.collectedAt
        : typeof raw.collected === "string"
          ? raw.collected
          : "2026-11-30";
    const gameConfig =
      LEAGUE_GAME_CONFIG[leagueId] ?? DEFAULT_GAME_CONFIG;
    if (!LEAGUE_GAME_CONFIG[leagueId]) {
      report.leaguesWithoutGameConfig.push(raw.league);
    }

    leagues.push({
      id: leagueId,
      name: raw.league,
      country: raw.country,
      season: raw.season,
      tier: 1,
      provenance: {
        source: `Riset manual COACHLINE — ${file}`,
        asOf: collected,
        isSimulated: false,
      },
    });

    for (const rawClub of raw.clubs as RawClub[]) {
      if (typeof rawClub.club !== "string" || !rawClub.club.trim()) {
        throw new Error(`${file}: klub tanpa nama — dilewati? tidak, dibatalkan`);
      }
      const clubName = rawClub.club.trim();
      const clubId = `${leagueId}:${slugify(clubName)}`;
      const clubSource =
        typeof rawClub.source === "string" && rawClub.source.trim()
          ? rawClub.source.trim()
          : "Riset manual COACHLINE";
      if (typeof rawClub.source !== "string" || !rawClub.source.trim()) {
        report.clubsMissingSource.push(`${raw.league} / ${clubName}`);
      }
      const clubSourceWithNote =
        typeof rawClub.unverified === "string" && rawClub.unverified.trim()
          ? `${clubSource} — Catatan verifikasi: ${rawClub.unverified.trim()}`
          : clubSource;
      const clubAsOf =
        typeof rawClub.asOf === "string" ? rawClub.asOf : collected;
      const clubProvenance: DataProvenance = {
        source: clubSourceWithNote,
        sourceUrl:
          typeof rawClub.sourceUrl === "string" ? rawClub.sourceUrl : undefined,
        asOf: clubAsOf,
        isSimulated: false,
      };

      const rawPlayers = Array.isArray(rawClub.players) ? rawClub.players : [];
      if (rawPlayers.length === 0) {
        report.clubsWithNoPlayers.push(`${raw.league} / ${clubName}`);
      }

      const reputation =
        ELITE_REPUTATION[clubName] ??
        clamp(
          gameConfig.baseReputation + jitter(`rep:${clubId}`, -3, 3),
          30,
          97,
        );
      clubs.push({
        id: clubId,
        name: clubName,
        leagueId,
        country: raw.country,
        stadium: STADIUMS[clubName] ?? "",
        reputation,
        finances: clamp(
          gameConfig.baseFinances +
            (ELITE_REPUTATION[clubName] ? 10 : 0) +
            jitter(`fin:${clubId}`, -5, 5),
          25,
          95,
        ),
        facilities: clamp(
          gameConfig.baseFacilities + jitter(`fac:${clubId}`, -5, 5),
          25,
          95,
        ),
        boardTarget: boardTarget(reputation, leagueId),
        rival: RIVALS[clubName] ?? "",
        provenance: clubProvenance,
      });

      for (const rawPlayer of rawPlayers as RawPlayer[]) {
        const name =
          typeof rawPlayer.name === "string" ? rawPlayer.name.trim() : "";
        const position =
          typeof rawPlayer.position === "string"
            ? rawPlayer.position.trim().toUpperCase()
            : "";
        if (!name || !VALID_POSITIONS.includes(position as PositionCode)) {
          report.playersDropped.push(
            `${raw.league} / ${clubName} / ${JSON.stringify(rawPlayer).slice(0, 160)}`,
          );
          continue;
        }
        const dob = isValidDate(rawPlayer.dob) ? rawPlayer.dob : null;
        let age: number | null = null;
        if (
          typeof rawPlayer.age === "number" &&
          Number.isFinite(rawPlayer.age) &&
          rawPlayer.age >= 14 &&
          rawPlayer.age <= 45
        ) {
          age = Math.floor(rawPlayer.age);
        } else if (dob) {
          age = ageFromDob(dob);
        }
        if (dob === null && age === null) report.playersNoDobNoAge += 1;
        const nationality =
          typeof rawPlayer.nationality === "string"
            ? rawPlayer.nationality.trim()
            : "";
        if (!nationality) report.playersNoNationality += 1;
        const number =
          typeof rawPlayer.number === "number" &&
          Number.isFinite(rawPlayer.number)
            ? Math.floor(rawPlayer.number)
            : null;
        if (number === null) report.playersNoNumber += 1;
        const detail =
          typeof rawPlayer.detail === "string" && rawPlayer.detail.trim()
            ? rawPlayer.detail.trim()
            : position;

        let playerId = `${clubId}:${slugify(name)}`;
        if (usedPlayerIds.has(playerId)) {
          let suffix = 2;
          while (usedPlayerIds.has(`${playerId}-${suffix}`)) suffix += 1;
          playerId = `${playerId}-${suffix}`;
        }
        usedPlayerIds.add(playerId);

        const est = estimateAttributes({
          id: playerId,
          position: position as PositionCode,
          detail,
          leagueId,
          age,
        });
        players.push({
          id: playerId,
          name,
          clubId,
          leagueId,
          position: position as PositionCode,
          detail,
          number,
          nationality,
          dob,
          age,
          overall: est.overall,
          potential: est.potential,
          attributes: est.attributes,
          // Nilai awal state game (bukan fakta): kebugaran awal tinggi,
          // moral dan ketajaman menengah — berubah lewat latihan/pertandingan.
          fitness: 85,
          morale: 70,
          sharpness: 60,
          marketValue: est.marketValue,
          salary: est.salary,
          provenance: {
            source: clubSource,
            sourceUrl:
              typeof rawClub.sourceUrl === "string"
                ? rawClub.sourceUrl
                : undefined,
            asOf: clubAsOf,
            isSimulated: false,
          },
        });
      }
    }
  }

  // Pengaman: nama klub yang sama tidak boleh muncul di dua liga berbeda.
  // (Pernah terjadi saat riset berjalan: file Serie A sempat berisi 20 klub
  // Premier League — file itu sudah diperbaiki agen riset sebelum merge
  // final. Bila ini muncul lagi, merge tetap jalan tapi mencetak PERINGATAN
  // keras agar file riset yang terkontaminasi segera diperbaiki.)
  const clubNameToLeagues = new Map<string, Set<string>>();
  for (const c of clubs) {
    const set = clubNameToLeagues.get(c.name) ?? new Set<string>();
    set.add(c.leagueId);
    clubNameToLeagues.set(c.name, set);
  }
  for (const [name, leagueIds] of [...clubNameToLeagues.entries()].sort()) {
    if (leagueIds.size > 1) {
      console.warn(
        `PERINGATAN: klub "${name}" muncul di lebih dari satu liga: ${[...leagueIds].join(", ")} — periksa file riset, kemungkinan kontaminasi antar-file.`,
      );
    }
  }

  leagues.sort((a, b) => a.id.localeCompare(b.id));
  clubs.sort((a, b) => a.id.localeCompare(b.id));
  players.sort((a, b) => a.id.localeCompare(b.id));

  const db: PlayerDatabase = { leagues, clubs, players };
  writeFileSync(OUTPUT_PATH, JSON.stringify(db, null, 2) + "\n", "utf-8");

  // Laporan validasi.
  console.log("=== Merge COACHLINE — database.json ===");
  console.log(`File liga dibaca : ${report.filesRead}`);
  console.log(`Liga             : ${leagues.length}`);
  for (const l of leagues) {
    const c = clubs.filter((x) => x.leagueId === l.id).length;
    const p = players.filter((x) => x.leagueId === l.id).length;
    console.log(`  - ${l.name} (${l.season}): ${c} klub / ${p} pemain`);
  }
  console.log(`Total klub       : ${clubs.length}`);
  console.log(`Total pemain     : ${players.length}`);
  console.log(`Pemain dibuang   : ${report.playersDropped.length}`);
  for (const d of report.playersDropped) console.log(`  DIBUANG: ${d}`);
  console.log(
    `Klub tanpa pemain  : ${report.clubsWithNoPlayers.length} ${report.clubsWithNoPlayers.join("; ")}`,
  );
  console.log(
    `Klub tanpa sumber  : ${report.clubsMissingSource.length} ${report.clubsMissingSource.join("; ")}`,
  );
  console.log(
    `Liga tanpa config game (pakai default 55): ${report.leaguesWithoutGameConfig.join(", ") || "-"}`,
  );
  console.log(`Pemain tanpa DOB & umur: ${report.playersNoDobNoAge}`);
  console.log(`Pemain tanpa kewarganegaraan: ${report.playersNoNationality}`);
  console.log(`Pemain tanpa nomor punggung: ${report.playersNoNumber}`);
  console.log(`Output: ${OUTPUT_PATH}`);
}

main();
