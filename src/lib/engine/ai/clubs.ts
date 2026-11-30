// COACHLINE — AI Opponent: pemetaan klub -> filosofi (spec §3).
//
// Pemetaan gaya bermain klub nyata musim 2026/27.
// - source "riset": gaya klub ini dikenal luas (pelatih/filosofi umum yang
//   terdokumentasi publik). Tetap BUKAN data resmi klub — ini interpretasi
//   game atas gaya bermain yang terlihat.
// - source "estimasi": simpulan dari reputasi/liga/komposisi skuad — UI
//   WAJIB menampilkan label "Estimasi game" untuk klub-klub ini.
// - Klub yang tidak ada di daftar: fallback heuristik dari reputasi
//   (lihat getPhilosophy) — selalu "estimasi", confidence rendah.
//
// ID klub mengikuti public/data/index.json (format "<liga>:<slug>").

import type { Club } from "../../data/types";
import { PHILOSOPHIES } from "./philosophies";
import type {
  ClubPhilosophy,
  Philosophy,
  PhilosophyId,
  PhilosophySource,
} from "./types";

type Row = [clubId: string, philosophy: PhilosophyId, source: PhilosophySource];

const ROWS: Row[] = [
  // Bundesliga (18)
  ["bundesliga:1-fc-koln", "direct", "estimasi"],
  ["bundesliga:bayer-leverkusen", "possession", "riset"],
  ["bundesliga:bayern-munchen", "high-line", "riset"],
  ["bundesliga:borussia-dortmund", "high-pressing", "riset"],
  ["bundesliga:borussia-monchengladbach", "possession", "estimasi"],
  ["bundesliga:eintracht-frankfurt", "counter-attack", "riset"],
  ["bundesliga:fc-augsburg", "low-block", "estimasi"],
  ["bundesliga:hamburger-sv", "high-pressing", "estimasi"],
  ["bundesliga:mainz-05", "high-pressing", "riset"],
  ["bundesliga:rb-leipzig", "high-pressing", "riset"],
  ["bundesliga:sc-freiburg", "low-block", "estimasi"],
  ["bundesliga:sc-paderborn", "high-pressing", "estimasi"],
  ["bundesliga:schalke-04", "direct", "estimasi"],
  ["bundesliga:sv-elversberg", "counter-attack", "estimasi"],
  ["bundesliga:tsg-hoffenheim", "high-pressing", "estimasi"],
  ["bundesliga:union-berlin", "low-block", "riset"],
  ["bundesliga:vfb-stuttgart", "possession", "riset"],
  ["bundesliga:werder-bremen", "direct", "estimasi"],
  // Campeonato Brasileiro Série A (20)
  ["campeonato-brasileiro-serie-a:athletico-paranaense", "high-pressing", "estimasi"],
  ["campeonato-brasileiro-serie-a:atletico-mineiro", "possession", "estimasi"],
  ["campeonato-brasileiro-serie-a:bahia", "possession", "estimasi"],
  ["campeonato-brasileiro-serie-a:botafogo", "high-pressing", "riset"],
  ["campeonato-brasileiro-serie-a:chapecoense", "low-block", "estimasi"],
  ["campeonato-brasileiro-serie-a:corinthians", "low-block", "riset"],
  ["campeonato-brasileiro-serie-a:coritiba", "low-block", "estimasi"],
  ["campeonato-brasileiro-serie-a:cruzeiro", "counter-attack", "estimasi"],
  ["campeonato-brasileiro-serie-a:flamengo", "possession", "riset"],
  ["campeonato-brasileiro-serie-a:fluminense", "possession", "riset"],
  ["campeonato-brasileiro-serie-a:gremio", "direct", "estimasi"],
  ["campeonato-brasileiro-serie-a:internacional", "high-pressing", "estimasi"],
  ["campeonato-brasileiro-serie-a:mirassol", "direct", "estimasi"],
  ["campeonato-brasileiro-serie-a:palmeiras", "counter-attack", "riset"],
  ["campeonato-brasileiro-serie-a:red-bull-bragantino", "high-pressing", "estimasi"],
  ["campeonato-brasileiro-serie-a:remo", "direct", "estimasi"],
  ["campeonato-brasileiro-serie-a:santos", "possession", "estimasi"],
  ["campeonato-brasileiro-serie-a:sao-paulo", "possession", "estimasi"],
  ["campeonato-brasileiro-serie-a:vasco-da-gama", "low-block", "estimasi"],
  ["campeonato-brasileiro-serie-a:vitoria", "low-block", "estimasi"],
  // Eredivisie (18)
  ["eredivisie:ado-den-haag", "direct", "estimasi"],
  ["eredivisie:ajax", "possession", "riset"],
  ["eredivisie:az-alkmaar", "possession", "estimasi"],
  ["eredivisie:excelsior-rotterdam", "direct", "estimasi"],
  ["eredivisie:fc-groningen", "direct", "estimasi"],
  ["eredivisie:fc-twente", "possession", "estimasi"],
  ["eredivisie:fc-utrecht", "high-pressing", "estimasi"],
  ["eredivisie:feyenoord", "high-pressing", "riset"],
  ["eredivisie:fortuna-sittard", "direct", "estimasi"],
  ["eredivisie:go-ahead-eagles", "counter-attack", "estimasi"],
  ["eredivisie:nec-nijmegen", "direct", "estimasi"],
  ["eredivisie:pec-zwolle", "direct", "estimasi"],
  ["eredivisie:psv-eindhoven", "positional-play", "riset"],
  ["eredivisie:sc-cambuur", "direct", "estimasi"],
  ["eredivisie:sc-heerenveen", "direct", "estimasi"],
  ["eredivisie:sparta-rotterdam", "direct", "estimasi"],
  ["eredivisie:telstar", "low-block", "estimasi"],
  ["eredivisie:willem-ii", "low-block", "estimasi"],
  // J1 League (20)
  ["j1-league:avispa-fukuoka", "low-block", "estimasi"],
  ["j1-league:cerezo-osaka", "possession", "estimasi"],
  ["j1-league:fagiano-okayama", "low-block", "estimasi"],
  ["j1-league:fc-machida-zelvia", "low-block", "estimasi"],
  ["j1-league:fc-tokyo", "direct", "estimasi"],
  ["j1-league:gamba-osaka", "high-pressing", "estimasi"],
  ["j1-league:jef-united-chiba", "direct", "estimasi"],
  ["j1-league:kashima-antlers", "counter-attack", "riset"],
  ["j1-league:kashiwa-reysol", "direct", "estimasi"],
  ["j1-league:kawasaki-frontale", "possession", "riset"],
  ["j1-league:kyoto-sanga", "direct", "estimasi"],
  ["j1-league:mito-hollyhock", "low-block", "estimasi"],
  ["j1-league:nagoya-grampus", "low-block", "estimasi"],
  ["j1-league:sanfrecce-hiroshima", "high-pressing", "estimasi"],
  ["j1-league:shimizu-s-pulse", "direct", "estimasi"],
  ["j1-league:tokyo-verdy", "low-block", "estimasi"],
  ["j1-league:urawa-red-diamonds", "high-pressing", "riset"],
  ["j1-league:v-varen-nagasaki", "direct", "estimasi"],
  ["j1-league:vissel-kobe", "possession", "riset"],
  ["j1-league:yokohama-f-marinos", "possession", "riset"],
  // K League 1 (12)
  ["k-league-1:bucheon-fc-1995", "direct", "estimasi"],
  ["k-league-1:daejeon-hana-citizen", "direct", "estimasi"],
  ["k-league-1:fc-anyang", "direct", "estimasi"],
  ["k-league-1:fc-seoul", "possession", "estimasi"],
  ["k-league-1:gangwon-fc", "high-pressing", "estimasi"],
  ["k-league-1:gimcheon-sangmu", "high-pressing", "estimasi"],
  ["k-league-1:gwangju-fc", "possession", "estimasi"],
  ["k-league-1:incheon-united", "low-block", "estimasi"],
  ["k-league-1:jeju-sk", "direct", "estimasi"],
  ["k-league-1:jeonbuk-hyundai-motors", "possession", "riset"],
  ["k-league-1:pohang-steelers", "high-pressing", "estimasi"],
  ["k-league-1:ulsan-hd", "high-pressing", "riset"],
  // La Liga (20)
  ["la-liga:alaves", "low-block", "estimasi"],
  ["la-liga:athletic-club", "high-pressing", "riset"],
  ["la-liga:atletico-madrid", "low-block", "riset"],
  ["la-liga:barcelona", "possession", "riset"],
  ["la-liga:celta-vigo", "possession", "estimasi"],
  ["la-liga:deportivo-a-coruna", "direct", "estimasi"],
  ["la-liga:elche", "possession", "estimasi"],
  ["la-liga:espanyol", "low-block", "estimasi"],
  ["la-liga:getafe", "low-block", "riset"],
  ["la-liga:levante", "direct", "estimasi"],
  ["la-liga:malaga", "direct", "estimasi"],
  ["la-liga:osasuna", "direct", "estimasi"],
  ["la-liga:racing-santander", "direct", "estimasi"],
  ["la-liga:rayo-vallecano", "high-pressing", "riset"],
  ["la-liga:real-betis", "possession", "riset"],
  ["la-liga:real-madrid", "counter-attack", "riset"],
  ["la-liga:real-sociedad", "possession", "riset"],
  ["la-liga:sevilla", "counter-attack", "estimasi"],
  ["la-liga:valencia", "low-block", "estimasi"],
  ["la-liga:villarreal", "possession", "riset"],
  // Liga 1 Indonesia (18)
  ["liga-1-indonesia:arema-fc", "direct", "estimasi"],
  ["liga-1-indonesia:bali-united", "possession", "estimasi"],
  ["liga-1-indonesia:bhayangkara-presisi-lampung-fc", "low-block", "estimasi"],
  ["liga-1-indonesia:borneo-fc-samarinda", "possession", "estimasi"],
  ["liga-1-indonesia:dewa-united-banten", "possession", "estimasi"],
  ["liga-1-indonesia:garudayaksa-fc", "direct", "estimasi"],
  ["liga-1-indonesia:isenmulang-kalteng-fc", "low-block", "estimasi"],
  ["liga-1-indonesia:java-united-fc", "direct", "estimasi"],
  ["liga-1-indonesia:madura-united", "direct", "estimasi"],
  ["liga-1-indonesia:persebaya-surabaya", "high-pressing", "estimasi"],
  ["liga-1-indonesia:persib-bandung", "possession", "riset"],
  ["liga-1-indonesia:persija-jakarta", "high-pressing", "riset"],
  ["liga-1-indonesia:persijap-jepara", "direct", "estimasi"],
  ["liga-1-indonesia:persik-kediri", "direct", "estimasi"],
  ["liga-1-indonesia:persita-tangerang", "low-block", "estimasi"],
  ["liga-1-indonesia:psim-yogyakarta", "direct", "estimasi"],
  ["liga-1-indonesia:psm-makassar", "low-block", "estimasi"],
  ["liga-1-indonesia:pss-sleman", "direct", "estimasi"],
  // Ligue 1 (18)
  ["ligue-1:aj-auxerre", "low-block", "estimasi"],
  ["ligue-1:angers-sco", "low-block", "estimasi"],
  ["ligue-1:as-monaco", "counter-attack", "riset"],
  ["ligue-1:estac-troyes", "direct", "estimasi"],
  ["ligue-1:fc-lorient", "direct", "estimasi"],
  ["ligue-1:le-havre-ac", "low-block", "estimasi"],
  ["ligue-1:le-mans-fc", "direct", "estimasi"],
  ["ligue-1:losc-lille", "possession", "estimasi"],
  ["ligue-1:ogc-nice", "possession", "estimasi"],
  ["ligue-1:olympique-de-marseille", "high-pressing", "riset"],
  ["ligue-1:olympique-lyonnais", "possession", "riset"],
  ["ligue-1:paris-fc", "low-block", "estimasi"],
  ["ligue-1:paris-saint-germain", "positional-play", "riset"],
  ["ligue-1:rc-lens", "high-pressing", "riset"],
  ["ligue-1:rc-strasbourg", "possession", "estimasi"],
  ["ligue-1:stade-brestois", "low-block", "estimasi"],
  ["ligue-1:stade-rennais", "high-pressing", "estimasi"],
  ["ligue-1:toulouse-fc", "direct", "estimasi"],
  // MLS (30)
  ["mls:atlanta-united-fc", "high-pressing", "estimasi"],
  ["mls:austin-fc", "direct", "estimasi"],
  ["mls:cf-montreal", "low-block", "estimasi"],
  ["mls:charlotte-fc", "direct", "estimasi"],
  ["mls:chicago-fire-fc", "direct", "estimasi"],
  ["mls:colorado-rapids", "direct", "estimasi"],
  ["mls:columbus-crew", "possession", "riset"],
  ["mls:d-c-united", "low-block", "estimasi"],
  ["mls:fc-cincinnati", "high-pressing", "estimasi"],
  ["mls:fc-dallas", "direct", "estimasi"],
  ["mls:houston-dynamo-fc", "direct", "estimasi"],
  ["mls:inter-miami-cf", "possession", "riset"],
  ["mls:la-galaxy", "possession", "estimasi"],
  ["mls:los-angeles-fc", "high-pressing", "riset"],
  ["mls:minnesota-united-fc", "low-block", "estimasi"],
  ["mls:nashville-sc", "low-block", "estimasi"],
  ["mls:new-england-revolution", "low-block", "estimasi"],
  ["mls:new-york-city-fc", "possession", "estimasi"],
  ["mls:new-york-red-bulls", "high-pressing", "riset"],
  ["mls:orlando-city-sc", "possession", "estimasi"],
  ["mls:philadelphia-union", "high-pressing", "riset"],
  ["mls:portland-timbers", "direct", "estimasi"],
  ["mls:real-salt-lake", "direct", "estimasi"],
  ["mls:san-diego-fc", "possession", "estimasi"],
  ["mls:san-jose-earthquakes", "high-pressing", "estimasi"],
  ["mls:seattle-sounders-fc", "high-pressing", "estimasi"],
  ["mls:sporting-kansas-city", "direct", "estimasi"],
  ["mls:st-louis-city-sc", "high-pressing", "estimasi"],
  ["mls:toronto-fc", "direct", "estimasi"],
  ["mls:vancouver-whitecaps-fc", "high-pressing", "estimasi"],
  // Premier League (20)
  ["premier-league:arsenal", "possession", "riset"],
  ["premier-league:aston-villa", "possession", "estimasi"],
  ["premier-league:bournemouth", "high-pressing", "riset"],
  ["premier-league:brentford", "direct", "riset"],
  ["premier-league:brighton-hove-albion", "possession", "riset"],
  ["premier-league:chelsea", "possession", "estimasi"],
  ["premier-league:coventry-city", "high-pressing", "estimasi"],
  ["premier-league:crystal-palace", "counter-attack", "riset"],
  ["premier-league:everton", "low-block", "estimasi"],
  ["premier-league:fulham", "possession", "estimasi"],
  ["premier-league:hull-city", "direct", "estimasi"],
  ["premier-league:ipswich-town", "direct", "estimasi"],
  ["premier-league:leeds-united", "high-pressing", "estimasi"],
  ["premier-league:liverpool", "high-pressing", "riset"],
  ["premier-league:manchester-city", "positional-play", "riset"],
  ["premier-league:manchester-united", "counter-attack", "riset"],
  ["premier-league:newcastle-united", "high-pressing", "riset"],
  ["premier-league:nottingham-forest", "low-block", "riset"],
  ["premier-league:sunderland", "low-block", "estimasi"],
  ["premier-league:tottenham-hotspur", "high-pressing", "riset"],
  // Primeira Liga (18)
  ["primeira-liga:academico-de-viseu", "low-block", "estimasi"],
  ["primeira-liga:alverca", "direct", "estimasi"],
  ["primeira-liga:arouca", "low-block", "estimasi"],
  ["primeira-liga:benfica", "possession", "riset"],
  ["primeira-liga:braga", "high-pressing", "estimasi"],
  ["primeira-liga:casa-pia", "low-block", "estimasi"],
  ["primeira-liga:estoril-praia", "direct", "estimasi"],
  ["primeira-liga:estrela-da-amadora", "low-block", "estimasi"],
  ["primeira-liga:famalicao", "direct", "estimasi"],
  ["primeira-liga:gil-vicente", "direct", "estimasi"],
  ["primeira-liga:maritimo", "direct", "estimasi"],
  ["primeira-liga:moreirense", "low-block", "estimasi"],
  ["primeira-liga:nacional", "low-block", "estimasi"],
  ["primeira-liga:porto", "possession", "riset"],
  ["primeira-liga:rio-ave", "low-block", "estimasi"],
  ["primeira-liga:santa-clara", "low-block", "estimasi"],
  ["primeira-liga:sporting-cp", "possession", "riset"],
  ["primeira-liga:vitoria-guimaraes", "high-pressing", "estimasi"],
  // Saudi Pro League (18)
  ["saudi-pro-league:abha", "low-block", "estimasi"],
  ["saudi-pro-league:al-ahli", "possession", "estimasi"],
  ["saudi-pro-league:al-diriyah", "low-block", "estimasi"],
  ["saudi-pro-league:al-ettifaq", "direct", "estimasi"],
  ["saudi-pro-league:al-faisaly", "direct", "estimasi"],
  ["saudi-pro-league:al-fateh", "low-block", "estimasi"],
  ["saudi-pro-league:al-fayha", "low-block", "estimasi"],
  ["saudi-pro-league:al-hazem", "low-block", "estimasi"],
  ["saudi-pro-league:al-hilal", "possession", "riset"],
  ["saudi-pro-league:al-ittihad", "counter-attack", "riset"],
  ["saudi-pro-league:al-khaleej", "direct", "estimasi"],
  ["saudi-pro-league:al-kholood", "low-block", "estimasi"],
  ["saudi-pro-league:al-nassr", "counter-attack", "riset"],
  ["saudi-pro-league:al-qadsiah", "possession", "estimasi"],
  ["saudi-pro-league:al-riyadh", "low-block", "estimasi"],
  ["saudi-pro-league:al-shabab", "low-block", "estimasi"],
  ["saudi-pro-league:al-taawoun", "direct", "estimasi"],
  ["saudi-pro-league:neom-sc", "possession", "estimasi"],
  // Serie A (20)
  ["serie-a:ac-milan", "high-pressing", "riset"],
  ["serie-a:atalanta", "high-pressing", "riset"],
  ["serie-a:bologna", "possession", "estimasi"],
  ["serie-a:cagliari", "low-block", "estimasi"],
  ["serie-a:como", "possession", "estimasi"],
  ["serie-a:fiorentina", "possession", "estimasi"],
  ["serie-a:frosinone", "direct", "estimasi"],
  ["serie-a:genoa", "low-block", "estimasi"],
  ["serie-a:inter", "counter-attack", "riset"],
  ["serie-a:juventus", "low-block", "riset"],
  ["serie-a:lazio", "counter-attack", "estimasi"],
  ["serie-a:lecce", "low-block", "estimasi"],
  ["serie-a:monza", "low-block", "estimasi"],
  ["serie-a:napoli", "counter-attack", "riset"],
  ["serie-a:parma", "direct", "estimasi"],
  ["serie-a:roma", "low-block", "estimasi"],
  ["serie-a:sassuolo", "possession", "estimasi"],
  ["serie-a:torino", "low-block", "estimasi"],
  ["serie-a:udinese", "direct", "estimasi"],
  ["serie-a:venezia", "direct", "estimasi"],
];

export const CLUB_PHILOSOPHY_COUNT = ROWS.length;

/** Peta klub -> filosofi (dibangun dari ROWS di atas). */
export const CLUB_PHILOSOPHIES: Record<string, { philosophy: Philosophy; source: PhilosophySource }> =
  Object.fromEntries(
    ROWS.map(([clubId, id, source]) => [
      clubId,
      { philosophy: PHILOSOPHIES[id], source },
    ]),
  );

/**
 * Fallback heuristik untuk klub yang belum dipetakan eksplisit.
 * Murni dari reputasi game (Club.reputation 30–97): klub besar cenderung
 * mendominasi bola, klub kecil cenderung bertahan dalam. Selalu dilabel
 * "estimasi", confidence rendah — JANGAN disajikan sebagai fakta gaya
 * bermain klub tersebut.
 */
export function fallbackPhilosophy(club?: Club): Philosophy {
  const rep = club?.reputation ?? 60;
  if (rep >= 82) return PHILOSOPHIES["possession"];
  if (rep >= 74) return PHILOSOPHIES["high-pressing"];
  if (rep >= 66) return PHILOSOPHIES["counter-attack"];
  if (rep >= 55) return PHILOSOPHIES["direct"];
  return PHILOSOPHIES["low-block"];
}

/**
 * Filosofi sebuah klub. Bila `club` (objek Club lengkap) disertakan dan
 * klub tidak ada di peta eksplisit, fallback memakai reputasinya.
 */
export function getPhilosophy(clubId: string, club?: Club): ClubPhilosophy {
  const entry = CLUB_PHILOSOPHIES[clubId];
  if (entry) {
    return {
      philosophy: entry.philosophy,
      source: entry.source,
      confidence: entry.source === "riset" ? "tinggi" : "sedang",
      note:
        entry.source === "riset"
          ? "Gaya bermain klub ini dikenal luas (pelatih & identitas taktik)."
          : "Simpulan dari reputasi, liga, dan komposisi skuad — estimasi game.",
    };
  }
  const philosophy = fallbackPhilosophy(club);
  return {
    philosophy,
    source: "estimasi",
    confidence: "rendah",
    note: "Klub belum dipetakan eksplisit — filosofi diperkirakan dari reputasi klub (estimasi game).",
  };
}
