// Colloquy: members' photos, kept at Cloudinary.
//
// This runs on the Supabase project as an Edge Function called "photos". The site calls it when a member adds,
// replaces or removes the photo across the top of their profile. It checks who is asking, then keeps or removes
// that one member's photo at Cloudinary. The Cloudinary key stays here, as a secret of the project, and never
// reaches the site.
//
//   POST    with the photo itself as the body: keeps it as colloquy/covers/<the member's account id>,
//           in place of any earlier one. A member has one photo, so storage cannot be filled by one person.
//   DELETE  removes that member's photo.
//   GET     says in plain words whether Cloudinary is connected. The first time the key is in place it tries
//           the key (a one pixel picture is kept and removed again) and then switches the site over.
//
// Secrets (Supabase dashboard, Edge Functions, Secrets):
//   CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
//   or the single CLOUDINARY_URL, in the form cloudinary://API_KEY:API_SECRET@CLOUD_NAME
//
// Deploy with "Verify JWT" switched off. GET has to open in a browser, and POST and DELETE check the member
// themselves, by asking the project's own sign in service whose token it is.

const FOLDER = 'colloquy/covers/';
const MAX_BYTES = 1_000_000;
// Cloudinary's own address. CLOUDINARY_API exists only so that the tests can put a stand-in in its place.
const CLOUDINARY = (Deno.env.get('CLOUDINARY_API') ?? 'https://api.cloudinary.com').replace(/\/+$/, '');
const PROJECT = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/+$/, '');

type Account = { cloud: string; key: string; secret: string };
type Answer = { ok: boolean; status: number; body: Record<string, unknown> | null; message: string };

function headers(req: Request, type: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': req.headers.get('access-control-request-headers') ?? 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
    'Cache-Control': 'no-store',
    'Content-Type': type,
  };
}
const json = (req: Request, status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: headers(req, 'application/json') });
const text = (req: Request, status: number, lines: string[]) => new Response(lines.join('\n') + '\n', { status, headers: headers(req, 'text/plain; charset=utf-8') });

// The Cloudinary account, from the project's secrets. Nothing at all means it has not been connected yet.
function account(): { account?: Account; problem?: string } {
  const clean = (name: string) => (Deno.env.get(name) ?? '').trim().replace(/^["']|["']$/g, '').trim();
  let cloud = clean('CLOUDINARY_CLOUD_NAME'), key = clean('CLOUDINARY_API_KEY'), secret = clean('CLOUDINARY_API_SECRET');
  const whole = clean('CLOUDINARY_URL').replace(/^CLOUDINARY_URL\s*=\s*/i, '');
  if (whole && !(cloud && key && secret)) {
    const m = /^cloudinary:\/\/([^:@\/\s]+):([^:@\/\s]+)@([^\/?\s]+)/.exec(whole);
    if (!m) return { problem: 'CLOUDINARY_URL is not in the form cloudinary://API_KEY:API_SECRET@CLOUD_NAME.' };
    key = m[1]; secret = m[2]; cloud = m[3];
  }
  if (!cloud && !key && !secret) return {};
  const missing = [['CLOUDINARY_CLOUD_NAME', cloud], ['CLOUDINARY_API_KEY', key], ['CLOUDINARY_API_SECRET', secret]].filter((p) => !p[1]).map((p) => p[0]);
  if (missing.length) return { problem: 'Still to add: ' + missing.join(', ') + '.' };
  if (/[<>]/.test(cloud + key + secret)) return { problem: 'One of the values is still a placeholder (it has < or > in it). Put the real value in its place.' };
  if (!/^[A-Za-z0-9_-]+$/.test(cloud)) return { problem: 'The cloud name has a character in it that a cloud name cannot have.' };
  return { account: { cloud, key, secret } };
}

async function digest(algorithm: 'SHA-256' | 'SHA-1', value: string): Promise<string> {
  const d = await crypto.subtle.digest(algorithm, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
// What Cloudinary asks for: every field except the file and the key, in alphabetical order, joined as
// name=value&name=value, with the secret straight after it, hashed.
export function toSign(fields: Record<string, string>): string {
  return Object.keys(fields).sort().map((k) => k + '=' + fields[k]).join('&');
}
export async function signature(fields: Record<string, string>, secret: string, algorithm: 'SHA-256' | 'SHA-1'): Promise<string> {
  return await digest(algorithm, toSign(fields) + secret);
}

// Cloudinary takes either kind of signature unless an account has been limited to one. The kind that worked
// is remembered, and the other is tried only when a signature is refused.
let accepted: 'SHA-256' | 'SHA-1' | null = null;

async function cloudinary(a: Account, action: 'upload' | 'destroy', fields: Record<string, string>, file?: Blob): Promise<Answer> {
  const order: Array<'SHA-256' | 'SHA-1'> = accepted ? [accepted] : ['SHA-256', 'SHA-1'];
  let last: Answer = { ok: false, status: 0, body: null, message: 'Cloudinary could not be reached.' };
  for (const algorithm of order) {
    const signed: Record<string, string> = { ...fields, timestamp: String(Math.floor(Date.now() / 1000)) };
    const form = new FormData();
    for (const k of Object.keys(signed)) form.append(k, signed[k]);
    form.append('api_key', a.key);
    form.append('signature', await signature(signed, a.secret, algorithm));
    if (file) form.append('file', file, 'photo');
    let r: Response;
    try {
      r = await fetch(CLOUDINARY + '/v1_1/' + encodeURIComponent(a.cloud) + '/image/' + action, { method: 'POST', body: form, signal: AbortSignal.timeout(25000) });
    } catch (_e) {
      return { ok: false, status: 0, body: null, message: 'Cloudinary could not be reached.' };
    }
    let body: Record<string, unknown> | null = null;
    try { body = await r.json(); } catch (_e) { /* an answer that is not JSON */ }
    const error = body && typeof body.error === 'object' && body.error ? (body.error as Record<string, unknown>) : null;
    last = { ok: r.ok, status: r.status, body, message: String(error?.message ?? '') };
    if (r.ok) { accepted = algorithm; return last; }
    if (!(r.status === 401 && /signature/i.test(last.message))) return last;
  }
  return last;
}

// The key every visitor's request carries. The site sends it with each request; this is for the case that it did not arrive.
function visitorKey(): string {
  try {
    const d = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}');
    const k = d?.default ?? Object.values(d ?? {})[0];
    if (typeof k === 'string' && k) return k;
  } catch (_e) { /* not there */ }
  return Deno.env.get('SUPABASE_ANON_KEY') ?? '';
}

// Whose token this is, according to the project's own sign in service. A visitor's key is not a person.
async function member(req: Request): Promise<string | null> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (token.split('.').length !== 3) return null;
  try {
    const r = await fetch(PROJECT + '/auth/v1/user', { headers: { Authorization: 'Bearer ' + token, apikey: req.headers.get('apikey') || visitorKey() }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    const u = await r.json();
    const id = typeof u?.id === 'string' ? u.id : '';
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id) && u.is_anonymous !== true ? id : null;
  } catch (_e) {
    return null;
  }
}

// The bytes that were sent, or null if there are more of them than a photo may have.
async function body(req: Request, most: number): Promise<Uint8Array | null> {
  if (Number(req.headers.get('content-length') ?? '0') > most) return null;
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader(), parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) { try { await reader.cancel(); } catch (_e) { /* already closed */ } return null; }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}

// What kind of picture the bytes are, from the bytes themselves and not from what the sender says.
function kind(b: Uint8Array): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png';
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return null;
}

// No more than twelve photos from one member in ten minutes.
const lately = new Map<string, number[]>();
function tooMany(who: string): boolean {
  const now = Date.now(), list = (lately.get(who) ?? []).filter((t) => now - t < 600_000);
  if (lately.size > 5000) lately.clear();
  if (list.length >= 12) { lately.set(who, list); return true; }
  list.push(now); lately.set(who, list);
  return false;
}

// The project's own key, for the one setting this function keeps: where photos are.
function ownKey(): string {
  try {
    const d = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    const k = d?.default ?? Object.values(d ?? {})[0];
    if (typeof k === 'string' && k) return k;
  } catch (_e) { /* not there */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}
// A setting as the project holds it: its value, or undefined if it has never been set, or null if the settings
// could not be read at all.
async function setting(name: string): Promise<string | undefined | null> {
  const key = ownKey();
  try {
    const r = await fetch(PROJECT + '/rest/v1/settings?select=value&key=eq.' + encodeURIComponent(name), { headers: { apikey: key, Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    const rows = await r.json();
    if (!Array.isArray(rows)) return null;
    return rows.length ? String(rows[0]?.value ?? '') : undefined;
  } catch (_e) {
    return null;
  }
}
async function keep(name: string, value: string): Promise<boolean> {
  const key = ownKey();
  try {
    const r = await fetch(PROJECT + '/rest/v1/settings?on_conflict=key', {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ key: name, value }),
    });
    return r.ok;
  } catch (_e) {
    return false;
  }
}

function why(r: Answer): string {
  if (r.status === 0) return 'Cloudinary could not be reached. Try again in a minute.';
  const said = r.message ? ' Cloudinary says: ' + r.message.slice(0, 240) : '';
  if (r.status === 401 || r.status === 403) return 'Check the cloud name, the API key and the API secret: one of them is not right.' + said;
  if (r.status === 420 || r.status === 429) return 'Cloudinary is turning requests away for the moment. Try again later.' + said;
  return 'Cloudinary answered with an error (' + r.status + ').' + said;
}
const base = (cloud: string) => 'https://res.cloudinary.com/' + cloud + '/image/upload/';
const picture = (bytes: Uint8Array, type: string) => new Blob([bytes as unknown as BlobPart], { type });
const PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
let tried = 0;

// GET: where things stand, and the first time the key is in place, the test and the switch.
async function standing(req: Request): Promise<Response> {
  const lines = ['Colloquy: where members\' photos are kept', ''];
  const a = account(), held = await setting('photos_base');
  if (held === null) {
    lines.push('This function could not read the settings of the project.', 'Run supabase/schema.sql again in SQL Editor, then open this address again.');
    return text(req, 500, lines);
  }
  // The first time round, make sure the setting can be saved, so that this is known before a key is ever tried.
  if (held === undefined && !(await keep('photos_base', ''))) {
    lines.push('This function can read the settings of the project but cannot save one.', 'Run supabase/schema.sql again in SQL Editor, then open this address again.');
    return text(req, 500, lines);
  }
  const now = held ?? '';
  if (!a.account) {
    lines.push(a.problem ? 'The Cloudinary key is not complete. ' + a.problem : 'Cloudinary is not connected yet: the secrets CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET have not been added to this project.');
    lines.push(now ? 'The site still expects photos at ' + now + ' so the secrets need to be put back.' : 'Until then photos are kept in Supabase storage, as before.');
    return text(req, 200, lines);
  }
  const at = base(a.account.cloud);
  if (now === at) {
    lines.push('Cloudinary is connected (cloud name ' + a.account.cloud + ').', 'Members\' photos are kept there.');
    return text(req, 200, lines);
  }
  if (Date.now() - tried < 10_000) {
    lines.push('The key was tried a moment ago. Wait ten seconds and open this address again.');
    return text(req, 200, lines);
  }
  tried = Date.now();
  const up = await cloudinary(a.account, 'upload', { public_id: 'colloquy/check', overwrite: 'true', invalidate: 'true' }, picture(PIXEL, 'image/png'));
  if (!up.ok) {
    lines.push('Cloudinary did not accept the key, so nothing has been changed.', why(up));
    return text(req, 200, lines);
  }
  if (String(up.body?.secure_url ?? '').indexOf(at + 'v') !== 0) {
    lines.push('Cloudinary kept a test picture, but at an address Colloquy does not expect, so nothing has been changed.', 'The address was: ' + String(up.body?.secure_url ?? '').slice(0, 200));
    return text(req, 200, lines);
  }
  const down = await cloudinary(a.account, 'destroy', { public_id: 'colloquy/check', invalidate: 'true' });
  if (!down.ok || !/^(ok|not found)$/.test(String(down.body?.result ?? ''))) {
    lines.push('Cloudinary kept a test picture but would not remove it, so nothing has been changed.', why(down));
    return text(req, 200, lines);
  }
  if (!(await keep('photos_base', at))) {
    lines.push('The key works, but the setting could not be saved on the project.', 'Run supabase/schema.sql again in SQL Editor, then open this address again.');
    return text(req, 500, lines);
  }
  lines.push('Cloudinary is connected (cloud name ' + a.account.cloud + ').', 'A test picture was kept there and removed again, so the key works.',
    'From now on members\' photos are kept at Cloudinary. Photos already in Supabase storage stay where they are until they are replaced.');
  return text(req, 200, lines);
}

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: headers(req, 'text/plain') });
  if (req.method === 'GET') return await standing(req);
  if (req.method !== 'POST' && req.method !== 'DELETE') return json(req, 405, { error: 'That is not something this address does.' });

  const a = account();
  if (!a.account) return json(req, 503, { error: 'Photos are not set up to be kept at Cloudinary.', code: 'off' });
  const who = await member(req);
  if (!who) return json(req, 401, { error: 'Sign in first.' });

  if (req.method === 'DELETE') {
    const r = await cloudinary(a.account, 'destroy', { public_id: FOLDER + who, invalidate: 'true' });
    if (!r.ok || !/^(ok|not found)$/.test(String(r.body?.result ?? ''))) {
      console.error('photos: remove refused', r.status, r.message);
      return json(req, 502, { error: 'The photo could not be removed.' });
    }
    return json(req, 200, { removed: r.body?.result === 'ok' });
  }

  if (tooMany(who)) return json(req, 429, { error: 'That is a lot of photos in a short time. Try again in a few minutes.' });
  const bytes = await body(req, MAX_BYTES);
  if (!bytes) return json(req, 413, { error: 'That photo is too large to keep. Try a smaller one.' });
  const type = kind(bytes);
  if (!type) return json(req, 415, { error: 'That file could not be read as a photo.' });
  const r = await cloudinary(a.account, 'upload', { public_id: FOLDER + who, overwrite: 'true', invalidate: 'true' }, picture(bytes, type));
  const url = String(r.body?.secure_url ?? '');
  if (!r.ok || url.indexOf(base(a.account.cloud) + 'v') !== 0 || url.indexOf('/' + FOLDER + who + '.') === -1) {
    console.error('photos: keep refused', r.status, r.message);
    return json(req, 502, { error: 'The photo could not be kept.' });
  }
  return json(req, 200, { url });
}

Deno.serve(async (req: Request) => {
  try {
    return await handle(req);
  } catch (e) {
    console.error('photos: unexpected', e);
    return json(req, 500, { error: 'Something went wrong on the way. Try again.' });
  }
});
