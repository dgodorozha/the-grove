-- The Grove: reading the outside sources every night.
-- Run this once, after schema.sql and seed.sql, and after the function called sources has been deployed
-- (SETUP.md, Sources). Put the address of your own project in place of YOUR-PROJECT below.
--
-- It asks the function for each source that is switched on, one request for each, at 03:23 UTC. The function
-- answers at once and reads the source afterwards. It needs no key: a source is read at most once every six hours
-- however often it is asked for. To stop the nightly reading, run:  select cron.unschedule('the-grove-sources');
--
-- The news feeds on the Feed are sources too, read by the function called news twice a day, at 06:41 and 14:41 UTC.
-- To stop that, run:  select cron.unschedule('the-grove-news');

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;

do $$ begin
  if exists (select 1 from cron.job where jobname = 'the-grove-sources') then perform cron.unschedule('the-grove-sources'); end if;
end $$;
select cron.schedule('the-grove-sources', '23 3 * * *', $job$
  select net.http_post(
    url := 'https://YOUR-PROJECT.supabase.co/functions/v1/sources',
    body := jsonb_build_object('run', s.id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 10000)
  from public.sources s
  where s.enabled and s.fills not in ('lookup', 'news')
$job$);

do $$ begin
  if exists (select 1 from cron.job where jobname = 'the-grove-news') then perform cron.unschedule('the-grove-news'); end if;
end $$;
select cron.schedule('the-grove-news', '41 6,14 * * *', $job$
  select net.http_post(
    url := 'https://YOUR-PROJECT.supabase.co/functions/v1/news',
    body := jsonb_build_object('run', s.id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 10000)
  from public.sources s
  where s.enabled and s.fills = 'news'
$job$);
