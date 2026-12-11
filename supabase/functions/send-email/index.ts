// The Grove: the emails that sign people in.
//
// Supabase Auth hands each email it would send to this function (its Send Email hook), and the function sends it from
// The Grove's Gmail address through the Gmail API. Nothing is stored. The secrets are kept in the project's Edge
// Function secrets, never in this repository:
//
//   SEND_EMAIL_HOOK_SECRET   the hook's secret, "v1,whsec_...", made in Authentication > Auth Hooks
//   GMAIL_CLIENT_ID          the OAuth client made in Google Cloud by the Gmail account itself (Personal mode)
//   GMAIL_CLIENT_SECRET
//   GMAIL_REFRESH_TOKEN      from authorising that client once, for sending mail only (the gmail.send scope)
//   GMAIL_FROM               the address the emails come from, if not thegrovesocialnetwork@gmail.com
//
// Only Supabase Auth can have an email sent: a request whose signature does not check out is refused. Auth gives the
// hook five seconds in all, so Google's access token is kept between calls for as long as it lasts.
//
// If the emails stop, the function's log says why. "invalid_grant" means Google has cancelled the refresh token, as it
// does when the Gmail account's password is changed: authorise the client again and replace GMAIL_REFRESH_TOKEN.
// deno-lint-ignore-file no-explicit-any

type Row = Record<string, any>;
type Mail = { to: string; subject: string; text: string; html: string };

const PROJECT = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/+$/, '');
const SITE = Deno.env.get('SITE_URL') ?? 'https://dgodorozha.github.io/the-grove/';
const NAME = 'The Grove';
const ABOUT = 'The Grove, a community for academics, researchers and staff';
const TOLERANCE = 5 * 60;   // how far the signature's time may be from now, in seconds
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

const env = (k: string) => (Deno.env.get(k) ?? '').trim();
const enc = new TextEncoder();

class Failure extends Error {
  status: number;
  reply: string;
  constructor(status: number, reply: string, why: string) {
    super(why);
    this.status = status;
    this.reply = reply;
  }
}

function b64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const b64url = (s: string) => b64(enc.encode(s)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The Standard Webhooks signature Supabase Auth puts on each call: an HMAC of id.timestamp.body under the hook's secret.
export async function signed(headers: Headers, body: string, secret: string, now = Date.now() / 1000): Promise<boolean> {
  const id = headers.get('webhook-id') ?? '', ts = headers.get('webhook-timestamp') ?? '', sigs = headers.get('webhook-signature') ?? '';
  const key64 = secret.replace(/^v1,/, '').replace(/^whsec_/, '');
  if (!id || !/^\d{1,12}$/.test(ts) || !sigs || !key64) return false;
  if (Math.abs(now - Number(ts)) > TOLERANCE) return false;
  let raw: Uint8Array;
  try { raw = unb64(key64); } catch { return false; }
  if (!raw.length) return false;
  const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(id + '.' + ts + '.' + body)));
  for (const part of sigs.split(' ')) {
    const comma = part.indexOf(',');
    if (comma < 0 || part.slice(0, comma) !== 'v1') continue;
    let got: Uint8Array;
    try { got = unb64(part.slice(comma + 1)); } catch { continue; }
    if (got.length !== mac.length) continue;
    let diff = 0;
    for (let i = 0; i < mac.length; i++) diff |= got[i] ^ mac[i];
    if (diff === 0) return true;
  }
  return false;
}

function address(v: unknown): string {
  const s = String(v ?? '').trim();
  if (s.length > 254 || !/^[^\s@<>()",;:\\[\]]+@[^\s@<>()",;:\\[\]]+\.[^\s@<>()",;:\\[\]]+$/.test(s)) {
    throw new Failure(400, 'That address was not accepted.', 'an address that cannot go in an email header');
  }
  return s;
}

// The link that does what the code does: Supabase Auth checks it and sends the person on to the site.
function verifyLink(d: Row, hash: unknown): string {
  const base = PROJECT ? PROJECT + '/auth/v1' : String(d.site_url ?? '').replace(/\/+$/, '');
  const q = new URLSearchParams({ token: String(hash ?? ''), type: String(d.email_action_type ?? ''), redirect_to: String(d.redirect_to || SITE) });
  return base + '/verify?' + q.toString();
}

type Letter = {
  to: string; subject: string; preview: string; heading: string; lead: string;
  code?: string; linkLead?: string; linkText?: string; href?: string; after: string;
};

// Every email has the same shape: a heading, a line saying what to do, the code if there is one, the link if there
// is one, and a line for anyone who did not ask for it.
function letter(o: Letter): Mail {
  const text = [
    o.heading, '', o.lead,
    ...(o.code ? ['', o.code] : []),
    ...(o.href ? ['', o.linkLead + ' ' + o.linkText + ':', o.href] : []),
    '', o.after, '', ABOUT, SITE, '',
  ].join('\n');
  const shown = SITE.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const html = '<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + esc(o.subject) + '</title></head>' +
    '<body style="margin:0;padding:0;background:#FFFFFF;">' +
    '<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">' + esc(o.preview) + '</div>' +
    '<div style="max-width:520px;margin:0 auto;padding:32px 20px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#2B2B2B;">' +
    '<p style="margin:0 0 28px;font-size:18px;font-weight:bold;color:#008A1E;">' + NAME + '</p>' +
    '<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;font-weight:bold;color:#2B2B2B;">' + esc(o.heading) + '</h1>' +
    '<p style="margin:0 0 16px;">' + esc(o.lead) + '</p>' +
    (o.code ? '<p style="margin:0 0 24px;"><span style="display:inline-block;padding:12px 14px 12px 20px;background:#EEFAED;border:1px solid #D1F0D0;border-radius:8px;font-size:32px;line-height:1.2;font-weight:bold;letter-spacing:6px;color:#004F0A;">' + esc(o.code) + '</span></p>' : '') +
    (o.href ? '<p style="margin:0 0 24px;">' + esc(o.linkLead ?? '') + ' <a href="' + esc(o.href) + '" style="color:#008A1E;font-weight:bold;">' + esc(o.linkText ?? '') + '</a>.</p>' : '') +
    '<p style="margin:0 0 32px;font-size:14px;color:#6B6B6B;">' + esc(o.after) + '</p>' +
    '<p style="margin:0;padding-top:16px;border-top:1px solid #E8E8E8;font-size:13px;color:#6B6B6B;">' + esc(ABOUT) +
    '<br><a href="' + esc(SITE) + '" style="color:#6B6B6B;">' + esc(shown) + '</a></p>' +
    '</div></body></html>';
  return { to: o.to, subject: o.subject, text, html };
}

const NOTICES: Record<string, string> = {
  password_changed_notification: 'The password of your account on The Grove was changed.',
  email_changed_notification: 'The email address of your account on The Grove was changed.',
  phone_changed_notification: 'The phone number of your account on The Grove was changed.',
  identity_linked_notification: 'A new way of signing in was added to your account on The Grove.',
  identity_unlinked_notification: 'A way of signing in was removed from your account on The Grove.',
  mfa_factor_enrolled_notification: 'A second step for signing in was added to your account on The Grove.',
  mfa_factor_unenrolled_notification: 'A second step for signing in was removed from your account on The Grove.',
};

// What to send for one call of the hook. Usually one email; a change of address confirmed at both ends makes two.
export function compose(user: Row, d: Row): Mail[] {
  const type = String(d.email_action_type ?? ''), code = String(d.token ?? '');
  const codeSubject = (c: string) => 'Your code for The Grove: ' + c;
  const codePreview = (c: string) => 'Your code is ' + c + '.';

  if (type === 'email_change') {
    const next = address(user.new_email);
    const toNew = (c: string) => letter({
      to: next, subject: codeSubject(c), preview: codePreview(c),
      heading: 'Confirm your new email address',
      lead: 'Enter this code on The Grove to confirm ' + next + ' as the email address of your account:', code: c,
      linkLead: 'Or use this link to', linkText: 'confirm this address', href: verifyLink(d, d.token_hash),
      after: 'If you did not ask for this, you can ignore this email.',
    });
    // With secure email change both addresses confirm. Supabase's names are the wrong way round for old reasons:
    // the token with token_hash_new goes to the current address, and token_new with token_hash to the new one.
    if (d.token_hash_new) {
      const c = code;
      return [letter({
        to: address(user.email), subject: codeSubject(c), preview: codePreview(c),
        heading: 'Confirm a change of email address',
        lead: 'Someone asked to change the email address of your account on The Grove to ' + next + '. If it was you, enter this code on The Grove:', code: c,
        linkLead: 'Or use this link to', linkText: 'confirm the change', href: verifyLink(d, d.token_hash_new),
        after: 'If it was not you, do not use the code or the link, and reply to this email.',
      }), toNew(String(d.token_new ?? ''))];
    }
    return [toNew(String(d.token || d.token_new || ''))];
  }

  if (type === 'invite') {
    return [letter({
      to: address(user.email), subject: 'You are invited to join The Grove', preview: 'Open the link in this email to join.',
      heading: 'You are invited to join The Grove',
      lead: 'You have been invited to join The Grove, a community for academics, researchers and staff.',
      linkLead: 'To accept,', linkText: 'open this link', href: verifyLink(d, d.token_hash),
      after: 'If you were not expecting this, you can ignore this email.',
    })];
  }

  if (/_notification$/.test(type) || !code) {
    const to = type === 'email_changed_notification' && d.old_email ? address(d.old_email) : address(user.email);
    return [letter({
      to, subject: 'A change to your account on The Grove', preview: 'A change was made to your account.',
      heading: 'A change to your account',
      lead: NOTICES[type] ?? 'There has been a change to your account on The Grove.',
      after: 'If you did not make this change, reply to this email.',
    })];
  }

  if (type === 'reauthentication') {
    return [letter({
      to: address(user.email), subject: codeSubject(code), preview: codePreview(code),
      heading: 'Your code for The Grove', lead: 'Enter this code on The Grove to confirm that it is you:', code,
      after: 'If you did not ask for this email, you can ignore it.',
    })];
  }

  if (type === 'signup') {
    return [letter({
      to: address(user.email), subject: codeSubject(code), preview: codePreview(code),
      heading: 'Welcome to The Grove',
      lead: 'Enter this code on The Grove to confirm your email address and finish joining:', code,
      linkLead: 'Or use this link to', linkText: 'confirm your email address', href: verifyLink(d, d.token_hash),
      after: 'If you did not ask to join The Grove, you can ignore this email. Nothing happens unless the code or the link is used.',
    })];
  }

  // Signing in again (magiclink), and anything else that carries a code.
  return [letter({
    to: address(user.email), subject: codeSubject(code), preview: codePreview(code),
    heading: 'Your code for The Grove', lead: 'Enter this code on The Grove to sign in:', code,
    linkLead: 'Or use this link to', linkText: 'sign in to The Grove', href: verifyLink(d, d.token_hash),
    after: 'If you did not ask for this email, you can ignore it. Nobody can sign in to your account without the code or the link.',
  })];
}

function header(s: string): string {
  const clean = s.replace(/[\r\n]+/g, ' ');
  return /^[\x20-\x7e]*$/.test(clean) ? clean : '=?UTF-8?B?' + b64(enc.encode(clean)) + '?=';
}
const wrap = (s: string) => (s.match(/.{1,76}/g) ?? []).join('\r\n');

// The message as Gmail takes it: plain text and HTML versions of the same email.
export function mime(m: Mail, sender: string): string {
  const boundary = 'grove-' + crypto.randomUUID();
  const part = (type: string, body: string) => ['--' + boundary, 'Content-Type: ' + type + '; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', wrap(b64(enc.encode(body)))];
  return [
    'From: ' + NAME + ' <' + sender + '>',
    'To: ' + m.to,
    'Subject: ' + header(m.subject),
    'MIME-Version: 1.0',
    'Auto-Submitted: auto-generated',
    'Content-Type: multipart/alternative; boundary="' + boundary + '"',
    '',
    ...part('text/plain', m.text),
    ...part('text/html', m.html),
    '--' + boundary + '--',
    '',
  ].join('\r\n');
}

let held: { token: string; until: number } | null = null;

async function googleToken(fresh: boolean): Promise<string> {
  if (!fresh && held && Date.now() < held.until) return held.token;
  const id = env('GMAIL_CLIENT_ID'), secret = env('GMAIL_CLIENT_SECRET'), refresh = env('GMAIL_REFRESH_TOKEN');
  const missing = [!id && 'GMAIL_CLIENT_ID', !secret && 'GMAIL_CLIENT_SECRET', !refresh && 'GMAIL_REFRESH_TOKEN'].filter(Boolean);
  if (missing.length) throw new Failure(500, 'The Grove cannot send email yet.', 'these secrets are not set: ' + missing.join(', '));
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: refresh, grant_type: 'refresh_token' }),
    signal: AbortSignal.timeout(2000),
  });
  const j: Row = await r.json().catch(() => ({}));
  if (!r.ok || typeof j.access_token !== 'string') {
    held = null;
    const why = String(j.error ?? r.status);
    throw new Failure(500, 'The email could not be sent.', 'Google refused the refresh token (' + why + ')' +
      (why === 'invalid_grant' ? ': authorise the client again and replace GMAIL_REFRESH_TOKEN' : '') +
      (j.error_description ? '. ' + String(j.error_description) : ''));
  }
  held = { token: j.access_token, until: Date.now() + (Math.max(60, Number(j.expires_in) || 3600) - 120) * 1000 };
  return held.token;
}

export async function deliver(m: Mail): Promise<string> {
  const raw = b64url(mime(m, address(env('GMAIL_FROM') || 'thegrovesocialnetwork@gmail.com')));
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await googleToken(attempt > 0);
    const r = await fetch(SEND_URL, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw }),
      signal: AbortSignal.timeout(3000),
    });
    const j: Row = await r.json().catch(() => ({}));
    if (r.ok) return String(j.id ?? '');
    // An access token can lapse before its time; one fresh try.
    if (r.status === 401 && attempt === 0) { held = null; continue; }
    const reason = String(j?.error?.errors?.[0]?.reason ?? j?.error?.status ?? ''), said = String(j?.error?.message ?? '');
    const why = 'Gmail refused the email (' + r.status + (reason ? ' ' + reason : '') + ')' + (said ? ': ' + said : '');
    // Gmail's own daily limit: the site then says it has sent as many emails as it can for now.
    if (r.status === 429 || /rate ?limit|daily ?limit|quota|sending limit/i.test(reason + ' ' + said)) throw new Failure(429, 'email rate limit exceeded', why);
    throw new Failure(500, 'The email could not be sent.', why);
  }
  throw new Failure(500, 'The email could not be sent.', 'Gmail refused a fresh access token');
}

function reply(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: { http_code: status, message } }), { status, headers: { 'Content-Type': 'application/json' } });
}

export async function handle(req: Request): Promise<Response> {
  if (req.method !== 'POST') return reply(405, 'Only Supabase Auth sends to this address.');
  const body = await req.text(), secret = env('SEND_EMAIL_HOOK_SECRET');
  if (!(await signed(req.headers, body, secret))) {
    console.error('send-email: refused a request without a good signature' + (secret ? '' : ' (SEND_EMAIL_HOOK_SECRET is not set)'));
    return reply(401, 'The request was not signed by Supabase Auth.');
  }
  let event: Row;
  try { event = JSON.parse(body); } catch { return reply(400, 'The request could not be read.'); }
  const data: Row = event?.email_data ?? {};
  for (const m of compose(event?.user ?? {}, data)) {
    const id = await deliver(m);
    console.log('send-email: sent ' + String(data.email_action_type ?? 'an email') + (id ? ' (' + id + ')' : ''));
  }
  return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
}

export async function respond(req: Request): Promise<Response> {
  try {
    return await handle(req);
  } catch (e) {
    if (e instanceof Failure) {
      console.error('send-email: ' + e.message);
      return reply(e.status, e.reply);
    }
    console.error('send-email: unexpected', e);
    return reply(500, 'The email could not be sent.');
  }
}

// A test that only wants the parts sets SEND_EMAIL_TEST, and no server is started.
if (!Deno.env.get('SEND_EMAIL_TEST')) Deno.serve(respond);
