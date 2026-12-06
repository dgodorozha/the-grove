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
  if (!r.ok) {
    const e: any = new Error(host(url) + ' answered ' + r.status);
    e.at = url.replace(/^https?:\/\/[^/]+/, '').slice(0, 200); e.said = clip(untag(await r.text().catch(() => '')), 200);
    throw e;
  }
  return r;
}
const saidBy = (e: unknown) => ({ at: (e as any)?.at ?? '', said: (e as any)?.said ?? '' });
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
const licenceOf = (v: unknown) => { const l = String(v ?? '').trim().replace(/-/g, ' '); return /^(other|unknown)?$/i.test(l) ? '' : /^(cc|mit|bsd|gpl|lgpl|agpl|odc|odbl|pddl|mpl|epl|osl|ecl|afl|isc|wtfpl)/i.test(l) ? l.toUpperCase() : l.replace(/^./, (x) => x.toUpperCase()); };
const web = (u: unknown) => { const s = String(u ?? '').trim(); return /^https?:\/\/[^\s<>"]+$/i.test(s) && s.length <= 600 ? s : ''; };
function h36(s: string): string {
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619) >>> 0; b = Math.imul(b + s.charCodeAt(i), 2246822519) >>> 0; b ^= b >>> 13; }
  return a.toString(36) + (b >>> 0).toString(36);
}
const SHORT: Record<string, string> = { ccf_deadlines: 'ccf', hf_deadlines: 'hfd', ukri: 'ukri', grants_gov: 'usg', eu_portal: 'eu', jobs_ac_uk: 'jobs', arxiv: 'arx', hf_datasets: 'hfh', openalex_journals: 'jnl', inspire_jobs: 'insj' };
// The id of a row that came from a source: the same every time, so a second reading updates the row it made before.
function rid(source: string, key: string): string {
  const s = key.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return 'x_' + (SHORT[source] ?? source.replace(/[^a-z0-9]/g, '').slice(0, 8)) + '_' + (s && s.length <= 40 ? s : h36(key));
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
  const s = String(name ?? '').split(',')[0].replace(/^\s*(?:ACM|IEEE(?:\/CVF)?|USENIX|IACR)[\s/]+(?=\S)/i, '').toLowerCase().replace(/\b(19|20)\d\d\b/g, ' ').replace(/[-'’ ]\d\d\b/g, ' ').replace(/[^a-z0-9]+/g, '').replace(/^(.*?[a-z])(?:19|20)\d\d$/, '$1').replace(/^(.*?[a-z])\d\d$/, '$1');
  return ALIAS[s] ?? s;
}
function yearOf(c: Row): number {
  const m = /\b(20\d\d)\b/.exec(c.name ?? '') ?? /^(20\d\d)-/.exec(c.start ?? '');
  if (m) return Number(m[1]);
  const s = /[-'’ ](\d\d)\b/.exec(c.name ?? '') ?? /(\d\d)(?:_[a-z]+)?$/.exec(c.id ?? '');
  return s ? 2000 + Number(s[1]) : 0;
}
// What one list finds already there: everything The Grove or a member lists, and what the lists whose names come
// before its own have. The order is fixed, so two lists that hold the same conference never both give way on the
// same night and both lose it: the one that comes first keeps it, whichever of them is read first.
async function listed(id: string): Promise<Set<string>> {
  const rows: Row[] = [];
  for (let from = 0; from < 20000; from += 1000) {   // the API gives a thousand rows in one answer and no more
    const part: Row[] = await rest('GET', 'conferences?select=id,name,start,source,source_key&order=id&limit=1000&offset=' + from) ?? [];
    rows.push(...part);
    if (part.length < 1000) break;
  }
  const taken = new Set<string>();
  rows.filter((c) => !c.source || c.source < id).forEach((c) => {
    taken.add(stem(c.name) + ':' + yearOf(c));
    if (c.source && c.source_key) taken.add(stem(c.source_key) + ':' + yearOf(c));   // the name the source itself files it under
  });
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
  return { table: 'conferences', rows: ccfRows(all, cfg, await listed('ccf_deadlines'), today()) };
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
  return { table: 'conferences', rows: hfRows(entries, await listed('hf_deadlines'), today()) };
}

// ---- Funding calls: UKRI, Grants.gov, the EU portal -----------------------------------------------------------------

// A call or a post that names a fellowship is listed with the fellowships, whatever else its source calls it.
const kindOf = (title: unknown, other: string) => /\bfellowships?\b/i.test(String(title ?? '')) ? 'fellowship' : other;
const UKRI_LABELS = ['Opportunity status', 'Funders', 'Co-funders', 'Funding type', 'Total fund', 'Maximum award', 'Minimum award', 'Award range', 'Award', 'Publication date', 'Opening date', 'Closing date'];
const UKRI_AREAS: [RegExp, string][] = [[/AHRC|Arts and Humanities/i, 'Arts and humanities'], [/BBSRC|Biotechnology/i, 'Biosciences'], [/EPSRC|Engineering and Physical/i, 'Engineering and physical sciences'],
  [/ESRC|Economic and Social/i, 'Social sciences'], [/MRC|Medical Research/i, 'Medicine and health'], [/NERC|Natural Environment/i, 'Environmental science'], [/STFC|Science and Technology Facilities/i, 'Physics and astronomy'],
  [/Innovate UK/i, 'Innovation and business'], [/Research England/i, 'Higher education']];
// The area of a call: that of the council named first, which leads it. One that three or more councils fund between
// them, or that UKRI runs itself, is for every field.
function ukriArea(funders: string): string {
  const each = funders.split(',').map((f) => (UKRI_AREAS.find((a) => a[0].test(f)) ?? [null, ''])[1]);
  const lead = each[0] ?? '', all = new Set(each.filter(Boolean));
  return lead && all.size <= 2 ? lead : 'All fields';
}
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
    const funders = label(text, 'Funders').replace(/\s+,/g, ','), type = label(text, 'Funding type'), fund = label(text, 'Total fund'), fixed = (/(?:^|\s)Award:\s*(£[\d,.]+(?: (?:million|billion))?)/.exec(text) ?? [])[1] ?? '';
    const opens = dayIn(label(text, 'Opening date')), closes = dayIn(label(text, 'Closing date'));
    const money = label(text, 'Maximum award') ? 'Up to ' + label(text, 'Maximum award') : label(text, 'Award range') ? label(text, 'Award range') : fixed ? 'Award ' + fixed : fund ? 'Total fund ' + fund : '';
    return { kind: /fellowship/i.test(type + ' ' + k.title) ? 'fellowship' : 'grant', area: ukriArea(funders), title: clip(k.title, 300), funder: clip(funders || 'UK Research and Innovation', 200),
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
    return slug ? { kind: 'grant', area: ukriArea(funders), title: clip(untag(tagOf(x, 'title')), 300), funder: clip(funders || 'UK Research and Innovation', 200),
      about: clip(untag(tagOf(x, 'description')), 400), detail: '', place: 'United Kingdom', closes: null, url: link, source_key: slug } : null;
  }).filter(Boolean) as Row[];
  return { table: 'opportunities', rows: feed, note: 'read from the feed, which carries no closing dates' };
}

const US_AREAS: Record<string, string> = { ST: 'Science and technology', ED: 'Education', HU: 'Arts and humanities', HL: 'Medicine and health', AR: 'Arts and humanities', ENV: 'Environmental science' };
// An agency files one call under several categories, so the agency says more about the field than the category does.
const US_AGENCIES: [RegExp, string][] = [[/Health|Disease|Medic|Food and Drug/i, 'Medicine and health'], [/Humanities|Endowment for the Arts|Museum|Librar/i, 'Arts and humanities'],
  [/Science Foundation|Aeronautics|NASA|Geological|Energy|Standards and Technology|Oceanic|NOAA/i, 'Science and technology'], [/Department of Education|Education Sciences/i, 'Education']];
// A closing date years away stands for no closing date.
const farOff = () => new Date(Date.now() + 5 * 365 * 86400000).toISOString().slice(0, 10);
async function grants_gov(cfg: Row): Promise<Found> {
  const rows: Row[] = [], seen = new Set<string>();
  // Each category in turn, and then the calls that name a fellowship, whatever category they are filed under.
  const asks: Row[] = (cfg.categories ?? ['HL', 'HU', 'ED', 'ST']).map((code: string) => ({ code, rows: cfg.rows ?? 25, keyword: '' }));
  if (cfg.fellowships !== 0) asks.push({ code: '', rows: cfg.fellowships ?? 60, keyword: 'fellowship' });
  for (const q of asks) {
    const d = await askJSON(cfg.url ?? 'https://api.grants.gov/v1/api/search2', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows: q.rows, keyword: q.keyword, oppStatuses: 'posted', fundingCategories: q.code, sortBy: 'openDate|desc' }) });
    for (const o of (d?.data?.oppHits ?? [])) {
      const id = String(o.id ?? ''), day = dayIn(String(o.closeDate ?? '')), closes = day && day > farOff() ? null : day, title = decode(String(o.title ?? '')), kind = kindOf(title, 'grant');
      if (!id || !title || seen.has(id) || (closes && closes < today()) || (q.keyword && kind !== 'fellowship')) continue;
      seen.add(id);
      const agency = decode(String(o.agencyName ?? o.agency ?? o.agencyCode ?? 'United States government'));
      rows.push({ kind, area: (US_AGENCIES.find((a) => a[0].test(agency)) ?? [null, US_AREAS[q.code] ?? 'All fields'])[1], title: clip(title, 300), funder: clip(agency, 200), about: '',
        detail: clip([o.number ? 'Number ' + o.number : '', dayIn(String(o.openDate ?? '')) ? 'posted ' + say(dayIn(String(o.openDate))) : ''].filter(Boolean).join(', '), 200), place: 'United States', closes,
        url: 'https://www.grants.gov/search-results-detail/' + encodeURIComponent(id), source_key: id });
    }
    await pause(500);
  }
  return { table: 'opportunities', rows };
}

const one = (v: unknown) => String(Array.isArray(v) ? (v[0] ?? '') : (v ?? ''));
// The calls for proposals that are open or to come: the hundred that close soonest, and beside them the forty calls
// of cascade funding that do, counted apart so that neither crowds out the other. The portal still lists as open
// some hundreds of calls whose dates passed long ago, and it cannot be asked to leave them out. So it is asked for
// the latest closing date first, and read page by page until a page holds nothing that is still to close: every
// call with a date ahead has then been seen, and the soonest of them are kept. If the portal will not sort that way
// it is asked newest first, and the choice is made from the first few pages.
async function eu_portal(cfg: Row): Promise<Found> {
  const size = cfg.rows ?? 80, keep = cfg.keep ?? 100, base = (cfg.url ?? 'https://api.tech.ec.europa.eu/search-api/prod/rest/search') + '?apiKey=SEDIA&text=***&pageSize=' + size + '&pageNumber=';
  const page = async (n: number, sort: Row) => {
    const form = new FormData();
    form.append('query', new Blob([JSON.stringify(cfg.query ?? { bool: { must: [{ terms: { type: ['1', '2', '8'] } }, { terms: { status: ['31094501', '31094502'] } }] } })], { type: 'application/json' }));
    form.append('languages', new Blob(['["en"]'], { type: 'application/json' }));
    form.append('sort', new Blob([JSON.stringify(sort)], { type: 'application/json' }));
    return await askJSON(base + n, { method: 'POST', body: form });
  };
  let sort: Row = cfg.sort ?? { field: 'deadlineDate', order: 'DESC' }, total = 0, looked = 0, inOrder = String(sort.field) === 'deadlineDate' && String(sort.order) === 'DESC', before = '', all = false;
  const rows: Row[] = [], seen = new Set<string>(), most = cfg.pages ?? (inOrder ? 25 : 5);
  for (let n = 1; n <= most; n++) {
    let d: Row;
    try { d = await page(n, sort); } catch (e) {
      if (n > 1) break;
      if (cfg.sort) throw e;
      console.error(JSON.stringify({ source: 'eu_portal', sort, failed: e instanceof Error ? e.message : String(e), ...saidBy(e) }));
      sort = { field: 'startDate', order: 'DESC' }; inOrder = false; d = await page(n, sort);
    }
    const results: Row[] = d?.results ?? [];
    total = Number(d?.totalResults) || total; looked += results.length;
    let ahead = 0;
    for (const r of results) {
      const m = r.metadata ?? {}, topic = untag(one(m.title) || one(r.title) || one(r.summary)), call = untag(one(m.callTitle));
      // A call with several cut-off dates closes, for someone reading today, on the next of them.
      const dates = (Array.isArray(m.deadlineDate) ? m.deadlineDate : [m.deadlineDate]).map(dayOf).filter(Boolean).sort() as string[], closes = dates.find((x) => x >= today()) ?? null;
      if (dates.length) { const last = dates[dates.length - 1]; if (before && last > before) inOrder = false; before = last; }   // whether the portal did sort as it was asked
      if (closes) ahead++;
      // Cascade funding: a call that a project funded by the Commission holds itself. The portal files it under the
      // topic that funds the project, so its own name is the name of the call, and several can share one topic.
      const cascade = one(m.type) === '8' && !!call, key = cascade ? (one(r.reference) || one(m.identifier) + ' ' + call) : (one(m.identifier) || one(r.reference)), title = cascade ? call : topic;
      if (!key || !title || seen.has(key) || (dates.length && !closes) || /cancell?ed/i.test(one(m.identifier) + ' ' + title)) continue;
      seen.add(key);
      const opens = dayOf(one(m.startDate)), later = dates.filter((x) => closes && x > closes).slice(0, 3);
      rows.push({ kind: kindOf(title, 'grant'), area: cascade ? 'EU cascade funding' : 'European Union', title: clip(title, 300), funder: clip(cascade ? 'European Commission, cascade funding' + (topic ? ': ' + topic : '') : call ? 'European Commission: ' + call : 'European Commission', 200),
        about: one(m.descriptionByte) || one(r.summary),   // as it came: only the calls that are kept have theirs made plain, below
        detail: clip([one(m.identifier), opens && opens > today() ? 'opens ' + say(opens) : '', later.length ? 'later cut-off dates ' + later.map(say).join(' and ') : ''].filter(Boolean).join(', '), 200), place: 'European Union', closes,
        url: web(one(r.url)) && /topic-details|opportunities/.test(one(r.url)) ? one(r.url) : 'https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/topic-details/' + encodeURIComponent(one(m.identifier) || key), source_key: key });
    }
    if (results.length < size || (inOrder && !ahead)) { all = true; break; }
    await pause(400);
  }
  rows.sort((x, y) => String(x.closes ?? '9999').localeCompare(String(y.closes ?? '9999')));
  console.log(JSON.stringify({ source: 'eu_portal', asked: sort, inOrder, all, looked, of: total, usable: rows.length }));
  const chosen = rows.filter((r) => r.area === 'European Union').slice(0, keep).concat(rows.filter((r) => r.area !== 'European Union').slice(0, cfg.cascade ?? 40));
  // Said only when calls that close sooner may have been missed: the portal gave no order to stop by, or too many pages.
  return { table: 'opportunities', rows: chosen.map((r) => ({ ...r, about: clip(untag(r.about), 400) })), note: all || looked >= total ? '' : inOrder ? 'the portal lists more than could be read, so some that close sooner may be missing' : 'the portal would not sort by closing date, so these are the ' + chosen.length + ' that close soonest among the first ' + looked + ' it gave' };
}

// ---- Positions: jobs.ac.uk --------------------------------------------------------------------------------------

async function jobs_ac_uk(cfg: Row): Promise<Found> {
  const subjects: Record<string, string> = cfg.subjects ?? { 'agriculture-food-and-veterinary': 'Agriculture and veterinary science', 'architecture-building-and-planning': 'Architecture and planning', 'biological-sciences': 'Biosciences',
    'business-and-management-studies': 'Business and management', 'computer-sciences': 'Computer science', 'creative-arts-and-design': 'Arts and design', economics: 'Economics', 'education-studies-inc-tefl': 'Education',
    'engineering-and-technology': 'Engineering', 'health-and-medical': 'Medicine and health', 'historical-and-philosophical-studies': 'History and philosophy', 'information-management-and-librarianship': 'Libraries and information',
    'languages-literature-and-culture': 'Languages and literature', law: 'Law', 'mathematics-and-statistics': 'Mathematics and statistics', 'media-and-communications': 'Media and communication',
    'physical-and-environmental-sciences': 'Physical and environmental sciences', 'politics-and-government': 'Politics', psychology: 'Psychology', 'social-sciences-and-social-care': 'Social sciences', 'sport-and-leisure': 'Sport' };
  const rows: Row[] = [], seen = new Set<string>(), none: string[] = [];
  for (const slug of Object.keys(subjects)) {
    try {
      // The feed of a subject: at the address the site gives its feeds, or else the first that its page of feeds links to.
      let xml = await askText(String(cfg.feed ?? 'https://www.jobs.ac.uk/jobs/{slug}/?format=rss').replace('{slug}', slug)).catch(() => '');
      if (!/<item[\s>]/i.test(xml)) {
        const index = await askText((cfg.url ?? 'https://www.jobs.ac.uk/feeds/subject-areas/') + slug);
        const feed = (/href="([^"]+)"[^>]*>\s*(?:<[^>]+>\s*)*RSS Feed/i.exec(index) ?? /href="([^"]*(?:\.xml|format=rss|\/rss)[^"]*)"/i.exec(index) ?? [])[1];
        xml = feed ? await askText(new URL(decode(feed), 'https://www.jobs.ac.uk/').href) : '';
      }
      const items = pieces(xml, 'item');
      if (!items.length) none.push(slug);
      for (const x of items.slice(0, cfg.rows ?? 15)) {
        const link = web(untag(tagOf(x, 'link')) || untag(tagOf(x, 'guid'))), title = untag(tagOf(x, 'title'));
        if (!link || !title || seen.has(link)) continue;
        seen.add(link);
        const who = / - ([^-]+)$/.exec(title), post = who ? title.slice(0, who.index) : title;
        rows.push({ kind: kindOf(post, 'position'), area: subjects[slug], title: clip(post, 300), funder: clip(who ? who[1] : untag(tagOf(x, 'dc:creator')), 200), about: '', detail: '', place: '', closes: null,
          url: link, source_key: link.replace(/^https?:\/\/[^/]+/, '') });
      }
    } catch (e) {   // one subject that cannot be read does not stop the others
      none.push(slug); console.error(JSON.stringify({ source: 'jobs_ac_uk', subject: slug, failed: e instanceof Error ? e.message : String(e), ...saidBy(e) }));
    }
    await pause(600);
  }
  return { table: 'opportunities', rows, note: rows.length && none.length ? 'nothing could be read for ' + none.join(', ') : undefined };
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
    rows.push({ kind: 'Dataset', title: clip(id, 300), about: clip(untag(d.description ?? d.cardData?.pretty_name ?? '').replace(/^(Dataset (Card|Description|Summary)( for [^\s]+)?|Overview|Summary|Description)\s*:?\s+(?=[A-Z])/i, ''), 400), format: clip(formatOf(pick('format')), 120),
      size: clip(n(d.downloads) + ' downloads, ' + n(d.likes) + ' likes', 120), licence: clip(licenceOf(pick('license')), 60), year, url: 'https://huggingface.co/datasets/' + id, source_key: id });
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

// ---- Journals: the most cited in each field, from OpenAlex --------------------------------------------------------

// Each area is a field or a subfield of the classification OpenAlex uses (the number is its ASJC code), filed under one
// of five groups, with how many journals to list there. A journal belongs to the area most of its papers are in, so one
// that publishes across the sciences is listed once, where it publishes most.
const JOURNAL_AREAS: [string, number, string, string, number][] = [
  ['field', 27, 'Health sciences', 'Medicine', 14], ['field', 29, 'Health sciences', 'Nursing', 8], ['field', 36, 'Health sciences', 'Health professions', 8], ['field', 35, 'Health sciences', 'Dentistry', 8],
  ['field', 30, 'Health sciences', 'Pharmacology', 10], ['field', 34, 'Health sciences', 'Veterinary science', 8],
  ['field', 13, 'Life sciences', 'Biochemistry, genetics and molecular biology', 12], ['field', 11, 'Life sciences', 'Agricultural and biological sciences', 12], ['field', 24, 'Life sciences', 'Immunology and microbiology', 10],
  ['field', 28, 'Life sciences', 'Neuroscience', 10],
  ['field', 31, 'Physical sciences and engineering', 'Physics and astronomy', 12], ['field', 16, 'Physical sciences and engineering', 'Chemistry', 12], ['field', 25, 'Physical sciences and engineering', 'Materials science', 10],
  ['field', 26, 'Physical sciences and engineering', 'Mathematics', 12], ['field', 18, 'Physical sciences and engineering', 'Statistics and decision sciences', 10], ['field', 17, 'Physical sciences and engineering', 'Computer science', 12],
  ['field', 22, 'Physical sciences and engineering', 'Engineering', 12], ['field', 15, 'Physical sciences and engineering', 'Chemical engineering', 8], ['field', 21, 'Physical sciences and engineering', 'Energy', 8],
  ['field', 19, 'Physical sciences and engineering', 'Earth and planetary sciences', 10], ['field', 23, 'Physical sciences and engineering', 'Environmental science', 10],
  ['field', 20, 'Social sciences', 'Economics and finance', 12], ['field', 14, 'Social sciences', 'Business and management', 12], ['field', 32, 'Social sciences', 'Psychology', 12], ['subfield', 3308, 'Social sciences', 'Law', 12],
  ['subfield', 3304, 'Social sciences', 'Education', 12], ['subfield', 3320, 'Social sciences', 'Politics and international relations', 12], ['subfield', 3312, 'Social sciences', 'Sociology', 12],
  ['subfield', 3305, 'Social sciences', 'Geography and development', 10], ['subfield', 3310, 'Social sciences', 'Linguistics', 10], ['subfield', 3314, 'Social sciences', 'Anthropology', 8], ['subfield', 3315, 'Social sciences', 'Communication', 8],
  ['subfield', 1202, 'Arts and humanities', 'History', 12], ['subfield', 1211, 'Arts and humanities', 'Philosophy', 12], ['subfield', 1208, 'Arts and humanities', 'Literature', 10], ['subfield', 1212, 'Arts and humanities', 'Religious studies', 8],
  ['subfield', 1213, 'Arts and humanities', 'Visual and performing arts', 8], ['subfield', 1210, 'Arts and humanities', 'Music', 8], ['subfield', 1207, 'Arts and humanities', 'History and philosophy of science', 8],
  ['subfield', 1204, 'Arts and humanities', 'Archaeology', 8], ['subfield', 1205, 'Arts and humanities', 'Classics', 6]];
async function openalex_journals(cfg: Row): Promise<Found> {
  const key = (Deno.env.get('OPENALEX_KEY') ?? '').trim(), base = cfg.url ?? 'https://api.openalex.org';
  // A journal The Grove lists itself is not listed a second time.
  const own: Row[] = await rest('GET', 'opportunities?select=title&kind=eq.journal&source=is.null') ?? [];
  const plainName = (t: unknown) => same(String(t ?? '').replace(/\s*\([^)]*\)\s*$/, ''));   // 'Journal of X (JX)' is 'Journal of X'
  const taken = new Set(own.map((x) => plainName(x.title))), rows: Row[] = [], seen = new Set<string>(), none: string[] = [];
  const last = (v: unknown) => Number((/(\d+)$/.exec(String(v ?? '')) ?? [])[1] ?? 0);
  for (const [level, id, group, name, each] of (cfg.areas ?? JOURNAL_AREAS) as [string, number, string, string, number][]) {
    let list: Row[] = [], n = 0;
    try {
      list = (await askJSON(base + '/sources?filter=type:journal,topics.' + level + '.id:' + id + '&sort=summary_stats.h_index:desc&per_page=' + (cfg.rows ?? (level === 'field' ? 60 : 120)) +
        '&select=id,display_name,host_organization_name,homepage_url,is_oa,apc_usd,summary_stats,topics' + (key ? '&api_key=' + encodeURIComponent(key) : ''))).results ?? [];
    } catch (e) { console.error(JSON.stringify({ source: 'openalex_journals', area: name, failed: e instanceof Error ? e.message : String(e), ...saidBy(e) })); }
    for (const j of list) {
      const sid = String(j.id ?? '').replace(/^.*\//, ''), title = clip(j.display_name, 300), topics: Row[] = j.topics ?? [];
      if (!sid || !title || seen.has(sid) || taken.has(plainName(title))) continue;
      // Where most of its papers are: the field or subfield that the largest part of its leading topics belongs to.
      const share: Record<number, number> = {};
      for (const t of topics) { const at = last(t?.[level]?.id); if (at) share[at] = (share[at] ?? 0) + (Number(t.count) || 1); }
      if (Number(Object.keys(share).sort((a, b) => share[Number(b)] - share[Number(a)])[0]) !== id) continue;
      seen.add(sid);
      const fee = Number(j.apc_usd) > 0 ? Number(j.apc_usd).toLocaleString('en-GB') + ' US dollars' : '', h = Number(j.summary_stats?.h_index) || 0;
      rows.push({ kind: 'journal', area: group + ': ' + name, title, funder: clip(j.host_organization_name ?? '', 200), about: '',
        detail: clip([j.is_oa ? 'Open access' + (fee ? ', publication fee about ' + fee : '') : 'Subscription or hybrid' + (fee ? ', open access option about ' + fee : ''), h ? 'h index ' + h : ''].filter(Boolean).join('. '), 200),
        place: '', closes: null, url: web(j.homepage_url) || 'https://openalex.org/sources/' + sid, source_key: sid });
      if (++n >= each) break;
    }
    if (!n) none.push(name);
    await pause(300);
  }
  return { table: 'opportunities', rows, note: rows.length && none.length ? 'nothing was found for ' + none.join(', ') : undefined };
}

// ---- Conference lists of other fields, each read as its row in public.sources says ------------------------------
//
// A list is JSON, a calendar file, a feed or CSV. What to take from each one is written down once, below, and any
// word in the row's config replaces the same word here: a list that moves or changes shape is put right in the
// database, and a new list needs no change to this file. A row with fills 'conferences' and a config such as
// {"kind": "ical", "url": "https://example.org/meetings.ics", "field": "Linguistics"} is enough.
//
//   kind    json, ical, rss or csv            url     the address; {page}, {today} and {to} are filled in
//   urls    several addresses, each a string or {"url": .., "sub": "area"}
//   list    where the entries are in JSON     map     where each part of an entry is: a path such as a.b.0.c, a
//                                                     column number, a tag, a calendar property; a|b is a or else b
//   field   the discipline; map.sub gives an area within it, renamed by subs; areas places an entry by its words
//   only    {"at": .., "match": ".."} keeps the entries that match, and not leaves out those that do; skip leaves
//           out names that match
//   online  {"place": "Online", "least": 2} for a list whose entries with no place are held online: they are given
//           that as their place, and left out when they last fewer days than least (a talk and not a meeting)
//   keep    how many, soonest first (200)     longest how many days a meeting may last (21)

const TOPICS: [number, string][] = [[576, 'Epistemology'], [577, 'Metaphysics'], [639, 'Metaphysics and epistemology'], [578, 'Philosophy of mind'], [574, 'Philosophy of language'], [634, 'Logic'],
  [637, 'Philosophy of science'], [632, 'Philosophy of science'], [595, 'Philosophy of social science'], [599, 'Philosophy of cognitive science'], [635, 'Philosophy of computing and information'],
  [636, 'Philosophy of probability'], [602, 'Normative ethics'], [606, 'Metaethics'], [608, 'Applied ethics'], [613, 'Social and political philosophy'], [641, 'Value theory'], [604, 'Aesthetics'],
  [640, 'Philosophy of gender, race and sexuality'], [575, 'Philosophy of religion'], [572, 'Philosophy of action'], [590, 'Continental philosophy'], [581, 'Asian philosophy'], [628, 'History of philosophy']];
const LISTS: Record<string, Row> = {
  inspire: { kind: 'json', url: 'https://inspirehep.net/api/conferences?size=100&page={page}&start_date=upcoming&sort=dateasc&fields=titles,acronyms,opening_date,closing_date,addresses,urls,cnum,inspire_categories', size: 100, pages: 4,
    list: 'hits.hits', map: { name: 'metadata.acronyms.0|metadata.titles.0.title', full: 'metadata.titles.0.title', start: 'metadata.opening_date', end: 'metadata.closing_date',
      place: ['metadata.addresses.0.cities.0', 'metadata.addresses.0.country'], url: 'metadata.urls.0.value', key: 'metadata.cnum|id', sub: 'metadata.inspire_categories.0.term' },
    field: 'Physics', subs: { 'Experiment-HEP': 'Particle physics', 'Phenomenology-HEP': 'Particle physics', 'Theory-HEP': 'Particle physics', Lattice: 'Particle physics', 'Experiment-Nucl': 'Nuclear physics',
      'Theory-Nucl': 'Nuclear physics', 'Math and Math Physics': 'Mathematical physics', 'Gravitation and Cosmology': 'Gravitation and cosmology', 'Quantum Physics': 'Quantum physics', 'Condensed Matter': 'Condensed matter',
      Accelerators: 'Accelerators and instruments', Instrumentation: 'Accelerators and instruments', Computing: 'Computing and data', 'Data Analysis and Statistics': 'Computing and data', 'General Physics': '', Other: '' } },
  mathmeetings: { kind: 'json', url: 'https://mathmeetings.net/conferences.json', list: 'conferences',
    map: { name: 'title', start: 'start_date', end: 'end_date', place: ['city', 'country'], url: 'homepage', key: 'id', sub: 'tags.0.name' }, link: 'https://mathmeetings.net/conferences/view/{key}',
    subs: { 'gm.general-mathematics': '', 'ap.analysis-of-pdes': 'Analysis of PDEs', 'ca.classical-analysis-and-odes': 'Classical analysis and ODEs', 'kt.k-theory-and-homology': 'K-theory and homology' },
    field: 'Mathematics', skip: 'cancel+ed|postponed|\\bseminar\\b', not: { at: 'meeting_type', match: 'seminar|lecture series' } },
  philevents: { kind: 'csv', urls: TOPICS.map(([n, sub]) => ({ url: 'https://philevents.org/search/topic/' + n + '?format=csv', sub })), map: { key: 0, name: 1, place: 7, start: 22, end: 23 },
    only: { at: 3, match: '^conference' }, link: 'https://philevents.org/event/show/{key}', field: 'Philosophy', keep: 150, pause: 700, longest: 14, online: { place: 'Online', least: 2 } },
  econbiz: { kind: 'json', url: 'https://api.econbiz.de/v1/search?q=date:%5B{today}%20TO%20{to}%5D&ff=type:event&size=100&sort=date%20asc', list: 'hits.hits',
    map: { name: 'title', when: 'date.0', place: 'conference_place.0', url: 'identifier_url.0', key: 'id' }, place_after: ' - ', field: 'Economics and business', skip: 'cancel+ed|postponed|^(cfp|call for)\\b' },
  iupac: { kind: 'json', url: 'https://iupac.org/wp-json/tribe/events/v1/events?per_page=50&page={page}&start_date={today}', size: 50, pages: 3, list: 'events',
    map: { name: 'title', start: 'start_date', end: 'end_date', place: ['venue.city', 'venue.country'], url: 'website|url', key: 'id' }, field: 'Chemistry', skip: 'cancel+ed|postponed|\\bcourse\\b|^GWB\\d' },
  egu: { kind: 'ical', url: 'https://www.egu.eu/meetings/ical/', field: 'Earth sciences' },
  databio: { kind: 'json', url: 'https://raw.githubusercontent.com/databio/conferences/main/data/conferences.json', list: 'conferences', add_year: true,
    map: { name: 'name', full: 'full_name', start: 'start_date', end: 'end_date', place: 'location', url: 'link', key: ['name', 'year'], year: 'year', deadlines: 'deadlines' }, field: 'Biology: Computational biology' },
};

// What is at a path in an entry: 'a.b.0.c', or a column number in a row of CSV. 'a|b' is a, or b where a is empty.
function at(o: any, path: string | number): unknown {
  if (typeof path === 'number') return Array.isArray(o) ? o[path] : undefined;
  for (const alt of String(path).split('|')) {
    let v: any = o;
    for (const k of alt.split('.')) { if (v == null) break; v = v[k]; }
    if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) return v;
  }
  return undefined;
}
// Every day written in a piece of text, in the order written: '2027-01-03 - 2027-01-05', '20270103T090000Z',
// '14-12-2026 12:0 SGT' (day first, as PhilEvents writes) or '3 February 2027'.
export function daysIn(v: unknown): string[] {
  const t = String(v ?? '');
  let out = [...t.matchAll(/\b(\d{4})-(\d\d)-(\d\d)(?!\d)/g)].map((m) => iso(+m[1], +m[2], +m[3]));
  if (!out.length) out = [...t.matchAll(/\b(\d{4})(\d\d)(\d\d)(?:T\d{6}Z?)?\b/g)].map((m) => iso(+m[1], +m[2], +m[3]));
  if (!out.length) out = [...t.matchAll(/\b(\d{1,2})-(\d{1,2})-(\d{4})\b/g)].map((m) => iso(+m[3], +m[2], +m[1]));
  if (!out.length) out = [dayIn(t)];
  return out.filter(Boolean) as string[];
}
const dayBefore = (d: string) => new Date(Date.parse(d + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
// The events of a calendar file, each as its properties. Lines that were folded are joined first.
export function icalEvents(text: string): Row[] {
  const out: Row[] = [];
  let cur: Row | null = null;
  for (const line of text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n')) {
    if (/^BEGIN:VEVENT\s*$/i.test(line)) cur = {};
    else if (/^END:VEVENT\s*$/i.test(line)) { if (cur) out.push(cur); cur = null; }
    else if (cur) {
      const m = /^([A-Za-z-]+)((?:;[^:]*)?):(.*)$/.exec(line);
      if (!m) continue;
      const name = m[1].toUpperCase(), value = m[3].replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
      if (name in cur) continue;
      cur[name] = value;
      // A day with no time of day: the calendar gives the day after the last one as the end.
      if (name === 'DTEND' && (/VALUE=DATE(?!-)/i.test(m[2]) || /^\d{8}$/.test(value))) cur.ALLDAY = true;
    }
  }
  return out;
}
// The rows of a CSV file. A cell in quotes can hold commas, line breaks and doubled quotes.
export function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const tidy = (s: unknown) => decode(String(s ?? '')).replace(/\s*[–—]\s*/g, ' - ').replace(/\s+/g, ' ').trim();

// The entries of a list as its config describes it, and how a part of one entry is read.
async function entriesOf(id: string, cfg: Row, usual: Row) {
  const now = today(), far = new Date(Date.now() + (cfg.ahead ?? 730) * 86400000).toISOString().slice(0, 10);
  const fill = (s: string, page = 1) => s.replace(/\{page\}/g, String(page)).replace(/\{today\}/g, now).replace(/\{to\}/g, far);
  const targets: Row[] = (cfg.urls ?? [cfg.url]).map((u: unknown) => typeof u === 'string' ? { url: u } : u).filter((u: Row) => u && u.url);
  if (!targets.length || !['json', 'ical', 'rss', 'csv'].includes(cfg.kind)) throw new Error('the config of this source gives no address, or a kind of list that is not json, ical, rss or csv');
  const map: Row = { ...usual, ...(cfg.map ?? {}) };
  const read = (o: any, spec: unknown): string => {
    if (spec == null || spec === '') return '';
    if (Array.isArray(spec)) return spec.map((p) => read(o, p)).filter(Boolean).join(', ');
    if (cfg.kind === 'rss') { for (const tag of String(spec).split('|')) { const v = plain(tagOf(o, tag)); if (v) return v; } return ''; }
    if (cfg.kind === 'ical') { for (const k of String(spec).split('|')) { if (o[k.toUpperCase()]) return String(o[k.toUpperCase()]); } return ''; }
    const v = at(o, spec as string | number);
    return v == null ? '' : typeof v !== 'object' ? String(v) : Array.isArray(v) && v.length && typeof v[0] !== 'object' ? String(v[0]) : '';
  };
  const entries: { o: any; sub: string }[] = [];
  for (const t of targets) {
    const paged = /\{page\}/.test(t.url);
    for (let page = 1; page <= (paged ? (cfg.pages ?? 3) : 1); page++) {
      let got: any[] = [];
      try {
        const url = cfg.sparql ? fill(t.url) + '?format=json&query=' + encodeURIComponent(fill(cfg.sparql)) : fill(t.url, page);
        if (cfg.kind === 'json') { const d = await askJSON(url), l = cfg.list ? at(d, cfg.list) : d; got = Array.isArray(l) ? l : []; }
        else if (cfg.kind === 'ical') got = icalEvents(await askText(url));
        else if (cfg.kind === 'csv') got = csvRows(await askText(url)).slice(cfg.header ? 1 : 0);
        else { const xml = await askText(url); got = pieces(xml, /<entry[\s>]/i.test(xml) && !/<item[\s>]/i.test(xml) ? 'entry' : 'item'); }
      } catch (e) {
        if (targets.length === 1 && page === 1) throw e;   // one address of several that fails does not stop the others
        console.error(JSON.stringify({ source: id, failed: e instanceof Error ? e.message : String(e), ...saidBy(e) }));
        break;
      }
      got.forEach((o) => entries.push({ o, sub: String(t.sub ?? '') }));
      if (!paged || got.length < (cfg.size ?? 1)) break;
      await pause(cfg.pause ?? 400);
    }
    if (targets.length > 1) await pause(cfg.pause ?? 400);
  }
  // A trial reading that is asked to shows the first entry as the list gives it, to write its map from.
  if (cfg.dry && cfg.peek) console.log(JSON.stringify({ source: id, entries: entries.length, peek: clip(JSON.stringify(entries[0]?.o ?? null), 1800) }));
  return { now, far, map, read, entries };
}

async function listOf(id: string, cfg: Row): Promise<Found> {
  const { now, far, map, read, entries } = await entriesOf(id, cfg, cfg.kind === 'ical' ? { name: 'SUMMARY', start: 'DTSTART', end: 'DTEND', place: 'LOCATION', url: 'URL', key: 'UID' } : cfg.kind === 'rss' ? { name: 'title', url: 'link', key: 'guid|link', when: 'description' } : {});
  const taken = await listed(id), seen = new Set<string>(), rows: Row[] = [];
  const only = cfg.only ? new RegExp(String(cfg.only.match), 'i') : null, not = cfg.not ? new RegExp(String(cfg.not.match), 'i') : null;
  const skip = new RegExp(cfg.skip ?? 'cancel+ed|postponed', 'i'), pattern = cfg.pattern ? new RegExp(cfg.pattern) : null;
  const areas: [RegExp, string][] = (cfg.areas ?? []).map((a: string[]) => [new RegExp(a[0], 'i'), a[1]]);
  for (const { o, sub } of entries) {
    if ((only && !only.test(read(o, cfg.only.at))) || (not && not.test(read(o, cfg.not.at)))) continue;
    let name = tidy(read(o, map.name));
    const key = read(o, map.key) || name;
    if (!name || seen.has(key) || skip.test(name)) continue;
    // When it is: its own first and last day, or every day written in one piece of text, or the parts a pattern names.
    const whole = map.when ? read(o, map.when) : '', g: Row = pattern ? (pattern.exec(whole)?.groups ?? {}) : {};
    const first = daysIn(g.start ?? (map.start != null ? read(o, map.start) : whole)), last = daysIn(g.end ?? (map.end != null ? read(o, map.end) : whole));
    const start = first[0] ?? null;
    let end = last.length ? last[last.length - 1] : start;
    if (!start) continue;
    if (cfg.kind === 'ical' && o.ALLDAY && end && end > start) end = dayBefore(end);
    if (!end || end < start) end = start;
    if (end < now || start > far || (Date.parse(end) - Date.parse(start)) / 86400000 > (cfg.longest ?? 21)) continue;   // over, too far off, or a whole term and not a meeting
    const year = start.slice(0, 4);
    if (cfg.add_year && !/\b(19|20)\d\d\b/.test(name)) name += ' ' + (read(o, map.year) || year);
    // Not what another list already has, and not twice from this one: a list can file one meeting under two numbers.
    const twin = same(name).length > 3 ? same(name) + ':' + start : key;
    if (taken.has(stem(name) + ':' + year) || seen.has(twin)) continue;
    seen.add(key); seen.add(twin);
    let full = tidy(read(o, map.full));
    if (same(full) === same(name) || same(full) === same(name.replace(/\s*\b(19|20)\d\d$/, ''))) full = '';
    // Where it belongs: the discipline of the list, and within it the area the entry names; or, for a list of
    // every kind, the first discipline whose words the entry uses.
    // A tag such as 'nt.number-theory' reads as 'Number theory'.
    const subject = tidy(read(o, map.sub)) || sub, renamed = cfg.subs?.[subject], placed = areas.find((a) => a[0].test(subject + ' ' + name));
    const area = renamed ?? (/^[a-z0-9]+(?:[.-][a-z0-9]+)+$/.test(subject) ? subject.slice(subject.indexOf('.') + 1).replace(/-/g, ' ').replace(/^./, (x) => x.toUpperCase()) : subject);
    const field = areas.length ? (placed ? placed[1] : (cfg.field ?? '')) : (cfg.field && area && !String(cfg.field).includes(':') ? cfg.field + ': ' + area : (cfg.field ?? area));
    let place = tidy(g.place ?? read(o, map.place));
    if (cfg.place_after && place.includes(cfg.place_after)) place = place.slice(place.lastIndexOf(cfg.place_after) + String(cfg.place_after).length);
    place = place.replace(/\s*;\s*/g, ', ').split(/\s*,\s*/).filter((p, i, a) => p && a.indexOf(p) === i).join(', ');   // 'Singapore, Singapore' says it once
    if (!place && cfg.online) { if ((Date.parse(end) - Date.parse(start)) / 86400000 + 1 < (cfg.online.least ?? 1)) continue; place = String(cfg.online.place ?? 'Online'); }
    const dl: Row[] = map.deadlines ? ((at(o, map.deadlines) as Row[] | undefined) ?? []).filter((x) => x && dayOf(x.date)) : [];
    const due = dl.filter((x) => /paper|abstract|submission|poster|proposal/i.test(String(x.name))).map((x) => dayOf(x.date) as string).sort().pop() ?? null;
    rows.push({ name: clip(name, 120), full: clip(full, 300), field: clip(field, 80), start, end, place: clip(place, 200),
      url: web(read(o, map.url)) || (cfg.link ? String(cfg.link).replace('{key}', encodeURIComponent(key)) : ''),
      deadline: clip(dl.map((x) => String(x.name).trim() + ' ' + say(dayOf(x.date))).join(', '), 300), due, source_key: key });
  }
  rows.sort((x, y) => String(x.start).localeCompare(String(y.start)));
  return { table: 'conferences', rows: rows.slice(0, cfg.keep ?? 200) };
}

// ---- Lists of positions, fellowships and calls, each read as its row in public.sources says --------------------
//
// A source that fills opportunities and has no reader of its own is such a list. The words are those of a list of
// conferences, and these besides:
//
//   as      what each entry is: position (the usual), fellowship, grant or journal; kinds, a list of ["words", "kind"],
//           makes an entry something else where its title or its type has those words
//   map     title, by (the employer or funder), about, detail, place, closes, url, key, sub (the area), type
//   area    the area of an entry that names none; areas places an entry by its words; names puts a word of the
//           list's own into plain words

const OPPS: Record<string, Row> = {
  inspire_jobs: { kind: 'json', url: 'https://inspirehep.net/api/jobs?size=100&page={page}&sort=mostrecent&status=open&fields=position,institutions,ranks,regions,deadline_date,urls,arxiv_categories,status', size: 100, pages: 3,
    list: 'hits.hits', only: { at: 'metadata.status', match: '^open$' }, link: 'https://inspirehep.net/jobs/{key}', keep: 200,
    map: { title: 'metadata.position', by: 'metadata.institutions.0.value', detail: 'metadata.ranks.0', place: 'metadata.regions.0', closes: 'metadata.deadline_date', url: 'metadata.urls.0.value', key: 'id', sub: 'metadata.arxiv_categories.0', type: 'metadata.ranks.0' },
    as: 'position', kinds: [['\\bfellowships?\\b', 'fellowship']], drop: '\\s*\\(main\\)$', area: 'Physics and astronomy', areas: [['^(math(?!-ph)|stat)', 'Mathematics and statistics'], ['^cs\\b', 'Computer science']],
    names: { POSTDOC: 'Postdoctoral', PHD: 'PhD', JUNIOR: 'Junior faculty', SENIOR: 'Senior faculty', STAFF: 'Staff', VISITOR: 'Visiting', MASTER: 'Master', UNDERGRADUATE: 'Undergraduate', OTHER: '' } },
};
async function oppsOf(id: string, cfg: Row): Promise<Found> {
  const { now, map, read, entries } = await entriesOf(id, cfg, cfg.kind === 'rss' ? { title: 'title', url: 'link', key: 'guid|link' } : cfg.kind === 'ical' ? { title: 'SUMMARY', closes: 'DTSTART', place: 'LOCATION', url: 'URL', key: 'UID' } : {});
  const only = cfg.only ? new RegExp(String(cfg.only.match), 'i') : null, not = cfg.not ? new RegExp(String(cfg.not.match), 'i') : null, skip = new RegExp(cfg.skip ?? 'cancel+ed|withdrawn', 'i');
  const kinds: [RegExp, string][] = (cfg.kinds ?? []).map((k: string[]) => [new RegExp(k[0], 'i'), k[1]]), areas: [RegExp, string][] = (cfg.areas ?? []).map((a: string[]) => [new RegExp(a[0], 'i'), a[1]]);
  const named = (v: string) => String(cfg.names?.[v] ?? v), part = (o: any, spec: unknown) => (Array.isArray(spec) ? spec : [spec]).map((p) => named(tidy(read(o, p)))).filter(Boolean).join(', ');
  const drop = cfg.drop ? new RegExp(String(cfg.drop), 'gi') : null;   // what a list adds to the name of an employer and nobody needs
  const seen = new Set<string>(), rows: Row[] = [];
  for (const { o, sub } of entries) {
    if ((only && !only.test(read(o, cfg.only.at))) || (not && not.test(read(o, cfg.not.at)))) continue;
    const title = tidy(read(o, map.title)), key = read(o, map.key) || title;
    if (!title || seen.has(key) || skip.test(title)) continue;
    const closes = map.closes ? (daysIn(read(o, map.closes))[0] ?? null) : null;
    if (closes && closes < now) continue;   // closed already
    seen.add(key);
    const subject = named(tidy(read(o, map.sub)) || sub), placed = areas.find((a) => a[0].test(subject + ' ' + title)), kind = (kinds.find((k) => k[0].test(title + ' ' + read(o, map.type))) ?? [null, cfg.as ?? 'position'])[1];
    rows.push({ kind, area: clip(placed ? placed[1] : areas.length ? (cfg.area ?? '') : (subject || cfg.area || ''), 80), title: clip(title, 300), funder: clip(drop ? part(o, map.by).replace(drop, '').trim() : part(o, map.by), 200), about: clip(untag(read(o, map.about)), 400),
      detail: clip(part(o, map.detail), 200), place: clip(part(o, map.place) || String(cfg.place ?? ''), 200), closes,
      url: web(read(o, map.url)) || (cfg.link ? String(cfg.link).replace('{key}', encodeURIComponent(key)) : ''), source_key: key });
  }
  return { table: 'opportunities', rows: rows.slice(0, cfg.keep ?? 100) };
}

// ---- Reading a source and writing what it found -------------------------------------------------------------------

const READERS: Record<string, (cfg: Row) => Promise<Found>> = { ccf_deadlines, hf_deadlines, ukri, grants_gov, eu_portal, jobs_ac_uk, arxiv, hf_datasets, openalex, openalex_journals };
// A source that changes slowly is read every so many days, however often it is asked for.
const EVERY: Record<string, number> = { openalex_journals: 7 };

async function run(id: string, forced: boolean): Promise<Row> {
  const src: Row | undefined = ((await rest('GET', 'sources?select=id,enabled,fills,ran_at,ok_at,rows,config&id=eq.' + id)) ?? [])[0];
  // A source with no reader of its own is a list read as its config says, over what is written down for it above:
  // a list of conferences, or of positions, fellowships and calls where the source fills opportunities.
  const cfg: Row = { ...(LISTS[id] ?? OPPS[id] ?? {}), ...(src?.config ?? {}) }, every = Number(cfg.every ?? EVERY[id] ?? 0);
  const reader = READERS[id] ?? (cfg.kind ? (c: Row) => src?.fills === 'opportunities' ? oppsOf(id, c) : listOf(id, c) : undefined);
  if (!reader || !src) return { source: id, done: false, why: 'There is no such source.' };
  if (!src.enabled) return { source: id, done: false, why: 'This source is switched off.' };
  if (!forced && src.ran_at && Date.now() - Date.parse(src.ran_at) < GAP_HOURS * 3600000) return { source: id, done: false, why: 'This source was read less than ' + GAP_HOURS + ' hours ago.' };
  if (!forced && every && src.ok_at && Date.now() - Date.parse(src.ok_at) < every * 86400000 - 2 * 3600000) return { source: id, done: false, why: 'This source is read every ' + every + ' days.' };
  const started = new Date().toISOString(), mark = (patch: Row) => rest('PATCH', 'sources?id=eq.' + id, patch, 'return=minimal');
  await mark({ ran_at: started });
  try {
    const found = await reader(cfg);
    // A trial reading: what would be written is put in the log, and nothing is written.
    if (cfg.dry) {
      console.log(JSON.stringify({ source: id, trial: true, rows: found.rows.length, note: found.note ?? '', first: found.rows.slice(0, 6) }));
      await mark({ ran_at: null, note: 'a trial reading found ' + found.rows.length + ' and wrote nothing' });
      return { source: id, done: true, trial: true, rows: found.rows.length, first: found.rows.slice(0, 6) };
    }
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
    console.error(JSON.stringify({ source: id, failed: why, ...saidBy(e) }));
    await mark({ note: 'Could not be read: ' + why }).catch(() => {});
    return { source: id, done: false, why };
  }
}

// ---- Looking something up for a page -------------------------------------------------------------------------------

const regions = (() => { try { return new Intl.DisplayNames(['en-GB'], { type: 'region' }); } catch (_e) { return null; } })();
function countryOf(code: unknown): string {
  const c = String(code ?? '').trim();
  if (!/^[A-Za-z]{2}$/.test(c)) return clip(c, 60);
  try { return regions?.of(c.toUpperCase()) ?? c.toUpperCase(); } catch (_e) { return c.toUpperCase(); }
}
const kept = new Map<string, { at: number; value: unknown }>();
let asked: number[] = [];
function dataciteItem(d: Row): Row {
  const a = d.attributes ?? {}, desc = (a.descriptions ?? []).find((x: Row) => x.descriptionType === 'Abstract') ?? (a.descriptions ?? [])[0] ?? {}, rights = (a.rightsList ?? [])[0] ?? {};
  const doi = String(a.doi ?? d.id ?? ''), people: string[] = (a.creators ?? []).map((c: Row) => c.name).filter(Boolean), type = String(a.types?.resourceTypeGeneral ?? '');
  return { doi, title: clip(untag((a.titles ?? [])[0]?.title ?? ''), 300), about: clip(untag(desc.description ?? ''), 1500), year: Number(a.publicationYear) || null,
    licence: clip(rights.rightsIdentifier ? licenceOf(rights.rightsIdentifier) : (rights.rights ?? ''), 60), format: clip(formatOf((a.formats ?? [])[0]), 120), size: clip((a.sizes ?? [])[0] ?? '', 120),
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
      return { title: clip(b.title, 300), publisher: clip(b.publisher?.name ?? '', 200), country: countryOf(b.publisher?.country), subjects: (b.subject ?? []).map((s: Row) => clip(s.term, 80)).filter(Boolean).slice(0, 3),
        fees: apc.has_apc === false ? 'No publication fees' : top ? 'Fees up to ' + Number(top.price).toLocaleString('en-GB') + ' ' + (top.currency ?? '') : apc.has_apc ? 'Charges publication fees' : '',
        licence: clip((b.license ?? []).map((l: Row) => l.type).filter(Boolean).join(', '), 60), url: web(b.ref?.journal) || (issn ? 'https://doaj.org/toc/' + issn : ''), doaj: issn ? 'https://doaj.org/toc/' + issn : '' };
    }).filter((x: Row) => x.title) };
  }
  if (what === 'gtr') {
    const base = cfg.url ?? 'https://gtr.ukri.org/gtr/api', accept = { headers: { Accept: cfg.accept ?? 'application/vnd.rcuk.gtr.json-v7' } }, size = Math.min(100, Math.max(10, Number(cfg.rows) || 100));
    // Each way of asking is tried in turn, and one that is refused is written to the log with what the service said.
    const first = async (paths: string[]): Promise<Row> => {
      let last: unknown = new Error('gtr.ukri.org gave no answer');
      for (const path of paths) {
        try { return await askJSON(base + path, accept); } catch (e) { last = e; console.error(JSON.stringify({ find: 'gtr', failed: e instanceof Error ? e.message : String(e), ...saidBy(e) })); }
      }
      throw last;
    };
    const name = encodeURIComponent(q), found = await first(['/organisations?q=' + encodeURIComponent('"' + q + '"') + '&f=org.n&s=10', '/organisations?q=' + name + '&f=org.n&s=10', '/organisations?q=' + name + '&s=10', '/organisations?q=' + name]);
    const orgs: Row[] = found.organisation ?? [];
    const org = orgs.find((o: Row) => same(o.name) === same(q)) ?? orgs.find((o: Row) => same(o.name).startsWith(same(q))) ?? orgs.find((o: Row) => same(o.name).includes(same(q))) ?? orgs[0];
    if (!org) return { results: [], ...(cfg.shape ? { shape: Object.keys(found) } : {}) };
    const at = '/organisations/' + encodeURIComponent(org.id) + '/projects', d = await first([at + '?s=' + size + '&sf=pro.sd&so=D', at + '?s=' + size, at]);
    // The service gives an organisation's projects in no order that helps, so of the hundred it gives, the most
    // recently started are shown.
    const projects: Row[] = (d.project ?? []).map((p: Row) => {
      const ref = ((p.identifiers?.identifier ?? [])[0] ?? {}).value ?? '', when = (ms: unknown) => Number(ms) > 0 ? new Date(Number(ms)).toISOString().slice(0, 10) : '';
      const fund = (p.links?.link ?? []).find((l: Row) => l.rel === 'FUND') ?? {};
      return { title: clip(decode(String(p.title ?? '')), 300), funder: clip(p.leadFunder ?? '', 80), status: clip(p.status ?? '', 20), kind: clip(decode(String(p.grantCategory ?? '')), 60), start: when(fund.start), end: when(fund.end),
        url: ref ? 'https://gtr.ukri.org/projects?ref=' + encodeURIComponent(ref) : 'https://gtr.ukri.org/project/' + encodeURIComponent(p.id ?? '') };
    }).filter((x: Row) => x.title).sort((x: Row, y: Row) => String(y.start).localeCompare(String(x.start)));
    return { organisation: org.name, total: d.totalSize ?? 0, more: 'https://gtr.ukri.org/organisation/' + encodeURIComponent(org.id), ...(cfg.shape ? { shape: [Object.keys(found), Object.keys(org), Object.keys(d), Object.keys((d.project ?? [])[0] ?? {})] } : {}),
      results: projects.slice(0, cfg.show ?? 8) };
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
    console.error(JSON.stringify({ find: what, failed: why, ...saidBy(e) }));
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
