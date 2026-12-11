// The Grove: news on the feed.
//
// Headlines from the feeds of universities and research bodies, shown on the Feed with a link to each article. Each
// newsroom is a row of public.sources whose fills is 'news', and its config says where its feed is and what may be
// taken from it. Twice a day a job in the database asks this function for each of them (supabase/schedule.sql).
//
//   POST {"run":"news_cambridge"}   reads one feed and writes what it found. A feed is read at most once every six
//                                   hours however often this is asked for, so the address needs no secret.
//   GET                             says in plain words when each feed was last read.
//
// From each item it takes the headline, the link and the day, and the description the feed gives only where the
// newsroom's terms allow it, cut to a line or two. It never takes an image or the article itself. The words of a config:
//
//   url, urls     the feed, or several
//   publisher     who the news is from, as the page shows it
//   institution   the id of the university on The Grove it belongs to, so its members see it under My institution
//   summary       true to keep the feed's own description
//   keep          how many items to keep, the newest first (8)
//   days          how old an item may be, in days (30)
//   skip          words in a headline that leave the item out
//   dry           true for a trial reading, which writes nothing and answers with what it found
// deno-lint-ignore-file no-explicit-any

type Row = Record<string, any>;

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

// The project's own key. Only the project's functions hold it, and it is what lets this one write rows no member could.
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

// ---- Small tools, as in the function called sources -------------------------------------------------------------

const up = (url: string) => UPSTREAM ? UPSTREAM + '/' + url.replace(/^https?:\/\//, '') : url;
const host = (url: string) => url.replace(/^https?:\/\//, '').split('/')[0];
const pause = (ms: number) => new Promise((r) => setTimeout(r, UPSTREAM ? 0 : ms));
async function askText(url: string, ms = 30000): Promise<string> {
  const r = await fetch(up(url), { headers: { 'User-Agent': AGENT, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8' }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(host(url) + ' answered ' + r.status);
  return await r.text();
}
const today = () => new Date().toISOString().slice(0, 10);
function decode(s: string): string {
  return s.replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&apos;|&#039;|&rsquo;|&lsquo;/g, "'").replace(/&ndash;|&mdash;/g, ' - ').replace(/&pound;/g, '£')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
const untag = (html: unknown) => decode(String(html ?? '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')).replace(/<\/?[a-zA-Z][^<>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const plain = (text: unknown) => decode(String(text ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const tidy = (s: unknown) => decode(String(s ?? '')).replace(/\s*[–—]\s*/g, ' - ').replace(/\s+/g, ' ').trim();
function clip(s: unknown, n: number): string {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1), at = cut.lastIndexOf(' ');
  return (at > n * 0.6 ? cut.slice(0, at) : cut).replace(/[,;:.\s]+$/, '') + '…';
}
const web = (u: unknown) => { const s = String(u ?? '').trim(); return /^https?:\/\/[^\s<>"]+$/i.test(s) && s.length <= 600 ? s : ''; };
function h36(s: string): string {
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619) >>> 0; b = Math.imul(b + s.charCodeAt(i), 2246822519) >>> 0; b ^= b >>> 13; }
  return a.toString(36) + (b >>> 0).toString(36);
}
// The id of an item: the same every time, so a second reading updates the row it made before.
function rid(source: string, key: string): string {
  const s = key.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return 'x_' + source.replace(/[^a-z0-9]/g, '').slice(0, 12) + '_' + (s && s.length <= 40 ? s : h36(key));
}
// RSS and Atom, read as text: the feeds are simple, and nothing in the runtime parses XML.
const pieces = (xml: string, name: string) => xml.split(new RegExp('<' + name + '(?=[\\s>])', 'i')).slice(1).map((s) => s.split(new RegExp('</' + name + '>', 'i'))[0]);
function tagsOf(xml: string, name: string): string[] {
  const out: string[] = [], re = new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'gi');
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) out.push(m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1').trim());
  return out;
}
const tagOf = (xml: string, name: string) => tagsOf(xml, name)[0] ?? '';

// ---- Reading a feed --------------------------------------------------------------------------------------------

// The first sentence of a description, or the first two where the first is very short.
const firstLines = (t: string) => { const m = /^([\s\S]{40,240}?[.!?])(?=\s|$)/.exec(t); return m ? m[1] : t; };
export function newsItems(xml: string, cfg: Row, now: string): Row[] {
  const atom = /<entry[\s>]/i.test(xml) && !/<item[\s>]/i.test(xml), out: Row[] = [];
  const since = new Date(Date.parse(now + 'T00:00:00Z') - Number(cfg.days ?? 30) * 86400000).toISOString().slice(0, 10);
  const skip = cfg.skip ? new RegExp(String(cfg.skip), 'i') : null;
  for (const x of pieces(xml, atom ? 'entry' : 'item')) {
    const title = tidy(plain(tagOf(x, 'title')));
    // RSS writes <link>address</link>; Atom writes <link rel="alternate" href="address"/>.
    const href = (/<link\b[^>]*\brel=["']alternate["'][^>]*\bhref=["']([^"']+)["']/i.exec(x) ?? /<link\b[^>]*\bhref=["']([^"']+)["']/i.exec(x) ?? [])[1] ?? '';
    const url = web(untag(tagOf(x, 'link'))) || web(decode(href)) || web(untag(tagOf(x, 'guid')));
    const when = new Date(untag(tagOf(x, 'pubDate') || tagOf(x, 'published') || tagOf(x, 'updated') || tagOf(x, 'dc:date')));
    const posted = isNaN(when.getTime()) ? null : when.toISOString().slice(0, 10);
    if (!title || !url || (posted && posted < since) || (skip && skip.test(title))) continue;
    const said = cfg.summary ? plain(tagOf(x, 'description') || tagOf(x, 'summary')) : '';
    out.push({ title: clip(title, 300), summary: said ? clip(firstLines(said), 240) : '', url, posted, publisher: clip(String(cfg.publisher ?? ''), 120),
      institution_id: cfg.institution ?? null, source_key: clip(untag(tagOf(x, 'guid') || tagOf(x, 'id')) || url, 600) });
  }
  return out;
}
async function newsOf(id: string, cfg: Row): Promise<{ rows: Row[]; note: string }> {
  const targets: string[] = (cfg.urls ?? [cfg.url]).filter((u: unknown) => typeof u === 'string' && u);
  if (!targets.length) throw new Error('the config of this source gives no address for its feed');
  const rows: Row[] = [], seen = new Set<string>(), now = today();
  for (const url of targets) {
    try {
      const text = await askText(url);
      // A feed with nothing in it is still a feed; anything else is a wrong address, and the note says what came back.
      if (!/<(rss|feed|rdf:RDF|item|entry)[\s>]/i.test(text)) throw new Error(host(url) + ' did not answer with a feed: it sent ' + (/^\s*[{[]/.test(text) ? 'JSON' : /<html[\s>]/i.test(text) ? 'a web page' : 'something else'));
      newsItems(text, cfg, now).forEach((r) => { if (!seen.has(r.url)) { seen.add(r.url); rows.push(r); } });
    } catch (e) {
      if (targets.length === 1) throw e;   // one feed of several that fails does not stop the others
      console.error(JSON.stringify({ source: id, failed: e instanceof Error ? e.message : String(e) }));
    }
    if (targets.length > 1) await pause(400);
  }
  rows.sort((a, b) => String(b.posted ?? '').localeCompare(String(a.posted ?? '')));
  return { rows: rows.slice(0, Number(cfg.keep ?? 8)), note: rows.length ? '' : 'nothing was published in the last ' + (cfg.days ?? 30) + ' days' };
}

// ---- Reading a source and writing what it found -----------------------------------------------------------------

async function run(id: string, forced: boolean): Promise<Row> {
  const src: Row | undefined = ((await rest('GET', 'sources?select=id,enabled,fills,ran_at,config&id=eq.' + encodeURIComponent(id))) ?? [])[0];
  if (!src || src.fills !== 'news') return { source: id, done: false, why: 'There is no such feed.' };
  if (!src.enabled) return { source: id, done: false, why: 'This feed is switched off.' };
  if (!forced && src.ran_at && Date.now() - Date.parse(src.ran_at) < GAP_HOURS * 3600000) return { source: id, done: false, why: 'This feed was read less than ' + GAP_HOURS + ' hours ago.' };
  const cfg: Row = src.config ?? {}, started = new Date().toISOString(), mark = (patch: Row) => rest('PATCH', 'sources?id=eq.' + encodeURIComponent(id), patch, 'return=minimal');
  await mark({ ran_at: started });
  try {
    const found = await newsOf(id, cfg);
    // A trial reading: what would be written is the answer, and nothing is written.
    if (cfg.dry) {
      await mark({ ran_at: null, note: 'a trial reading found ' + found.rows.length + ' and wrote nothing' });
      return { source: id, done: true, trial: true, rows: found.rows.length, first: found.rows.slice(0, 4) };
    }
    if (found.rows.length) {
      const rows = found.rows.map((r) => ({ ...r, id: rid(id, r.source_key), source: id, fetched_at: started }));
      await rest('POST', 'news?on_conflict=id', rows, 'resolution=merge-duplicates,return=minimal');
      // What the feed no longer offers goes, so the page shows what the newsroom shows now.
      await rest('DELETE', 'news?source=eq.' + encodeURIComponent(id) + '&fetched_at=lt.' + encodeURIComponent(started), undefined, 'return=minimal');
    }
    // A feed with nothing new keeps what it had, and says so.
    await mark(found.rows.length ? { ok_at: started, rows: found.rows.length, note: '' } : { note: clip(found.note, 480) });
    console.log(JSON.stringify({ source: id, rows: found.rows.length, note: found.note }));
    return { source: id, done: true, rows: found.rows.length, note: found.note };
  } catch (e) {
    const why = clip(e instanceof Error ? e.message : String(e), 400);
    console.error(JSON.stringify({ source: id, failed: why }));
    // A trial that fails can be tried again at once.
    await mark({ ...(cfg.dry ? { ran_at: null } : {}), note: 'Could not be read: ' + why }).catch(() => {});
    return { source: id, done: false, why };
  }
}

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: headers(req, 'text/plain') });
  if (!PROJECT || !ownKey()) return json(req, 500, { error: 'The function has not been given the project it belongs to.' });
  if (req.method === 'GET') {
    const rows: Row[] = await rest('GET', 'sources?select=name,enabled,ok_at,rows,note&fills=eq.news&order=name') ?? [];
    const lines = rows.map((s) => s.name + ': ' + (!s.enabled ? 'switched off' : s.ok_at ? 'last read ' + String(s.ok_at).slice(0, 10) + (s.rows ? ', ' + s.rows + ' items' : '') : 'not read yet') + (s.note ? ' (' + s.note + ')' : ''));
    return new Response(['The Grove reads these news feeds.', ''].concat(lines).join('\n') + '\n', { status: 200, headers: headers(req, 'text/plain; charset=utf-8') });
  }
  if (req.method !== 'POST') return json(req, 405, { error: 'That is not something this address does.' });
  const body = await req.json().catch(() => ({})), id = String(body?.run ?? '');
  if (!/^[a-z0-9_]{2,40}$/.test(id)) return json(req, 400, { error: 'Say which feed to read.' });
  const forced = (req.headers.get('authorization') ?? '') === 'Bearer ' + ownKey();
  const work = run(id, forced), runtime = (globalThis as any).EdgeRuntime;
  // On the project the reading carries on after the answer has gone; {"wait": true} waits for it instead.
  if (runtime?.waitUntil && !body?.wait) { runtime.waitUntil(work); return json(req, 202, { source: id, started: true }); }
  return json(req, 200, await work);
}

// A test that only wants the reader sets SOURCES_TEST, and no server is started.
if (!Deno.env.get('SOURCES_TEST')) {
  Deno.serve(async (req: Request) => {
    try {
      return await handle(req);
    } catch (e) {
      console.error('news: unexpected', e);
      return json(req, 500, { error: 'Something went wrong on the way. Try again.' });
    }
  });
}
