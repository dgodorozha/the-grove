-- The Grove: the database.
-- Paste this whole file into the SQL editor of a new Supabase project and run it, then run seed.sql.
-- It can be run again safely: nothing that already exists is removed, and the rules are put back as written here.
--
-- How it is laid out
--   * Every record has the same id in the database as in the browser, so the pages work unchanged.
--   * profiles.user_id ties a profile to the account that signed in. private.me() gives the profile of the caller.
--     The helpers live in a schema of their own, private, which the API does not offer to anyone.
--   * Row level security is on for every table. Anyone can read what is public. A member can add, change and
--     remove only what is theirs. Messages between two people can be read only by those two people.
--   * Email addresses are kept by Supabase Auth and are never stored in these tables.

-- 1. Tables -------------------------------------------------------------------------------------------------

create table if not exists public.institutions (
  id         text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  name       text not null check (char_length(name) between 1 and 200),
  short      text not null default '' check (char_length(short) <= 60),
  city       text not null default '' check (char_length(city) <= 120),
  country    text not null default '' check (char_length(country) <= 120),
  type       text not null default 'Institution' check (char_length(type) <= 60),
  website    text not null default '' check (char_length(website) <= 300),
  ror        text not null default '' check (char_length(ror) <= 60),
  brand      text not null default '' check (brand ~ '^(#[0-9A-Fa-f]{6})?$'),
  brand_fg   text not null default '' check (brand_fg ~ '^(#[0-9A-Fa-f]{6})?$'),
  groups     jsonb not null default '[]'::jsonb,
  added_by   text,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id             text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  user_id        uuid unique default auth.uid() references auth.users (id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 120),
  title          text not null default '' check (char_length(title) <= 200),
  institution_id text references public.institutions (id) on delete set null,
  fields         jsonb not null default '[]'::jsonb check (jsonb_typeof(fields) = 'array' and jsonb_array_length(fields) <= 12),
  bio            text not null default '' check (char_length(bio) <= 2000),
  orcid          text not null default '' check (orcid ~ '^(\d{4}-\d{4}-\d{4}-\d{3}[\dX])?$'),
  orcid_verified boolean not null default false,
  scholar_url    text not null default '' check (char_length(scholar_url) <= 300),
  website        text not null default '' check (char_length(website) <= 300),
  openalex_id    text not null default '' check (char_length(openalex_id) <= 80),
  metrics        jsonb not null default '{"works":0,"citations":0,"h":0}'::jsonb,
  imported       jsonb,
  cover          text not null default '' check (char_length(cover) <= 500),
  sample         boolean not null default false,
  joined         timestamptz not null default now()
);
-- Which part of the photo across the top of a profile shows: the point of the photo, as percentages across and down
-- it, that the member put in place. Empty means the middle. Added on 11 December 2026.
alter table public.profiles add column if not exists cover_x numeric(4,1) check (cover_x between 0 and 100);
alter table public.profiles add column if not exists cover_y numeric(4,1) check (cover_y between 0 and 100);

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'institutions_added_by_fkey') then
    alter table public.institutions add constraint institutions_added_by_fkey foreign key (added_by) references public.profiles (id) on delete set null;
  end if;
end $$;

-- A member's own settings, which only they can read, and what they agreed to when they joined: news by email (asked
-- for, never assumed), the terms of service (the version, which is the day it was written) and being 16 or over.
-- The times are written by the database itself (private.consent_stamp), so a member cannot change them.
create table if not exists public.member_settings (
  profile_id     text primary key references public.profiles (id) on delete cascade,
  nearby_notify  boolean not null default false,
  news_emails    boolean not null default false,
  news_emails_at timestamptz,
  terms_version  text not null default '' check (char_length(terms_version) <= 20),
  terms_at       timestamptz,
  over_16        boolean not null default false,
  over_16_at     timestamptz
);
-- Added on 11 December 2026, for a database made before then.
alter table public.member_settings add column if not exists news_emails boolean not null default false;
alter table public.member_settings add column if not exists news_emails_at timestamptz;
alter table public.member_settings add column if not exists terms_version text not null default '' check (char_length(terms_version) <= 20);
alter table public.member_settings add column if not exists terms_at timestamptz;
alter table public.member_settings add column if not exists over_16 boolean not null default false;
alter table public.member_settings add column if not exists over_16_at timestamptz;

create table if not exists public.follows (
  follower_id text not null references public.profiles (id) on delete cascade,
  followed_id text not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

create table if not exists public.publications (
  id         text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  profile_id text not null references public.profiles (id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 1000),
  authors    text not null default '' check (char_length(authors) <= 6000),
  venue      text not null default '' check (char_length(venue) <= 500),
  year       integer check (year is null or year between 1500 and 2100),
  cited_by   integer not null default 0 check (cited_by >= 0),
  doi        text not null default '' check (char_length(doi) <= 200),
  url        text not null default '' check (char_length(url) <= 600),
  source     text not null default '' check (char_length(source) <= 30),
  created_at timestamptz not null default now()
);
create index if not exists publications_profile_idx on public.publications (profile_id);

-- A member's work experience: the roles they have held, shown on their profile before their publications. "start"
-- and "end" are the first day of the month the role began and ended, and a role with no "end" is one the member holds
-- now. institution_id links the organisation to its page when it is one of the universities on The Grove.
-- Added on 12 December 2026.
create table if not exists public.experience (
  id             text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  profile_id     text not null references public.profiles (id) on delete cascade,
  role           text not null check (char_length(role) between 1 and 160),
  organisation   text not null check (char_length(organisation) between 1 and 200),
  institution_id text references public.institutions (id) on delete set null,
  place          text not null default '' check (char_length(place) <= 120),
  "start"        date not null check (extract(day from "start") = 1 and "start" >= date '1940-01-01'),
  "end"          date check ("end" is null or (extract(day from "end") = 1 and "end" >= "start")),
  about          text not null default '' check (char_length(about) <= 2000),
  created_at     timestamptz not null default now()
);

create table if not exists public.labs (
  id             text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  kind           text not null default 'Group' check (kind in ('Group', 'Lab')),
  name           text not null check (char_length(name) between 1 and 160),
  institution_id text references public.institutions (id) on delete set null,
  brand          text not null default '' check (brand ~ '^(#[0-9A-Fa-f]{6})?$'),
  brand_fg       text not null default '' check (brand_fg ~ '^(#[0-9A-Fa-f]{6})?$'),
  focus          text not null default '' check (char_length(focus) <= 300),
  about          text not null default '' check (char_length(about) <= 3000),
  website        text not null default '' check (char_length(website) <= 300),
  lead_id        text references public.profiles (id) on delete set null,
  sample         boolean not null default false,
  added_by       text references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now()
);
create table if not exists public.lab_members (
  lab_id     text not null references public.labs (id) on delete cascade,
  profile_id text not null references public.profiles (id) on delete cascade,
  primary key (lab_id, profile_id)
);

create table if not exists public.posts (
  id         text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  author_id  text not null references public.profiles (id) on delete cascade,
  kind       text not null default 'update' check (kind in ('update', 'paper', 'question', 'opportunity')),
  body       text not null check (char_length(body) between 1 and 5000),
  paper      jsonb,
  created_at timestamptz not null default now()
);
create index if not exists posts_author_idx on public.posts (author_id);
create table if not exists public.post_likes (
  post_id    text not null references public.posts (id) on delete cascade,
  profile_id text not null references public.profiles (id) on delete cascade,
  primary key (post_id, profile_id)
);
create table if not exists public.comments (
  id         text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  post_id    text not null references public.posts (id) on delete cascade,
  author_id  text not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 3000),
  created_at timestamptz not null default now()
);
create index if not exists comments_post_idx on public.comments (post_id);

-- A community can belong to an institution, and to one of its departments. A private one can be read only by its
-- members and by whoever started it, who lets people in when they ask (community_requests).
create table if not exists public.communities (
  id             text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  name           text not null check (char_length(name) between 1 and 120),
  theme          text not null default 'General' check (char_length(theme) <= 60),
  description    text not null default '' check (char_length(description) <= 600),
  created_by     text references public.profiles (id) on delete set null,
  institution_id text references public.institutions (id) on delete set null,
  department     text not null default '' check (char_length(department) <= 120),
  private        boolean not null default false,
  created_at     timestamptz not null default now()
);
-- Added on 11 December 2026, for a database made before then.
alter table public.communities add column if not exists institution_id text references public.institutions (id) on delete set null;
alter table public.communities add column if not exists department text not null default '' check (char_length(department) <= 120);
alter table public.communities add column if not exists private boolean not null default false;
create index if not exists communities_institution_idx on public.communities (institution_id);
create table if not exists public.channels (
  id           text primary key check (id ~ '^[a-z0-9_]{2,90}$'),
  community_id text not null references public.communities (id) on delete cascade,
  name         text not null check (name ~ '^[a-z0-9]{1,24}$'),
  topic        text not null default '' check (char_length(topic) <= 200),
  position     integer not null default 0,
  unique (community_id, name)
);
create table if not exists public.memberships (
  community_id text not null references public.communities (id) on delete cascade,
  profile_id   text not null references public.profiles (id) on delete cascade,
  primary key (community_id, profile_id)
);
-- Someone asking to join a private community. Only they and whoever started the community can see it.
create table if not exists public.community_requests (
  community_id text not null references public.communities (id) on delete cascade,
  profile_id   text not null references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (community_id, profile_id)
);
create index if not exists community_requests_profile_idx on public.community_requests (profile_id);
create table if not exists public.channel_messages (
  id         text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  channel_id text not null references public.channels (id) on delete cascade,
  author_id  text not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists channel_messages_channel_idx on public.channel_messages (channel_id, created_at);

create table if not exists public.conversations (
  id         text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  a          text not null references public.profiles (id) on delete cascade,
  b          text not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (a <> b)
);
create unique index if not exists conversations_pair_idx on public.conversations (least(a, b), greatest(a, b));
create table if not exists public.direct_messages (
  id              text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  conversation_id text not null references public.conversations (id) on delete cascade,
  sender_id       text not null references public.profiles (id) on delete cascade,
  body            text not null check (char_length(body) between 1 and 4000),
  created_at      timestamptz not null default now(),
  read_at         timestamptz
);
create index if not exists direct_messages_conversation_idx on public.direct_messages (conversation_id, created_at);

create table if not exists public.conferences (
  id       text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  name     text not null check (char_length(name) between 1 and 120),
  "full"   text not null default '' check (char_length("full") <= 300),
  field    text not null default '' check (char_length(field) <= 80),
  "start"  date,
  "end"    date,
  place    text not null default '' check (char_length(place) <= 200),
  url      text not null default '' check (char_length(url) <= 600),
  added_by text references public.profiles (id) on delete set null,
  deadline text not null default '' check (char_length(deadline) <= 300),
  due      date,
  checked  date
);
-- A project set up before conferences had deadlines: the three columns are added where they are missing.
-- deadline is what the conference says about sending in papers, due the last day a paper can be sent in,
-- and checked the day The Grove read both on the conference's own site (never set by a member).
alter table public.conferences add column if not exists deadline text not null default '' check (char_length(deadline) <= 300);
alter table public.conferences add column if not exists due date;
alter table public.conferences add column if not exists checked date;
create table if not exists public.conference_attendees (
  conference_id text not null references public.conferences (id) on delete cascade,
  profile_id    text not null references public.profiles (id) on delete cascade,
  primary key (conference_id, profile_id)
);

-- Grants, hackathons, fellowships and positions. One with no owner is listed by The Grove itself (see seed.sql).
create table if not exists public.opportunities (
  id         text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  kind       text not null check (kind ~ '^[a-z]{2,24}$'),
  area       text not null default '' check (char_length(area) <= 80),
  owner_id   text references public.profiles (id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 300),
  funder     text not null default '' check (char_length(funder) <= 200),
  about      text not null default '' check (char_length(about) <= 3000),
  detail     text not null default '' check (char_length(detail) <= 200),
  place      text not null default '' check (char_length(place) <= 200),
  closes     date,
  "start"    date,
  "end"      date,
  url        text not null default '' check (char_length(url) <= 600),
  checked    date,
  created_at timestamptz not null default now()
);
create table if not exists public.opportunity_interest (
  opportunity_id text not null references public.opportunities (id) on delete cascade,
  profile_id     text not null references public.profiles (id) on delete cascade,
  primary key (opportunity_id, profile_id)
);

create table if not exists public.datasets (
  id         text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  owner_id   text not null references public.profiles (id) on delete cascade,
  kind       text not null default 'Dataset' check (char_length(kind) <= 40),
  title      text not null check (char_length(title) between 1 and 300),
  about      text not null default '' check (char_length(about) <= 3000),
  format     text not null default '' check (char_length(format) <= 120),
  size       text not null default '' check (char_length(size) <= 120),
  licence    text not null default '' check (char_length(licence) <= 60),
  year       integer check (year is null or year between 1500 and 2100),
  url        text not null default '' check (char_length(url) <= 600),
  created_at timestamptz not null default now()
);
create table if not exists public.dataset_users (
  dataset_id text not null references public.datasets (id) on delete cascade,
  profile_id text not null references public.profiles (id) on delete cascade,
  primary key (dataset_id, profile_id)
);

-- Events that members post in Resources: lectures, seminars, talks and courses. Those that The Grove lists itself are
-- kept in js/events.js and not here. attend is 'in person', 'online' or 'both', or empty where the member did not say.
create table if not exists public.events (
  id         text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  owner_id   text not null references public.profiles (id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 300),
  host       text not null default '' check (char_length(host) <= 200),
  kind       text not null default '' check (char_length(kind) <= 40),
  field      text not null default '' check (char_length(field) <= 80),
  "start"    date not null,
  "end"      date check ("end" is null or "end" >= "start"),
  "time"     text not null default '' check (char_length("time") <= 60),
  place      text not null default '' check (char_length(place) <= 200),
  attend     text not null default '' check (attend in ('', 'in person', 'online', 'both')),
  about      text not null default '' check (char_length(about) <= 1000),
  url        text not null default '' check (char_length(url) <= 600),
  created_at timestamptz not null default now()
);

-- Views: a member asks a question, and researchers give their view on it. The views are kept in answers. A view can be
-- given only by a member with at least one publication on their profile (private.can_answer), once on each question,
-- and never on their own question. topic is the area the question is in, written as members write the fields on their
-- profiles, or empty. edited_at is when a question or a view was last changed, and the database writes it itself
-- (private.edit_stamp). Added on 29 December 2026.
create table if not exists public.questions (
  id         text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  author_id  text not null references public.profiles (id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 300),
  details    text not null default '' check (char_length(details) <= 5000),
  topic      text not null default '' check (char_length(topic) <= 80),
  created_at timestamptz not null default now(),
  edited_at  timestamptz
);
create table if not exists public.answers (
  id          text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  question_id text not null references public.questions (id) on delete cascade,
  author_id   text not null references public.profiles (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 8000),
  created_at  timestamptz not null default now(),
  edited_at   timestamptz,
  unique (question_id, author_id)
);

-- What the site needs to know about the project itself. Anyone can read it, and only the project can change it.
-- photos_base is where members' photos are kept once Cloudinary is connected (see SETUP.md). The photos function
-- writes it after it has tried the key, and until then photos are kept in Supabase storage.
create table if not exists public.settings (
  key   text primary key check (key ~ '^[a-z_]{2,40}$'),
  value text not null default '' check (char_length(value) <= 500)
);

-- Outside sources (see SETUP.md, Sources). The function called sources reads each of them and keeps the copy here
-- current. A row in this table is one source: what it is called, the credit the pages show, whether it is switched
-- on, and when it was last read. config holds anything the function should do differently for it, and note what
-- went wrong the last time, if anything did. Nobody but the project's own function changes these rows.
create table if not exists public.sources (
  id      text primary key check (id ~ '^[a-z0-9_]{2,40}$'),
  name    text not null check (char_length(name) between 1 and 80),
  url     text not null default '' check (char_length(url) <= 300),
  credit  text not null default '' check (char_length(credit) <= 400),
  fills   text not null default '' check (char_length(fills) <= 40),
  enabled boolean not null default true,
  config  jsonb not null default '{}'::jsonb,
  ran_at  timestamptz,
  ok_at   timestamptz,
  rows    integer not null default 0,
  note    text not null default '' check (char_length(note) <= 500)
);
-- New preprints, a few for each subject, replaced as the source announces more.
create table if not exists public.preprints (
  id         text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  subject    text not null default '' check (char_length(subject) <= 60),
  title      text not null check (char_length(title) between 1 and 500),
  authors    text not null default '' check (char_length(authors) <= 400),
  summary    text not null default '' check (char_length(summary) <= 500),
  category   text not null default '' check (char_length(category) <= 40),
  posted     date,
  url        text not null default '' check (char_length(url) <= 600),
  source     text references public.sources (id) on delete cascade,
  source_key text not null default '',
  fetched_at timestamptz
);
-- News on the Feed: headlines from the feeds of universities and research bodies, read twice a day by the function
-- called news (SETUP.md, News). Each row is one item as its feed gave it: the headline, a line of description where
-- the newsroom's terms allow one, the link, the day, who published it and, for a university on The Grove, which one.
-- Added on 11 December 2026.
create table if not exists public.news (
  id             text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  title          text not null check (char_length(title) between 1 and 300),
  summary        text not null default '' check (char_length(summary) <= 300),
  url            text not null default '' check (char_length(url) <= 600),
  posted         date,
  publisher      text not null default '' check (char_length(publisher) <= 120),
  institution_id text references public.institutions (id) on delete set null,
  source         text references public.sources (id) on delete cascade,
  source_key     text not null default '',
  fetched_at     timestamptz
);
create index if not exists news_source_idx on public.news (source) where source is not null;
create index if not exists news_institution_idx on public.news (institution_id);
-- A conference, an opportunity or a dataset that came from a source says which, under what name the source knows
-- it, and when it was last read there. One that The Grove or a member listed has no source. A dataset from a
-- source has no owner. A publication can be marked as retracted, which only the function does.
do $$ declare t text; begin
  foreach t in array array['conferences', 'opportunities', 'datasets'] loop
    execute format('alter table public.%I add column if not exists source text references public.sources (id) on delete cascade', t);
    execute format('alter table public.%I add column if not exists source_key text not null default %L', t, '');
    execute format('alter table public.%I add column if not exists fetched_at timestamptz', t);
    execute format('create index if not exists %I on public.%I (source) where source is not null', t || '_source_idx', t);
  end loop;
end $$;
alter table public.datasets alter column owner_id drop not null;
alter table public.publications add column if not exists retracted boolean not null default false;

-- 2. Helpers ------------------------------------------------------------------------------------------------
-- They are kept in their own schema, which the API does not expose, so none of them can be called from outside.

create schema if not exists private;
grant usage on schema private to authenticated;

-- The profile of whoever is making the request, or null for a visitor.
create or replace function private.me() returns text
language sql stable security definer set search_path = '' as
$$ select id from public.profiles where user_id = auth.uid() $$;

-- Whether the caller takes part in a conversation.
create or replace function private.in_conversation(conversation text) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.conversations c where c.id = conversation and private.me() in (c.a, c.b)) $$;

-- Whether the caller belongs to a community: a member of it, or whoever started it.
create or replace function private.in_community(community text) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.memberships m where m.community_id = community and m.profile_id = private.me())
       or exists (select 1 from public.communities c where c.id = community and c.created_by = private.me()) $$;

-- The community a channel belongs to.
create or replace function private.channel_community(channel text) returns text
language sql stable security definer set search_path = '' as
$$ select community_id from public.channels where id = channel $$;

-- A date on a new record is taken from the member's device. If it is more than five minutes out, the
-- database's own clock is used instead, and a date is never changed afterwards. The SQL editor is left alone.
create or replace function private.stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' then new.created_at := old.created_at; return new; end if;
  if new.created_at is null or abs(extract(epoch from (new.created_at - now()))) > 300 then new.created_at := now(); end if;
  return new;
end $$;

-- An ORCID iD counts as verified only when the member signed in through orcid.org with that same iD.
create or replace function private.check_orcid() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  new.orcid_verified := new.orcid <> '' and exists (
    select 1 from auth.identities i
    where i.user_id = auth.uid() and i.provider like 'custom:orcid%'
      and upper(coalesce(i.identity_data ->> 'sub', i.provider_id)) = upper(new.orcid));
  return new;
end $$;

-- When a member agrees to something, or changes their mind about news by email, the time is the database's own.
-- Saying that one is 16 or over cannot be taken back. The SQL editor is left alone.
create or replace function private.consent_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    new.news_emails_at := case when new.news_emails then now() end;
    new.terms_at := case when new.terms_version <> '' then now() end;
    new.over_16_at := case when new.over_16 then now() end;
    return new;
  end if;
  new.news_emails_at := case when new.news_emails is distinct from old.news_emails then now() else old.news_emails_at end;
  new.terms_at := case when new.terms_version is distinct from old.terms_version then (case when new.terms_version <> '' then now() end) else old.terms_at end;
  if old.over_16 then new.over_16 := true; new.over_16_at := old.over_16_at;
  else new.over_16_at := case when new.over_16 then now() end; end if;
  return new;
end $$;

-- Whether the caller can give their view on a question: a member with at least one publication on their profile. To
-- change who can, change this, and canAnswer in js/store.js to match.
create or replace function private.can_answer() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.publications p where p.profile_id = private.me()) $$;

-- When a question or a view is changed, the time of the change is the database's own, so that the page can say that it
-- was edited. The SQL editor is left alone.
create or replace function private.edit_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then new.edited_at := null; return new; end if;
  new.edited_at := case when (to_jsonb(new) - 'edited_at' - 'created_at') is distinct from (to_jsonb(old) - 'edited_at' - 'created_at') then now() else old.edited_at end;
  return new;
end $$;

-- A member removes their own account. Their profile and everything attached to it go with it. This is the one
-- helper the site calls directly, so it is the one that stays where the API can reach it. It acts only on the
-- account of whoever calls it.
create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  delete from auth.users where id = auth.uid();
end $$;

do $$ declare t text; begin
  foreach t in array array['posts', 'comments', 'channel_messages', 'direct_messages', 'labs', 'datasets', 'opportunities', 'events', 'community_requests', 'experience', 'questions', 'answers'] loop
    execute format('drop trigger if exists stamp on public.%I', t);
    execute format('create trigger stamp before insert or update on public.%I for each row execute function private.stamp()', t);
  end loop;
  foreach t in array array['questions', 'answers'] loop
    execute format('drop trigger if exists edit_stamp on public.%I', t);
    execute format('create trigger edit_stamp before insert or update on public.%I for each row execute function private.edit_stamp()', t);
  end loop;
end $$;
drop trigger if exists check_orcid on public.profiles;
create trigger check_orcid before insert or update on public.profiles for each row execute function private.check_orcid();
drop trigger if exists consent_stamp on public.member_settings;
create trigger consent_stamp before insert or update on public.member_settings for each row execute function private.consent_stamp();

-- 3. Who may do what ------------------------------------------------------------------------------------------

do $$ declare t text; begin
  foreach t in array array['institutions', 'profiles', 'member_settings', 'follows', 'publications', 'labs', 'lab_members', 'posts', 'post_likes', 'comments',
    'communities', 'channels', 'memberships', 'community_requests', 'channel_messages', 'conversations', 'direct_messages', 'conferences', 'conference_attendees',
    'opportunities', 'opportunity_interest', 'datasets', 'dataset_users', 'events', 'settings', 'sources', 'preprints', 'news', 'experience', 'questions', 'answers'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
  -- what anyone can read
  foreach t in array array['institutions', 'profiles', 'follows', 'publications', 'labs', 'lab_members', 'posts', 'post_likes', 'comments', 'communities',
    'conferences', 'conference_attendees', 'opportunities', 'opportunity_interest', 'datasets', 'dataset_users', 'events', 'settings',
    'sources', 'preprints', 'news', 'experience', 'questions', 'answers'] loop
    execute format('grant select on table public.%I to anon, authenticated', t);
    execute format('drop policy if exists "Anyone can read" on public.%I', t);
    execute format('create policy "Anyone can read" on public.%I for select to anon, authenticated using (true)', t);
  end loop;
  -- The channels, members and messages of a public community can be read by anyone; those of a private one only by
  -- its members and by whoever started it (the rules below). Anyone can see that a private community exists, what it
  -- is for and who started it, so that they can ask to join.
  foreach t in array array['channels', 'memberships', 'channel_messages'] loop
    execute format('grant select on table public.%I to anon, authenticated', t);
    execute format('drop policy if exists "Anyone can read" on public.%I', t);
  end loop;
  drop policy if exists "Anyone reads a public community" on public.channels;
  create policy "Anyone reads a public community" on public.channels for select to anon, authenticated
    using (exists (select 1 from public.communities c where c.id = channels.community_id and not c.private));
  drop policy if exists "Anyone reads a public community" on public.memberships;
  create policy "Anyone reads a public community" on public.memberships for select to anon, authenticated
    using (exists (select 1 from public.communities c where c.id = memberships.community_id and not c.private));
  drop policy if exists "Anyone reads a public community" on public.channel_messages;
  create policy "Anyone reads a public community" on public.channel_messages for select to anon, authenticated
    using (exists (select 1 from public.channels ch join public.communities c on c.id = ch.community_id where ch.id = channel_messages.channel_id and not c.private));
  -- what a member can add to, change and remove (the policies below say which rows)
  foreach t in array array['institutions', 'publications', 'labs', 'posts', 'communities', 'opportunities', 'datasets', 'events', 'member_settings', 'experience'] loop
    execute format('grant insert, update, delete on table public.%I to authenticated', t);
  end loop;
  foreach t in array array['follows', 'lab_members', 'post_likes', 'comments', 'channels', 'memberships', 'community_requests', 'channel_messages', 'conversations', 'conferences',
    'conference_attendees', 'opportunity_interest', 'dataset_users'] loop
    execute format('grant insert, delete on table public.%I to authenticated', t);
  end loop;
end $$;
-- A request to join can be read by the person asking and by whoever started the community, and by nobody else.
grant select on table public.community_requests to authenticated;
grant usage on schema public to anon, authenticated;
grant select on table public.member_settings, public.conversations, public.direct_messages to authenticated;
-- A paper: a member sets these columns and no others, so the mark that says a paper has been retracted is set only
-- by the sources function.
revoke insert, update on table public.publications from authenticated;
grant insert (id, profile_id, title, authors, venue, year, cited_by, doi, url, source, created_at) on table public.publications to authenticated;
grant update (title, authors, venue, year, cited_by, doi, url, source) on table public.publications to authenticated;
-- The settings are written by the project's own functions, with the project's own key, and by nobody else.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema public to service_role;
    grant select, insert, update, delete on table public.settings to service_role;
    -- and what the sources function reads and keeps current
    grant select, insert, update, delete on table public.sources, public.preprints, public.conferences, public.opportunities, public.datasets, public.publications to service_role;
    -- and what the news function keeps current
    grant select, insert, update, delete on table public.news to service_role;
    grant select, update on table public.profiles to service_role;
  end if;
end $$;
-- A profile: a member sets these columns and no others, so the account it belongs to, the sample mark and the
-- verified mark cannot be forged.
grant insert (id, name, title, institution_id, fields, bio, orcid, scholar_url, website, openalex_id, metrics, imported, cover, cover_x, cover_y, joined) on table public.profiles to authenticated;
grant update (name, title, institution_id, fields, bio, orcid, scholar_url, website, openalex_id, metrics, imported, cover, cover_x, cover_y) on table public.profiles to authenticated;
grant delete on table public.profiles to authenticated;
-- A message between two people: it can be sent, and the person it was sent to can mark it as read. Nothing else.
grant insert on table public.direct_messages to authenticated;
grant update (read_at) on table public.direct_messages to authenticated;
-- A question or a view: a member writes these columns and no others, so who wrote it, which question a view answers
-- and when either was written cannot be changed afterwards.
grant insert (id, author_id, title, details, topic, created_at) on table public.questions to authenticated;
grant update (title, details, topic) on table public.questions to authenticated;
grant delete on table public.questions to authenticated;
grant insert (id, question_id, author_id, body, created_at) on table public.answers to authenticated;
grant update (body) on table public.answers to authenticated;
grant delete on table public.answers to authenticated;

revoke all on function private.me(), private.in_conversation(text), private.in_community(text), private.channel_community(text), private.stamp(), private.check_orcid(), private.consent_stamp(),
  private.can_answer(), private.edit_stamp() from public;
grant execute on function private.me(), private.in_conversation(text), private.in_community(text), private.channel_community(text), private.can_answer() to authenticated;
revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;

-- A policy is dropped and made again, so that this file always leaves the rules as written here.
do $$
declare
  r record;
  rules text[][] := array[
    -- table, name, command, using, with check
    ['profiles', 'A member makes one profile, their own', 'insert', '', 'user_id = (select auth.uid()) and sample = false'],
    ['profiles', 'A member changes their own profile', 'update', 'user_id = (select auth.uid())', 'user_id = (select auth.uid())'],
    ['profiles', 'A member removes their own profile', 'delete', 'user_id = (select auth.uid())', ''],
    ['member_settings', 'A member reads their own settings', 'select', 'profile_id = (select private.me())', ''],
    ['member_settings', 'A member keeps their own settings', 'insert', '', 'profile_id = (select private.me())'],
    ['member_settings', 'A member changes their own settings', 'update', 'profile_id = (select private.me())', 'profile_id = (select private.me())'],
    ['member_settings', 'A member removes their own settings', 'delete', 'profile_id = (select private.me())', ''],
    ['institutions', 'A signed in person adds an institution', 'insert', '', 'added_by is null or added_by = (select private.me())'],
    ['institutions', 'Whoever added an institution changes it', 'update', 'added_by = (select private.me())', 'added_by = (select private.me())'],
    ['institutions', 'Whoever added an institution removes it', 'delete', 'added_by = (select private.me())', ''],
    ['follows', 'A member follows as themselves', 'insert', '', 'follower_id = (select private.me())'],
    ['follows', 'A member stops following', 'delete', 'follower_id = (select private.me())', ''],
    ['publications', 'A member adds their own papers', 'insert', '', 'profile_id = (select private.me())'],
    ['publications', 'A member changes their own papers', 'update', 'profile_id = (select private.me())', 'profile_id = (select private.me())'],
    ['publications', 'A member removes their own papers', 'delete', 'profile_id = (select private.me())', ''],
    ['labs', 'A member adds a group or lab', 'insert', '', 'added_by = (select private.me()) and sample = false'],
    ['labs', 'Whoever added a group or lab changes it', 'update', 'added_by = (select private.me())', 'added_by = (select private.me()) and sample = false'],
    ['labs', 'Whoever added a group or lab removes it', 'delete', 'added_by = (select private.me())', ''],
    ['lab_members', 'A member joins as themselves', 'insert', '', 'profile_id = (select private.me())'],
    ['lab_members', 'A member leaves', 'delete', 'profile_id = (select private.me())', ''],
    ['posts', 'A member posts as themselves', 'insert', '', 'author_id = (select private.me())'],
    ['posts', 'A member changes their own post', 'update', 'author_id = (select private.me())', 'author_id = (select private.me())'],
    ['posts', 'A member removes their own post', 'delete', 'author_id = (select private.me())', ''],
    ['post_likes', 'A member likes as themselves', 'insert', '', 'profile_id = (select private.me())'],
    ['post_likes', 'A member takes back a like', 'delete', 'profile_id = (select private.me())', ''],
    ['comments', 'A member comments as themselves', 'insert', '', 'author_id = (select private.me())'],
    ['comments', 'A member removes their own comment', 'delete', 'author_id = (select private.me())', ''],
    ['communities', 'A member starts a community', 'insert', '', 'created_by = (select private.me())'],
    ['communities', 'Whoever started a community changes it', 'update', 'created_by = (select private.me())', 'created_by = (select private.me())'],
    ['communities', 'Whoever started a community removes it', 'delete', 'created_by = (select private.me())', ''],
    ['channels', 'A member of a community adds a channel', 'insert', '', 'exists (select 1 from public.memberships m where m.community_id = channels.community_id and m.profile_id = (select private.me())) or exists (select 1 from public.communities c where c.id = channels.community_id and c.created_by = (select private.me()))'],
    ['channels', 'Whoever started a community removes a channel', 'delete', 'exists (select 1 from public.communities c where c.id = channels.community_id and c.created_by = (select private.me()))', ''],
    ['channels', 'Members read their private community', 'select', 'private.in_community(community_id)', ''],
    ['memberships', 'A member joins as themselves', 'insert', '', 'profile_id = (select private.me()) and exists (select 1 from public.communities c where c.id = memberships.community_id and (not c.private or c.created_by = (select private.me())))'],
    ['memberships', 'Whoever started a private community lets in someone who asked', 'insert', '', 'exists (select 1 from public.communities c where c.id = memberships.community_id and c.created_by = (select private.me())) and exists (select 1 from public.community_requests r where r.community_id = memberships.community_id and r.profile_id = memberships.profile_id)'],
    ['memberships', 'A member leaves', 'delete', 'profile_id = (select private.me())', ''],
    ['memberships', 'Whoever started a community removes a member', 'delete', 'exists (select 1 from public.communities c where c.id = memberships.community_id and c.created_by = (select private.me()))', ''],
    ['memberships', 'Members see who belongs to their private community', 'select', 'profile_id = (select private.me()) or private.in_community(community_id)', ''],
    ['community_requests', 'A member asks to join a private community', 'insert', '', 'profile_id = (select private.me()) and exists (select 1 from public.communities c where c.id = community_requests.community_id and c.private) and not private.in_community(community_id)'],
    ['community_requests', 'The asker and whoever started the community see a request', 'select', 'profile_id = (select private.me()) or exists (select 1 from public.communities c where c.id = community_requests.community_id and c.created_by = (select private.me()))', ''],
    ['community_requests', 'The asker withdraws, or whoever started the community answers', 'delete', 'profile_id = (select private.me()) or exists (select 1 from public.communities c where c.id = community_requests.community_id and c.created_by = (select private.me()))', ''],
    ['channel_messages', 'Members read their private community', 'select', 'private.in_community(private.channel_community(channel_id))', ''],
    ['channel_messages', 'A member writes as themselves', 'insert', '', 'author_id = (select private.me()) and private.in_community(private.channel_community(channel_id))'],
    ['channel_messages', 'A member removes their own message', 'delete', 'author_id = (select private.me())', ''],
    ['conversations', 'Only the two people in it can see a conversation', 'select', '(select private.me()) in (a, b)', ''],
    ['conversations', 'A member opens a conversation they are part of', 'insert', '', '(select private.me()) in (a, b)'],
    ['direct_messages', 'Only the two people in it can read a message', 'select', 'private.in_conversation(conversation_id)', ''],
    ['direct_messages', 'A member sends as themselves, in their own conversation', 'insert', '', 'sender_id = (select private.me()) and private.in_conversation(conversation_id) and read_at is null'],
    ['direct_messages', 'The person a message was sent to marks it as read', 'update', 'private.in_conversation(conversation_id) and sender_id <> (select private.me())', 'private.in_conversation(conversation_id) and sender_id <> (select private.me())'],
    ['conferences', 'A member adds a conference', 'insert', '', 'added_by = (select private.me()) and checked is null and source is null'],
    ['conferences', 'Whoever added a conference removes it', 'delete', 'added_by = (select private.me())', ''],
    ['conference_attendees', 'A member says they are going', 'insert', '', 'profile_id = (select private.me())'],
    ['conference_attendees', 'A member says they are not going', 'delete', 'profile_id = (select private.me())', ''],
    ['opportunities', 'A member posts an opportunity', 'insert', '', 'owner_id = (select private.me()) and checked is null and source is null'],
    ['opportunities', 'A member changes what they posted', 'update', 'owner_id = (select private.me())', 'owner_id = (select private.me()) and checked is null and source is null'],
    ['opportunities', 'A member removes what they posted', 'delete', 'owner_id = (select private.me())', ''],
    ['opportunity_interest', 'A member shows interest as themselves', 'insert', '', 'profile_id = (select private.me())'],
    ['opportunity_interest', 'A member takes back their interest', 'delete', 'profile_id = (select private.me())', ''],
    ['datasets', 'A member shares a dataset', 'insert', '', 'owner_id = (select private.me()) and source is null'],
    ['datasets', 'A member changes their own dataset', 'update', 'owner_id = (select private.me())', 'owner_id = (select private.me()) and source is null'],
    ['datasets', 'A member removes their own dataset', 'delete', 'owner_id = (select private.me())', ''],
    ['dataset_users', 'A member says they use a dataset', 'insert', '', 'profile_id = (select private.me())'],
    ['dataset_users', 'A member says they no longer use it', 'delete', 'profile_id = (select private.me())', ''],
    ['events', 'A member posts an event', 'insert', '', 'owner_id = (select private.me())'],
    ['events', 'A member changes their own event', 'update', 'owner_id = (select private.me())', 'owner_id = (select private.me())'],
    ['events', 'A member removes their own event', 'delete', 'owner_id = (select private.me())', ''],
    ['experience', 'A member adds a role of their own', 'insert', '', 'profile_id = (select private.me())'],
    ['experience', 'A member changes a role of their own', 'update', 'profile_id = (select private.me())', 'profile_id = (select private.me())'],
    ['experience', 'A member removes a role of their own', 'delete', 'profile_id = (select private.me())', ''],
    ['questions', 'A member asks as themselves', 'insert', '', 'author_id = (select private.me())'],
    ['questions', 'A member changes their own question', 'update', 'author_id = (select private.me())', 'author_id = (select private.me())'],
    ['questions', 'A member removes their own question', 'delete', 'author_id = (select private.me())', ''],
    ['answers', 'A researcher gives their view as themselves, never on their own question', 'insert', '', 'author_id = (select private.me()) and (select private.can_answer()) and not exists (select 1 from public.questions q where q.id = answers.question_id and q.author_id = (select private.me()))'],
    ['answers', 'A member changes their own view', 'update', 'author_id = (select private.me())', 'author_id = (select private.me())'],
    ['answers', 'A member removes their own view', 'delete', 'author_id = (select private.me())', '']
  ];
  i int;
begin
  for i in 1 .. array_length(rules, 1) loop
    execute format('drop policy if exists %I on public.%I', rules[i][2], rules[i][1]);
    execute format('create policy %I on public.%I for %s to authenticated %s %s', rules[i][2], rules[i][1], rules[i][3],
      case when rules[i][4] <> '' then 'using (' || rules[i][4] || ')' else '' end,
      case when rules[i][5] <> '' then 'with check (' || rules[i][5] || ')' else '' end);
  end loop;
end $$;

-- Whether The Grove takes new members. While it is in pre-launch it does not: members who already have a profile carry
-- on as before, and nobody can make a new one, whatever asks. The site keeps the same rule (CQ.JOINING_OPEN in
-- js/app.js). To open The Grove, change false to true here, run these lines, and set that to true as well.
-- Added on 13 December 2026.
create or replace function private.joining_open() returns boolean
language sql stable set search_path = '' as $$ select false $$;
revoke all on function private.joining_open() from public;
grant execute on function private.joining_open() to authenticated;
drop policy if exists "Only while The Grove takes new members" on public.profiles;
create policy "Only while The Grove takes new members" on public.profiles as restrictive for insert to authenticated
  with check ((select private.joining_open()));

-- An earlier version of this file kept the helpers where the API could reach them. They are removed here, after
-- the rules above have been made again without them.
drop function if exists public.in_conversation(text);
drop function if exists public.me();
drop function if exists public.stamp();
drop function if exists public.check_orcid();

-- 4. Indexes on the links between tables, so that removing a record with much attached to it stays quick -------
create index if not exists institutions_added_by_idx on public.institutions (added_by);
create index if not exists profiles_institution_idx on public.profiles (institution_id);
create index if not exists follows_followed_idx on public.follows (followed_id);
create index if not exists labs_institution_idx on public.labs (institution_id);
create index if not exists labs_lead_idx on public.labs (lead_id);
create index if not exists labs_added_by_idx on public.labs (added_by);
create index if not exists lab_members_profile_idx on public.lab_members (profile_id);
create index if not exists post_likes_profile_idx on public.post_likes (profile_id);
create index if not exists comments_author_idx on public.comments (author_id);
create index if not exists communities_created_by_idx on public.communities (created_by);
create index if not exists memberships_profile_idx on public.memberships (profile_id);
create index if not exists channel_messages_author_idx on public.channel_messages (author_id);
create index if not exists conversations_a_idx on public.conversations (a);
create index if not exists conversations_b_idx on public.conversations (b);
create index if not exists direct_messages_sender_idx on public.direct_messages (sender_id);
create index if not exists conferences_added_by_idx on public.conferences (added_by);
create index if not exists conference_attendees_profile_idx on public.conference_attendees (profile_id);
create index if not exists opportunities_owner_idx on public.opportunities (owner_id);
create index if not exists opportunity_interest_profile_idx on public.opportunity_interest (profile_id);
create index if not exists datasets_owner_idx on public.datasets (owner_id);
create index if not exists dataset_users_profile_idx on public.dataset_users (profile_id);
create index if not exists events_owner_idx on public.events (owner_id);
create index if not exists experience_profile_idx on public.experience (profile_id);
create index if not exists experience_institution_idx on public.experience (institution_id);
create index if not exists questions_author_idx on public.questions (author_id);
create index if not exists answers_author_idx on public.answers (author_id);

-- 5. Photos across the top of a profile ---------------------------------------------------------------------------
-- One public bucket. A member can put files only in the folder named after their own account.
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('covers', 'covers', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];
    drop policy if exists "Colloquy covers: a member sees their own files" on storage.objects;
    drop policy if exists "Colloquy covers: a member adds their own photo" on storage.objects;
    drop policy if exists "Colloquy covers: a member replaces their own photo" on storage.objects;
    drop policy if exists "Colloquy covers: a member removes their own photo" on storage.objects;
    create policy "Colloquy covers: a member sees their own files" on storage.objects for select to authenticated
      using (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
    create policy "Colloquy covers: a member adds their own photo" on storage.objects for insert to authenticated
      with check (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
    create policy "Colloquy covers: a member replaces their own photo" on storage.objects for update to authenticated
      using (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text)
      with check (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
    create policy "Colloquy covers: a member removes their own photo" on storage.objects for delete to authenticated
      using (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
  end if;
end $$;

-- Tell the API that the tables have changed.
notify pgrst, 'reload schema';
