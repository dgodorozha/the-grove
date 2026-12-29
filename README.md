# The Grove

A community for academics, researchers and staff. The site is a set of static files, so it can be published on GitHub Pages as it is. It runs in one of two ways, chosen by `mode` in `js/config.js`:

- `supabase`, the hosted site: real accounts, kept in a Supabase project. The file is set this way now, and names the project (which is still called `colloquy` on Supabase). `SETUP.md` says what is done and what is left to do.
- `local`, the preview: sample profiles, and everything a visitor adds is kept in their own browser.

## What is in it

- Front page, with every tab open to visitors. Nothing needs an account to be read; signing in with ORCID or email is asked for only when someone posts, follows, messages, joins or adds something
- Joining ends with three boxes: news by email (left unticked, and up to the member), the terms of service and being 16 or over (both needed for a profile). The terms are at `#/terms`, with The Grove's address for questions and requests, and news by email can be started or stopped in Settings
- Profile set up, with publications imported by ORCID iD or name (through OpenAlex) or from a Google Scholar export file. A profile opens on About, then its posts, work experience, publications and data
- Work experience on a profile, in its own tab before Publications: each role with its organisation, place, the months it began and ended (or that it is held now) and what it involved. Roles held now come first, then the rest, most recent first, each with how long it lasted. A role at a university on The Grove links to its page
- Feed with posts, likes and comments, and news: headlines from the newsrooms of universities and research councils and articles by academics from The Conversation, each leading to the article on its publisher's site. Everyone shows a card of a few headlines for each day, below that day's posts, My institution shows a member's own university's, and News lists every headline
- People search, profiles and following
- Institutions: pages in each university's own colour, for ETH Zurich, Oxford, Cambridge, Imperial, LSE, UCL, Queen Mary and King's, with a button to add any other university from the Research Organization Registry or by hand. A page opens on the university's groups and labs, then its people, then its communities
- Groups and Labs: the same section directly under the universities, with a page for each research group or lab and a button to add one
- Communities by theme, each with channels. A community can belong to an institution, for the whole of it or for one department, and is then listed on the institution's page, where each department has a page of its own. A community is public or private: anyone can read a public one and join it, while a private one is read only by its members, and people ask to join it. Whoever started it sees the requests, beside Communities, and lets people in or declines
- Views: a member asks a question, with details and a topic if they like, and researchers give their view on it: members with at least one publication on their profile, once on each question and never on their own. Each view shows who gave it, their role and institution, how many publications they have on The Grove and whether the topic is one of their fields. The list can be narrowed to the questions still waiting for a view, to the member's own or to a topic, the side panel of a question names the members who work on its topic, and questions appear in search
- Opportunities: one tab with a section each for conferences, journals, publications, grants, hackathons, fellowships and positions. A conference shows when papers are due and who is going, and the others who is interested. A section whose entries are in more than one region (grants, fellowships, positions) is chosen by region first, and its topics appear once a region is chosen; a call from the EU Funding and Tenders Portal takes its topic from the programme named in its identifier. Post an opportunity opens one form for every kind, and choosing Opportunity in the feed leads to the same form
- Conferences opens with 22 conferences in machine learning and neighbouring fields, each with its days, its place and its deadline for papers, and Journals with two journals that take papers all year
- A bar in Grants, Hackathons, Fellowships and Positions that selects an area, such as Writing. Grants opens with nine grants and fellowships for writers
- Resources: a tab with a section for each kind of resource, beginning with Events, which the tab opens on. Events lists lectures, seminars, talks and courses at universities, laboratories and research centres, soonest first, with the time and place of each, how it can be attended and any deadline. Members post events of their own beside those The Grove lists, and can remove what they posted; a conference or workshop is posted under Conferences instead. A bar selects a discipline, and Online keeps those that can be followed online. Datasets lists the datasets, benchmarks and corpora that members share, with format, licence, link and who uses them. A DOI fills the form in from DataCite, and the data most in use on the Hugging Face Hub is listed below what members share. The old Data address leads to Datasets
- Outside sources: on the hosted site, conferences across the disciplines (computer science, physics, mathematics, philosophy, economics, chemistry, the earth sciences and biology), funding calls, new preprints from arXiv, citation counts and retraction marks are read every night from where they are published, and each entry says where it came from. Journals lists the most cited journals of each field from OpenAlex, Positions and Fellowships take the jobs list of INSPIRE and the calls of UKRI, Grants.gov and the European Commission that name a fellowship, journals can be searched in DOAJ, and an institution in the United Kingdom can show its projects funded by UKRI. The news on the Feed is read twice a day from the feeds of The Conversation, UKRI, Cambridge, ETH Zurich and MIT News
- Analytics: opens on a knowledge graph of every paper, preprint and dataset listed on The Grove, each joined to its authors, topics, venues, universities and groups. A point can be chosen to see everything it is joined to, and the same graph can be read as a table. Two further sections give figures for a member's own work and for the network, counted from what is on The Grove
- Direct messages, one to one
- Nearby, shown as coming soon

## The preview (local mode)

Set `mode: 'local'` in `js/config.js` for the preview. In this mode accounts, posts and messages are saved in the visitor's own browser and go nowhere else. The only requests the site makes are profile lookups to OpenAlex and institution lookups to the Research Organization Registry. Signing in through orcid.org is not connected yet: the visitor types their ORCID iD and their public record is looked up. No email is sent and there are no passwords.

The invented researchers, their groups and labs, their data and the opportunities they share are labelled Sample, and none of those carries a link. The conferences are real, with dates and places taken from their own websites. So are the nine grants for writers: the amount, the terms and the closing date of each were checked against the funder's own page on 30 November 2026, and each line on the page says so. Settings has a Start again button that clears everything a visitor added.

## Publishing on GitHub Pages

The Grove is published from the repository `dgodorozha/the-grove`, at `https://dgodorozha.github.io/the-grove/`. A change pushed to the branch `main` is on the site a few minutes later. To publish a copy somewhere else:

1. Create an empty repository on GitHub, for example `the-grove`.
2. In Terminal, from inside this folder:

   ```
   git init -b main
   git add -A
   git commit -m "The Grove, first version"
   git remote add origin https://github.com/YOUR-ACCOUNT/the-grove.git
   git push -u origin main
   ```

3. On GitHub open Settings, then Pages. Under Build and deployment choose Deploy from a branch, then `main` and `/ (root)`, and save.

The site appears at `https://YOUR-ACCOUNT.github.io/the-grove/` a few minutes later. To look at it before publishing, open `index.html` in a browser.

## Files

| Path | What it holds |
| --- | --- |
| `index.html` | The single page that loads everything |
| `css/style.css` | All styling. The colours and typefaces are the variables at the top |
| `js/config.js` | Settings |
| `js/store.js` | The data layer. Every page reads and writes through it |
| `js/store-supabase.js` | The hosted half of the data layer: signing in, and keeping the pages and the database in step. Used only in `supabase` mode |
| `js/vendor/` | The Supabase client library (MIT licence, text alongside), loaded only in `supabase` mode |
| `supabase/schema.sql` | The tables and the rules about who may read and change what |
| `supabase/seed.sql` | What the hosted site lists itself, written from `js/seed.js` |
| `supabase/functions/photos/index.ts` | The function on the project that keeps members' photos at Cloudinary. It is deployed to the project and is not loaded by the site |
| `supabase/functions/sources/index.ts` | The function on the project that reads the outside sources every night and answers the searches of DOAJ, DataCite and Gateway to Research |
| `supabase/functions/news/index.ts` | The function on the project that reads the news feeds twice a day |
| `supabase/functions/send-email/index.ts` | The function on the project that sends the sign in emails from The Grove's Gmail address, when Supabase Auth's Send Email hook passes them to it |
| `supabase/schedule.sql` | The jobs that ask the two functions for each source: every night, and for the news twice a day |
| `SETUP.md` | What is set up for real accounts, and what is left to do |
| `js/seed.js` | The universities and their colours, the conferences, and the sample researchers with their groups and labs, data, opportunities, posts, communities and messages |
| `js/events.js` | The events listed in Resources, with the day they were checked |
| `js/importers.js` | OpenAlex and registry lookups, and the Google Scholar file readers |
| `js/util.js` | Shared pieces: dates, icons, dialogs, and the quill mark |
| `js/views-public.js` | Front page, signing in, profile set up |
| `js/views-main.js` | Feed, people, profiles, institutions, search, settings |
| `js/views-groups.js` | Groups and Labs |
| `js/views-questions.js` | Views: questions from members, and the views researchers give on them |
| `js/views-talk.js` | Communities, messages, Nearby |
| `js/views-library.js` | Opportunities and its sections, and Resources |
| `js/views-analytics.js` | Analytics and its charts |
| `js/universe.js` | The research universe in Analytics: loads the map of papers from every field, draws it in three dimensions with WebGL so that it can be turned, and places the work listed on The Grove on it |
| `js/knowledge.js` | The knowledge graph: joins what is listed on The Grove. The universe places what it joins, and the graph is drawn by itself when the map cannot be loaded |
| `tools/universe/build.py` | Makes the research universe from OpenAlex every week, run by `.github/workflows/universe.yml`, which publishes it on the `universe-data` branch. It can also write a made up map for working offline |
| `js/app.js` | Routing, the frame around every page, and what needs an account |
| `img/favicon.svg` | The quill on a green tile |
| `js/grove.js` | The picture on the front page: a grove made of thread in three dimensions, which a visitor can turn. It builds the model in the browser and loads no other file |
| `fonts/` | Fraunces for headings and DM Sans for text, both under the SIL Open Font License (the licence texts are alongside) |

## The name

The site is called The Grove. The name is written out wherever a visitor reads it: beside the mark at the top of every page (`CQ.brand` in `js/util.js`), in the panel on the front page, in the title of the browser tab (`js/app.js` and `index.html`) and in the sentences of the pages. To change it, search the `js` folder and `index.html` for `The Grove`.

It was called Colloquy before. That name remains only where no visitor sees it, as a name the machinery goes by: the keys under which a browser keeps the preview's data and a member's sign in (`colloquy.local.v2` and `colloquy.auth`, which cannot change without signing every member out and losing what a visitor has saved), the folder at Cloudinary (`colloquy/covers/`), the names of the storage rules in `supabase/schema.sql`, the function in `supabase/functions/photos/`, which is deployed as it stands, and the Supabase project itself. The letters `CQ` and `COLLOQUY_CONFIG` in the scripts are of the same kind.

## Changing the look

The colours and typefaces are set once, at the top of `css/style.css`.

- `--green` is the anchor green, used for links and small marks. `--leaf` and `--emerald` are the greens either side of it, and `--grad` and `--grad-panel` are the gradients built from the three. `--forest` is the shadow side.
- Small white text only sits on tones at least as dark as `--green`, so if you lighten the gradient, check that text on the panels still reads.
- `--display` is the typeface for headings and the name, `--sans` the typeface for everything else.
- Every size of type is one of eight, set beside the typefaces, and no rule in the style sheet sets a size of its own. `--t-1` to `--t-4` are the sizes of text (12, 14, 16 and 18 pixels) and never change. `--h-1` to `--h-4` are the sizes of heading (24, 36, 48 and 72 pixels on a wide screen, 20, 24, 30 and 36 on a phone), and they shrink together in between so the steps stay in proportion. To make something larger or smaller, move it to another step. To change the scale itself, change the eight lines.
- Each university and each group or lab carries its own colour in `js/seed.js`.
- The picture on the front page is drawn by `js/grove.js`, and the gradient behind it is `--grad-grove` in the style sheet. Everything in it is thread: a reader is a few bundles of thread that follow the pose, the tree is one bundle that parts into boughs and then into twigs, a leaf is a loop, and a book is a few loops. Only the ground under the tree is filled in, as a patch of deeper colour. The colours are the list called `STUFF` near the top of the file. Each line of it gives one dye its colour in the light, its colour in shade and the weight of its thread. The five people, the trees, the books and where each sits are set in `build()`: a person is a list of joints (hips, chest, shoulders, head, elbows, wrists, knees, ankles), and a tree is its number of threads, the height of its fork and its boughs. The width of a thread is `weightOfThread`, the clear space it keeps on either side is `EDGE`, and `REST` and `TILT` are the angle the picture opens at. A visitor turns it by dragging, or with the left and right arrow keys, and a double click or the Home key brings back the view it opened with. A young tree that would come round between the visitor and the people thins out and goes before it does (`standing`). A few leaves are always falling, whether the picture is being turned or left alone: `LOOSE` is how many, and `looseLeaf` how each one comes down, lies on the grass and goes. They hang still for a visitor whose device asks for less motion, and nothing is drawn while the picture is scrolled out of sight. A browser that cannot draw in three dimensions shows the same picture still.

## Opportunities that The Grove lists itself

The grants for writers are not posted by a member. They are the lines that begin `listed(` in `js/seed.js`, each with its title, funder, terms, amount, place, closing date and the address of the funder's page. To add one or correct one, edit those lines, and move the date called `CHECKED` just above them to the day you checked the funder's page. Visitors who already have a saved copy receive the corrected lines the next time they open the site. A grant moves to Closed by itself the day after its closing date.

The conferences are the lines that begin `conf(` in the same file. Each has its short and full name, its field, its first and last day, its place, the address of its site, what the site says about sending in papers, and the last day on which a paper can still be sent in. From the day after that last day the page says Submissions closed, so leave it empty where a second round is still to come or nothing has been announced. The dates, places and deadlines were read from each conference's own site on the day called `CONF_CHECKED`, and the page says so beside each one. Check them again before changing a line, and move the date on when you do. A line that ends in `true` could not be confirmed on the official site, and the page shows no date of checking for it: at the moment that is CoLLAs 2027, whose site cannot be read without a browser. The two journals are the lines that begin `journal(`, with `JOURNALS_CHECKED` as their date.

The events in Resources are the lines that begin `ev(` in `js/events.js`, each with its title, host, kind, discipline and area, days, time, place, how it can be attended, what attending takes, any deadline and the address of the organiser's page. They were read from those pages on the day called `EVENTS_CHECKED`, and the page says so beside each one. To add one or correct one, edit those lines and move the date on. They are not kept in the database, so a change reaches the hosted site as soon as the site is published. The events that members post are kept in the database, in the table called `events`. An event leaves the list the day after its last day. Workshops, symposia and scientific meetings at the same places are listed with the conferences: they are the lines that begin `meeting(` in `js/seed.js`, read on the day called `MEETINGS_CHECKED`, and like the conferences they reach the hosted site through `supabase/seed.sql`.

On the hosted site these lines live in the database. After changing them, write `supabase/seed.sql` again from `js/seed.js` and run it in the project's SQL Editor: it updates what The Grove lists and touches nothing that members have added.

Entries can also come from outside sources, which nobody types in: `SETUP.md`, Outside sources, lists them and says how to switch one off. In the preview a few such entries are shown as they were on the day called `SOURCES_READ` in `js/seed.js`, the searches answer with examples, the preprints are placeholders, and the news is a few real headlines as their feeds had them on the day called `NEWS_READ`. The names and credits of the sources are the lines that begin `source(` in the same file.

An area is whatever is written in the area of an opportunity or a conference. The bar lists every area in use, so a new area appears in it as soon as something is filed under it.

## Adding a kind of opportunity

The sections of the Opportunities tab are the list called `SECTIONS` at the top of `js/views-library.js`. A new kind, such as prizes or summer schools, is one more line there: its name, its address, the line shown under the heading, and what the form calls whoever offers it. Add `event: true` if it happens on given days, and the form will ask for them. `detail` and `hint` change what the form calls the short line under an entry, as Journals does.

## Real accounts

`SETUP.md` says what is done and what is left to do. In short: the pages never touch storage directly. They call `CQ.store`, and every call returns a promise. In `supabase` mode the same code runs against a copy of the database held in the page: `js/store-supabase.js` fills it when the site opens, sends each change to the database, and reports back if the database refuses one. Who may change what is decided in the database, by the rules in `supabase/schema.sql`.

- Signing in is by a code sent to the member's email address, and through orcid.org once that is set up. There are no passwords.
- Email addresses are kept by Supabase Auth and are in none of the tables the site reads.
- The photo across the top of a profile goes to the project's file storage, in a folder that only its owner can write to. Its owner can drag it, or move it with the arrow keys, to choose which part shows, and is asked to as soon as a new photo is added. The profile keeps that point of the photo as percentages across and down it (`cover_x` and `cover_y`), so the same part shows on a phone and on a wide screen. Once a Cloudinary key is on the project (`SETUP.md`, More room for photos), photos go to Cloudinary instead, through a function that checks who is asking, and each member has one photo there. Removing an account removes the photo first, then the profile and everything attached to it.
- The hosted site has no invented people. It starts with the universities, the conferences and the listed grants, and fills the rest of Opportunities from the outside sources.
