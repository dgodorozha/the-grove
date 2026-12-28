#!/usr/bin/env python3
"""The research universe: a map of papers from every field, drawn in Analytics by js/universe.js.

Run every week by .github/workflows/universe.yml, which publishes what it writes to the universe-data branch.

What it does:
  1. Draws a random sample of English language papers from OpenAlex (CC0), published since 2000, across all 26 of its
     fields, each field in proportion to how much it publishes (with a floor, so that small fields still show).
  2. Places each paper by the meaning of its title and abstract: a sentence embedding (all-MiniLM-L6-v2), reduced to
     three dimensions with UMAP, so that the map can be turned. Papers about similar things land near each other.
     Embeddings are kept between builds (--cache), so each week only the papers new to the sample are embedded.
  3. Names the places: the density peak of each continent (a group of OpenAlex fields), subfield and topic.
  4. Marks each paper: in a peer reviewed venue, on a preprint server or repository, retracted, open access, and
     an outlier (when fewer than one in ten of its nearest neighbours share its field).
  5. Writes manifest.json, meta.json.gz, points.bin.gz, text.json.gz and orgs.bin.gz, the formats js/universe.js reads.

    python tools/universe/build.py --out out [--prev prev] [--cache cache] [--size 150000]
    python tools/universe/build.py --out out --synthetic 20000          made up papers, to work on the page offline
    python tools/universe/build.py --out out --prev prev --record-failure   after a failed run: keep the last map

The OpenAlex key, if there is one, comes from the OPENALEX_API_KEY environment variable (the workflow fills it from the
repository's OPENALEX_KEY secret) and is never written out.
Without one, OpenAlex allows a tenth of the daily budget, so the sample is smaller.
"""
import argparse
import datetime as dt
import gzip
import hashlib
import html
import json
import math
import os
import random
import re
import shutil
import struct
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np

API = 'https://api.openalex.org'
FIRST_YEAR = 2000
TYPES = 'article|preprint|review|book-chapter'
SELECT = ','.join(['id', 'display_name', 'publication_year', 'type', 'primary_location', 'authorships', 'cited_by_count',
                   'citation_normalized_percentile', 'primary_topic', 'is_retracted', 'abstract_inverted_index', 'open_access'])
MODEL = 'sentence-transformers/all-MiniLM-L6-v2'
SEED = 2026          # the same seed every week, so the sample changes only as OpenAlex does
MIN_PER_FIELD = 400  # the floor for small fields
MIN_ORG = 6          # an institution with this many papers in the sample can be chosen under Organisation
PER_PAGE = 100       # OpenAlex's largest page
MAX_SAMPLE = 10000   # OpenAlex's largest sample per query

# The 26 fields of OpenAlex (its ids follow the ASJC subject areas), grouped into continents for the map. The order is
# the order of the list on the page, and js/universe.js gives each continent its colour by id.
CONTINENTS = [
    ('medicine', 'Medicine and health', [27, 29, 35, 36, 34]),
    ('life', 'Molecular life sciences', [13, 24, 30]),
    ('mind', 'Mind and brain', [28, 32]),
    ('ecology', 'Ecology, agriculture and environment', [11, 23]),
    ('earth', 'Earth and planetary sciences', [19]),
    ('physics', 'Physics and astronomy', [31]),
    ('chemistry', 'Chemistry and materials', [16, 15, 25]),
    ('engineering', 'Engineering and energy', [22, 21]),
    ('computing', 'Computer science', [17]),
    ('maths', 'Mathematics and decision sciences', [26, 18]),
    ('economics', 'Economics, finance and business', [20, 14]),
    ('society', 'Social sciences, law and education', [33]),
    ('humanities', 'Arts and humanities', [12]),
]
FIELD_NAMES = {
    11: 'Agricultural and Biological Sciences', 12: 'Arts and Humanities', 13: 'Biochemistry, Genetics and Molecular Biology',
    14: 'Business, Management and Accounting', 15: 'Chemical Engineering', 16: 'Chemistry', 17: 'Computer Science',
    18: 'Decision Sciences', 19: 'Earth and Planetary Sciences', 20: 'Economics, Econometrics and Finance', 21: 'Energy',
    22: 'Engineering', 23: 'Environmental Science', 24: 'Immunology and Microbiology', 25: 'Materials Science', 26: 'Mathematics',
    27: 'Medicine', 28: 'Neuroscience', 29: 'Nursing', 30: 'Pharmacology, Toxicology and Pharmaceutics', 31: 'Physics and Astronomy',
    32: 'Psychology', 33: 'Social Sciences', 34: 'Veterinary', 35: 'Dentistry', 36: 'Health Professions',
}
CONTINENT_OF = {f: i for i, c in enumerate(CONTINENTS) for f in c[2]}

# Flags, one bit each, in points.bin. js/universe.js reads the same bits.
PEER, REPO, RETRACTED, OUTLIER, OPEN, ABSTRACT, REVIEW = 1, 2, 4, 8, 16, 32, 64
PEER_SOURCES = {'journal', 'conference', 'book series'}

KEY = (os.environ.get('OPENALEX_API_KEY') or os.environ.get('OPENALEX_KEY') or '').strip()
T0 = time.time()


def log(msg):
    """One line of the log, with the minutes since the start. The key is never written."""
    text = str(msg)
    if KEY:
        text = text.replace(KEY, '***')
    print(f'[{(time.time() - T0) / 60:5.1f} min] {text}', flush=True)


class Spent(Exception):
    """OpenAlex refused because the day's budget is spent or the key was not accepted."""


class Client:
    """OpenAlex, one request at a time per thread, kept under the rate limit for all threads together."""

    def __init__(self, key, rate):
        import requests
        self.requests = requests
        self.key = key
        self.session = requests.Session()
        self.session.headers['User-Agent'] = 'TheGrove-universe/1 (+https://dgodorozha.github.io/the-grove/)'
        self.gap = 1.0 / rate
        self.lock = threading.Lock()
        self.next_at = 0.0
        self.calls = 0
        self.spent = False

    def get(self, path, params):
        if self.spent:
            raise Spent('the budget was already spent')
        params = dict(params)
        if self.key:
            params['api_key'] = self.key
        last = ''
        for attempt in range(7):
            with self.lock:
                now = time.monotonic()
                wait = self.next_at - now
                self.next_at = max(now, self.next_at) + self.gap
            if wait > 0:
                time.sleep(wait)
            try:
                r = self.session.get(API + path, params=params, timeout=90)
            except self.requests.RequestException as e:
                last = type(e).__name__
                time.sleep(min(60, 2 ** attempt + random.random()))
                continue
            with self.lock:
                self.calls += 1
            if r.status_code == 200:
                return r.json()
            last = f'{r.status_code} {r.text[:240]}'
            if r.status_code in (429, 500, 502, 503, 504):
                retry = r.headers.get('Retry-After', '')
                time.sleep(float(retry) if retry.replace('.', '', 1).isdigit() else min(90, 2 ** attempt + random.random()))
                continue
            if r.status_code in (401, 402, 403, 409):
                self.spent = True
                raise Spent(last)
            raise RuntimeError(f'OpenAlex answered {last}')
        raise RuntimeError(f'OpenAlex did not answer after seven tries: {last}')


# Reading what OpenAlex gives -----------------------------------------------------------------------------------
TAG = re.compile(r'<[^>]+>')
SPACE = re.compile(r'\s+')


def tail_int(url):
    """'https://openalex.org/W123' or '.../fields/17' as 123 or 17; 0 when there is none."""
    if not url:
        return 0
    m = re.search(r'(\d+)\s*$', str(url))
    return int(m.group(1)) if m else 0


def clean(text, limit=None):
    text = SPACE.sub(' ', html.unescape(TAG.sub(' ', str(text or '')))).strip()
    return text[:limit] if limit else text


def rebuild_abstract(inv):
    """OpenAlex keeps abstracts as an inverted index (word: positions); this puts the words back in order."""
    if not inv:
        return ''
    at = []
    for word, places in inv.items():
        for p in places:
            at.append((p, word))
    at.sort()
    return clean(' '.join(w for _, w in at), 2400)


def author_line(names):
    if not names:
        return ''
    if len(names) == 1:
        return names[0]
    if len(names) == 2:
        return names[0] + ' and ' + names[1]
    return names[0] + ' et al.'


INSTITUTIONS = {}            # OpenAlex id: (name, ROR id, country code)
INST_LOCK = threading.Lock()


def compact(w):
    """What the map needs from one work, or None when it cannot be placed."""
    title = clean(w.get('display_name'), 400)
    if len(title) < 4:
        return None
    topic = w.get('primary_topic') or {}
    field = topic.get('field') or {}
    sub = topic.get('subfield') or {}
    fid = tail_int(field.get('id'))
    if fid not in CONTINENT_OF:
        return None
    loc = w.get('primary_location') or {}
    src = loc.get('source') or {}
    names, insts, first = [], [], 0
    for a in (w.get('authorships') or [])[:60]:
        name = clean((a.get('author') or {}).get('display_name'), 120)
        if name:
            names.append(name)
        for i in a.get('institutions') or []:
            iid = tail_int(i.get('id'))
            if not iid:
                continue
            if not first:
                first = iid
            if iid not in insts:
                insts.append(iid)
            if iid not in INSTITUTIONS:
                ror = str(i.get('ror') or '').rstrip('/').rsplit('/', 1)[-1]
                with INST_LOCK:
                    INSTITUTIONS[iid] = (clean(i.get('display_name'), 200) or 'Unnamed institution', ror, str(i.get('country_code') or ''))
    pct = (w.get('citation_normalized_percentile') or {}).get('value')
    return {
        'id': tail_int(w.get('id')), 'title': title, 'year': int(w.get('publication_year') or 0), 'type': w.get('type') or '',
        'fid': fid, 'fname': clean(field.get('display_name')) or FIELD_NAMES.get(fid, ''),
        'sid': tail_int(sub.get('id')), 'sname': clean(sub.get('display_name')),
        'tid': tail_int(topic.get('id')), 'tname': clean(topic.get('display_name')),
        'stype': src.get('type') or '', 'venue': clean(src.get('display_name'), 200),
        'cites': int(w.get('cited_by_count') or 0), 'pct': float(pct) if isinstance(pct, (int, float)) else None,
        'retracted': bool(w.get('is_retracted')), 'oa': bool((w.get('open_access') or {}).get('is_oa')),
        'authors': author_line(names), 'inst': first, 'insts': insts[:40],
        'abstract': rebuild_abstract(w.get('abstract_inverted_index')),
    }


# Drawing the sample ---------------------------------------------------------------------------------------------
def fetch(size, rate):
    year = dt.date.today().year
    base = f'publication_year:{FIRST_YEAR}-{year},language:en,is_paratext:false,type:{TYPES}'
    client = Client(KEY, rate)
    log(f'Asking OpenAlex how much each field has published since {FIRST_YEAR} ({"with" if KEY else "without"} an API key)')
    d = client.get('/works', {'filter': base, 'group_by': 'primary_topic.field.id', 'per_page': 200})
    totals = {}
    for g in d.get('group_by') or []:
        f = tail_int(g.get('key'))
        if f in CONTINENT_OF:
            totals[f] = int(g.get('count') or 0)
    if len(totals) < 20:
        raise RuntimeError(f'OpenAlex listed only {len(totals)} fields')
    whole = sum(totals.values())
    alloc = {f: max(MIN_PER_FIELD, round(size * c / whole)) for f, c in totals.items()}
    over = sum(alloc.values()) - size          # take what the floors added back from the large fields
    big = [f for f in alloc if alloc[f] > MIN_PER_FIELD]
    if over > 0 and big:
        room = sum(alloc[f] - MIN_PER_FIELD for f in big)
        for f in big:
            alloc[f] = max(MIN_PER_FIELD, alloc[f] - round(over * (alloc[f] - MIN_PER_FIELD) / room))
    log(f'{whole:,} papers in OpenAlex since {FIRST_YEAR}; sampling {sum(alloc.values()):,} across {len(alloc)} fields')

    # A field that needs more than one sample allows is split into runs of years with about as many papers each.
    jobs = []
    for f, n in sorted(alloc.items(), key=lambda x: -x[1]):
        spans = [((FIRST_YEAR, year), n)]
        if n > MAX_SAMPLE * 0.9:
            d = client.get('/works', {'filter': base + f',primary_topic.field.id:{f}', 'group_by': 'publication_year', 'per_page': 200})
            by_year = {int(g['key']): int(g['count']) for g in d.get('group_by') or [] if str(g.get('key', '')).isdigit()}
            parts = math.ceil(n / (MAX_SAMPLE * 0.9))
            per = sum(by_year.values()) / parts
            spans, start, acc = [], FIRST_YEAR, 0
            for y in range(FIRST_YEAR, year + 1):
                acc += by_year.get(y, 0)
                if (acc >= per and len(spans) < parts - 1) or y == year:
                    spans.append(((start, y), acc))
                    start, acc = y + 1, 0
            got = sum(c for _, c in spans) or 1
            spans = [(s, max(1, round(n * c / got))) for s, c in spans if c]
        for (y0, y1), k in spans:
            k = min(k, MAX_SAMPLE)
            for page in range(1, math.ceil(k / PER_PAGE) + 1):
                jobs.append((f, y0, y1, k, page))
    log(f'{len(jobs):,} pages to fetch')

    seen, works, lock = set(), [], threading.Lock()
    done = [0]

    def one(job):
        f, y0, y1, k, page = job
        flt = f'publication_year:{y0}-{y1},language:en,is_paratext:false,type:{TYPES},primary_topic.field.id:{f}'
        d = client.get('/works', {'filter': flt, 'sample': k, 'seed': SEED, 'per_page': PER_PAGE, 'page': page, 'select': SELECT})
        got = [c for c in (compact(w) for w in d.get('results') or []) if c]
        with lock:
            for c in got:
                if c['id'] and c['id'] not in seen:
                    seen.add(c['id'])
                    works.append(c)
            done[0] += 1
            if done[0] % 100 == 0:
                log(f'  {done[0]:,} of {len(jobs):,} pages, {len(works):,} papers')

    spent = ''
    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = [pool.submit(one, j) for j in jobs]
        for fu in futures:
            try:
                fu.result()
            except Spent as e:
                spent = spent or str(e)
            except Exception as e:  # one page lost is not a reason to stop
                log(f'  a page failed: {e}')
    log(f'{len(works):,} papers fetched in {client.calls:,} requests')
    if spent:
        log(f'OpenAlex stopped answering part way: {spent}')
    return works, totals, alloc


# Made up papers, for working on the page without OpenAlex --------------------------------------------------------
WORDS = {
    'medicine': 'patients clinical cancer therapy hospital disease treatment trial mortality diabetes cardiovascular surgery health care covid infection pain children pregnancy stroke',
    'life': 'protein gene expression cell molecular genome sequencing bacteria immune receptor enzyme rna dna mutation pathway antibody drug binding signalling microbiome',
    'mind': 'brain cognitive memory attention neural depression anxiety emotion behaviour personality perception cortex sleep stress wellbeing decision development reading motivation',
    'ecology': 'species soil crop climate water forest biodiversity plant yield ecosystem pollution fish habitat conservation agriculture carbon nitrogen wetland invasive river',
    'earth': 'earthquake ocean sediment rainfall atmosphere glacier seismic volcanic groundwater mineral isotope rock satellite drought monsoon aerosol tectonic basin permafrost storm',
    'physics': 'quantum laser galaxy magnetic particle optical plasma spin superconducting dark matter gravitational photon neutrino cosmology lattice entanglement star wave',
    'chemistry': 'synthesis catalyst polymer nanoparticles electrochemical crystal oxide adsorption membrane battery alloy composite graphene solvent coating corrosion ceramic film',
    'engineering': 'control power vehicle wind solar energy structural concrete sensor signal optimisation grid turbine robot manufacturing fault wireless antenna traffic',
    'computing': 'learning neural network deep algorithm language graph software security privacy image recognition reinforcement transformer cloud retrieval detection federated benchmark',
    'maths': 'theorem equations stochastic bayesian regression estimation inference algebra topology manifold probability optimal convex matrix prime statistical variance bootstrap spectral',
    'economics': 'market firm price monetary inflation financial bank trade investment labour wage tax credit stock volatility corporate consumer supply growth lobbying',
    'society': 'education policy students law political gender migration urban governance teachers court rights democracy school inequality community media crime elections regulation',
    'humanities': 'history literature philosophy art music religion culture poetry medieval film archaeology museum novel ethics theatre heritage ancient translation identity',
}


def synthetic(n):
    """Made up papers in clusters (continents, subfields, topics) laid out directly, with real words in their titles so
    that The Grove's sample work finds its place among them."""
    rng = random.Random(7)
    syll = ['ka', 'lo', 'mi', 'ra', 'ten', 'sol', 'vex', 'dor', 'pha', 'qui', 'zen', 'lu', 'bri', 'mor', 'tas', 'nel']
    word = lambda: ''.join(rng.choice(syll) for _ in range(rng.randint(2, 3)))
    generic = ['analysis', 'study', 'effects', 'model', 'approach', 'evidence', 'framework', 'data', 'new', 'role']
    insts = [(9000 + i, f'University of {word().title()}', f'0{i:07d}', rng.choice(['GB', 'US', 'DE', 'CH', 'CN', 'IN', 'BR'])) for i in range(240)]
    insts += [(1, 'London School of Economics and Political Science', '0090zs177', 'GB'), (2, 'University of Oxford', '052gg0110', 'GB'),
              (3, 'ETH Zurich', '05a28rw58', 'CH'), (4, 'Stony Brook University', '05qghxh33', 'US')]
    for iid, name, ror, cc in insts:
        INSTITUTIONS[iid] = (name, ror, cc)
    k = len(CONTINENTS)
    centre = {}
    for c in range(k):                               # continents round a rough ellipse, as a map of research tends to be
        a = 2 * math.pi * c / k + rng.uniform(-0.2, 0.2)
        centre[c] = (11 * math.cos(a) + rng.uniform(-1.5, 1.5), 7 * math.sin(a) + rng.uniform(-1.5, 1.5), rng.uniform(-5, 5))
    topics = []
    for f in FIELD_NAMES:
        c = CONTINENT_OF[f]
        real = WORDS[CONTINENTS[c][0]].split()
        fx, fy, fz = centre[c][0] + rng.gauss(0, 1.4), centre[c][1] + rng.gauss(0, 1.4), centre[c][2] + rng.gauss(0, 1.4)
        for s in range(5):
            sid = f * 100 + s + 1
            sname = f'{FIELD_NAMES[f].split(",")[0]} {word()}'
            sx_, sy_, sz_ = fx + rng.gauss(0, 1.6), fy + rng.gauss(0, 1.6), fz + rng.gauss(0, 1.6)
            for t in range(6):
                vocab = rng.sample(real, 9) + [word() for _ in range(10)]
                topics.append((f, sid, sname, sid * 10 + t, f'{rng.choice(real).title()} and {rng.choice(real)}', vocab, (sx_ + rng.gauss(0, 0.6), sy_ + rng.gauss(0, 0.6), sz_ + rng.gauss(0, 0.6))))
    weights = [4 if CONTINENTS[CONTINENT_OF[t[0]]][0] == 'medicine' else 1 for t in topics]
    works = []
    for i in range(n):
        f, sid, sname, tid, tname, vocab, (tx, ty, tz) = rng.choices(topics, weights)[0]
        x, y, z = tx + rng.gauss(0, 0.32), ty + rng.gauss(0, 0.32), tz + rng.gauss(0, 0.32)
        if rng.random() < 0.06:                       # a few sit between fields, as real papers do
            o = rng.choice(topics)
            m = rng.uniform(0.4, 0.95)
            x, y, z = x + (o[6][0] - x) * m, y + (o[6][1] - y) * m, z + (o[6][2] - z) * m
            vocab = vocab[:8] + o[5][:8]
        title = ' '.join([rng.choice(vocab) for _ in range(rng.randint(3, 6))] + [rng.choice(generic)]).capitalize()
        year = min(dt.date.today().year, int(FIRST_YEAR + (dt.date.today().year - FIRST_YEAR + 1) * rng.random() ** 0.55))
        chosen = rng.sample(insts, rng.randint(1, 3))
        works.append({
            'id': 4000000000 + i, 'title': title, 'year': year, 'type': rng.choice(['article'] * 8 + ['preprint', 'review']),
            'fid': f, 'fname': FIELD_NAMES[f], 'sid': sid, 'sname': sname, 'tid': tid, 'tname': tname,
            'stype': rng.choice(['journal'] * 7 + ['repository', 'repository', 'conference', '']), 'venue': f'Journal of {word().title()}',
            'cites': int(rng.lognormvariate(1.5, 1.4)), 'pct': rng.random() if rng.random() < 0.95 else None,
            'retracted': rng.random() < 0.003, 'oa': rng.random() < 0.45,
            'authors': author_line([f'{word().title()} {word().title()}' for _ in range(rng.randint(1, 5))]),
            'inst': chosen[0][0], 'insts': [c[0] for c in chosen], 'abstract': rng.random() < 0.85, 'xyz': (x, y, z),
        })
    totals = {f: 1000 * sum(1 for w in works if w['fid'] == f) for f in FIELD_NAMES}
    return works, totals, {}


# Placing the papers ----------------------------------------------------------------------------------------------
def embed(texts, use_model):
    if use_model:
        try:
            import torch
            from sentence_transformers import SentenceTransformer
            torch.set_num_threads(max(1, os.cpu_count() or 2))
            model = SentenceTransformer(MODEL, device='cpu')
            model.max_seq_length = 128                # the title and the opening of the abstract: enough to place a paper, at half the time
            parts, step = [], 8192
            for i in range(0, len(texts), step):
                parts.append(model.encode(texts[i:i + step], batch_size=256, normalize_embeddings=True, convert_to_numpy=True, show_progress_bar=False))
                log(f'  embedded {min(len(texts), i + step):,} of {len(texts):,}')
            return np.vstack(parts).astype(np.float32), MODEL
        except Exception as e:
            log(f'The sentence model could not be used ({type(e).__name__}: {e}); placing by shared words instead')
    from sklearn.decomposition import TruncatedSVD
    from sklearn.feature_extraction.text import TfidfVectorizer
    tf = TfidfVectorizer(sublinear_tf=True, min_df=3, max_df=0.4, stop_words='english', ngram_range=(1, 2), max_features=200000, dtype=np.float32)
    m = tf.fit_transform(texts)
    x = TruncatedSVD(n_components=min(160, m.shape[1] - 1), random_state=1).fit_transform(m).astype(np.float32)
    x /= np.linalg.norm(x, axis=1, keepdims=True) + 1e-9
    return x, 'tfidf-svd'


CACHE_FILE = 'emb-minilm-128.npz'                    # the model and the length of text it reads: change both together


def embed_cached(works, texts, use_model, cache):
    """Embeddings for every paper, taking those already made in earlier builds from the cache and making the rest."""
    path = os.path.join(cache, CACHE_FILE) if cache and use_model else ''
    have, old = {}, None
    if path and os.path.exists(path):
        try:
            z = np.load(path)
            old = z['vecs']
            have = {int(i): k for k, i in enumerate(z['ids'])}
        except Exception as e:
            log(f'The kept embeddings could not be read ({e}); making them all again')
            have, old = {}, None
    missing = [i for i, w in enumerate(works) if w['id'] not in have]
    log(f'{len(works) - len(missing):,} embeddings kept from earlier builds; {len(missing):,} to make')
    new, model = (None, MODEL)
    if missing:
        new, model = embed([texts[i] for i in missing], use_model)
        if model != MODEL:                           # fell back to shared words: every paper is placed the same way
            return (embed(texts, False) if len(missing) < len(works) else (new, model))
    dim = new.shape[1] if new is not None else old.shape[1]
    x = np.empty((len(works), dim), dtype=np.float32)
    for i, w in enumerate(works):
        k = have.get(w['id'])
        if k is not None:
            x[i] = old[k]
    if missing:
        x[missing] = new
    if path:
        os.makedirs(cache, exist_ok=True)
        np.savez(path, ids=np.array([w['id'] for w in works], dtype=np.int64), vecs=x.astype(np.float16))
        log(f'Kept {len(works):,} embeddings for next week')
    return x, model


def reduce(x):
    from sklearn.decomposition import PCA
    import umap
    p = PCA(n_components=min(50, x.shape[1]), random_state=1, svd_solver='randomized').fit_transform(x).astype(np.float32)
    log('PCA done; UMAP next')
    reducer = umap.UMAP(n_components=3, n_neighbors=20, min_dist=0.1, metric='euclidean', low_memory=True, n_jobs=-1, compatibility_layout=True)
    y = reducer.fit_transform(p).astype(np.float64)
    log('UMAP done; nearest neighbours next')
    try:
        from pynndescent import NNDescent
        knn = NNDescent(p, n_neighbors=16, metric='euclidean', low_memory=True).neighbor_graph[0]
    except Exception as e:
        log(f'  nearest neighbours by brute force ({e})')
        from sklearn.neighbors import NearestNeighbors
        knn = NearestNeighbors(n_neighbors=16).fit(p).kneighbors(p, return_distance=False)
    return y, knn


def orient(y, cont, prev):
    """Turn the map so that it lies the way it did last week, matching the continents' centres. With no earlier map
    in three dimensions, the longest reach runs across, the next upwards and the least towards the viewer; medicine
    sits on the right of physics, and physics above the social sciences."""
    k, dims = len(CONTINENTS), y.shape[1]
    w = np.bincount(cont, minlength=k).astype(float)
    centres = np.array([y[cont == c].mean(axis=0) if w[c] else [np.nan] * dims for c in range(k)])
    before = None
    if prev and prev.get('dims') == dims:
        try:
            before = np.array([[c['mx'], c['my'], c['mz']] for c in prev['continents']], dtype=float)
            if before.shape != centres.shape:
                before = None
        except Exception:
            before = None
    ok = ~np.isnan(centres).any(axis=1) & (w > 0)
    if before is not None:
        ok &= ~np.isnan(before).any(axis=1)
    if before is not None and ok.sum() >= 4:
        a, b, ww = centres[ok], before[ok], w[ok]
        ma, mb = np.average(a, axis=0, weights=ww), np.average(b, axis=0, weights=ww)
        u, _, vt = np.linalg.svd(((b - mb) * ww[:, None]).T @ (a - ma))
        rot = u @ vt                                 # any rotation or reflection
        log('Turned to match last week\'s map')
        return (y - ma) @ rot.T
    m = y.mean(axis=0)
    vals, vecs = np.linalg.eigh(np.cov((y - m).T))
    y2 = (y - m) @ vecs[:, ::-1]
    cen = lambda name: y2[cont == [i for i, cc in enumerate(CONTINENTS) if cc[0] == name][0]].mean(axis=0)
    try:
        if cen('medicine')[0] < cen('physics')[0]:
            y2[:, 0] *= -1
        if cen('physics')[1] < cen('society')[1]:   # upwards is +y in three dimensions
            y2[:, 1] *= -1
    except Exception:
        pass
    return y2


def normalise(y):
    """Into a box whose longest side is 1000. The few papers far out are drawn in towards the edge, smoothly, so
    that they neither stretch the map nor pile up along its border."""
    lo, hi = np.percentile(y, 0.3, axis=0), np.percentile(y, 99.7, axis=0)
    pad = (hi - lo) * 0.04
    out = y.copy()
    for a in range(y.shape[1]):
        v = out[:, a]
        over, under = v > hi[a], v < lo[a]
        d = (v[over] - hi[a]) / pad[a]
        v[over] = hi[a] + pad[a] * d / (1 + d)
        d = (lo[a] - v[under]) / pad[a]
        v[under] = lo[a] - pad[a] * d / (1 + d)
    lo, hi = lo - pad, hi + pad
    scale = 1000.0 / max(hi - lo)
    return (out - lo) * scale, [float(v) for v in (hi - lo) * scale]


def peak(pts):
    """Where a group is densest: the place for its name."""
    if len(pts) < 30:
        return [float(v) for v in np.median(pts, axis=0)]
    from scipy.ndimage import gaussian_filter
    lo, hi = np.percentile(pts, 3, axis=0), np.percentile(pts, 97, axis=0)
    if (hi - lo).min() < 1e-6:
        return [float(v) for v in np.median(pts, axis=0)]
    h, edges = np.histogramdd(pts, bins=16, range=list(zip(lo, hi)))
    h = gaussian_filter(h, 1.0)
    at = np.unravel_index(int(np.argmax(h)), h.shape)
    return [float((e[i] + e[i + 1]) / 2) for e, i in zip(edges, at)]


# Writing the files -------------------------------------------------------------------------------------------------
def gz(path, data):
    with open(path, 'wb') as f:
        f.write(gzip.compress(data, compresslevel=9, mtime=0))
    return path


def varints(values):
    out = bytearray()
    last = -1
    for v in values:
        d = v - last - 1                             # sorted and distinct: gaps are small
        last = v
        while d >= 0x80:
            out.append((d & 0x7F) | 0x80)
            d >>= 7
        out.append(d)
    return bytes(out)


def pack_columns(cols):
    """A little JSON header (its length first, as four bytes) and then each column, four byte aligned."""
    kinds = {'u8': np.uint8, 'u16': np.uint16, 'u32': np.uint32}
    header, blobs, at = [], [], 0
    for name, kind, arr in cols:
        b = np.ascontiguousarray(arr.astype(kinds[kind])).astype('<' + np.dtype(kinds[kind]).str[1:]).tobytes()
        header.append([name, kind, at])
        blobs.append(b + b'\0' * (-len(b) % 4))
        at += len(blobs[-1])
    head = json.dumps({'n': int(len(cols[0][2])), 'cols': header}, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    return struct.pack('<I', len(head)) + head + b''.join(blobs)


def write(out, works, totals, alloc, prev, use_model, keyless, cache=''):
    n = len(works)
    random.Random(SEED).shuffle(works)               # drawn in this order: no field always on top of another
    log(f'Placing {n:,} papers')
    texts = []
    for w in works:
        ab = w['abstract'] if isinstance(w['abstract'], str) else ''
        t = w['title'] + '. ' + (ab or ('Published in ' + w['venue'] if w['venue'] else ''))
        texts.append(t[:2000])
        w['abstract'] = bool(w['abstract'])          # only whether there was one is needed from here on
    if all('xyz' in w for w in works):               # made up papers come with their places
        from sklearn.neighbors import NearestNeighbors
        y = np.array([w['xyz'] for w in works], dtype=np.float64)
        knn = NearestNeighbors(n_neighbors=16).fit(y).kneighbors(y, return_distance=False)
        model = 'synthetic'
    else:
        x, model = embed_cached(works, texts, use_model, cache)
        log(f'Embedded with {model}')
        y, knn = reduce(x)
        del x
    del texts

    fid = np.array([w['fid'] for w in works], dtype=np.int32)
    cont = np.array([CONTINENT_OF[f] for f in fid], dtype=np.int32)
    y = orient(y, cont, prev)
    y, ext = normalise(y)

    # An outlier: fewer than one in ten of its nearest neighbours share its field.
    same = (fid[knn[:, 1:]] == fid[:, None]).mean(axis=1)
    outlier = same < 0.1

    years = np.array([w['year'] for w in works], dtype=np.int32)
    cites = np.array([w['cites'] for w in works], dtype=np.int64)
    pct = np.array([w['pct'] if w['pct'] is not None else -1.0 for w in works])
    missing = pct < 0
    if missing.any():                                # where OpenAlex has no percentile: ranked within the sample
        for f in np.unique(fid[missing]):
            for yr in np.unique(years[missing & (fid == f)]):
                cohort = np.where((fid == f) & (years == yr))[0]
                order = cites[cohort].argsort(kind='stable')
                ranks = np.empty(len(cohort))
                ranks[order] = (np.arange(len(cohort)) + 0.5) / len(cohort)
                gap = missing[cohort]
                pct[cohort[gap]] = ranks[gap]
    pct8 = np.clip(np.round(pct * 254), 0, 254).astype(np.uint8)

    flags = np.zeros(n, dtype=np.uint8)
    for i, w in enumerate(works):
        f = 0
        if w['stype'] in PEER_SOURCES and w['type'] != 'preprint':
            f |= PEER
        if w['stype'] == 'repository' or w['type'] == 'preprint':
            f |= REPO
        if w['retracted']:
            f |= RETRACTED
        if outlier[i]:
            f |= OUTLIER
        if w['oa']:
            f |= OPEN
        if w['abstract']:
            f |= ABSTRACT
        if w['type'] == 'review':
            f |= REVIEW
        flags[i] = f

    # Subfields and topics, as lists, and each paper's place in them.
    subs, sub_at, tops, top_at = [], {}, [], {}
    sub_ix = np.full(n, 65535, dtype=np.uint16)
    top_ix = np.full(n, 65535, dtype=np.uint16)
    for i, w in enumerate(works):
        if w['sid']:
            if w['sid'] not in sub_at:
                sub_at[w['sid']] = len(subs)
                subs.append([w['sname'] or 'Unnamed subfield', w['fid'], w['sid']])
            sub_ix[i] = sub_at[w['sid']]
        if w['tid'] and w['sid']:
            if w['tid'] not in top_at and len(tops) < 65535:
                top_at[w['tid']] = len(tops)
                tops.append([w['tname'] or 'Unnamed topic', sub_at[w['sid']], w['tid']])
            if w['tid'] in top_at:
                top_ix[i] = top_at[w['tid']]
    log(f'{len(subs)} subfields and {len(tops)} topics')

    r1 = lambda v: round(float(v), 1)
    continents = []
    for c, (cid, name, fields) in enumerate(CONTINENTS):
        mask = cont == c
        cnt = int(mask.sum())
        px, py, pz = peak(y[mask]) if cnt else (0.0, 0.0, 0.0)
        mx, my, mz = y[mask].mean(axis=0) if cnt else (0.0, 0.0, 0.0)
        continents.append({
            'id': cid, 'name': name, 'fields': fields, 'n': cnt, 'total': int(sum(totals.get(f, 0) for f in fields)),
            'x': r1(px), 'y': r1(py), 'z': r1(pz), 'mx': r1(mx), 'my': r1(my), 'mz': r1(mz),
        })
    order = np.argsort(sub_ix, kind='stable')
    bounds = np.searchsorted(sub_ix[order], np.arange(len(subs) + 1))
    sub_rows = []
    for s, (name, f, sid) in enumerate(subs):
        idx = order[bounds[s]:bounds[s + 1]]
        px, py, pz = peak(y[idx])
        sub_rows.append([name, f, int(len(idx)), r1(px), r1(py), r1(pz), sid])
    order = np.argsort(top_ix, kind='stable')
    bounds = np.searchsorted(top_ix[order], np.arange(len(tops) + 1))
    top_rows = []
    for t, (name, s, tid) in enumerate(tops):
        idx = order[bounds[t]:bounds[t + 1]]
        px, py, pz = peak(y[idx])
        top_rows.append([name, s, int(len(idx)), r1(px), r1(py), r1(pz), tid])

    # Institutions: the first author's, for each paper's tooltip, and every author's, for Organisation.
    inst_names, inst_at = [], {}
    first = np.full(n, 0xFFFFFFFF, dtype=np.uint32)
    for i, w in enumerate(works):
        if w['inst'] in INSTITUTIONS:
            if w['inst'] not in inst_at:
                inst_at[w['inst']] = len(inst_names)
                inst_names.append(INSTITUTIONS[w['inst']][0])
            first[i] = inst_at[w['inst']]
    members = {}
    for i, w in enumerate(works):
        for iid in w['insts']:
            members.setdefault(iid, []).append(i)
    orgs = sorted((iid for iid, m in members.items() if len(m) >= MIN_ORG and iid in INSTITUTIONS), key=lambda iid: (-len(members[iid]), INSTITUTIONS[iid][0]))
    org_rows, blobs = [], []
    for iid in orgs:
        name, ror, cc = INSTITUTIONS[iid]
        org_rows.append([name, ror, cc, len(members[iid])])
        blobs.append(varints(sorted(set(members[iid]))))
    offsets, at = [0], 0
    for b in blobs:
        at += len(b)
        offsets.append(at)
    orgs_bin = struct.pack('<I', len(blobs)) + struct.pack(f'<{len(offsets)}I', *offsets) + b''.join(blobs)
    log(f'{len(org_rows):,} institutions can be chosen under Organisation')

    os.makedirs(out, exist_ok=True)
    q = [np.round(y[:, a] / ext[a] * 65535).astype(np.uint16) for a in range(3)]
    points = pack_columns([
        ('x', 'u16', q[0]), ('y', 'u16', q[1]), ('z', 'u16', q[2]), ('field', 'u8', fid), ('sub', 'u16', sub_ix), ('topic', 'u16', top_ix),
        ('year', 'u16', years), ('pct', 'u8', pct8), ('flags', 'u8', flags), ('cites', 'u32', np.minimum(cites, 0xFFFFFFFE)), ('inst', 'u32', first),
    ])
    text = json.dumps({'ids': [w['id'] for w in works], 'titles': [w['title'] for w in works], 'authors': [w['authors'] for w in works],
                       'insts': inst_names}, ensure_ascii=False, separators=(',', ':')).encode()
    this_year = dt.date.today().year
    rising = int(((years >= this_year - 1) & (pct >= 0.95)).sum())
    meta = {
        'version': 1, 'built': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'source': 'OpenAlex', 'n': n,
        'years': [int(years.min()), int(years.max())], 'dims': 3, 'extent': {'w': round(ext[0], 2), 'h': round(ext[1], 2), 'd': round(ext[2], 2)},
        'continents': continents,
        'fields': {str(f): {'name': FIELD_NAMES[f], 'c': CONTINENT_OF[f], 'n': int((fid == f).sum()), 'total': int(totals.get(f, 0))} for f in FIELD_NAMES},
        'subfields': sub_rows, 'topics': top_rows, 'orgs': org_rows,
        'model': model, 'keyless': keyless, 'seed': SEED, 'first_year': FIRST_YEAR, 'min_per_field': MIN_PER_FIELD,
        'stats': {'peer': int(((flags & PEER) > 0).sum()), 'repo': int(((flags & REPO) > 0).sum()), 'retracted': int(((flags & RETRACTED) > 0).sum()),
                  'outliers': int(outlier.sum()), 'rising': rising, 'abstracts': int(((flags & ABSTRACT) > 0).sum()), 'open': int(((flags & OPEN) > 0).sum())},
    }
    files = {}
    for key, name, data in [('meta', 'meta.json.gz', json.dumps(meta, ensure_ascii=False, separators=(',', ':')).encode()),
                            ('points', 'points.bin.gz', points), ('text', 'text.json.gz', text), ('orgs', 'orgs.bin.gz', orgs_bin)]:
        gz(os.path.join(out, name), data)
        files[key] = {'name': name, 'bytes': os.path.getsize(os.path.join(out, name)), 'raw': len(data), 'sha': hashlib.sha1(data).hexdigest()[:12]}
        log(f'  {name}: {files[key]["bytes"] / 1e6:.2f} MB')
    manifest = {'version': 1, 'status': 'ok', 'built': meta['built'], 'n': n, 'keyless': keyless, 'model': model, 'files': files}
    with open(os.path.join(out, 'manifest.json'), 'w') as f:
        json.dump(manifest, f, indent=1)
    log(f'Done: {n:,} papers, {rising:,} rising stars, {int(outlier.sum()):,} outliers')


def record_failure(out, prev):
    """After a failed run: keep last week's map, and say in the manifest that this week's build failed."""
    os.makedirs(out, exist_ok=True)
    manifest = None
    if prev and os.path.exists(os.path.join(prev, 'manifest.json')):
        with open(os.path.join(prev, 'manifest.json')) as f:
            manifest = json.load(f)
        for item in (manifest.get('files') or {}).values():
            src = os.path.join(prev, item['name'])
            if os.path.exists(src):
                shutil.copy(src, os.path.join(out, item['name']))
    manifest = manifest or {'version': 1, 'files': None}
    manifest['status'] = 'failed'
    manifest['failed_at'] = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    with open(os.path.join(out, 'manifest.json'), 'w') as f:
        json.dump(manifest, f, indent=1)
    print('Kept the last map; this build is marked as failed in manifest.json', flush=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--out', required=True)
    ap.add_argument('--prev', default='')
    ap.add_argument('--size', type=int, default=0)
    ap.add_argument('--cache', default='', help='a folder that keeps embeddings between builds')
    ap.add_argument('--synthetic', type=int, default=0)
    ap.add_argument('--no-model', action='store_true')
    ap.add_argument('--record-failure', action='store_true')
    a = ap.parse_args()
    if a.record_failure:
        return record_failure(a.out, a.prev)
    os.makedirs(a.out, exist_ok=True)
    prev = None
    if a.prev and os.path.exists(os.path.join(a.prev, 'meta.json.gz')):
        try:
            with gzip.open(os.path.join(a.prev, 'meta.json.gz')) as f:
                prev = json.load(f)
        except Exception as e:
            log(f'Last week\'s map could not be read ({e})')
    if a.synthetic:
        works, totals, alloc = synthetic(a.synthetic)
        keyless = not KEY
    else:
        size = a.size or int(os.environ.get('UNIVERSE_SIZE') or 0) or (150000 if KEY else 90000)
        if not KEY:
            size = min(size, 90000)                 # a tenth of the daily budget: about 1,000 pages of 100
        works, totals, alloc = fetch(size, rate=20 if KEY else 8)
        keyless = not KEY
        need = max(20000, int(0.6 * (prev or {}).get('n', 0)))   # a much smaller map than last week's is not put in its place
        if len(works) < need:
            raise SystemExit(f'Only {len(works):,} papers could be fetched; this build needs at least {need:,}. Last week\'s map is kept.')
    write(a.out, works, totals, alloc, prev, use_model=not (a.no_model or a.synthetic), keyless=keyless, cache=a.cache)


if __name__ == '__main__':
    main()
