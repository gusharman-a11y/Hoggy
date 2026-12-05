'use strict';
/* The language of a conference row (improve backlog item 19), worked out on the server when the row has no `lang`: the
   script of the name first (Japanese, Chinese, Korean, Cyrillic, Greek, Arabic, Hebrew, Thai), then words only one
   language uses ("Jahrestagung", "Congreso", "Kongresi", "Giornate"). The answer is a language code, or '' when the name
   reads as English or says nothing for sure; Discover and Home hide only a code other than 'en' (and never an
   Australian or New Zealand row). Used by server.js for the slim list; data/shards are never touched. */
const SCRIPT = [[/[぀-ヿ]/, 'ja'], [/[가-힯]/, 'ko'], [/[一-鿿]/, 'zh'], [/[Ѐ-ӿ]/, 'ru'], [/[Ͱ-Ͽ]/, 'el'], [/[؀-ۿ]/, 'ar'], [/[֐-׿]/, 'he'], [/[฀-๿]/, 'th']];
/* words (lower case, accents kept) that say one language; a match counts once per word */
const WORDS = {
  de: 'kongress jahrestagung tagung kurs kurse grundkurs aufbaukurs fortbildung fortbildungstage weiterbildung gesellschaft deutsche deutschen deutscher für und der die das des den mit zur zum ärzte ärztliche ärztekammer medizin klinik symposium? arbeitstagung jahreskongress herbsttagung frühjahrstagung workshop? modul seminar? aktuelle chirurgie innere allgemeinmedizin',
  fr: 'congrès journée journées société française français française francophone de du des la le les et médecine chirurgie rencontres réunion annuel annuelle formation cours atelier',
  es: 'congreso jornada jornadas sociedad española español nacional? reunión curso cursos de del la las los y medicina cirugía actualización simposio',
  it: 'congresso nazionale società italiana italiano sezione giornate giornata convegno corso della delle degli dei di e medicina chirurgia aggiornamento riunione',
  pt: 'congresso português portuguesa portugueses brasileiro brasileira sociedade jornadas reunião curso da do das dos e medicina cirurgia',
  nl: 'congres nederlandse vereniging voor van het en dag symposium? cursus jaarcongres najaarscongres voorjaarscongres',
  tr: 'kongresi kongre ulusal derneği türk türkiye sempozyumu sempozyum kursu toplantısı yıllık cerrahi hekimliği tıp ve',
  pl: 'zjazd konferencja polskiego polskie towarzystwa naukowa kurs i w',
  sv: 'kongress för och svensk svenska läkare möte riksstämma',
  da: 'kursus dansk danske for og læger møde årsmøde',
  no: 'kurs for og norsk norske legevakt legeforeningen møte akuttmedisin',
  cs: 'sjezd konference české české společnosti a kurz',
  hu: 'kongresszus magyar társaság továbbképzés tanfolyam és'
};
/* weaker words (shared between languages, or short): they count half and never decide alone */
const WEAK = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'del', 'las', 'los', 'y', 'di', 'e', 'da', 'do', 'das', 'dos', 'van', 'het', 'en', 'und', 'der', 'die', 'das', 'den', 'mit', 'für', 'for', 'og', 'och', 'i', 'w', 'a', 'és', 've', 'nacional', 'nazionale', 'workshop', 'seminar', 'symposium', 'modul', 'kurs', 'kongress', 'congresso', 'curso', 'cours', 'medicina', 'cirugía', 'chirurgie', 'klinik', 'formation']);
const EN = new Set('the of and for in on annual meeting conference congress society college course update symposium summit forum workshop scientific international national world american british european australian association academy day days week school review masterclass'.split(' '));
const LEX = new Map();
for (const [lang, w] of Object.entries(WORDS)) for (const x of w.split(' ')) { const k = x.replace(/\?$/, ''); if (!LEX.has(k)) LEX.set(k, []); LEX.get(k).push(lang); }
/* tail like "(Izumo, Dec 2026)" or "(CS, …)" carries no language */
const words = s => (String(s || '').replace(/\([^()]*\)\s*$/, '').toLowerCase().match(/[\p{L}]+/gu) || []);
function guessLang(c) {
  const name = String((c && c.name) || '');
  for (const [re, l] of SCRIPT) if (re.test(name)) return l === 'zh' && c.countryCode === 'JP' ? 'ja' : l; /* kanji alone, held in Japan */
  const W = words(name), score = {}; let en = 0;
  for (const w of new Set(W)) {
    if (EN.has(w)) en++;
    for (const l of LEX.get(w) || []) score[l] = (score[l] || 0) + (WEAK.has(w) ? 0.5 : 1);
  }
  const top = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
  const strong = top && top[1] >= 1 && W.some(w => !WEAK.has(w) && (LEX.get(w) || []).includes(top[0]));
  if (strong && top[1] > en) return top[0];
  /* no telling word: letters only one language writes, in a name with no English word ("Pädiatrie Refresher" has one,
     so it stays unstated; "Orthopädie Dialog" does not) */
  if (en) return '';
  const t = name.replace(/\([^()]*\)\s*$/, '');
  if (/ß/.test(t)) return 'de';
  if (/[ışğİ]/.test(t)) return 'tr';
  if (/[æøå]/.test(t)) return (score.no || 0) > (score.da || 0) ? 'no' : 'da';
  if (/[äöü]/.test(t)) return score.sv ? 'sv' : 'de';
  if (/[ãõ]/.test(t)) return 'pt';
  if (/ñ/.test(t)) return 'es';
  if (/[éèêàçù]/.test(t) && score.fr) return 'fr';
  return '';
}
/* the code a row is shown under: its own `lang` when the data has one, else the guess */
const langOf = c => (c && typeof c.lang === 'string' && c.lang) || guessLang(c);
module.exports = { guessLang, langOf };
