// The Grove: what the site lists from outside sources.
//
// The pages show conferences, funding calls, positions, preprints and datasets that nobody typed in. This function
// reads each of them from where it is published and keeps the project's copy current.
//
//   POST {"run":"ukri"}           reads one source and writes what it found. A source is read at most once every six
//                                 hours however often this is asked for, so the address needs no secret.
//   GET  ?find=doaj&q=statistics  looks something up for a page at the moment it is asked for: journals (doaj),
//                                 datasets by DOI or by words (datacite), projects funded by UKRI (gtr). Not stored.
//   GET                           says in plain words when each source was last read.
//
// A nightly job in the database asks for each source in turn (supabase/schedule.sql). The sources, their terms and
// what each one fills are the rows of the table public.sources; SETUP.md describes them.
// deno-lint-ignore-file no-explicit-any
import { parse as parseYaml } from 'npm:yaml@2.8.1';

type Row = Record<string, any>;
type Found = { table: string; rows: Row[]; note?: string; prune?: string; count?: number };

const PROJECT = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/+$/, '');
const UPSTREAM = (Deno.env.get('SOURCES_UPSTREAM') ?? '').replace(/\/+$/, '');   // tests only: one stand-in for every outside site
const GAP_HOURS = Number(Deno.env.get('SOURCES_GAP_HOURS') ?? '6');
const SITE = Deno.env.get('SITE_URL') ?? 'https://dgodorozha.github.io/the-grove/';
const AGENT = 'TheGrove/1.0 (+' + SITE + ')';

function headers(req: Request, type: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': req.headers.get('access-control-request-headers') ?? 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
    'Cache-Control': 'no-store',
    'Content-Type': type,
  };
}
const json = (req: Request, status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: headers(req, 'application/json') });

// The project's own key. Only this function holds it, and it is what lets it write rows no member could.
function ownKey(): string {
  try {
    const d = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    const k = d?.default ?? Object.values(d ?? {})[0];
    if (typeof k === 'string' && k) return k;
  } catch (_e) { /* not there */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}
async function rest(method: string, path: string, body?: unknown, prefer?: string): Promise<any> {
  const key = ownKey();
  const h: Record<string, string> = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
  if (prefer) h.Prefer = prefer;
  const r = await fetch(PROJECT + '/rest/v1/' + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('the database refused ' + method + ' ' + path.split('?')[0] + ' (' + r.status + '): ' + (await r.text()).slice(0, 160));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

// ---- Small tools -----------------------------------------------------------------------------------------

const up = (url: string) => UPSTREAM ? UPSTREAM + '/' + url.replace(/^https?:\/\//, '') : url;
const host = (url: string) => url.replace(/^https?:\/\//, '').split('/')[0];
const pause = (ms: number) => new Promise((r) => setTimeout(r, UPSTREAM ? 0 : ms));
async function ask(url: string, init: RequestInit = {}, ms = 30000): Promise<Response> {
  const r = await fetch(up(url), { ...init, headers: { 'User-Agent': AGENT, Accept: '*/*', ...(init.headers as Record<string, string> ?? {}) }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) { await r.body?.cancel(); throw new Error(host(url) + ' answered ' + r.status); }
  return r;
}
const askText = async (url: string, init?: RequestInit) => await (await ask(url, init)).text();
const askJSON = async (url: string, init?: RequestInit) => await (await ask(url, { ...init, headers: { Accept: 'application/json', ...(init?.headers as Record<string, string> ?? {}) } })).json();

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const monthOf = (word: string) => MONTHS.findIndex((m) => m.startsWith(word.toLowerCase().replace(/\.$/, '').slice(0, 3))) + 1;
const two = (n: number) => (n < 10 ? '0' : '') + n;
const iso = (y: number, m: number, d: number) => (y > 1990 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) ? y + '-' + two(m) + '-' + two(d) : null;
const today = () => new Date().toISOString().slice(0, 10);
// '2027-01-22' or '2027-01-22 23:59:59' as '22 January 2027'
function say(day: string | null): string {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(day ?? ''));
  return m ? Number(m[3]) + ' ' + MONTHS[Number(m[2]) - 1].replace(/^./, (c) => c.toUpperCase()) + ' ' + m[1] : '';
}
const dayOf = (v: unknown) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(v ?? '')); return m && iso(Number(m[1]), Number(m[2]), Number(m[3])); };
// '3 February 2027, 11:00am UK time' and '02/03/2027' (month first, as Grants.gov writes) as a day
function dayIn(text: string): string | null {
  let m = /(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})/.exec(text);
  if (m && monthOf(m[2])) return iso(Number(m[3]), monthOf(m[2]), Number(m[1]));
  m = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(text);
  if (m) return iso(Number(m[3]), Number(m[1]), Number(m[2]));
  return dayOf(text) || null;
}
function decode(s: string): string {
  return s.replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&apos;|&#039;|&rsquo;|&lsquo;/g, "'").replace(/&ndash;|&mdash;/g, ' - ').replace(/&pound;/g, '£')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
const untag = (html: unknown) => decode(String(html ?? '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')).replace(/<\/?[a-zA-Z][^<>]*>/g, ' ').replace(/\s+/g, ' ').trim();
// The same for text that was never HTML, such as an abstract: a '<' in it stands for itself and stays.
const plain = (text: unknown) => decode(String(text ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
function clip(s: unknown, n: number): string {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1), at = cut.lastIndexOf(' ');
  return (at > n * 0.6 ? cut.slice(0, at) : cut).replace(/[,;:.\s]+$/, '') + '…';
}
const formatOf = (v: unknown) => { const f = String(v ?? '').trim().replace(/^[a-z]+\//i, '').replace(/^x-/, ''); return f.length <= 4 ? f.toUpperCase() : f.replace(/^./, (x) => x.toUpperCase()); };
const web = (u: unknown) => { const s = String(u ?? '').trim(); return /^https?:\/\/[^\s<>"]+$/i.test(s) && s.length <= 600 ? s : ''; };
function h36(s: string): string {
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619) >>> 0; b = Math.imul(b + s.charCodeAt(i), 2246822519) >>> 0; b ^= b >>> 13; }
  return a.toString(36) + (b >>> 0).toString(36);
}
const SHORT: Record<string, string> = { ccf_deadlines: 'ccf', hf_deadlines: 'hfd', ukri: 'ukri', grants_gov: 'usg', eu_portal: 'eu', jobs_ac_uk: 'jobs', arxiv: 'arx', hf_datasets: 'hfh' };
// The id of a row that came from a source: the same every time, so a second reading updates the row it made before.
function rid(source: string, key: string): string {
  const s = key.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return 'x_' + SHORT[source] + '_' + (s && s.length <= 40 ? s : h36(key));
}
// RSS and Atom, read as text: the feeds here are simple, and nothing in the runtime parses XML.
const pieces = (xml: string, name: string) => xml.split(new RegExp('<' + name + '(?=[\\s>])', 'i')).slice(1).map((s) => s.split(new RegExp('</' + name + '>', 'i'))[0]);
function tagsOf(xml: string, name: string): string[] {
  const out: string[] = [], re = new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'gi');
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) out.push(m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1').trim());
  return out;
}
const tagOf = (xml: string, name: string) => tagsOf(xml, name)[0] ?? '';

// ---- Conferences: CCF Deadlines and Hugging Face AI Deadlines ---------------------------------------------------

// The first and last day in 'December 8-10 (Sydney), December 9-11 (Atlanta and Paris), 2026', 'April 25-May 01, 2027',
// '5-9 July 2027' or 'October 4-6 and 14-15, 2027'.
export function spanOf(text: string, year: number): [string | null, string | null] {
  const t = String(text ?? '').replace(/\([^)]*\)/g, ' ');
  const years = (t.match(/\b20\d\d\b/g) ?? []).map(Number), y = years.length ? years[years.length - 1] : year;
  const days: [number, number][] = [], waiting: number[] = [];
  let month = 0;
  for (const m of t.matchAll(/\b([A-Za-z]{3,9})\b\.?|\b(\d{1,2})(?:st|nd|rd|th)?\b(?!\d)/g)) {
    if (m[1]) { const k = monthOf(m[1]); if (k && (m[1].length === 3 || MONTHS[k - 1].startsWith(m[1].toLowerCase()) || /^sept$/i.test(m[1]))) { month = k; while (waiting.length) days.push([k, waiting.shift()!]); } }
    else { const d = Number(m[2]); if (d >= 1 && d <= 31) { if (month) days.push([month, d]); else waiting.push(d); } }
  }
  if (!days.length || !y) return [null, null];
  const a = days[0], b = days[days.length - 1];
  const start = iso(b[0] < a[0] ? y - 1 : y, a[0], a[1]), end = iso(y, b[0], b[1]);
  return start && end && start <= end ? [start, end] : [start, start];
}
// What stands for one conference whatever its edition or spelling: 'NeurIPS 2026', 'nips26' and 'AAAI-27' give
// 'neurips' and 'aaai'. Used so a source never repeats a conference The Grove or a member already lists.
const ALIAS: Record<string, string> = { nips: 'neurips', sigkdd: 'kdd', ecmlpkdd: 'ecml' };
export function stem(name: string): string {
  const s = String(name ?? '').split(',')[0].toLowerCase().replace(/\b(19|20)\d\d\b/g, ' ').replace(/[-'’ ]\d\d\b/g, ' ').replace(/[^a-z0-9]+/g, '').replace(/^(.*?[a-z])\d\d$/, '$1');
  return ALIAS[s] ?? s;
}
function yearOf(c: Row): number {
  const m = /\b(20\d\d)\b/.exec(c.name ?? '') ?? /^(20\d\d)-/.exec(c.start ?? '');
  if (m) return Number(m[1]);
  const s = /[-'’ ](\d\d)\b/.exec(c.name ?? '') ?? /(\d\d)(?:_[a-z]+)?$/.exec(c.id ?? '');
  return s ? 2000 + Number(s[1]) : 0;
}
async function listed(notFrom: string[]): Promise<Set<string>> {
  const rows: Row[] = await rest('GET', 'conferences?select=id,name,start,source&limit=2000') ?? [];
  const taken = new Set<string>();
  rows.filter((c) => !notFrom.includes(c.source ?? '')).forEach((c) => taken.add(stem(c.name) + ':' + yearOf(c)));
  return taken;
}
const CCF_FIELDS: Record<string, string> = {
  DS: 'Computer architecture and systems', NW: 'Computer networks', SC: 'Security', SE: 'Software engineering', DB: 'Databases and data mining',
  CT: 'Theoretical computer science', CG: 'Graphics and multimedia', AI: 'Artificial intelligence', HI: 'Human computer interaction', MX: 'Interdisciplinary computing',
};
export function ccfRows(all: Row[], cfg: Row, taken: Set<string>, now: string): Row[] {
  const ccf: string[] = cfg.ccf ?? ['A', 'B'], core: string[] = cfg.core ?? ['A*', 'A'], out: Row[] = [], thisYear = Number(now.slice(0, 4));
  for (const c of all) {
    const rank = c.rank ?? {};
    if (!cfg.all && !ccf.includes(String(rank.ccf)) && !core.includes(String(rank.core))) continue;
    for (const e of (c.confs ?? [])) {
      const year = Number(e.year);
      if (!(year >= thisYear) || !e.id) continue;
      const [start, end] = spanOf(e.date, year), rounds: Row[] = (e.timeline ?? []).filter((t: Row) => t && t.deadline);
      const dues = rounds.map((t) => dayOf(t.deadline)), open = rounds.some((t, i) => !dues[i]);
      const last = dues.filter(Boolean).sort().pop() ?? null;
      if (end ? end < now : !(year > thisYear || open || (last && last >= now))) continue;
      if (taken.has(stem(c.title) + ':' + year) || taken.has(stem(e.id) + ':' + year)) continue;
      const tz = String(e.timezone ?? '').trim();
      const parts = rounds.map((t, i) => {
        const label = rounds.length > 1 && t.comment ? clip(untag(t.comment), 60) + ': ' : '';
        const abs = dayOf(t.abstract_deadline);
        return label + (abs ? 'abstract ' + say(abs) + ', ' : '') + (dues[i] ? 'paper ' + say(dues[i]) : 'paper deadline to be announced');
      });
      const deadline = parts.length ? clip(parts.join('. ').replace(/^./, (x) => x.toUpperCase()).replace(/\. ([a-z])/g, (_x, a) => '. ' + a.toUpperCase()) + (tz && tz.length <= 8 && last ? ' (' + tz + ')' : ''), 300) : '';
      out.push({ name: clip(c.title + ' ' + year, 120), full: clip(c.description, 300), field: CCF_FIELDS[c.sub] ?? 'Computer science', start, end, place: clip(e.place, 200), url: web(e.link),
        deadline, due: open ? null : last, source_key: String(e.id) });
    }
  }
  return out;
}
async function ccf_deadlines(cfg: Row): Promise<Found> {
  const all = await askJSON(cfg.url ?? 'https://ccfddl.com/conference/allconf.json').catch(async () => await askJSON(cfg.mirror ?? 'https://raw.githubusercontent.com/ccfddl/ccfddl.github.io/page/conference/allconf.json'));
  if (!Array.isArray(all)) throw new Error('the list of conferences is not in the form expected');
  return { table: 'conferences', rows: ccfRows(all, cfg, await listed(['ccf_deadlines', 'hf_deadlines']), today()) };
}

const HF_FIELDS: Record<string, string> = { 'web-search': 'Information retrieval', 'computer-graphics': 'Graphics and multimedia', 'human-computer-interaction': 'Human computer interaction' };
export function hfRows(entries: Row[], taken: Set<string>, now: string): Row[] {
  const out: Row[] = [];
  for (const e of entries) {
    if (!e || !e.title || !e.id || !e.year) continue;
    const span = spanOf(e.date ?? '', Number(e.year)), start = dayOf(e.start) ?? span[0], end = dayOf(e.end) ?? span[1] ?? start;
    const dl: Row[] = (e.deadlines ?? []).filter((d: Row) => d && dayOf(d.date));
    const papers = dl.filter((d) => /^(paper|submission|full_paper|commitment_deadline)$/.test(String(d.type))), abstracts = dl.filter((d) => String(d.type) === 'abstract');
    const last = papers.map((d) => dayOf(d.date)!).sort().pop() ?? dayOf(e.deadline) ?? null;
    if (end ? end < now : !(last && last >= now)) continue;
    if (taken.has(stem(e.title) + ':' + e.year) || taken.has(stem(String(e.id)) + ':' + e.year)) continue;
    const tz = String((papers[0] ?? abstracts[0] ?? {}).timezone ?? e.timezone ?? '').trim();
    const parts = [abstracts.length ? 'abstract ' + say(dayOf(abstracts[abstracts.length - 1].date)) : '', last ? 'paper ' + say(last) : ''].filter(Boolean);
    const tag = String((e.tags ?? [])[0] ?? '').trim();
    out.push({ name: clip(e.title + ' ' + e.year, 120), full: clip(e.full_name, 300), field: HF_FIELDS[tag] ?? clip(tag.replace(/-/g, ' ').replace(/^./, (x) => x.toUpperCase()), 80),
      start, end, place: clip([e.city, e.country].filter(Boolean).join(', '), 200), url: web(e.link),
      deadline: parts.length ? clip(parts.join(', ').replace(/^./, (x) => x.toUpperCase()) + (tz && tz.length <= 8 ? ' (' + tz + ')' : ''), 300) : '', due: last, source_key: String(e.id) });
  }
  return out;
}
// The files of one folder out of a .tar.gz, as text.
export async function untar(body: ReadableStream<Uint8Array>, wanted: RegExp): Promise<string[]> {
  const raw = new Uint8Array(await new Response(body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const text = new TextDecoder(), out: string[] = [];
  for (let at = 0; at + 512 <= raw.length;) {
    const name = text.decode(raw.subarray(at, at + 100)).replace(/\0.*$/, ''), prefix = text.decode(raw.subarray(at + 345, at + 500)).replace(/\0.*$/, '');
    if (!name) break;
    const size = parseInt(text.decode(raw.subarray(at + 124, at + 136)).replace(/[^0-7]/g, '') || '0', 8), type = String.fromCharCode(raw[at + 156] || 48);
    if ((type === '0' || type === '\0') && wanted.test((prefix ? prefix + '/' : '') + name)) out.push(text.decode(raw.subarray(at + 512, at + 512 + size)));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}
async function hf_deadlines(cfg: Row): Promise<Found> {
  const r = await ask(cfg.url ?? 'https://codeload.github.com/huggingface/ai-deadlines/tar.gz/refs/heads/main', {}, 60000);
  const files = await untar(r.body!, /\/src\/data\/conferences\/[^/]+\.ya?ml$/);
  if (!files.length) throw new Error('no conference files were found in the archive');
  const entries: Row[] = [];
  for (const f of files) { try { const d = parseYaml(f); (Array.isArray(d) ? d : [d]).forEach((e) => entries.push(e)); } catch (_e) { /* one bad file does not stop the rest */ } }
  return { table: 'conferences', rows: hfRows(entries, await listed(['hf_deadlines']), today()) };
}

// ---- Funding calls: UKRI, Grants.gov, the EU portal -----------------------------------------------------------------

const UKRI_LABELS = ['Opportunity status', 'Funders', 'Co-funders', 'Funding type', 'Total fund', 'Maximum award', 'Minimum award', 'Award range', 'Publication date', 'Opening date', 'Closing date'];
const UKRI_AREAS: [RegExp, string][] = [[/AHRC|Arts and Humanities/i, 'Arts and humanities'], [/BBSRC|Biotechnology/i, 'Biosciences'], [/EPSRC|Engineering and Physical/i, 'Engineering and physical sciences'],
  [/ESRC|Economic and Social/i, 'Social sciences'], [/MRC|Medical Research/i, 'Medicine and health'], [/NERC|Natural Environment/i, 'Environmental science'], [/STFC|Science and Technology Facilities/i, 'Physics and astronomy'],
  [/Innovate UK/i, 'Innovation and business'], [/Research England/i, 'Higher education']];
// The listings on one page of the funding finder. Read from the text of the page, by its labels, so a change to the
// page's layout does not matter as long as the labels stay.
export function ukriListings(html: string): Row[] {
  const marks: { slug: string; title: string; at: number }[] = [], seen = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*href="(?:https?:\/\/(?:www\.)?ukri\.org)?\/opportunity\/([a-z0-9-]+)\/?"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const title = untag(m[2]);
    if (m[1] === 'page' || m[1] === 'feed' || !title || seen.has(m[1])) continue;
    seen.add(m[1]); marks.push({ slug: m[1], title, at: m.index! });
  }
  const label = (text: string, name: string) => { const m = new RegExp(name + ':\\s*(.*?)\\s*(?=(?:' + UKRI_LABELS.join('|') + '):|$)', 'i').exec(text); return m ? m[1].trim() : ''; };
  return marks.map((k, i) => {
    const text = untag(html.slice(k.at, i + 1 < marks.length ? marks[i + 1].at : k.at + 8000));
    const first = Math.min(...UKRI_LABELS.map((l) => { const at = text.indexOf(l + ':'); return at === -1 ? text.length : at; }));
    if (first === text.length) return null;
    const funders = label(text, 'Funders'), type = label(text, 'Funding type'), fund = label(text, 'Maximum award') || label(text, 'Award range') || label(text, 'Total fund');
    const opens = dayIn(label(text, 'Opening date')), closes = dayIn(label(text, 'Closing date'));
    const money = label(text, 'Maximum award') ? 'Up to ' + label(text, 'Maximum award') : label(text, 'Award range') ? label(text, 'Award range') : fund ? 'Total fund ' + fund : '';
    return { kind: /fellowship/i.test(type + ' ' + k.title) ? 'fellowship' : 'grant', area: (UKRI_AREAS.find((a) => a[0].test(funders)) ?? [null, 'All fields'])[1], title: clip(k.title, 300), funder: clip(funders || 'UK Research and Innovation', 200),
      about: clip(text.slice(text.indexOf(k.title) === 0 ? k.title.length : 0, first), 400), detail: clip([money, opens && opens > today() ? 'Opens ' + say(opens) : ''].filter(Boolean).join('. '), 200),
      place: 'United Kingdom', closes, url: 'https://www.ukri.org/opportunity/' + k.slug + '/', source_key: k.slug, status: label(text, 'Opportunity status') };
  }).filter(Boolean) as Row[];
}
async function ukri(cfg: Row): Promise<Found> {
  const base = cfg.url ?? 'https://www.ukri.org/opportunity/', rows: Row[] = [], seen = new Set<string>();
  for (let p = 1; p <= (cfg.pages ?? 15); p++) {
    let html = '';
    try { html = await askText(p === 1 ? base : base + 'page/' + p + '/'); } catch (e) { if (p === 1) throw e; break; }
    const fresh = ukriListings(html).filter((r) => !seen.has(r.source_key));
    if (!fresh.length) break;
    fresh.forEach((r) => { seen.add(r.source_key); delete r.status; rows.push(r); });
    await pause(400);
  }
  if (rows.length >= 3) return { table: 'opportunities', rows: rows.filter((r) => !r.closes || r.closes >= today()) };
  // The listing could not be read: fall back on the feed, which has the newest twenty without their dates.
  const feed = pieces(await askText(cfg.feed ?? 'https://www.ukri.org/opportunity/feed/'), 'item').map((x) => {
    const link = web(untag(tagOf(x, 'link'))), slug = (/\/opportunity\/([a-z0-9-]+)/.exec(link) ?? [])[1], funders = tagsOf(x, 'category').map(untag).join(', ');
    return slug ? { kind: 'grant', area: (UKRI_AREAS.find((a) => a[0].test(funders)) ?? [null, 'All fields'])[1], title: clip(untag(tagOf(x, 'title')), 300), funder: clip(funders || 'UK Research and Innovation', 200),
      about: clip(untag(tagOf(x, 'description')), 400), detail: '', place: 'United Kingdom', closes: null, url: link, source_key: slug } : null;
  }).filter(Boolean) as Row[];
  return { table: 'opportunities', rows: feed, note: 'read from the feed, which carries no closing dates' };
}

const US_AREAS: Record<string, string> = { ST: 'Science and technology', ED: 'Education', HU: 'Humanities', HL: 'Medicine and health', AR: 'Arts', ENV: 'Environmental science' };
async function grants_gov(cfg: Row): Promise<Found> {
  const rows: Row[] = [], seen = new Set<string>();
  for (const code of (cfg.categories ?? ['ST', 'ED', 'HU', 'HL'])) {
    const d = await askJSON(cfg.url ?? 'https://api.grants.gov/v1/api/search2', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows: cfg.rows ?? 25, keyword: '', oppStatuses: 'posted', fundingCategories: code, sortBy: 'openDate|desc' }) });
    for (const o of (d?.data?.oppHits ?? [])) {
      const id = String(o.id ?? ''), closes = dayIn(String(o.closeDate ?? ''));
      if (!id || !o.title || seen.has(id) || (closes && closes < today())) continue;
      seen.add(id);
      rows.push({ kind: 'grant', area: US_AREAS[code] ?? 'All fields', title: clip(decode(String(o.title)), 300), funder: clip(decode(String(o.agencyName ?? o.agency ?? o.agencyCode ?? 'United States government')), 200), about: '',
        detail: clip([o.number ? 'Number ' + o.number : '', dayIn(String(o.openDate ?? '')) ? 'posted ' + say(dayIn(String(o.openDate))) : ''].filter(Boolean).join(', '), 200), place: 'United States', closes,
        url: 'https://www.grants.gov/search-results-detail/' + encodeURIComponent(id), source_key: id });
    }
    await pause(500);
  }
  return { table: 'opportunities', rows };
}

const one = (v: unknown) => String(Array.isArray(v) ? (v[0] ?? '') : (v ?? ''));
async function eu_portal(cfg: Row): Promise<Found> {
  const form = new FormData();
  form.append('query', new Blob([JSON.stringify(cfg.query ?? { bool: { must: [{ terms: { type: ['1', '2', '8'] } }, { terms: { status: ['31094501', '31094502'] } }] } })], { type: 'application/json' }));
  form.append('languages', new Blob(['["en"]'], { type: 'application/json' }));
  form.append('sort', new Blob([JSON.stringify({ field: 'startDate', order: 'DESC' })], { type: 'application/json' }));
  const d = await askJSON((cfg.url ?? 'https://api.tech.ec.europa.eu/search-api/prod/rest/search') + '?apiKey=SEDIA&text=***&pageSize=' + (cfg.rows ?? 80) + '&pageNumber=1', { method: 'POST', body: form });
  const rows: Row[] = [], seen = new Set<string>();
  for (const r of (d?.results ?? [])) {
    const m = r.metadata ?? {}, key = one(m.identifier) || one(r.reference), title = untag(one(m.title) || one(r.title) || one(r.summary)), closes = dayOf(one(m.deadlineDate));
    if (!key || !title || seen.has(key) || (closes && closes < today())) continue;
    seen.add(key);
    const opens = dayOf(one(m.startDate));
    rows.push({ kind: 'grant', area: 'European Union', title: clip(title, 300), funder: clip(one(m.callTitle) ? 'European Commission: ' + untag(one(m.callTitle)) : 'European Commission', 200), about: clip(untag(one(m.descriptionByte) || one(r.summary)), 400),
      detail: clip([key, opens && opens > today() ? 'opens ' + say(opens) : ''].filter(Boolean).join(', '), 200), place: 'European Union', closes,
      url: web(one(r.url)) && /topic-details|opportunities/.test(one(r.url)) ? one(r.url) : 'https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/topic-details/' + encodeURIComponent(key), source_key: key });
  }
  return { table: 'opportunities', rows };
}

// ---- Positions: jobs.ac.uk --------------------------------------------------------------------------------------

async function jobs_ac_uk(cfg: Row): Promise<Found> {
  const subjects: Record<string, string> = cfg.subjects ?? { 'computer-sciences': 'Computer science', 'mathematics-and-statistics': 'Mathematics and statistics', 'social-sciences-and-social-care': 'Social sciences',
    law: 'Law', 'business-and-management-studies': 'Business and management', 'physical-and-environmental-sciences': 'Physical and environmental sciences', 'biological-sciences': 'Biosciences',
    'health-and-medical': 'Medicine and health', 'historical-and-philosophical-studies': 'History and philosophy', 'languages-literature-and-culture': 'Languages and literature' };
  const rows: Row[] = [], seen = new Set<string>();
  for (const slug of Object.keys(subjects)) {
    try {
      const index = await askText((cfg.url ?? 'https://www.jobs.ac.uk/feeds/subject-areas/') + slug);
      // The page for a subject lists its feeds. The first is the whole subject.
      const feed = (/href="([^"]+)"[^>]*>\s*(?:<[^>]+>\s*)*RSS Feed/i.exec(index) ?? /href="([^"]*(?:\.xml|format=rss|\/rss)[^"]*)"/i.exec(index) ?? [])[1];
      if (!feed) continue;
      const xml = await askText(new URL(decode(feed), 'https://www.jobs.ac.uk/').href);
      for (const x of pieces(xml, 'item').slice(0, cfg.rows ?? 15)) {
        const link = web(untag(tagOf(x, 'link')) || untag(tagOf(x, 'guid'))), title = untag(tagOf(x, 'title'));
        if (!link || !title || seen.has(link)) continue;
        seen.add(link);
        const who = / - ([^-]+)$/.exec(title);
        rows.push({ kind: 'position', area: subjects[slug], title: clip(who ? title.slice(0, who.index) : title, 300), funder: clip(who ? who[1] : untag(tagOf(x, 'dc:creator')), 200), about: '', detail: '', place: '', closes: null,
          url: link, source_key: link.replace(/^https?:\/\/[^/]+/, '') });
      }
    } catch (_e) { /* one subject that cannot be read does not stop the others */ }
    await pause(600);
  }
  return { table: 'opportunities', rows };
}

// ---- Preprints: arXiv ---------------------------------------------------------------------------------------------

const ARXIV: Record<string, string> = { cs: 'Computer science', econ: 'Economics', eess: 'Electrical engineering', math: 'Mathematics', physics: 'Physics', 'q-bio': 'Quantitative biology', 'q-fin': 'Quantitative finance', stat: 'Statistics' };
export function arxivItems(xml: string, subject: string, most: number): Row[] {
  const out: Row[] = [];
  for (const x of pieces(xml, 'item')) {
    const link = untag(tagOf(x, 'link')), key = (/arxiv\.org\/abs\/([^\s?#]+)/i.exec(link) ?? [])[1], desc = plain(tagOf(x, 'description'));
    const kind = (untag(tagOf(x, 'arxiv:announce_type')) || (/Announce Type:\s*([a-z-]+)/i.exec(desc) ?? [])[1] || 'new').toLowerCase();
    if (!key || kind !== 'new') continue;
    const people = plain(tagOf(x, 'dc:creator')).split(/,\s*/).filter(Boolean), when = new Date(untag(tagOf(x, 'pubDate')));
    out.push({ subject, title: clip(plain(tagOf(x, 'title')).replace(/\s*\(arXiv:[^)]*\)\s*$/, ''), 500), authors: clip(people.length > 4 ? people.slice(0, 4).join(', ') + ' and others' : people.join(', '), 400),
      summary: clip(desc.replace(/^[\s\S]*?Abstract:\s*/i, ''), 320), category: clip(untag(tagOf(x, 'category')), 40), posted: isNaN(when.getTime()) ? null : when.toISOString().slice(0, 10),
      url: 'https://arxiv.org/abs/' + key.replace(/v\d+$/, ''), source_key: key.replace(/v\d+$/, '') });
    if (out.length >= most) break;
  }
  return out;
}
async function arxiv(cfg: Row): Promise<Found> {
  const archives: Record<string, string> = cfg.archives ?? ARXIV, rows: Row[] = [], seen = new Set<string>(), got: string[] = [];
  for (const a of Object.keys(archives)) {
    try {
      const items = arxivItems(await askText((cfg.url ?? 'https://rss.arxiv.org/rss/') + a), archives[a], cfg.rows ?? 20).filter((r) => !seen.has(r.source_key));
      if (items.length) got.push(archives[a]);
      items.forEach((r) => { seen.add(r.source_key); rows.push(r); });
    } catch (_e) { /* the others are still read */ }
    await pause(3100);   // arXiv asks for no more than one request every three seconds
  }
  // arXiv announces nothing at weekends. A subject with nothing new today keeps what it had.
  return { table: 'preprints', rows, prune: 'subject=in.(' + got.map((s) => '"' + s + '"').join(',') + ')', note: rows.length ? '' : 'nothing new was announced today' };
}

// ---- Data: the Hugging Face Hub -----------------------------------------------------------------------------------

async function hf_datasets(cfg: Row): Promise<Found> {
  const list = await askJSON(cfg.url ?? 'https://huggingface.co/api/datasets?sort=trendingScore&direction=-1&limit=' + (cfg.rows ?? 30) + '&full=true');
  if (!Array.isArray(list)) throw new Error('the list of datasets is not in the form expected');
  const rows: Row[] = [];
  for (const d of list) {
    const id = String(d.id ?? ''), tags: string[] = (d.tags ?? []).map(String), pick = (p: string) => (tags.find((t) => t.startsWith(p + ':')) ?? '').slice(p.length + 1);
    if (!/^[\w.-]+(\/[\w.-]+)?$/.test(id) || d.private || d.disabled) continue;
    const n = (v: unknown) => Number(v ?? 0).toLocaleString('en-GB'), year = Number(String(d.createdAt ?? '').slice(0, 4)) || null;
    rows.push({ kind: 'Dataset', title: clip(id, 300), about: clip(untag(d.description ?? d.cardData?.pretty_name ?? ''), 400), format: clip(formatOf(pick('format')), 120),
      size: clip(n(d.downloads) + ' downloads, ' + n(d.likes) + ' likes', 120), licence: clip(/^(other|unknown)?$/.test(pick('license')) ? '' : pick('license').toUpperCase().replace(/-/g, ' '), 60), year, url: 'https://huggingface.co/datasets/' + id, source_key: id });
  }
  return { table: 'datasets', rows };
}

// ---- Publications: OpenAlex, with what it knows from Retraction Watch --------------------------------------------

const same = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const bare = (doi: unknown) => String(doi ?? '').toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '');
async function openalex(cfg: Row): Promise<Found> {
  const key = (Deno.env.get('OPENALEX_KEY') ?? '').trim(), people: Row[] = await rest('GET', 'profiles?select=id,openalex_id,metrics&openalex_id=neq.&order=id&limit=' + (cfg.people ?? 80)) ?? [];
  let read = 0, updated = 0, added = 0, retracted = 0;
  for (const p of people) {
    const A = String(p.openalex_id).replace(/^https?:\/\/openalex\.org\//i, '');
    if (!/^[Aa]\d+$/.test(A)) continue;
    const base = cfg.url ?? 'https://api.openalex.org', q = key ? '&api_key=' + encodeURIComponent(key) : '';
    let works: Row[] = [];
    try {
      works = (await askJSON(base + '/works?filter=authorships.author.id:' + A + '&per_page=50&sort=publication_year:desc&select=id,doi,title,display_name,publication_year,cited_by_count,is_retracted,primary_location,authorships' + q)).results ?? [];
      const a = await askJSON(base + '/authors/' + A + '?select=works_count,cited_by_count,summary_stats' + q);
      const m = { ...(p.metrics ?? {}), works: a.works_count ?? 0, citations: a.cited_by_count ?? 0, h: a.summary_stats?.h_index ?? 0 };
      if (JSON.stringify(m) !== JSON.stringify(p.metrics ?? {})) await rest('PATCH', 'profiles?id=eq.' + encodeURIComponent(p.id), { metrics: m }, 'return=minimal');
    } catch (_e) { continue; }
    read++;
    const mine: Row[] = await rest('GET', 'publications?select=id,title,year,cited_by,doi,retracted,source&profile_id=eq.' + encodeURIComponent(p.id)) ?? [];
    const newest = Math.max(0, ...mine.map((x) => x.year ?? 0)), imported = mine.some((x) => x.source === 'openalex'), fresh: Row[] = [];
    for (const w of works) {
      const title = w.title ?? w.display_name ?? '', doi = bare(w.doi), hit = mine.find((x) => (doi && bare(x.doi) === doi) || same(x.title) === same(title));
      const cited = w.cited_by_count ?? 0, gone = !!w.is_retracted;
      if (hit) {
        if ((hit.cited_by ?? 0) !== cited || !!hit.retracted !== gone) { await rest('PATCH', 'publications?id=eq.' + encodeURIComponent(hit.id), { cited_by: cited, retracted: gone }, 'return=minimal'); updated++; if (gone && !hit.retracted) retracted++; }
      } else if (imported && title && (w.publication_year ?? 0) >= newest && newest > 0) {
        const names: string[] = (w.authorships ?? []).map((x: Row) => x.author?.display_name).filter(Boolean), src = w.primary_location?.source;
        fresh.push({ id: 'pub_' + h36(p.id + title).slice(0, 12), profile_id: p.id, title: clip(title, 1000), authors: clip(names.length > 6 ? names.slice(0, 6).join(', ') + ' and others' : names.join(', '), 6000), venue: clip(src?.display_name ?? '', 500),
          year: w.publication_year ?? null, cited_by: cited, doi: clip(doi, 200), url: web(w.doi) || web(w.primary_location?.landing_page_url) || web(w.id), source: 'openalex', retracted: gone });
      }
    }
    if (fresh.length) { await rest('POST', 'publications?on_conflict=id', fresh, 'resolution=ignore-duplicates,return=minimal'); added += fresh.length; }
    await pause(200);
  }
  return { table: '', rows: [], count: read, note: read + ' members read, ' + updated + ' publications updated, ' + added + ' added' + (retracted ? ', ' + retracted + ' newly marked as retracted' : '') };
}

// ---- Reading a source and writing what it found -------------------------------------------------------------------

const READERS: Record<string, (cfg: Row) => Promise<Found>> = { ccf_deadlines, hf_deadlines, ukri, grants_gov, eu_portal, jobs_ac_uk, arxiv, hf_datasets, openalex };

async function run(id: string, forced: boolean): Promise<Row> {
  const reader = READERS[id], src: Row | undefined = ((await rest('GET', 'sources?select=id,enabled,ran_at,rows,config&id=eq.' + id)) ?? [])[0];
  if (!reader || !src) return { source: id, done: false, why: 'There is no such source.' };
  if (!src.enabled) return { source: id, done: false, why: 'This source is switched off.' };
  if (!forced && src.ran_at && Date.now() - Date.parse(src.ran_at) < GAP_HOURS * 3600000) return { source: id, done: false, why: 'This source was read less than ' + GAP_HOURS + ' hours ago.' };
  const started = new Date().toISOString(), mark = (patch: Row) => rest('PATCH', 'sources?id=eq.' + id, patch, 'return=minimal');
  await mark({ ran_at: started });
  try {
    const found = await reader(src.config ?? {});
    if (found.table && found.rows.length) {
      const rows = found.rows.map((r) => ({ ...r, id: rid(id, r.source_key), source: id, fetched_at: started }));
      for (let i = 0; i < rows.length; i += 100) await rest('POST', found.table + '?on_conflict=id', rows.slice(i, i + 100), 'resolution=merge-duplicates,return=minimal');
      // What the source no longer lists goes: a call that has closed, a conference that has been held. But a source
      // that suddenly gives far fewer than it did is more likely to have changed its pages, so what it had is kept.
      const shrunk = (src.rows ?? 0) >= 20 && rows.length < (src.rows ?? 0) / 3 && !found.prune;
      if (shrunk) found.note = 'gave ' + rows.length + ' where it gave ' + src.rows + ' before, so the earlier entries are kept as well';
      else await rest('DELETE', found.table + '?source=eq.' + id + '&fetched_at=lt.' + encodeURIComponent(started) + (found.prune ? '&' + found.prune : ''), undefined, 'return=minimal');
      if (shrunk) { await mark({ note: clip(found.note, 480) }); console.log(JSON.stringify({ source: id, rows: rows.length, note: found.note })); return { source: id, done: true, rows: rows.length, note: found.note }; }
    }
    const n = found.count ?? found.rows.length, note = found.note ?? (found.table && !n ? 'nothing was found, so what was there before is kept' : '');
    await mark(found.table && !n ? { note: clip(note, 480) } : { ok_at: started, rows: n, note: clip(note, 480) });
    console.log(JSON.stringify({ source: id, rows: n, note }));
    return { source: id, done: true, rows: n, note };
  } catch (e) {
    const why = clip(e instanceof Error ? e.message : String(e), 400);
    console.error(JSON.stringify({ source: id, failed: why }));
    await mark({ note: 'Could not be read: ' + why }).catch(() => {});
    return { source: id, done: false, why };
  }
}

// ---- Looking something up for a page -------------------------------------------------------------------------------

const kept = new Map<string, { at: number; value: unknown }>();
let asked: number[] = [];
function dataciteItem(d: Row): Row {
  const a = d.attributes ?? {}, desc = (a.descriptions ?? []).find((x: Row) => x.descriptionType === 'Abstract') ?? (a.descriptions ?? [])[0] ?? {}, rights = (a.rightsList ?? [])[0] ?? {};
  const doi = String(a.doi ?? d.id ?? ''), people: string[] = (a.creators ?? []).map((c: Row) => c.name).filter(Boolean), type = String(a.types?.resourceTypeGeneral ?? '');
  return { doi, title: clip(untag((a.titles ?? [])[0]?.title ?? ''), 300), about: clip(untag(desc.description ?? ''), 1500), year: Number(a.publicationYear) || null,
    licence: clip(rights.rightsIdentifier ? String(rights.rightsIdentifier).toUpperCase().replace(/-/g, ' ') : (rights.rights ?? ''), 60), format: clip(formatOf((a.formats ?? [])[0]), 120), size: clip((a.sizes ?? [])[0] ?? '', 120),
    by: clip(people.length > 3 ? people.slice(0, 3).join('; ') + ' and others' : people.join('; '), 200), publisher: clip(typeof a.publisher === 'string' ? a.publisher : (a.publisher?.name ?? ''), 120), type,
    url: doi ? 'https://doi.org/' + doi : web(a.url) };
}
async function lookup(what: string, q: string, cfg: Row): Promise<unknown> {
  if (what === 'datacite') {
    const doi = (/\b(10\.\d{4,9}\/[^\s"<>]+)/.exec(q) ?? [])[1], base = cfg.url ?? 'https://api.datacite.org';
    if (doi) return { results: [dataciteItem((await askJSON(base + '/dois/' + encodeURIComponent(doi.replace(/[.,;)]+$/, '')))).data ?? {})] };
    const d = await askJSON(base + '/dois?query=' + encodeURIComponent(q) + '&resource-type-id=dataset&page[size]=8');
    return { results: (d.data ?? []).map(dataciteItem).filter((x: Row) => x.title) };
  }
  if (what === 'doaj') {
    const d = await askJSON((cfg.url ?? 'https://doaj.org/api/search/journals/') + encodeURIComponent(q) + '?pageSize=10');
    return { total: d.total ?? 0, results: (d.results ?? []).map((r: Row) => {
      const b = r.bibjson ?? {}, apc = b.apc ?? {}, top = (apc.max ?? [])[0], issn = b.eissn ?? b.pissn ?? '';
      return { title: clip(b.title, 300), publisher: clip(b.publisher?.name ?? '', 200), country: clip(b.publisher?.country ?? '', 60), subjects: (b.subject ?? []).map((s: Row) => clip(s.term, 80)).filter(Boolean).slice(0, 3),
        fees: apc.has_apc === false ? 'No publication fees' : top ? 'Fees up to ' + Number(top.price).toLocaleString('en-GB') + ' ' + (top.currency ?? '') : apc.has_apc ? 'Charges publication fees' : '',
        licence: clip((b.license ?? []).map((l: Row) => l.type).filter(Boolean).join(', '), 60), url: web(b.ref?.journal) || (issn ? 'https://doaj.org/toc/' + issn : ''), doaj: issn ? 'https://doaj.org/toc/' + issn : '' };
    }).filter((x: Row) => x.title) };
  }
  if (what === 'gtr') {
    const base = cfg.url ?? 'https://gtr.ukri.org/gtr/api', accept = { Accept: 'application/vnd.rcuk.gtr.json-v7' };
    const orgs = (await askJSON(base + '/organisations?q=' + encodeURIComponent('"' + q + '"') + '&f=org.n&s=10', { headers: accept })).organisation ?? [];
    const org = orgs.find((o: Row) => same(o.name) === same(q)) ?? orgs.find((o: Row) => same(o.name).startsWith(same(q))) ?? orgs.find((o: Row) => same(o.name).includes(same(q))) ?? orgs[0];
    if (!org) return { results: [] };
    const d = await askJSON(base + '/organisations/' + encodeURIComponent(org.id) + '/projects?s=' + (cfg.rows ?? 8) + '&sf=pro.sd&so=D', { headers: accept });
    return { organisation: org.name, total: d.totalSize ?? 0, more: 'https://gtr.ukri.org/organisation/' + encodeURIComponent(org.id), results: (d.project ?? []).map((p: Row) => {
      const ref = ((p.identifiers?.identifier ?? [])[0] ?? {}).value ?? '', when = (ms: unknown) => Number(ms) > 0 ? new Date(Number(ms)).toISOString().slice(0, 10) : '';
      const fund = (p.links?.link ?? []).find((l: Row) => l.rel === 'FUND') ?? {};
      return { title: clip(p.title, 300), funder: clip(p.leadFunder ?? '', 80), status: clip(p.status ?? '', 20), kind: clip(p.grantCategory ?? '', 60), start: when(fund.start), end: when(fund.end),
        url: ref ? 'https://gtr.ukri.org/projects?ref=' + encodeURIComponent(ref) : 'https://gtr.ukri.org/project/' + encodeURIComponent(p.id ?? '') };
    }).filter((x: Row) => x.title) };
  }
  return null;
}
async function find(req: Request, u: URL): Promise<Response> {
  const what = u.searchParams.get('find') ?? '', q = (u.searchParams.get('q') ?? '').trim().slice(0, 160);
  if (!['datacite', 'doaj', 'gtr'].includes(what)) return json(req, 404, { error: 'There is nothing by that name to look in.' });
  if (q.length < 2) return json(req, 400, { error: 'Type something to look for.' });
  const k = what + ':' + q.toLowerCase(), old = kept.get(k), now = Date.now();
  if (old && now - old.at < 3600000) return json(req, 200, old.value);
  asked = asked.filter((t) => now - t < 60000);
  if (asked.length >= 90) return json(req, 429, { error: 'Too many searches at once. Try again in a minute.' });
  asked.push(now);
  try {
    const src = ((await rest('GET', 'sources?select=config,enabled&id=eq.' + what)) ?? [])[0] ?? {};
    if (src.enabled === false) return json(req, 404, { error: 'This search is switched off.' });
    const value = await lookup(what, q, src.config ?? {});
    if (kept.size > 400) kept.clear();
    kept.set(k, { at: now, value });
    return json(req, 200, value);
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    console.error(JSON.stringify({ find: what, failed: why }));
    return json(req, /answered 404/.test(why) ? 404 : 502, { error: /answered 404/.test(why) ? 'Nothing was found for that.' : 'That could not be looked up just now. Try again in a moment.' });
  }
}

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: headers(req, 'text/plain') });
  if (!PROJECT || !ownKey()) return json(req, 500, { error: 'The function has not been given the project it belongs to.' });
  const u = new URL(req.url);
  if (req.method === 'GET' && u.searchParams.has('find')) return await find(req, u);
  if (req.method === 'GET') {
    const rows: Row[] = await rest('GET', 'sources?select=name,enabled,fills,ok_at,rows,note&order=name') ?? [];
    const lines = rows.map((s) => s.name + ': ' + (!s.enabled ? 'switched off' : s.fills === 'lookup' ? 'searched when a page asks' : s.ok_at ? 'last read ' + say(s.ok_at) + (s.rows ? ', ' + s.rows + ' entries' : '') : 'not read yet') + (s.note ? ' (' + s.note + ')' : ''));
    return new Response(['The Grove reads these sources.', ''].concat(lines).join('\n') + '\n', { status: 200, headers: headers(req, 'text/plain; charset=utf-8') });
  }
  if (req.method !== 'POST') return json(req, 405, { error: 'That is not something this address does.' });
  const body = await req.json().catch(() => ({})), id = String(body?.run ?? '');
  if (!/^[a-z0-9_]{2,40}$/.test(id)) return json(req, 400, { error: 'Say which source to read.' });
  const forced = (req.headers.get('authorization') ?? '') === 'Bearer ' + ownKey();
  const work = run(id, forced), runtime = (globalThis as any).EdgeRuntime;
  // On the project the reading carries on after the answer has gone, because some sources take a minute.
  if (runtime?.waitUntil && !body?.wait) { runtime.waitUntil(work); return json(req, 202, { source: id, started: true }); }
  return json(req, 200, await work);
}

// A test that only wants the readers sets SOURCES_TEST, and no server is started.
if (!Deno.env.get('SOURCES_TEST')) {
  Deno.serve(async (req: Request) => {
    try {
      return await handle(req);
    } catch (e) {
      console.error('sources: unexpected', e);
      return json(req, 500, { error: 'Something went wrong on the way. Try again.' });
    }
  });
}
