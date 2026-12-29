# Putting The Grove online with real accounts

The site is published on GitHub Pages. Accounts, profiles, posts and messages are kept in a Supabase project on its free plan.

## What is already done

The Supabase side was set up on 30 November 2026.

- **The project.** It is called `colloquy`, in the Colloquy organisation, in London (`eu-west-2`): the names they were given before the site became The Grove. No visitor sees either, and both can be changed in Supabase's own settings. Its address is `https://rghvwlupjvbtznqrzpgc.supabase.co`.
- **The tables and the rules.** `supabase/schema.sql` has been run: 31 tables, with row level security switched on for every one of them. The 26th, `events`, holds the events that members post in Resources, the 27th, `news`, the headlines on the Feed, and the 28th, `community_requests`, the requests to join a private community. All three were added on 11 December 2026, when communities also gained an institution, a department and the choice of being private. The 29th, `experience`, holds the roles that members list as their work experience, and was added on 12 December 2026, a day after profiles gained the place of their photo (`cover_x` and `cover_y`). The 30th and 31st, `questions` and `answers`, hold the questions and views on the page called Views, and were added on 29 December 2026 (see Views below).
- **What The Grove lists itself.** `supabase/seed.sql` has been run: the 8 universities, the 9 grants for writers and, since 6 December 2026, 22 conferences with their deadlines for papers and two journals, and, since 11 December 2026, 22 workshops, symposia and scientific meetings. On that day the table of conferences gained three columns (`deadline`, `due` and `checked`) and the rule that only The Grove sets the day of checking. It adds no invented people, so the hosted site starts with no members.
- **Photos.** The storage bucket for the photos across the top of profiles is there, with its rules. So is the function that keeps photos at Cloudinary instead, which waits for a Cloudinary key (see More room for photos, below).
- **Outside sources.** Since 6 December 2026 the function `sources` is on the project and a job in the database runs it every night. It fills conferences, funding calls, preprints and data from the sources listed under Outside sources below.
- **News on the Feed.** Since 11 December 2026 the function `news` is on the project as well, and a second job in the database runs it twice a day. It fills the news on the Feed from the feeds listed under News on the Feed below.
- **Sign in emails.** Since 11 December 2026 the function `send-email` is on the project too. It sends the sign in emails from The Grove's Gmail address once Google's permission and Supabase's hook are in place (step 4 below). Until then it refuses every call, and Supabase sends the emails itself.
- **Pre-launch: no new members.** Since 13 December 2026 The Grove takes no new members. A line above every page says that it is in pre-launch and not accepting sign-ups, the sign in pages only sign people in, and a code goes only to an address that already has an account (anyone else is told that there is no account for that address). Members who already have an account sign in as before. The database refuses a new profile too, whatever asks for it: the rule called Only while The Grove takes new members lets one be made only when `private.joining_open()` answers true, and for now it answers false. To open The Grove, set `CQ.JOINING_OPEN` to `true` near the top of `js/app.js`, run `create or replace function private.joining_open() returns boolean language sql stable set search_path = '' as $$ select true $$;` in the project's SQL editor, and change `false` to `true` in the same function in `supabase/schema.sql` so that the file matches. To stop new accounts at Supabase's end as well, switch off Allow new users to sign up under Authentication, then Sign In / Providers (https://supabase.com/dashboard/project/rghvwlupjvbtznqrzpgc/auth/providers), and switch it on again at launch.
- **The site.** `js/config.js` says `mode: 'supabase'` and holds the project's address and its publishable key. The publishable key is meant to be public: what anyone may read or change is decided by the rules in `schema.sql`. Never put a secret key (`sb_secret_`) or a `service_role` key in the site.
- **The repository.** The files were pushed to `dgodorozha/the-grove` on GitHub on 1 December 2026, `js/config.js` among them, as it is.

How it was checked:

- The tables, rules, permissions and indexes on the project were compared with the copy the tests run on. They are the same.
- The rules were then tried on the project itself. Three throwaway accounts and a visitor went through 56 checks between them: posting in someone else's name, reading a conversation between two other people, forging a verified ORCID iD, putting a photo in someone else's folder, removing an account, and so on. Each was allowed or refused as intended. All of it was undone afterwards, so the project holds no accounts.
- Supabase's own report on the project shows one security notice, and it is intended: a member who has signed in can call the function that removes their own account. It also lists indexes that have not been used yet, which is what an empty database looks like.

What could not be tried from here is the published site talking to the project, and the sign in email. Steps 1 to 3 below are that test.

## What is left to do

### 1. Switch GitHub Pages on

The files of the site are in the repository `dgodorozha/the-grove` (https://github.com/dgodorozha/the-grove), on the branch `main`. GitHub does not publish a repository until it is told to.

Open the repository's Settings, then Pages (https://github.com/dgodorozha/the-grove/settings/pages). Under Build and deployment choose Deploy from a branch, then `main` and `/ (root)`, and save.

The site appears at `https://dgodorozha.github.io/the-grove/` a few minutes later. GitHub says it can take up to ten. Anyone can read it from that moment. Signing in needs the steps below.

### 2. Tell Supabase where the site is

In the project, open Authentication, then URL Configuration (https://supabase.com/dashboard/project/rghvwlupjvbtznqrzpgc/auth/url-configuration).

- Site URL: `https://dgodorozha.github.io/the-grove/`
- Redirect URLs: add `https://dgodorozha.github.io/the-grove/**`

Until this is done, the link in the sign in email leads to an address on the reader's own computer, where there is nothing.

### 3. Try it with your own address

Open the site, choose Continue with email, and use the address of your Supabase account. For now Supabase sends email only to members of the project's organisation, and only two emails an hour.

The email holds a link and no code, so leave the box for the code empty and open the link. It brings you back to The Grove signed in, and you make your profile. You are the first member. In the project, Table Editor shows the row in `profiles`.

### 4. Send the sign in emails from The Grove's Gmail address

Until this is done, Supabase sends the emails itself: two an hour at most, with a link and no code, and by Supabase's own account only to members of the project's organisation.

The function `send-email` (its source is `supabase/functions/send-email/index.ts`) does the sending instead. Supabase hands it every email it would send, through the hook called Send Email, and the function sends it from thegrovesocialnetwork@gmail.com through the Gmail API. It writes the emails itself: the code, in the subject and the body, and a link that does the same. Gmail lets a personal account send about 500 emails a day. No app password is needed. The function uses a refresh token instead: permission, given once by the Gmail account, to send email and do nothing else.

In Google, in a window signed in only to thegrovesocialnetwork@gmail.com:

1. Open https://console.cloud.google.com/auth/overview/personal. Choose Create a new project and call it The Grove. Keep the client type as Web application, name the client The Grove emails, and add the redirect URI `https://developers.google.com/oauthplayground`. Untick Use this client for an AI-powered agent, accept the policy and choose Continue. This is Google's Personal mode: only the account that made the client can use it, Google does not need to check it, and the permission does not lapse after seven days.
2. Keep the client ID and the client secret. Google shows the secret only once.
3. With the new project selected, open https://console.cloud.google.com/apis/library/gmail.googleapis.com and choose Enable.
4. Open https://developers.google.com/oauthplayground. Under the gear at the top right, tick Use your own OAuth credentials and enter the client ID and secret, leaving the flow on Server-side and the access type on Offline. In Step 1, enter `https://www.googleapis.com/auth/gmail.send`, choose Authorize APIs, sign in as the Grove account and allow it. In Step 2, choose Exchange authorization code for tokens and copy the refresh token. If Google answers redirect_uri_mismatch, the new client is not live yet: wait five minutes and try again.

In Supabase:

5. Open Edge Functions, then Secrets (https://supabase.com/dashboard/project/rghvwlupjvbtznqrzpgc/functions/secrets), and add `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` and `GMAIL_REFRESH_TOKEN`.
6. Open Authentication, then Auth Hooks (https://supabase.com/dashboard/project/rghvwlupjvbtznqrzpgc/auth/hooks). Add a Send Email hook of the HTTPS kind, with the address `https://rghvwlupjvbtznqrzpgc.supabase.co/functions/v1/send-email`, and choose Generate secret. Before saving the hook, copy the secret into the function's secrets as `SEND_EMAIL_HOOK_SECRET`. Then save the hook.
7. Raise the limit under Authentication, Rate Limits (https://supabase.com/dashboard/project/rghvwlupjvbtznqrzpgc/auth/rate-limits), to 100 an hour, say.

Then sign in once with an address outside the organisation. The email comes from The Grove, with the code in its subject.

**If the emails stop.** The function's log (Edge Functions, then send-email, then Logs) says why, and never shows a code or an address. `invalid_grant` means Google has cancelled the refresh token, as it does when the Gmail account's password is changed: repeat step 4 and replace `GMAIL_REFRESH_TOKEN`. To go back to Supabase's own email at once, switch the hook off under Auth Hooks.

**The other way: a domain of your own.** The services that Supabase's guide names (Resend, Amazon SES, Postmark, SendGrid, ZeptoMail and Brevo) send on behalf of a domain, not of an address at Gmail or at a university. A domain costs roughly £10 a year. With one, Resend's free plan allows 100 emails a day and 3,000 a month, and Brevo's 300 a day, and the site itself can move to the domain later. Such a service is entered under Authentication, then Emails, then SMTP Settings (https://supabase.com/dashboard/project/rghvwlupjvbtznqrzpgc/auth/smtp), with the hook switched off. Supabase then writes the emails from its own templates, so the code has to be put into them: under Authentication, then Emails (https://supabase.com/dashboard/project/rghvwlupjvbtznqrzpgc/auth/templates), give the templates called Confirm signup and Magic Link this subject and body.

Subject:

```
Your code for The Grove
```

Body:

```
<h2>Your code for The Grove</h2>
<p>Enter this code on The Grove to sign in:</p>
<p style="font-size:24px;letter-spacing:4px"><strong>{{ .Token }}</strong></p>
<p>Or open this link: <a href="{{ .ConfirmationURL }}">sign in to The Grove</a></p>
<p>If you did not ask for this, ignore this email.</p>
```

A code is better than a link alone for university addresses: some mail systems open every link to check it, which uses the link up before the person clicks it.

## More room for photos: Cloudinary

Supabase's free plan keeps 1 GB of files. Cloudinary's free plan has no end date and asks for no payment card. It gives 25 credits a month, and a credit is 1 GB stored or 1 GB viewed. The Grove can keep members' photos there instead.

The project is ready for it. A function on the project called `photos` (its source is `supabase/functions/photos/index.ts`) takes a photo from a member, checks who they are, and keeps it at Cloudinary. The Cloudinary key stays on the project as a secret. It is never in the site. Until a key is there, photos go to Supabase storage as before, so nothing breaks in the meantime.

What is left to do:

1. Open a free account at cloudinary.com.
2. In the Cloudinary console, find three values. The cloud name is on the Dashboard. The API key and the API secret are under Settings, API Keys.
3. In the Supabase project, open Edge Functions, then Secrets (https://supabase.com/dashboard/project/rghvwlupjvbtznqrzpgc/functions/secrets). Add three secrets, named exactly:
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
4. Open `https://rghvwlupjvbtznqrzpgc.supabase.co/functions/v1/photos` in a browser. The function tries the key by keeping a one pixel picture at Cloudinary and removing it again. If that works it switches the site over and says so. If something is wrong it says what, and changes nothing.

From then on a new photo goes to Cloudinary. A photo already in Supabase storage stays where it is until its owner replaces it. Each member has one photo at Cloudinary, kept as `colloquy/covers/` followed by the id of their account, so a new photo takes the place of the old one and no member can fill the storage. Removing a photo, or an account, removes the file at Cloudinary.

How this was checked: the function was run here against a stand in for Cloudinary that checks every request with Cloudinary's own library, and the site was tested with it in a browser. On the project itself the function is deployed and answers, and it can read and save its setting. What could not be tried is Cloudinary itself, which needs your key. Step 4 is that test.

Things to know:

- **Keep the secrets in place.** Once photos are at Cloudinary the function needs the key to add, replace or remove one. Without it the photos already there still show, but a member who has one cannot remove their account.
- **What the credits cover.** Storing, viewing and transformations (1,000 to a credit) all draw on the same 25. The Grove shows photos as they were stored and uses no transformations. Cloudinary describes the free limits as soft: when they are passed it asks you to move to a paid plan.
- **Stopping others using your credits.** Anyone who knows the address of a photo can ask Cloudinary for altered versions of it, and each new version counts as a transformation. Cloudinary's Settings, Security has Strict transformations, which refuses these. After switching it on, check that a profile photo still shows.
- **The privacy notice.** Once this is on, photos are kept by Cloudinary, so the notice should say so.
- **Going back.** Do not take the secrets away to go back to Supabase storage. Ask for the photos to be moved back first.

## Outside sources

Some of what The Grove lists is typed in by nobody: it is read every night from where it is published. A function on the project called `sources` (its source is `supabase/functions/sources/index.ts`) does the reading, and a job in the database asks it for each source at 03:23 UTC (`supabase/schedule.sql`). The table `sources` has a row for each: whether it is switched on, when it was last read, how many entries it gave and, if the last reading failed, why. Opening `https://rghvwlupjvbtznqrzpgc.supabase.co/functions/v1/sources` in a browser says the same in plain words.

| Source | What it fills | Terms |
| --- | --- | --- |
| CCF Deadlines and Hugging Face AI Deadlines | Conferences in computer science and machine learning, with their deadlines | MIT licence. Kept by volunteers and, at Hugging Face, by AI agents, so each entry says "not checked by The Grove" |
| INSPIRE | Conferences in physics: particle physics, astrophysics, cosmology, nuclear and quantum physics | Its records are in the public domain (CC0). Read through its documented API |
| MathMeetings.net | Conferences, workshops and schools in mathematics, each under the area of its first subject tag | A list anyone may add to, read from the JSON copy it publishes. It states no licence |
| PhilEvents | Conferences in philosophy, by area | Read from the export it offers to developers. Its terms say listings are not to be reproduced without permission, so only the name, dates, place and a link to its own page are taken. An entry with no place is held online and says so, and a single day held online is taken to be a talk and left out. Switch it off if in doubt |
| EconBiz | Conferences in economics and business studies | The event calendar of the ZBW, read through its API, which asks for polite use |
| IUPAC | Chemistry conferences that IUPAC endorses | Read from the calendar on its site |
| European Geosciences Union | Meetings in the Earth, planetary and space sciences | Read from the calendar file it offers for export |
| Databio conference list | Computational biology conferences, with their deadlines | MIT licence, kept on GitHub |
| UKRI Funding Finder | Grants and fellowships | CC BY-NC-SA 4.0: the credit stays on the page, and the entries are not for commercial use |
| Grants.gov | Grants and fellowships from the government of the United States | Public |
| EU Funding and Tenders Portal | Calls from the European Commission | Public. The address the function reads is not one the Commission documents, so it may stop answering |
| jobs.ac.uk | Positions | Switched off. Its page on feeds says they are there for showing its jobs on other sites, but on 6 December 2026 the addresses of the feeds answered Page not found. Switch it on if the feeds return |
| INSPIRE (`inspire_jobs`) | Positions and fellowships in physics, astronomy and the mathematics and computing around them | Read from the open interface of INSPIRE. Each entry links to the advert |
| OpenAlex (`openalex_journals`) | Journals: the most cited in each of 41 fields, with what each charges authors | CC0. Read once a week |
| arXiv | New preprints on the feed | The titles and abstracts are CC0. One request every three seconds. The Grove links to arXiv and keeps no papers |
| OpenAlex | Members' publications, citation counts and the mark on a retracted paper | CC0. The retractions are from the Retraction Watch database, which Crossref keeps open |
| Hugging Face Hub | Data in use elsewhere, in Datasets under Resources | Public |
| DataCite, DOAJ and UKRI Gateway to Research | Searched only when a visitor asks: a DOI in the form for sharing data, open access journals, projects funded at an institution | DOAJ's records are CC0. Gateway to Research is free for any purpose |

- **Conference lists of other fields.** The seven lists from INSPIRE to Databio have no code of their own. Each is JSON, a calendar file, a feed or CSV, and the function reads it as a short description says: where the entries are, and where in each entry the name, the dates, the place and the link are. Those descriptions are in the function (`LISTS`), and any word in a row's `config` replaces the same word there. So another list needs only a new row in `sources` with `fills` set to `conferences` and a `config` such as `{"kind": "ical", "url": "https://example.org/meetings.ics", "field": "Linguistics"}`; the top of that part of the function lists the words a `config` can use. `{"dry": true}` makes a trial reading, which writes nothing and puts what it found in the function's log. Each list is filed under a discipline (`field`), with an area after a colon where the list gives one, as in `Physics: Astrophysics`, and the Conferences page groups its bar the same way.
- **Fields with no list.** Medicine, law, engineering, education, history, languages and most of the social sciences have no open list that can be read this way. Conferences in those fields appear when a member posts them or The Grove lists them.
- **What a source cannot do.** An entry from a source never stands in for one that The Grove or a member listed: a conference that The Grove checked itself is left out of what the lists give. Where two lists hold the same conference, the list whose `id` comes first in the alphabet keeps it and the other leaves it out, so the conference is shown once and under the same discipline every night. Only the function can write these entries, mark a paper as retracted or change the table of sources.
- **Switching a source off or on.** In Table Editor open `sources` and change `enabled`. To take away what a source has filled as well, delete its rows, for example `delete from conferences where source = 'ccf_deadlines';` (and the same for `opportunities`, `datasets` and `preprints`).
- **Reading one now.** A source is read at most once every six hours, however often it is asked for. To read one sooner, clear `ran_at` on its row and run `select net.http_post(url := 'https://rghvwlupjvbtznqrzpgc.supabase.co/functions/v1/sources', body := '{"run": "ukri"}'::jsonb);` in SQL Editor.
- **When a source changes.** If a site changes its pages or its address, its row says "Could not be read" and why, and what it had filled stays until it can be read again. The same happens if a source suddenly gives far fewer entries than before. `config` on the row can point the function at another address (`{"url": "..."}`) or change how much it takes (`{"rows": 40}`) without touching the function.
- **Journals by field.** For each field the function asks OpenAlex for the journals with the highest h index and keeps the first few whose papers are mostly in that field, so a journal that publishes across the sciences is listed once, where it publishes most. The fields, their groups and how many journals each takes are the list `JOURNAL_AREAS` in the function; `{"areas": [["field", 27, "Health sciences", "Medicine", 14]]}` in the row's `config` replaces the list (the number is the field or subfield as OpenAlex numbers it). A journal that The Grove lists itself is left out. Whether a journal is open access and what it charges are as OpenAlex records them, so treat a fee as a guide and check the journal's own page. Without a key OpenAlex allows a small number of requests a day, which is enough; a free key in a secret called `OPENALEX_KEY` raises it.
- **Lists of positions and fellowships.** A row in `sources` with `fills` set to `opportunities` and a `config` is read as a list in the same way as a list of conferences: `{"kind": "rss", "url": "https://example.org/jobs.rss", "as": "position", "area": "Linguistics"}`. The jobs at INSPIRE are written down in the function (`OPPS`). The top of that part of the function lists the words. `{"dry": true, "peek": true}` makes a trial reading that also puts the first entry, as the list gives it, in the log, which is what a `map` is written from.
- **What counts as a fellowship.** A call or a post whose title names a fellowship is filed under Fellowships, whichever source it came from, and Grants.gov is also asked for the calls that name one (`{"fellowships": 0}` on its row stops that).
- **How much is taken.** About 150 conferences in computer science (those the China Computer Federation ranks A or B, or CORE ranks A or A*; `{"all": true}` takes every one), up to 200 from each list of another field (150 from PhilEvents), none of them more than two years ahead or longer than three weeks (two weeks for PhilEvents, whose longer entries are series of talks), the 200 newest open posts at INSPIRE, about 340 journals, every open or upcoming opportunity at UKRI, up to 25 calls from each of four categories at Grants.gov and up to 60 that name a fellowship, the 100 calls for proposals at the EU portal that close soonest and the 40 calls of cascade funding that do, 20 preprints for each of arXiv's eight subjects, 30 datasets, and the publications of 80 members a night. The site fetches everything when it opens, so these are kept small on purpose. A page shows the first 40 of a long list, with a button for the next 40.
- **The EU portal.** The portal still lists as open several hundred calls whose closing dates have passed, so the function asks for the latest closing date first and reads page by page until nothing more is still to close, about ten requests a night. A call with several cut-off dates is given the next of them. A call held by a project the Commission funds (cascade funding) goes by its own name and is listed under its own area, EU cascade funding; `{"cascade": 0}` in the source's `config` leaves these out.
- **Projects at an institution.** Gateway to Research gives an institution's projects in no particular order, so the function takes a hundred and shows the eight that started most recently.
- **New publications.** A paper is added to a member's profile only if they once imported from OpenAlex, and only if it is at least as new as the newest paper they list, so nothing they removed comes back.
- **A key for OpenAlex.** Without one, OpenAlex allows a tenth of its free daily allowance, which is enough for a few hundred members. Beyond that, make a free key at openalex.org and add it to the function's secrets as `OPENALEX_KEY`.
- **Pausing.** The nightly reading is use of the database, so it also keeps a free project from being paused.

## News on the Feed

The Feed shows headlines from the newsrooms of universities and research councils, and articles by academics from The Conversation. A function on the project called `news` (its source is `supabase/functions/news/index.ts`) reads their feeds, and a job in the database asks it for each feed at 06:41 and 14:41 UTC (`supabase/schedule.sql`). Each feed is a row in `sources` whose `fills` is `news`, and the headlines are kept in the table `news`. Opening `https://rghvwlupjvbtznqrzpgc.supabase.co/functions/v1/news` in a browser says when each feed was last read.

Everyone shows up to five headlines from each day, one from each publisher before a second from any, below the posts of that day. My institution shows the headlines of the member's own university, and News shows every headline, with the summary where the publisher's licence allows one.

| Feed | What it gives | Terms |
| --- | --- | --- |
| The Conversation | Articles by academics from its sections on education and on science and technology, with the article's own summary | CC BY-ND 4.0: an article may be shared unchanged with credit, so the summary is shown as the feed gives it |
| UK Research and Innovation | Headlines from its news | Its website is licensed under CC BY-NC-SA 4.0. Headlines only |
| University of Cambridge | Headlines from its news feed, also shown to its members under My institution | CC BY-NC-SA 4.0. Headlines only |
| ETH Zurich | Headlines from ETH News, also shown to its members under My institution | No licence is stated, so headlines only |
| MIT News | Headlines from its research feed | No licence is stated, so headlines only |
| Imperial College London, University of Oxford and UCL | Nothing yet | Switched off. On 11 December 2026 Imperial's feed addresses answered with a web page, Oxford's site refused feed readers and UCL's feed address no longer existed. If one of them publishes a feed, put its address in `config` and switch the row on |

- **What is taken.** The headline, the link, the day and who published it. The feed's own description is kept only where `{"summary": true}` is in the row's `config`, and then only its first sentence. Never an image or the text of an article. Up to eight items from each feed, none more than 30 days old, and the page shows nothing that is more than 30 days older than the newest headline.
- **Adding a feed.** A new row in `sources` with `fills` set to `news` and a `config` such as `{"url": "https://example.ac.uk/news/rss.xml", "publisher": "University of Example", "institution": "i_example"}`. `institution` is the id of the university on The Grove, where it has one, so that its members see the headlines under My institution. `{"urls": [...]}` reads several feeds as one, `{"keep": 12}` keeps more items, `{"days": 14}` keeps less old news and `{"skip": "word|other word"}` leaves out headlines with those words. Before switching a feed on, read its terms, and show only the headline unless its licence allows more.
- **Trying a feed.** `{"dry": true}` in its `config` makes a trial reading, which writes nothing and answers with what it found. Run `select net.http_post(url := 'https://rghvwlupjvbtznqrzpgc.supabase.co/functions/v1/news', body := '{"run": "news_mit", "wait": true}'::jsonb, timeout_milliseconds := 60000);` in SQL Editor, then `select content from net._http_response order by id desc limit 1;`. Take `dry` out of `config` when the answer looks right.
- **Reading one now.** A feed is read at most once every six hours, however often it is asked for. To read one sooner, clear `ran_at` on its row and run the request above.
- **Switching a feed off.** In Table Editor open `sources` and set `enabled` to false. Its headlines leave the page at once, and `delete from news where source = 'news_mit';` takes them out of the database as well.
- **A publisher that asks to be left out.** The note under News tells publishers to write to thegrovesocialnetwork@gmail.com or to ask in an issue on the repository (`https://github.com/dgodorozha/the-grove/issues`). Switch the feed off and delete its headlines as above, then answer them.
- **When a feed changes.** If a newsroom moves its feed, its row says "Could not be read" and why, and the headlines it had stay until newer ones from the other feeds leave them more than 30 days behind. Put the new address in `config`.

## The research universe in Analytics

Analytics opens on a map of research in every field that visitors can turn, like the picture on the front page: a random sample of English language papers from OpenAlex, placed in three dimensions by the meaning of their titles and abstracts, with the work listed on The Grove among them. `js/universe.js` draws it and `tools/universe/build.py` makes it.

- **How it is made.** A GitHub Actions workflow (`.github/workflows/universe.yml`) runs the build every Monday at 04:23 UTC, whenever the build's own files change, and whenever it is started by hand. Embeddings are kept in the Actions cache, so a week's build embeds only the papers new to the sample and takes a few minutes; a build with nothing kept takes about an hour. It publishes the map on the branch `universe-data`, which the site reads from `raw.githubusercontent.com`. The branch holds only the latest map, so the repository does not grow week by week.
- **A key for OpenAlex.** Since February 2026 OpenAlex wants a free key for work of this size. Without one, the build asks for about 90,000 papers, within the tenth of the allowance that OpenAlex gives without a key, and it may get fewer if others have used that allowance from the same machine. With a key it takes about 150,000. To give it one: make a free account at openalex.org and copy the key from openalex.org/settings/api, then in the repository on GitHub open Settings, Secrets and variables, Actions, and add a repository secret named `OPENALEX_KEY` with the key as its value. The same key can serve the `sources` function.
- **Running it now.** On GitHub open Actions, choose Research universe and press Run workflow. A smaller size can be given there for a trial.
- **When a build fails.** The last good map stays up. `manifest.json` on the `universe-data` branch says that the latest build failed, and `log.txt` beside it says why.
- **Working on the page offline.** `python3 tools/universe/build.py --out uv --synthetic 40000` writes a made up map in the same format. In a local copy of the site, add `universeData: 'uv/'` to the settings in `js/config.js` to draw it, and leave the published `js/config.js` as it is.

## Views

Views is the page where members ask questions and researchers give their view on them. Its two tables, `questions` and `answers` (the views), were added on 29 December 2026 with their rules. Anyone can read both. A member asks, changes and removes only their own questions. A view can be given only by a member with at least one publication on their profile, once on each question and never on their own, and a member changes or removes only their own view. The database writes the time when a question or a view is edited, which the page shows. Removing a question removes the views given on it, and removing an account removes the member's questions and views.

- **Who can give a view.** The rule is kept in two places, which are changed together: `private.can_answer()` in `supabase/schema.sql`, which the database checks, and `canAnswer` in `js/store.js`, which decides what the page offers. Members add their publications themselves, so the rule shows that a member has research on their profile, not that anyone has checked it.
- **What members post.** Questions and views are things members post, so the section of the terms of service on what members post applies to them. The page itself says that views are those of the researchers who give them, not professional advice.

## Signing in with ORCID (optional)

This part is written from the documentation of Supabase and ORCID. Everything on The Grove's side is tested, but the visit to orcid.org itself could not be tried without your credentials, so try it once before telling anyone.

1. At orcid.org, sign in, open your name at the top right, then Developer Tools, and register for public API credentials. It is free for non commercial use and needs a verified email address on your ORCID record. It asks for a name, a website and a description, which people see when they sign in.
2. In the Supabase project, open Authentication, then Sign In/Providers (https://supabase.com/dashboard/project/rghvwlupjvbtznqrzpgc/auth/providers), then New Provider. Choose Auto-discovery (OIDC).
   - Identifier: `custom:orcid`
   - Client ID and Client Secret: from step 1
   - Issuer URL: `https://orcid.org`
   - Scopes: `openid` (Supabase adds it by itself if it is left out)
   - Allow signing in without an email address, because ORCID does not pass one on. Supabase's documentation calls this setting `email_optional`.
3. The form shows a Callback URL. Copy it into the redirect URIs of the ORCID application from step 1 and save both.
4. In `js/config.js` set `orcidProvider: 'custom:orcid'` and publish.

The site then offers Sign in with ORCID. An iD that arrives this way is marked verified on the profile. An iD that is typed in is shown but never marked verified. The free plan allows three custom providers.

If orcid.org sends people back with an error, Supabase's documentation describes two more settings on the provider, `pkce_enabled` and `skip_nonce_check`, for services that do not support those two checks.

## What to know before inviting people

- **Personal data.** From this point you hold real people's names, email addresses and messages. The terms of service (`#/terms`, in `js/views-public.js`) say what is kept, where and why, and how to ask for a copy or have it removed, at thegrovesocialnetwork@gmail.com. Settings has Remove my account, which removes a member's profile, photo, posts and messages, and their sign in.
- **What members agreed to.** Since 11 December 2026 joining ends with three boxes: news by email, which is left unticked and is up to the member, the terms of service and being 16 or over, without which no profile is made. The answers are kept in `member_settings` with the times, which the database writes itself: `news_emails` and `news_emails_at`, `terms_version` (the day the terms were written) and `terms_at`, `over_16` and `over_16_at`. A member can start or stop news by email at any time in Settings. The five members who joined before then have agreed to nothing yet.
- **Sending news by email.** Send news only to members who asked for it, with a way to stop in every email, and check the list again before each sending, because members can change their minds. The list is in SQL Editor: `select p.name, u.email from public.member_settings s join public.profiles p on p.id = s.profile_id join auth.users u on u.id = p.user_id where s.news_emails;`. Emails about an account, such as a change to the terms, can go to every member, but should advertise nothing. When the terms change, change `CQ.TERMS_VERSION` and the date on the page with them.
- **Who can see what.** Profiles, publications, posts, communities and opportunities can be read by anyone, signed in or not. Messages between two people can be read only by those two. A private community is the exception among communities: anyone can see its name, what it is for and who started it, but only its members and whoever started it can read its channels and messages and see who belongs to it. A request to join one can be seen only by the person asking and by whoever started the community, who is the only one who can let them in. Email addresses are kept by Supabase Auth and are in none of the tables the site reads.
- **Moderation.** There is no moderation screen yet. Anything can be removed in Table Editor: deleting a row from `posts` or `profiles` removes what hangs on it. A photo is removed under Storage, in the bucket called `covers`, or in Cloudinary's Media Library once photos are kept there.
- **Backups.** The free plan keeps none. Export the tables from time to time (Table Editor, or `pg_dump` with the connection string under Connect).
- **Pausing.** A free project is paused when the database sees too little use over a week. Supabase says that a few requests a day are enough to keep it awake, and that it sends a warning email about a week before pausing. While a project is paused the site cannot load, and says so. A paused project is resumed from the dashboard with its data as it was. Supabase gives a limited time for this (its page currently says a year), so do not leave a paused project for long.
- **Size.** When the site opens it fetches everything that is public, then keeps itself up to date. That is simple and quick for the first few thousand members. Beyond that the lists should be fetched a page at a time, which changes `js/store-supabase.js` and nothing else.

## What the free plan gives

As Supabase states it on 30 November 2026:

- 50,000 monthly active users
- a 500 MB database, 1 GB of file storage (the photos across the top of profiles, until Cloudinary is connected) and 5 GB of data transfer a month
- 500,000 calls a month to functions such as `photos` and `sources` (the nightly reading makes about ten)
- two active projects
- a free project is paused after a week with too little activity, and can be resumed from the dashboard
- no automatic backups

## Changing things later

- New universities, conferences, journals or listed grants: edit `js/seed.js`, ask for `supabase/seed.sql` to be written again from it, and run that file in SQL Editor.
- A new version of `supabase/schema.sql`: paste the whole file into SQL Editor and run it. It can be run any number of times. It removes nothing that members have added, and it puts the rules back as the file has them.
- Going back to the preview: set `mode: 'local'` in `js/config.js`.
- A new version of the site: put the changed files in the repository and push. GitHub Pages publishes them a few minutes later.
- When an update to the site arrives, keep your own `js/config.js`.
- A new version of the function `sources`: deploy it again under the same name (step 6 below). The table of sources and what they have filled stay as they are.

## Setting up another project from nothing

Should the project ever need to be made again:

1. At supabase.com choose New project. It asks for a database password. Keep it somewhere safe. The site never uses it.
2. In the project, open SQL Editor. Paste the whole of `supabase/schema.sql` and run it, then the whole of `supabase/seed.sql`.
3. Open Connect, copy the Project URL and the publishable key (it starts with `sb_publishable_`), and put them in `js/config.js` as `supabaseUrl` and `supabaseKey`.
4. Do steps 2, 4 and 5 above again in the new project.
5. For photos at Cloudinary, the new project needs the function as well: `supabase/functions/photos/index.ts`, deployed as an Edge Function called `photos` with Verify JWT switched off. With the Supabase command line that is `supabase functions deploy photos --no-verify-jwt`. Then add the three secrets and open the function's address, as in More room for photos.
6. For the outside sources, deploy `supabase/functions/sources/index.ts` as an Edge Function called `sources`, with Verify JWT switched off (`supabase functions deploy sources --no-verify-jwt`). It needs no secrets. On the project of The Grove the deployed function is three lines that import this file from GitHub at a named commit, so what runs is exactly what the repository holds at that commit. Then put the address of the new project in `supabase/schedule.sql` where it says YOUR-PROJECT and run that file in SQL Editor, which starts the nightly reading.
