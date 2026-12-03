// COACHLINE Wave B2-B — visual helpers karier (FM VIDEO REBUILD).
// Warna crest original (deterministik dari nama klub — BUKAN crest resmi
// klub mana pun) + kode negara untuk FlagChip + warna topik inbox.
// Crest resmi tidak dipakai: lisensi belum terverifikasi (lihat
// src/lib/data/identity/club-registry.ts — semua "unknown").
"use client";

import type { InboxCategory } from "@/lib/game/career-store";

/** Nama negara (Indonesia) → kode ISO untuk FlagChip. */
export const COUNTRY_CODES: Record<string, string> = {
  Indonesia: "ID",
  Inggris: "GB",
  Spanyol: "ES",
  Jerman: "DE",
  Italia: "IT",
  Prancis: "FR",
  Belanda: "NL",
  Portugal: "PT",
  Brasil: "BR",
  Argentina: "AR",
  Jepang: "JP",
  "Korea Selatan": "KR",
  "Arab Saudi": "SA",
  "Amerika Serikat": "US",
  Turki: "TR",
  Kroasia: "HR",
};

export function countryCodeFor(country: string): string {
  return COUNTRY_CODES[country] ?? country.slice(0, 2).toUpperCase();
}

/** Pasangan warna crest original per klub — stabil per nama (hash). */
const CREST_PALETTE: Array<{
  primary: string;
  secondary: string;
  shape: "shield" | "circle" | "diamond" | "hexagon";
  pattern: "solid" | "stripes" | "halves" | "chevron";
}> = [
  { primary: "#c8102e", secondary: "#ffffff", shape: "shield", pattern: "solid" },
  { primary: "#034694", secondary: "#ffffff", shape: "shield", pattern: "stripes" },
  { primary: "#6c1d45", secondary: "#f6c343", shape: "shield", pattern: "halves" },
  { primary: "#0057b8", secondary: "#ffd200", shape: "circle", pattern: "solid" },
  { primary: "#007a3d", secondary: "#ffffff", shape: "shield", pattern: "chevron" },
  { primary: "#e30613", secondary: "#000000", shape: "diamond", pattern: "solid" },
  { primary: "#f0b90b", secondary: "#1a1a1a", shape: "shield", pattern: "stripes" },
  { primary: "#1b1b3a", secondary: "#8ecae6", shape: "hexagon", pattern: "solid" },
  { primary: "#0b6e4f", secondary: "#ffd166", shape: "shield", pattern: "halves" },
  { primary: "#7b2d8b", secondary: "#ffffff", shape: "circle", pattern: "solid" },
  { primary: "#d1495b", secondary: "#f7ede2", shape: "shield", pattern: "chevron" },
  { primary: "#22333b", secondary: "#eae0d5", shape: "shield", pattern: "solid" },
  { primary: "#006d77", secondary: "#83c5be", shape: "diamond", pattern: "stripes" },
  { primary: "#9d0208", secondary: "#ffd60a", shape: "hexagon", pattern: "halves" },
  { primary: "#2d6a4f", secondary: "#ffffff", shape: "shield", pattern: "solid" },
  { primary: "#3a0ca3", secondary: "#f72585", shape: "circle", pattern: "solid" },
];

export function crestColorsForClub(name: string): {
  primary: string;
  secondary: string;
  shape: "shield" | "circle" | "diamond" | "hexagon";
  pattern: "solid" | "stripes" | "halves" | "chevron";
} {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return CREST_PALETTE[hash % CREST_PALETTE.length];
}

/** Warna topik (FM Portal: pesan berkode warna per topik). */
export const TOPIC_COLORS: Record<InboxCategory, string> = {
  Direksi: "#e7549e",
  Staf: "#8b5cf6",
  Pemain: "#4ade80",
  Media: "#fbbf24",
  Suporter: "#38bdf8",
  Transfer: "#f6c343",
  Jadwal: "#a7b8ad",
  Timnas: "#f87171",
  Pekerjaan: "#e8b93e",
};

/** Pengirim yang ditampilkan di daftar inbox (pesan tidak menyimpan nama pengirim). */
export const INBOX_SENDERS: Record<InboxCategory, { name: string; initials: string }> = {
  Direksi: { name: "Dewan Direksi", initials: "DD" },
  Staf: { name: "Tim Pelatih", initials: "TP" },
  Pemain: { name: "Skuad", initials: "SK" },
  Media: { name: "Ruang Media", initials: "RM" },
  Suporter: { name: "Suporter", initials: "SP" },
  Transfer: { name: "Agen & Bursa", initials: "AB" },
  Jadwal: { name: "Operator Liga", initials: "OL" },
  Timnas: { name: "Federasi", initials: "FE" },
  Pekerjaan: { name: "Bursa Pelatih", initials: "BP" },
};

/**
 * FOTO STADION KANDANG sebagai identitas visual klub (Batch foto, 3 Des 2026).
 * Crest klub ASLI tetap TIDAK dipakai (tidak tersedia berlisensi bebas) —
 * crest di game tetap desain original COACHLINE. Foto di bawah ini adalah
 * karya fotografer independen berlisensi bebas (Wikimedia Commons / CC0),
 * dan HANYA dipakai bila file-nya ada di public/stadium/ — pemakai wajib
 * memasang onError ke foto generik (lihat STADIUM_PHOTO_GENERIC).
 *
 * - `stadiumName`: nama stadion kandang ASLI klub (data database) — hanya
 *   diisi bila `src` memang foto stadion itu. Bila null, UI TIDAK BOLEH
 *   memberi label nama stadion pada foto (foto generik bukan foto stadion
 *   klub itu).
 * - PSG TIDAK BOLEH pakai foto stadion (Prancis tanpa Freedom of Panorama —
 *   Parc des Princes berisiko hukum): pakai foto aksi generik Pexels.
 * - Klub tanpa foto stadion terverifikasi: foto udara generik
 *   stadium-aerial.jpg (CC0, Liane Metzler) + stadiumName null.
 */
export interface ClubStadiumPhoto {
  /** Path lokal di public/ (bukan hotlink). */
  src: string;
  /** Nama stadion kandang asli — null bila foto BUKAN foto stadion klub itu. */
  stadiumName: string | null;
  /** true = foto generik (bukan foto stadion kandang klub ini). */
  generic: boolean;
  /** true = foto aksi generik (bukan foto stadion sama sekali, mis. PSG). */
  actionPhoto?: boolean;
}

export const STADIUM_PHOTO_GENERIC: ClubStadiumPhoto = {
  src: "/stadium/stadium-aerial.jpg",
  stadiumName: null,
  generic: true,
};

const CLUB_STADIUM_PHOTOS: Record<string, ClubStadiumPhoto> = {
  // Nama file PERSIS seperti yang diunduh agen unduh ke public/stadium/
  // (lihat ~/workspace/coachline-download-photos.py — STADIUM) + file lama
  // signal-iduna-park.jpg. Juventus: foto dari daftar KLUB skrip unduh
  // (public/clubs/allianz-stadium-turin.jpg) — SUDAH terunduh 3 Des 2026.
  "Real Madrid": { src: "/stadium/Estadio%20Santiago%20Bernab%C3%A9u%20-%20Real%20Madrid-Monaco.jpg", stadiumName: "Estadio Santiago Bernabéu", generic: false },
  Barcelona: { src: "/stadium/Camp%20Nou%20-%20FC%20Barcelona%2C%20SP(5).jpg", stadiumName: "Spotify Camp Nou", generic: false },
  "Manchester City": { src: "/stadium/Etihad%20Stadium.jpg", stadiumName: "Etihad Stadium", generic: false },
  Liverpool: { src: "/stadium/Anfield%20Stadium%2C%20The%20Main%20Stand%20(from%20Stanley%20Park)%20-%20geograph.org.uk%20-%207321163.jpg", stadiumName: "Anfield", generic: false },
  Arsenal: { src: "/stadium/Arsenal%20FC%2C%20Emirates%20stadium%2011.jpg", stadiumName: "Emirates Stadium", generic: false },
  "Manchester United": { src: "/stadium/Old%20Trafford%20(interior)%2C%20Manchester%20United.jpg", stadiumName: "Old Trafford", generic: false },
  "Bayern München": { src: "/stadium/Allianz%20Arena%2C%20M%C3%BAnich%2C%20Alemania%2C%202013-02-11%2C%20DD%2012.JPG", stadiumName: "Allianz Arena", generic: false },
  Inter: { src: "/stadium/San%20Siro%20Stadium%2002.jpg", stadiumName: "San Siro", generic: false },
  "AC Milan": { src: "/stadium/San%20Siro%20Stadium%2002.jpg", stadiumName: "San Siro", generic: false },
  Juventus: { src: "/clubs/allianz-stadium-turin.jpg", stadiumName: "Allianz Stadium", generic: false },
  "Borussia Dortmund": { src: "/stadium/signal-iduna-park.jpg", stadiumName: "Signal Iduna Park", generic: false },
  // --- Ronde 2 (4 Des 2026): 142 klub dari manifest visual2 —
  // foto stadion kandang terverifikasi (Wikimedia Commons, lisensi bebas).
  // Diurutkan berdasarkan nama klub. Celtic & Rangers memakai file
  // batch DB (celtic-park.jpg / ibrox-stadium.jpg); file ronde 1
  // untuk kedua klub itu tidak dipetakan (duplikat).
  "Aberdeen": { src: "/stadium/pittodrie-stadium.jpg", stadiumName: "Pittodrie Stadium", generic: false },
  "AGF": { src: "/stadium/ceres-park.jpg", stadiumName: "Ceres Park", generic: false },
  "Ajax": { src: "/stadium/Johan%20Cruijff%20ArenA%20Tour%20(40365190053).jpg", stadiumName: "Johan Cruijff ArenA", generic: false },
  "Alanyaspor": { src: "/stadium/alanya-oba-stadium.jpg", stadiumName: "Alanya Oba Stadium", generic: false },
  "Aldosivi": { src: "/stadium/jose-maria-minella.jpg", stadiumName: "José María Minella", generic: false },
  "Amedspor": { src: "/stadium/diyarbak-r-stadium.jpg", stadiumName: "Diyarbakır Stadium", generic: false },
  "América": { src: "/stadium/estadio-azteca.jpg", stadiumName: "Estadio Azteca", generic: false },
  "Anderlecht": { src: "/stadium/constant-vanden-stock-stadium.jpg", stadiumName: "Constant Vanden Stock Stadium", generic: false },
  "Antwerp": { src: "/stadium/bosuilstadion.jpg", stadiumName: "Bosuilstadion", generic: false },
  "Argentinos Juniors": { src: "/stadium/diego-armando-maradona.jpg", stadiumName: "Diego Armando Maradona", generic: false },
  "Atlante": { src: "/stadium/estadio-banorte.jpg", stadiumName: "Estadio Banorte", generic: false },
  "Atlas": { src: "/stadium/estadio-jalisco.jpg", stadiumName: "Estadio Jalisco", generic: false },
  "Atlético Madrid": { src: "/stadium/Estadio%20Metropolitano%20de%20Madrid.jpg", stadiumName: "Riyadh Air Metropolitano", generic: false },
  "Atlético San Luis": { src: "/stadium/estadio-alfonso-lastras.jpg", stadiumName: "Estadio Alfonso Lastras", generic: false },
  "Atlético Tucumán": { src: "/stadium/monumental-jose-fierro.jpg", stadiumName: "Monumental José Fierro", generic: false },
  "Austria Lustenau": { src: "/stadium/sun-minimeal-arena.jpg", stadiumName: "Sun Minimeal Arena", generic: false },
  "Austria Wien": { src: "/stadium/generali-arena.jpg", stadiumName: "Generali Arena", generic: false },
  "Banfield": { src: "/stadium/florencio-sola.jpg", stadiumName: "Florencio Sola", generic: false },
  "Barracas Central": { src: "/stadium/claudio-chiqui-tapia.jpg", stadiumName: 'Claudio "Chiqui" Tapia', generic: false },
  "Bayer Leverkusen": { src: "/stadium/Bayarena%20Leverkusen%202020.jpg", stadiumName: "BayArena", generic: false },
  "Belgrano": { src: "/stadium/julio-cesar-villagra.jpg", stadiumName: "Julio César Villagra", generic: false },
  "Benfica": { src: "/stadium/Estadio%20da%20Luz%202012%20ground.jpg", stadiumName: "Estádio da Luz", generic: false },
  "Beşiktaş": { src: "/stadium/tupras-stadium.jpg", stadiumName: "Tüpraş Stadium", generic: false },
  "Beveren": { src: "/stadium/freethiel.jpg", stadiumName: "Freethiel", generic: false },
  "Boca Juniors": { src: "/stadium/la-bombonera.jpg", stadiumName: "La Bombonera", generic: false },
  "Brøndby": { src: "/stadium/br-ndby-stadium.jpg", stadiumName: "Brøndby Stadium", generic: false },
  "BSC Young Boys": { src: "/stadium/stadion-wankdorf.jpg", stadiumName: "Stadion Wankdorf", generic: false },
  "Celtic": { src: "/stadium/celtic-park.jpg", stadiumName: "Celtic Park", generic: false },
  "Central Córdoba (SdE)": { src: "/stadium/unico-madre-de-ciudades.jpg", stadiumName: "Único Madre de Ciudades", generic: false },
  "Cercle Brugge": { src: "/stadium/jan-breydel-stadium.jpg", stadiumName: "Jan Breydel Stadium", generic: false },
  "Charleroi": { src: "/stadium/stade-du-pays-de-charleroi.jpg", stadiumName: "Stade du Pays de Charleroi", generic: false },
  "Chelsea": { src: "/stadium/Stamford%20Bridge%20Clear%20Skies.JPG", stadiumName: "Stamford Bridge", generic: false },
  "Club Brugge": { src: "/stadium/jan-breydel-stadium.jpg", stadiumName: "Jan Breydel Stadium", generic: false },
  "Copenhagen": { src: "/stadium/parken.jpg", stadiumName: "Parken", generic: false },
  "Cruz Azul": { src: "/stadium/estadio-azteca.jpg", stadiumName: "Estadio Azteca", generic: false },
  "Defensa y Justicia": { src: "/stadium/norberto-tito-tomaghello.jpg", stadiumName: 'Norberto "Tito" Tomaghello', generic: false },
  "Dundee": { src: "/stadium/dens-park.jpg", stadiumName: "Dens Park", generic: false },
  "Dundee United": { src: "/stadium/tannadice-park.jpg", stadiumName: "Tannadice Park", generic: false },
  "Estudiantes (LP)": { src: "/stadium/jorge-luis-hirschi.jpg", stadiumName: "Jorge Luis Hirschi", generic: false },
  "Estudiantes (RC)": { src: "/stadium/ciudad-de-rio-cuarto-antonio-candini.jpg", stadiumName: "Ciudad de Río Cuarto Antonio Candini", generic: false },
  "Eyüpspor": { src: "/stadium/esenyurt-necmi-kad-oglu-stadium.jpg", stadiumName: "Esenyurt Necmi Kadıoğlu Stadium", generic: false },
  "Falkirk": { src: "/stadium/falkirk-stadium.jpg", stadiumName: "Falkirk Stadium", generic: false },
  "FC Basel": { src: "/stadium/st-jakob-park.jpg", stadiumName: "St. Jakob-Park", generic: false },
  "FC Lausanne-Sport": { src: "/stadium/stade-de-la-tuiliere.jpg", stadiumName: "Stade de la Tuilière", generic: false },
  "FC Lugano": { src: "/stadium/stadio-cornaredo.jpg", stadiumName: "Stadio Cornaredo", generic: false },
  "FC Luzern": { src: "/stadium/swissporarena.jpg", stadiumName: "Swissporarena", generic: false },
  "FC Sion": { src: "/stadium/stade-tourbillon.jpg", stadiumName: "Stade Tourbillon", generic: false },
  "FC St. Gallen": { src: "/stadium/kybunpark.jpg", stadiumName: "kybunpark", generic: false },
  "FC Thun": { src: "/stadium/stockhorn-arena.jpg", stadiumName: "Stockhorn Arena", generic: false },
  "FC Vaduz": { src: "/stadium/rheinpark-stadion.jpg", stadiumName: "Rheinpark Stadion", generic: false },
  "FC Zürich": { src: "/stadium/stadion-letzigrund.jpg", stadiumName: "Stadion Letzigrund", generic: false },
  "Fenerbahçe": { src: "/stadium/chobani-stadium.jpg", stadiumName: "Chobani Stadium", generic: false },
  "Galatasaray": { src: "/stadium/rams-park.jpg", stadiumName: "Rams Park", generic: false },
  "Gaziantep FK": { src: "/stadium/gaziantep-stadium.jpg", stadiumName: "Gaziantep Stadium", generic: false },
  "Gençlerbirliği": { src: "/stadium/eryaman-stadium.jpg", stadiumName: "Eryaman Stadium", generic: false },
  "Genk": { src: "/stadium/cegeka-arena.jpg", stadiumName: "Cegeka Arena", generic: false },
  "Gent": { src: "/stadium/planet-group-arena.jpg", stadiumName: "Planet Group Arena", generic: false },
  "Gimnasia (LP)": { src: "/stadium/juan-carmelo-zerillo.jpg", stadiumName: "Juan Carmelo Zerillo", generic: false },
  "Gimnasia (M)": { src: "/stadium/victor-legrotaglie.jpg", stadiumName: "Víctor Legrotaglie", generic: false },
  "Göztepe": { src: "/stadium/gursel-aksel-stadium.jpg", stadiumName: "Gürsel Aksel Stadium", generic: false },
  "Grasshopper Club Zürich": { src: "/stadium/stadion-letzigrund-grasshopper-club-zurich.jpg", stadiumName: "Stadion Letzigrund", generic: false },
  "Grazer AK": { src: "/stadium/merkur-arena.jpg", stadiumName: "Merkur-Arena", generic: false },
  "Guadalajara": { src: "/stadium/estadio-akron.jpg", stadiumName: "Estadio Akron", generic: false },
  "Heart of Midlothian": { src: "/stadium/tynecastle-park.jpg", stadiumName: "Tynecastle Park", generic: false },
  "Hibernian": { src: "/stadium/easter-road.jpg", stadiumName: "Easter Road", generic: false },
  "Horsens": { src: "/stadium/casa-arena-horsens.jpg", stadiumName: "CASA Arena Horsens", generic: false },
  "Huracán": { src: "/stadium/tomas-adolfo-duco.jpg", stadiumName: "Tomás Adolfo Ducó", generic: false },
  "Independiente": { src: "/stadium/libertadores-de-america-ricardo-enrique-bochini.jpg", stadiumName: "Libertadores de América - Ricardo Enrique Bochini", generic: false },
  "Independiente Rivadavia": { src: "/stadium/bautista-gargantini.jpg", stadiumName: "Bautista Gargantini", generic: false },
  "Instituto": { src: "/stadium/estadio-monumental-presidente-peron.jpg", stadiumName: "Estadio Monumental Presidente Perón", generic: false },
  "İstanbul Başakşehir": { src: "/stadium/basaksehir-fatih-terim-stadium.jpg", stadiumName: "Başakşehir Fatih Terim Stadium", generic: false },
  "Juárez": { src: "/stadium/estadio-olimpico-benito-juarez.jpg", stadiumName: "Estadio Olímpico Benito Juárez", generic: false },
  "Kasımpaşa": { src: "/stadium/recep-tayyip-erdogan-stadium.jpg", stadiumName: "Recep Tayyip Erdoğan Stadium", generic: false },
  "Kilmarnock": { src: "/stadium/rugby-park.jpg", stadiumName: "Rugby Park", generic: false },
  "Kocaelispor": { src: "/stadium/kocaeli-stadium.jpg", stadiumName: "Kocaeli Stadium", generic: false },
  "Konyaspor": { src: "/stadium/konya-metropolitan-municipality-stadium.jpg", stadiumName: "Konya Metropolitan Municipality Stadium", generic: false },
  "Kortrijk": { src: "/stadium/guldensporenstadion.jpg", stadiumName: "Guldensporenstadion", generic: false },
  "Lanús": { src: "/stadium/ciudad-de-lanus-nestor-diaz-perez.jpg", stadiumName: "Ciudad de Lanús - Néstor Díaz Pérez", generic: false },
  "LASK": { src: "/stadium/raiffeisen-arena.jpg", stadiumName: "Raiffeisen Arena", generic: false },
  "Lazio": { src: "/stadium/Stadio%20Olimpico%20Lazio%20Rome-Venezia%20FC%2002.jpg", stadiumName: "Stadio Olimpico", generic: false },
  "León": { src: "/stadium/estadio-leon.jpg", stadiumName: "Estadio León", generic: false },
  "Lommel": { src: "/stadium/soevereinstadion.jpg", stadiumName: "Soevereinstadion", generic: false },
  "Lyngby": { src: "/stadium/lyngby-stadium.jpg", stadiumName: "Lyngby Stadium", generic: false },
  "Mechelen": { src: "/stadium/afas-stadion-achter-de-kazerne.jpg", stadiumName: "AFAS-stadion Achter de Kazerne", generic: false },
  "Midtjylland": { src: "/stadium/mch-arena.jpg", stadiumName: "MCH Arena", generic: false },
  "Monterrey": { src: "/stadium/estadio-bbva.jpg", stadiumName: "Estadio BBVA", generic: false },
  "Motherwell": { src: "/stadium/fir-park.jpg", stadiumName: "Fir Park", generic: false },
  "Napoli": { src: "/stadium/Stadio%20Maradona%20(Napoli)%2C%20Agosto%202025%20(1).jpg", stadiumName: "Stadio Diego Armando Maradona", generic: false },
  "Necaxa": { src: "/stadium/estadio-victoria.jpg", stadiumName: "Estadio Victoria", generic: false },
  "Newell's Old Boys": { src: "/stadium/marcelo-bielsa.jpg", stadiumName: "Marcelo Bielsa", generic: false },
  "Nordsjælland": { src: "/stadium/right-to-dream-park.jpg", stadiumName: "Right to Dream Park", generic: false },
  "OB": { src: "/stadium/nature-energy-park.jpg", stadiumName: "Nature Energy Park", generic: false },
  "OH Leuven": { src: "/stadium/den-dreef.jpg", stadiumName: "Den Dreef", generic: false },
  "Olympique de Marseille": { src: "/stadium/PanoramiqueStadeVelodromeOM-ZILINAoct2010.jpg", stadiumName: "Stade Vélodrome", generic: false },
  "Pachuca": { src: "/stadium/estadio-hidalgo.jpg", stadiumName: "Estadio Hidalgo", generic: false },
  "Platense": { src: "/stadium/ciudad-de-vicente-lopez.jpg", stadiumName: "Ciudad de Vicente López", generic: false },
  "Porto": { src: "/stadium/O%20mar%20de%20azul.jpg", stadiumName: "Estádio do Dragão", generic: false },
  "PSV Eindhoven": { src: "/stadium/Eindhoven%2C%20het%20Philips%20Stadion%20IMG%208630%202019-01-20%2012.22.jpg", stadiumName: "Philips Stadion", generic: false },
  "Puebla": { src: "/stadium/estadio-cuauhtemoc.jpg", stadiumName: "Estadio Cuauhtémoc", generic: false },
  "Pumas UNAM": { src: "/stadium/estadio-olimpico-universitario.jpg", stadiumName: "Estadio Olímpico Universitario", generic: false },
  "Querétaro": { src: "/stadium/estadio-corregidora.jpg", stadiumName: "Estadio Corregidora", generic: false },
  "Racing Club": { src: "/stadium/el-cilindro.jpg", stadiumName: "El Cilindro", generic: false },
  "Randers": { src: "/stadium/cepheus-park-randers.jpg", stadiumName: "Cepheus Park Randers", generic: false },
  "Rangers": { src: "/stadium/ibrox-stadium.jpg", stadiumName: "Ibrox Stadium", generic: false },
  "Rapid Wien": { src: "/stadium/allianz-stadion.jpg", stadiumName: "Allianz Stadion", generic: false },
  "RB Leipzig": { src: "/stadium/Red%20Bull%20Arena%20Leipzig%20(1%20von%201).jpg", stadiumName: "Red Bull Arena", generic: false },
  "Red Bull Salzburg": { src: "/stadium/red-bull-arena.jpg", stadiumName: "Red Bull Arena", generic: false },
  "River Plate": { src: "/stadium/monumental.jpg", stadiumName: "Monumental", generic: false },
  "Roma": { src: "/stadium/Roma%20Conference%20League%20Olimpico.jpg", stadiumName: "Stadio Olimpico", generic: false },
  "Rosario Central": { src: "/stadium/gigante-de-arroyito.jpg", stadiumName: "Gigante de Arroyito", generic: false },
  "Samsunspor": { src: "/stadium/samsun-19-may-s-stadium.jpg", stadiumName: "Samsun 19 Mayıs Stadium", generic: false },
  "San Lorenzo": { src: "/stadium/pedro-bidegain.jpg", stadiumName: "Pedro Bidegain", generic: false },
  "Santos Laguna": { src: "/stadium/estadio-corona.jpg", stadiumName: "Estadio Corona", generic: false },
  "Sarmiento (J)": { src: "/stadium/eva-peron.jpg", stadiumName: "Eva Perón", generic: false },
  "SCR Altach": { src: "/stadium/stadion-schnabelholz.jpg", stadiumName: "Stadion Schnabelholz", generic: false },
  "Servette FC": { src: "/stadium/stade-de-geneve.jpg", stadiumName: "Stade de Genève", generic: false },
  "Sevilla": { src: "/stadium/Estadio%20Ram%C3%B3n%20S%C3%A1nchez-Pizju%C3%A1n%2001.jpg", stadiumName: "Estadio Ramón Sánchez-Pizjuán", generic: false },
  "Silkeborg": { src: "/stadium/jysk-park.jpg", stadiumName: "JYSK Park", generic: false },
  "Sint-Truiden": { src: "/stadium/stayen.jpg", stadiumName: "Stayen", generic: false },
  "St Johnstone": { src: "/stadium/mcdiarmid-park.jpg", stadiumName: "McDiarmid Park", generic: false },
  "St Mirren": { src: "/stadium/st-mirren-park.jpg", stadiumName: "St Mirren Park", generic: false },
  "Standard Liège": { src: "/stadium/stade-maurice-dufrasne.jpg", stadiumName: "Stade Maurice Dufrasne", generic: false },
  "Sturm Graz": { src: "/stadium/merkur-arena.jpg", stadiumName: "Merkur-Arena", generic: false },
  "SV Ried": { src: "/stadium/keine-sorgen-arena.jpg", stadiumName: "Keine Sorgen Arena", generic: false },
  "Sønderjyske": { src: "/stadium/sydbank-park.jpg", stadiumName: "Sydbank Park", generic: false },
  "Talleres (C)": { src: "/stadium/mario-alberto-kempes.jpg", stadiumName: "Mario Alberto Kempes", generic: false },
  "Tigre": { src: "/stadium/jose-dellagiovanna.jpg", stadiumName: "José Dellagiovanna", generic: false },
  "Tigres UANL": { src: "/stadium/estadio-universitario.jpg", stadiumName: "Estadio Universitario", generic: false },
  "Tijuana": { src: "/stadium/estadio-caliente.jpg", stadiumName: "Estadio Caliente", generic: false },
  "Toluca": { src: "/stadium/estadio-nemesio-diez.jpg", stadiumName: "Estadio Nemesio Díez", generic: false },
  "Tottenham Hotspur": { src: "/stadium/Tottenham%20Hotspur%20Stadium%20Dec%202022%20-%20DxO%20%2B%20PS9.jpg", stadiumName: "Tottenham Hotspur Stadium", generic: false },
  "Trabzonspor": { src: "/stadium/papara-park.jpg", stadiumName: "Papara Park", generic: false },
  "TSV Hartberg": { src: "/stadium/profertil-arena-hartberg.jpg", stadiumName: "Profertil Arena Hartberg", generic: false },
  "Unión": { src: "/stadium/15-de-abril.jpg", stadiumName: "15 de Abril", generic: false },
  "Union SG": { src: "/stadium/stade-joseph-marien.jpg", stadiumName: "Stade Joseph Marien", generic: false },
  "Valencia": { src: "/stadium/Mestalla%20Stadium%20Valencia%20vs%20Villarreal%202026-27.jpg", stadiumName: "Estadio de Mestalla", generic: false },
  "Vélez Sarsfield": { src: "/stadium/jose-amalfitani.jpg", stadiumName: "José Amalfitani", generic: false },
  "Viborg": { src: "/stadium/energi-viborg-arena.jpg", stadiumName: "Energi Viborg Arena", generic: false },
  "Westerlo": { src: "/stadium/het-kuipje.jpg", stadiumName: "Het Kuipje", generic: false },
  "Wolfsberger AC": { src: "/stadium/lavanttal-arena.jpg", stadiumName: "Lavanttal-Arena", generic: false },
  "WSG Tirol": { src: "/stadium/tivoli-stadion-tirol.jpg", stadiumName: "Tivoli Stadion Tirol", generic: false },
  "Zulte Waregem": { src: "/stadium/regenboogstadion.jpg", stadiumName: "Regenboogstadion", generic: false },
  // PSG: JANGAN pakai foto stadion (risiko Freedom of Panorama Prancis) —
  // foto aksi generik Pexels (sudah ada di repo, mode-action-1.jpg).
  "Paris Saint-Germain": { src: "/modes/mode-action-1.jpg", stadiumName: null, generic: true, actionPhoto: true },
};

/** Foto identitas visual untuk sebuah klub (berdasarkan nama klub persis di database). */
export function stadiumPhotoForClub(clubName: string | null | undefined): ClubStadiumPhoto {
  if (!clubName) return STADIUM_PHOTO_GENERIC;
  return CLUB_STADIUM_PHOTOS[clubName] ?? STADIUM_PHOTO_GENERIC;
}
