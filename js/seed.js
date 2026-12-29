/* Sample profiles and conversations. The institutions, conferences and journals are real;
   the researchers, their papers, their groups and labs and everything they say
   are invented. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};

  CQ.seed = function () {
    var now = Date.now();
    function ago(minutes) { return new Date(now - minutes * 60000).toISOString(); }
    var H = 60, D = 1440;

    /* Institutions. brand is the institution's own main colour; fg is set only where
       white text would not read on it. Colours marked "checked" come from the
       institution's published guidelines; the others should be confirmed. */
    var institutions = {};
    function uni(id, name, city, country, website, brand, fg) {
      institutions[id] = { id: id, name: name, city: city, country: country, type: 'University', website: website, ror: '', brand: brand, brand_fg: fg || '', groups: [] };
    }
    var UK = 'United Kingdom';
    uni('i_eth', 'ETH Zurich', 'Zurich', 'Switzerland', 'https://ethz.ch', '#215CAF');                                             /* checked */
    uni('i_oxford', 'University of Oxford', 'Oxford', UK, 'https://www.ox.ac.uk', '#002147');                                      /* checked */
    uni('i_cambridge', 'University of Cambridge', 'Cambridge', UK, 'https://www.cam.ac.uk', '#8EE8D8', '#133844');                 /* checked */
    uni('i_lse', 'London School of Economics and Political Science', 'London', UK, 'https://www.lse.ac.uk', '#C8102E');            /* to confirm */
    uni('i_ucl', 'University College London', 'London', UK, 'https://www.ucl.ac.uk', '#361A54');                                   /* checked */
    uni('i_qmul', 'Queen Mary University of London', 'London', UK, 'https://www.qmul.ac.uk', '#21376A');                           /* checked */
    uni('i_kcl', 'King’s College London', 'London', UK, 'https://www.kcl.ac.uk', '#E12726');                                  /* to confirm */
    uni('i_imperial', 'Imperial College London', 'London', UK, 'https://www.imperial.ac.uk', '#0000CD');                           /* to confirm */

    /* Short names, used where the full name would not fit. */
    var SHORT = { i_eth: 'ETH Zurich', i_oxford: 'Oxford', i_cambridge: 'Cambridge', i_lse: 'LSE', i_ucl: 'UCL', i_qmul: 'Queen Mary', i_kcl: 'King’s', i_imperial: 'Imperial' };
    Object.keys(SHORT).forEach(function (k) { institutions[k].short = SHORT[k]; });

    /* Groups and labs. These seven are invented, like the researchers in them, and are
       labelled Sample wherever they appear. Each sits at one of the universities above
       and has a colour of its own. To list a real group or lab, add a line here with
       sample set to false, or use the Add a group or lab button on the site. */
    var labs = {}, labMembers = [];
    function lab(id, kind, name, inst, brand, focus, about, members, days) {
      labs[id] = { id: id, kind: kind, name: name, institution_id: inst, brand: brand, brand_fg: '', focus: focus, about: about, website: '',
        lead_id: members[0], sample: true, added_by: '', created_at: ago(days * D) };
      members.forEach(function (m) { labMembers.push([id, m]); });
    }
    lab('g_covariance', 'Group', 'Covariance and Benchmarking Group', 'i_lse', '#4338CA', 'Estimating large covariance matrices, and comparing estimators fairly',
      'We study how to estimate covariance matrices when there are more variables than observations, and how to compare estimators on equal terms. The group meets on Wednesdays and keeps its benchmark designs open.',
      ['p_sofia', 'p_elena'], 58);
    lab('g_curved', 'Group', 'Curved Spaces Group', 'i_cambridge', '#FFC800', 'Generative models for data that lives on curved spaces',
      'A reading and research group on geometric deep learning. This year the reading list follows diffusion models on hyperbolic and spherical spaces.',
      ['p_tomasz', 'p_mei'], 36);
    lab('g_genome', 'Lab', 'Genome Interpretability Lab', 'i_qmul', '#A6199A', 'Genomic foundation models that can explain their predictions',
      'The lab builds sequence models of the genome and methods that explain what they predict, with a focus on variants linked to cancer.',
      ['p_rahul', 'p_daniel'], 45);
    lab('g_ledger', 'Group', 'Ledger and Law Group', 'i_kcl', '#26262B', 'How property law and financial regulation treat digital assets',
      'Lawyers and economists working on the custody, ownership and regulation of assets that exist only on a ledger.',
      ['p_hannah', 'p_elena'], 41);
    lab('g_parliament', 'Lab', 'Parliamentary Speech Lab', 'i_oxford', '#E8590C', 'Political speech as data, from annotation to measurement',
      'The lab annotates parliamentary debate and tests how well classifiers recover what trained coders see. Its data and codebooks are open.',
      ['p_amara', 'p_aisha', 'p_carlos'], 54);
    lab('g_portable', 'Group', 'Portable Performance Group', 'i_ucl', '#0EA5E9', 'Research code that runs correctly on any accelerator',
      'Research software engineers and doctoral students who port scientific code to GPUs from different vendors and check that the answers stay the same.',
      ['p_mei', 'p_daniel'], 48);
    lab('g_students', 'Lab', 'Students and Machines Lab', 'i_eth', '#E11D74', 'How students learn with language models, and how to assess them',
      'The lab runs course assistants on university hardware and studies what students do with them when nobody is watching.',
      ['p_ingrid', 'p_lukas'], 50);

    /* Real conferences, listed by The Grove itself and not by a member. The dates, the place and the deadlines of each
       were read from the conference's own site on the day given in CONF_CHECKED; check them again before changing a
       line, and move CONF_CHECKED on when you do. deadline is what the page shows beside Submissions. due is the last
       day on which a paper can still be sent in: once it has passed, the page says that submissions are closed, so
       leave it empty where a further round is still to come or nothing has been announced. A line that ends in true
       could not be confirmed on the official site and carries no date of checking. */
    var CONF_CHECKED = '2026-12-04';
    function conf(id, name, full, field, start, end, place, url, deadline, due, unconfirmed) {
      return { id: id, name: name, full: full, field: field, start: start, end: end, place: place, url: url, deadline: deadline, due: due, checked: unconfirmed ? '' : CONF_CHECKED, added_by: '' };
    }
    /* Workshops, symposia and scientific meetings at universities, laboratories and research centres, read from their
       organisers' pages on the day given in MEETINGS_CHECKED. They are listed with the conferences; the lectures,
       seminars and talks of the same places are in js/events.js. */
    var MEETINGS_CHECKED = '2026-12-11';
    function meeting(id, name, full, field, start, end, place, url, deadline, due) {
      var c = conf(id, name, full, field, start, end, place, url, deadline, due); c.checked = MEETINGS_CHECKED; return c;
    }
    var RS_MEETING = 'Scientific meeting of the Royal Society, free and streamed online', RS_LONDON = 'The Royal Society, London, United Kingdom';
    var SIMONS = 'Workshop at the Simons Institute for the Theory of Computing, UC Berkeley', SIMONS_PLACE = 'Simons Institute, Berkeley, United States';
    var RLC = 'No separate call for papers. Papers accepted by the Reinforcement Learning Journal by 1 May 2027 can be presented.';
    var conferences = [
      conf('cf_neurips26', 'NeurIPS 2026', 'Conference on Neural Information Processing Systems', 'Machine learning', '2026-12-06', '2026-12-13', 'Sydney, Atlanta and Paris',
        'https://neurips.cc/Conferences/2026', 'Abstract 4 May 2026, paper 6 May 2026', '2026-05-06'),
      conf('cf_ml4h26', 'ML4H 2026', 'Machine Learning for Health Symposium', 'Machine learning for health', '2026-12-06', '2026-12-07', 'Sydney, Australia',
        'https://ml4h.ahli.cc/', 'Papers 10 September 2026', '2026-09-10'),
      conf('cf_wacv27', 'WACV 2027', 'IEEE/CVF Winter Conference on Applications of Computer Vision', 'Computer vision', '2027-01-04', '2027-01-08', 'Orlando, United States',
        'https://wacv.thecvf.com/', 'Round 1 papers 26 June 2026, round 2 papers 28 August 2026', '2026-08-28'),
      conf('cf_aaai27', 'AAAI-27', 'AAAI Conference on Artificial Intelligence', 'Artificial intelligence', '2027-02-16', '2027-02-23', 'Montréal, Canada',
        'https://aaai.org/conference/aaai/aaai-27/', 'Abstract 21 July 2026, paper 28 July 2026', '2026-07-28'),
      conf('cf_iclr27', 'ICLR 2027', 'International Conference on Learning Representations', 'Machine learning', '2027-04-26', '2027-04-30', '',
        'https://iclr.cc/Conferences/2027', 'Abstract 18 September 2026, paper 25 September 2026', '2026-09-25'),
      conf('cf_aistats27', 'AISTATS 2027', 'International Conference on Artificial Intelligence and Statistics', 'Statistics and machine learning', '2027-05-03', '2027-05-06', 'Montréal, Canada',
        'https://virtual.aistats.org/', 'Abstract 29 September 2026, paper 6 October 2026', '2026-10-06'),
      conf('cf_stoc27', 'STOC 2027', 'ACM Symposium on Theory of Computing', 'Theoretical computer science', '2027-06-06', '2027-06-11', 'Atlanta, United States',
        'https://acm-stoc.org/stoc2027', 'Papers 2 November 2026', '2026-11-02'),
      conf('cf_cvpr27', 'CVPR 2027', 'IEEE/CVF Conference on Computer Vision and Pattern Recognition', 'Computer vision', '2027-06-20', '2027-06-24', 'Seattle, United States',
        'https://cvpr.thecvf.com/Conferences/2027', 'Paper registration 10 November 2026, paper 16 November 2026', '2026-11-16'),
      conf('cf_chil27', 'CHIL 2027', 'Conference on Health, Inference, and Learning', 'Machine learning for health', '2027-06-28', '2027-06-30', 'Chicago, United States',
        'https://chil.ahli.cc/', 'Papers 3 February 2027', '2027-02-03'),
      conf('cf_colt27', 'COLT 2027', 'Annual Conference on Learning Theory', 'Learning theory', '2027-06-28', '2027-07-02', 'Tokyo, Japan',
        'https://learningtheory.org/colt2027/', 'Papers 29 January 2027', '2027-01-29'),
      conf('cf_icml27', 'ICML 2027', 'International Conference on Machine Learning', 'Machine learning', '2027-07-31', '2027-08-06', 'Rio de Janeiro, Brazil',
        'https://icml.cc/Conferences/2027', 'Abstract 14 January 2027, paper 22 January 2027', '2027-01-22'),
      conf('cf_kdd27', 'KDD 2027', 'ACM SIGKDD Conference on Knowledge Discovery and Data Mining', 'Data mining', '2027-08-01', '2027-08-05', 'San Jose, United States',
        'https://kdd2027.kdd.org/', 'First cycle: abstract 19 July 2026, paper 26 July 2026. The dates of the second cycle are not yet announced.', ''),
      conf('cf_rlc27_providence', 'RLC 2027, Providence', 'Reinforcement Learning Conference', 'Reinforcement learning', '2027-08-02', '2027-08-06', 'Brown University, Providence, United States',
        'https://rl-conference.cc/2027/index.html', RLC, ''),
      conf('cf_ijcai27', 'IJCAI 2027', 'International Joint Conference on Artificial Intelligence', 'Artificial intelligence', '2027-08-07', '2027-08-13', 'Kyoto, Japan, with a satellite event in Hengqin, China, 15 - 17 August',
        'https://2027.ijcai.org/', 'Abstract 4 January 2027, paper 11 January 2027', '2027-01-11'),
      conf('cf_acl27', 'ACL 2027', 'Annual Meeting of the Association for Computational Linguistics', 'Natural language processing', '2027-08-17', '2027-08-22', 'Kyoto, Japan',
        'https://2027.aclweb.org/', 'ARR submission 4 January 2027. The commitment date is not yet announced.', '2027-01-04'),
      conf('cf_rlc27_nyborg', 'RLC 2027, Nyborg', 'Reinforcement Learning Conference, held with the European Workshop on Reinforcement Learning', 'Reinforcement learning', '2027-08-22', '2027-08-25', 'Nyborg, Denmark',
        'https://rl-conference.cc/2027/index.html', RLC, ''),
      conf('cf_collas27', 'CoLLAs 2027', 'Conference on Lifelong Learning Agents', 'Machine learning', '2027-09-13', '2027-09-16', 'Montréal, Canada',
        'https://lifelong-ml.cc/', 'Not yet announced.', '', true),
      conf('cf_iccv27', 'ICCV 2027', 'IEEE/CVF International Conference on Computer Vision', 'Computer vision', '2027-10-02', '2027-10-08', 'Hong Kong',
        'https://iccv.thecvf.com/', 'Not yet announced.', ''),
      conf('cf_colm27', 'COLM 2027', 'Conference on Language Modeling', 'Natural language processing', '', '', '',
        'https://colmweb.org/', 'Not yet announced. For 2026: abstract 26 March, paper 31 March.', ''),
      conf('cf_eccv28', 'ECCV 2028', 'European Conference on Computer Vision', 'Computer vision', '', '', '',
        'https://eccv.ecva.net/', 'Not yet announced. The conference is held every two years. For 2026: paper 5 March.', ''),
      conf('cf_emnlp27', 'EMNLP 2027', 'Conference on Empirical Methods in Natural Language Processing', 'Natural language processing', '', '', 'Mexico or Central America, early November 2027 (both tentative)',
        '', 'Not yet announced. For 2026: ARR submission 25 May, commitment 2 August.', ''),
      conf('cf_neurips27', 'NeurIPS 2027', 'Conference on Neural Information Processing Systems', 'Machine learning', '', '', 'Europe, city to be announced',
        'https://neurips.cc/Conferences/FutureMeetings', 'Not yet announced. For 2026: abstract 4 May, paper 6 May.', ''),
      meeting('cf_turing_cyber26', 'Cyber Threat Observatory - Emerging Cyber Threats and AI Risks to Digital Public Infrastructure', 'Workshop of The Alan Turing Institute, online, 09:00 - 12:25 GMT',
        'Security', '2026-12-17', '2026-12-17', 'Online', 'https://www.turing.ac.uk/events/workshop-cyber-threat-observatory-emerging-cyber-threats-and-ai-risks-digital-public', '', ''),
      meeting('cf_simons_bootcamp27', 'Symmetry in Efficient Computation with Local Constraints Boot Camp', 'Opening workshop of the spring programme at the Simons Institute for the Theory of Computing, UC Berkeley',
        'Theoretical computer science', '2027-01-19', '2027-01-22', SIMONS_PLACE, 'https://simons.berkeley.edu/workshops/symmetry-efficient-computation-local-constraints-boot-camp', '', ''),
      meeting('cf_cnds27', 'CNDS Symposium 2027', 'Neural data science across disciplines, at Stanford University, 12:00 - 18:00 PT',
        'Biology: Neuroscience', '2027-01-19', '2027-01-19', 'Stanford, United States', 'https://hai.stanford.edu/events/cnds-symposium-2027-neural-data-science-across-disciplines', '', ''),
      meeting('cf_rs_earth_twins27', 'Developing a network of high-stability spectrographs to find Earth twins', 'Theo Murphy meeting of the Royal Society, free and by invitation',
        'Physics: Astronomy', '2027-01-25', '2027-01-26', 'Clayton Hotel, Birmingham, United Kingdom', 'https://royalsociety.org/science-events-and-lectures/2027/01/finding-earths/', '', ''),
      meeting('cf_rs_visual_stress27', 'The neurological basis of visual discomfort and visual stress', RS_MEETING,
        'Biology: Neuroscience', '2027-02-01', '2027-02-02', RS_LONDON, 'https://royalsociety.org/science-events-and-lectures/2027/02/visual-comfort-and-visual-stress/', '', ''),
      meeting('cf_rs_aviation27', 'Transforming our future: Aviation', 'Conference at the Royal Society, free to attend',
        'Engineering: Aviation', '2027-02-09', '2027-02-10', RS_LONDON, 'https://royalsociety.org/science-events-and-lectures/2027/02/future-of-aviation/', '', ''),
      meeting('cf_hai_education27', 'AI+Education Summit 2027', 'Summit of the Stanford Institute for Human-Centered Artificial Intelligence',
        'Social sciences: Education', '2027-02-11', '2027-02-11', 'Stanford, United States', 'https://hai.stanford.edu/events/aieducation-summit-2027', '', ''),
      meeting('cf_boe_leeds27', 'Challenges to Monetary Policy', 'University of Leeds and Bank of England Workshop',
        'Economics and business: Monetary policy', '2027-02-17', '2027-02-18', 'Leeds, United Kingdom', 'https://www.bankofengland.co.uk/events/2027/february/challenges-to-monetary-policy-university-of-leeds-and-boe-workshop',
        'Papers 10 December 2026', '2026-12-10'),
      meeting('cf_simons_approx27', 'Approximation CSPs', SIMONS,
        'Theoretical computer science', '2027-02-22', '2027-02-26', SIMONS_PLACE, 'https://simons.berkeley.edu/workshops/approximation-csps', '', ''),
      meeting('cf_rs_media27', 'Transforming our future: Science, creativity and the future of media', 'Conference at the Royal Society, free to attend',
        'Social sciences: Media', '2027-02-25', '2027-02-25', RS_LONDON, 'https://royalsociety.org/science-events-and-lectures/2027/02/science-creativity-future-of-media/', '', ''),
      meeting('cf_wcs_organoids27', 'Organoids and Beyond: From Development to Disease', 'Conference of Wellcome Connecting Science, in person and online',
        'Biology: Stem cells and organoids', '2027-03-01', '2027-03-03', 'Wellcome Genome Campus, Hinxton, United Kingdom', 'https://coursesandconferences.wellcomeconnectingscience.org/event/organoids-and-beyond-from-development-to-disease-20270301/', '', ''),
      meeting('cf_turing_twins27', 'Continuous Assurance for Agentic Digital Twins', 'Workshop of The Alan Turing Institute at the Centre for Assuring Autonomy',
        'Computer science: AI safety', '2027-03-04', '2027-03-05', 'University of York, United Kingdom', 'https://www.turing.ac.uk/events/continuous-assurance-agentic-digital-twins',
        'Abstracts 8 January 2027', '2027-01-08'),
      meeting('cf_rs_plasticity27', 'Plasticity after visual system damage', RS_MEETING,
        'Biology: Neuroscience', '2027-03-08', '2027-03-09', RS_LONDON, 'https://royalsociety.org/science-events-and-lectures/2027/03/plasticity-after-visual-damage/', '', ''),
      meeting('cf_simons_random27', 'Random CSPs', SIMONS,
        'Theoretical computer science', '2027-03-08', '2027-03-12', SIMONS_PLACE, 'https://simons.berkeley.edu/workshops/random-csps', '', ''),
      meeting('cf_texas_ai_robotics27', 'Texas Symposium on AI & Robotics', 'At The University of Texas at Austin; details to follow',
        'Robotics', '2027-03-09', '2027-03-10', 'Etter-Harbin Alumni Center, Austin, United States', 'https://ai.utexas.edu/index.php/events/2027-03-09/save-date-texas-symposium-ai-robotics', '', ''),
      meeting('cf_gtc27', 'NVIDIA GTC 2027', 'Conference held by NVIDIA, in person and online',
        'Artificial intelligence', '2027-03-14', '2027-03-18', 'San Jose, United States', 'https://www.nvidia.com/en-us/gtc/', '', ''),
      meeting('cf_rs_materials27', 'The future of materials discovery', RS_MEETING,
        'Engineering: Materials', '2027-03-15', '2027-03-16', RS_LONDON, 'https://royalsociety.org/science-events-and-lectures/2027/03/future-of-materials-discovery/', '', ''),
      meeting('cf_rs_land_plants27', 'The origins of land plants: genomes, development, physiology and body plans', RS_MEETING,
        'Biology: Plant biology', '2027-03-22', '2027-03-23', RS_LONDON, 'https://royalsociety.org/science-events-and-lectures/2027/03/origins-of-land-plants/', '', ''),
      meeting('cf_rs_neuropeptide27', 'The neuropeptide connectome: unlocking secrets of the brain’s dark matter', RS_MEETING,
        'Biology: Neuroscience', '2027-04-12', '2027-04-13', RS_LONDON, 'https://royalsociety.org/science-events-and-lectures/2027/04/neuropeptide-connectome/', '', ''),
      meeting('cf_simons_qpcp27', 'The Quantum PCP Conjectures: Local Hamiltonians and Nonlocal Games', SIMONS,
        'Quantum computing', '2027-04-12', '2027-04-16', SIMONS_PLACE, 'https://simons.berkeley.edu/workshops/quantum-pcp-conjectures-local-hamiltonians-nonlocal-games', '', ''),
      meeting('cf_boe_spillover27', 'Joint BIS, BoE, ECB and IMF 11th spillover conference', 'New forces and vulnerabilities in the global economy',
        'Economics and business: International macroeconomics', '2027-04-27', '2027-04-28', 'Bank of England, London, United Kingdom', 'https://www.bankofengland.co.uk/events/2027/april/joint-bis-boe-ecb-and-imf-11th-spillover-conference',
        'Papers 10 January 2027', '2027-01-10'),
      meeting('cf_embl_devbio27', 'Emerging concepts in developmental biology', 'EMBO and EMBL Symposium, on site and online',
        'Biology: Developmental biology', '2027-06-08', '2027-06-11', 'EMBL, Heidelberg, Germany', 'https://www.embl.org/about/info/course-and-conference-office/events/EES27-02/',
        'Abstracts 2 March 2027', '2027-03-02')
    ];

    function person(id, name, title, inst, fields, bio, m, joined) {
      return { id: id, name: name, title: title, institution_id: inst, fields: fields, bio: bio, orcid: '', scholar_url: '', website: '', openalex_id: '',
        metrics: { works: m[0], citations: m[1], h: m[2] }, sample: true, joined: ago(joined * D) };
    }
    var people = [
      person('p_sofia', 'Sofia Marchetti', 'Research Fellow in Statistics', 'i_lse', ['High dimensional statistics', 'Covariance estimation', 'Benchmarking'],
        'I work on estimating large covariance matrices and on how we compare estimators fairly. I teach multivariate analysis to masters students.', [14, 212, 7], 60),
      person('p_amara', 'Amara Okafor', 'Associate Professor of Computational Social Science', 'i_oxford', ['Political text', 'Stance detection', 'Survey methods'],
        'I study how politicians talk about migration, using text as data. I run a group of eight research assistants and annotators.', [41, 1830, 19], 55),
      person('p_lukas', 'Lukas Brandt', 'Postdoctoral Researcher', 'i_eth', ['Retrieval augmented generation', 'Privacy', 'AI in education'],
        'I build language model systems that universities can run on their own hardware, and measure whether students learn from them.', [17, 390, 9], 52),
      person('p_mei', 'Mei Tanaka', 'Research Software Engineer', 'i_ucl', ['GPU computing', 'Numerical linear algebra', 'Reproducibility'],
        'I help research groups move their code to accelerators and keep it correct. Most of my time goes on eigensolvers.', [9, 140, 5], 50),
      person('p_rahul', 'Rahul Menon', 'Senior Lecturer in Biomedical Informatics', 'i_qmul', ['Genomic foundation models', 'Interpretability', 'Variant effect prediction'],
        'My lab builds sequence models of the genome that can explain their predictions, with a focus on variants linked to cancer.', [33, 1260, 16], 47),
      person('p_hannah', 'Hannah Lindqvist', 'Lecturer in Financial Law', 'i_kcl', ['Digital assets', 'Financial regulation', 'Property law'],
        'I write about how property law copes with assets that exist only on a ledger, and teach securities regulation.', [22, 310, 8], 44),
      person('p_tomasz', 'Tomasz Kowalczyk', 'PhD Candidate in Applied Mathematics', 'i_cambridge', ['Geometric deep learning', 'Diffusion models', 'Hyperbolic geometry'],
        'Third year PhD student. I work on generative models for data that lives on curved spaces.', [5, 48, 3], 40),
      person('p_aisha', 'Aisha Rahman', 'Senior Lecturer in Natural Language Processing', 'i_oxford', ['Evaluation of language models', 'Causal reasoning', 'Construct validity'],
        'I ask what benchmark scores actually measure. I review for too many venues and enjoy most of it.', [38, 2140, 21], 38),
      person('p_carlos', 'Carlos Rivera', 'Lecturer in Economics', 'i_ucl', ['Causal inference', 'Econometrics', 'Text as data'],
        'Applied econometrician. I use text to measure things that surveys miss.', [19, 720, 11], 33),
      person('p_elena', 'Elena Petrova', 'Postdoctoral Fellow in Finance', 'i_lse', ['Liquidity risk', 'Stress testing', 'Replication'],
        'I replicate stress testing models and write down what was needed to make them run.', [11, 160, 6], 30),
      person('p_daniel', 'Daniel Mbeki', 'PhD Candidate in Computational Science', 'i_qmul', ['High performance computing', 'Performance portability', 'Sparse solvers'],
        'I write solvers that have to run on whatever machine the allocation committee gives us.', [4, 31, 2], 22),
      person('p_ingrid', 'Ingrid Solheim', 'Professor of Learning Sciences', 'i_eth', ['AI in education', 'Assessment', 'Higher education policy'],
        'I study how students use generative AI when nobody is watching, and what that means for assessment.', [96, 6400, 38], 20),
      person('p_noor', 'Noor Aziz', 'Research Associate in Operations Research', 'i_imperial', ['Optimisation', 'Supply chains', 'Decisions under uncertainty'],
        'I model how supply chains respond when a supplier fails, and what a firm should hold in reserve.', [8, 95, 5], 16)
    ];
    var profiles = {};
    people.forEach(function (p) { profiles[p.id] = p; });

    var pubs = [];
    function pub(pid, title, authors, venue, year, cited) {
      pubs.push({ id: 'pub_' + pubs.length, profile_id: pid, title: title, authors: authors, venue: venue, year: year, cited_by: cited, doi: '', url: '', source: 'sample' });
    }
    pub('p_sofia', 'Shrinkage Without Tuning: A Comparison of Linear and Nonlinear Covariance Estimators', 'S. Marchetti, E. Petrova', 'Working paper', 2026, 3);
    pub('p_sofia', 'When Is the Sample Covariance Good Enough?', 'S. Marchetti', 'Journal of Multivariate Methods', 2025, 41);
    pub('p_sofia', 'A Benchmark of 153 Covariance Designs', 'S. Marchetti, M. Tanaka', 'Workshop on Reproducible Statistics', 2024, 27);
    pub('p_amara', 'Stance in Parliamentary Debate: What Zero Shot Classifiers Miss', 'A. Okafor, C. Rivera and six others', 'Preprint', 2026, 2);
    pub('p_amara', 'Annotating Irony in Political Speech', 'A. Okafor', 'Political Text Review', 2024, 96);
    pub('p_amara', 'Measuring Asylum Rhetoric Across Three Parliaments', 'A. Okafor, A. Rahman', 'Comparative Politics Quarterly', 2023, 188);
    pub('p_lukas', 'Running Retrieval Augmented Generation Inside a University', 'L. Brandt, I. Solheim', 'Learning at Scale', 2026, 5);
    pub('p_lukas', 'What Students Ask a Course Assistant', 'L. Brandt', 'Computers and Learning', 2025, 44);
    pub('p_mei', 'Double Precision Eigensolvers on Consumer and Data Centre GPUs', 'M. Tanaka, D. Mbeki', 'Workshop on Performance Engineering', 2025, 18);
    pub('p_rahul', 'Explaining Variant Effect Predictions from a Genomic Language Model', 'R. Menon and four others', 'Genome Methods', 2026, 12);
    pub('p_rahul', 'A Benchmark for Regulatory Variant Interpretation', 'R. Menon, A. Rahman', 'Bioinformatics Letters', 2024, 240);
    pub('p_hannah', 'Who Owns a Token? Digital Assets and the Categories of Property Law', 'H. Lindqvist', 'Working paper', 2026, 1);
    pub('p_hannah', 'Custody, Control and the Ledger', 'H. Lindqvist', 'Journal of Financial Regulation Studies', 2024, 52);
    pub('p_tomasz', 'Diffusion Models on Hyperbolic Space: A Short Introduction', 'T. Kowalczyk', 'Preprint', 2026, 4);
    pub('p_aisha', 'What Does a Causal Reasoning Benchmark Measure?', 'A. Rahman', 'Transactions on Language Evaluation', 2025, 310);
    pub('p_aisha', 'Construct Validity for Language Model Evaluation: A Checklist', 'A. Rahman, A. Okafor', 'Evaluation Methods Workshop', 2024, 420);
    pub('p_carlos', 'Text as an Instrument', 'C. Rivera', 'Journal of Applied Econometric Methods', 2025, 77);
    pub('p_elena', 'Three Liquidity Stress Models, Replicated', 'E. Petrova, S. Marchetti', 'Working paper', 2026, 2);
    pub('p_daniel', 'One Sparse Solver, Three GPU Vendors', 'D. Mbeki, M. Tanaka', 'Workshop on Performance Engineering', 2026, 1);
    pub('p_ingrid', 'How Students Use Generative AI Outside the Classroom', 'I. Solheim, L. Brandt', 'Higher Education Research', 2025, 530);
    pub('p_noor', 'Holding Stock Against Supplier Failure: A Robust Model', 'N. Aziz', 'Operations Research Notes', 2025, 14);

    /* Data shared by the sample researchers. Invented, like their papers, so none of it has a link. */
    var datasets = [], datasetUsers = [];
    function data(id, owner, kind, title, about, format, size, licence, year, users, days) {
      datasets.push({ id: id, owner_id: owner, kind: kind, title: title, about: about, format: format, size: size, licence: licence, year: year, url: '', created_at: ago(days * D) });
      users.forEach(function (u) { datasetUsers.push([id, u]); });
    }
    data('d_stance', 'p_amara', 'Corpus', 'Parliamentary Stance Corpus', 'Parliamentary speeches from three parliaments, annotated for stance on asylum policy by trained coders. The codebook is included.',
      'CSV and JSON Lines', '14,000 speeches', 'CC BY 4.0', 2026, ['p_aisha', 'p_carlos', 'p_sofia'], 2);
    data('d_stress', 'p_elena', 'Replication files', 'Three Liquidity Stress Models: Replication Files', 'Code, parameters and synthetic balance sheets that reproduce three published liquidity stress models.',
      'R and CSV', '3 models', 'MIT', 2026, ['p_sofia', 'p_hannah'], 9);
    data('d_gpu', 'p_mei', 'Dataset', 'Eigensolver Timings on Consumer and Data Centre GPUs', 'Wall clock timings of double precision eigendecompositions across matrix sizes and seven GPUs, with the harness that collected them.',
      'CSV', '12,600 runs', 'CC0', 2025, ['p_daniel', 'p_sofia'], 21);
    data('d_questions', 'p_lukas', 'Dataset', 'What Students Ask a Course Assistant', 'Anonymised questions put to a course assistant over two terms, labelled by the kind of help asked for.',
      'JSON Lines', '31,000 questions', 'On request', 2025, ['p_ingrid'], 30);
    data('d_cov153', 'p_sofia', 'Benchmark', '153 Covariance Designs', 'The population covariance matrices used to compare shrinkage estimators, with scripts that regenerate every design.',
      'NumPy arrays and Python', '153 designs', 'MIT', 2024, ['p_mei', 'p_elena', 'p_tomasz'], 44);
    data('d_variants', 'p_rahul', 'Benchmark', 'Regulatory Variant Interpretation Benchmark', 'Curated regulatory variants labelled for their effect on gene expression, split by chromosome so that a model cannot memorise neighbours.',
      'Parquet', '48,000 variants', 'CC BY 4.0', 2024, ['p_aisha', 'p_daniel'], 46);
    data('d_checklist', 'p_aisha', 'Dataset', 'Construct Validity Annotations for 40 Benchmarks', 'Forty language model benchmarks, each scored against a construct validity checklist by two annotators.',
      'CSV', '40 benchmarks', 'CC BY 4.0', 2024, ['p_amara', 'p_rahul', 'p_sofia', 'p_tomasz'], 37);

    /* Opportunities shared by the sample researchers: grants, hackathons, fellowships and positions.
       Invented, like the people who share them, so none has a link. The conferences above are real,
       and so are the grants for writers further down. */
    var opps = [], oppUsers = [];
    function day(n) { return new Date(now + n * D * 60000).toISOString().slice(0, 10); }
    function opp(id, kind, area, owner, title, about, detail, place, closes, start, end, users, days) {
      opps.push({ id: id, kind: kind, area: area, owner_id: owner, title: title, funder: '', about: about, detail: detail, place: place, closes: closes, start: start, end: end, url: '', created_at: ago(days * D) });
      users.forEach(function (u) { oppUsers.push([id, u]); });
    }
    opp('o_seed', 'grant', 'Statistics', 'p_sofia', 'Seed Funding for Reproducible Statistics', 'Small awards for projects that release their code and data, and say how long a rerun takes.',
      'Up to £5,000', 'Open to any university', day(52), '', '', ['p_elena', 'p_mei'], 3);
    opp('o_travel', 'grant', 'Machine learning', 'p_aisha', 'Travel Awards for Early Career Researchers in Evaluation', 'Covers travel and registration for one conference in 2027, for doctoral students and recent graduates who present evaluation work.',
      'Travel and registration', 'Open to any university', day(74), '', '', ['p_tomasz', 'p_daniel', 'p_lukas'], 6);
    opp('o_teach', 'grant', 'Education', 'p_ingrid', 'Teaching Innovation Fund: Assessment with Generative AI', 'Funds a term of redesigning one assessed piece of work, with an evaluation of what students did.',
      'Up to CHF 20,000', 'Zurich, Switzerland', day(93), '', '', ['p_lukas'], 11);
    opp('o_port', 'hackathon', 'High performance computing', 'p_mei', 'Port It in a Weekend', 'Bring a numerical code that runs on one vendor’s GPUs and leave with it running, and tested, on two.',
      'Two days, teams of up to four', 'London, and online', day(40), day(54), day(55), ['p_daniel', 'p_sofia', 'p_tomasz'], 4);
    opp('o_annotate', 'hackathon', 'Natural language processing', 'p_amara', 'Annotation Sprint: Irony in Parliamentary Speech', 'A day of annotating the hard cases together, to settle the codebook before the next release of the corpus.',
      'One day', 'Oxford, United Kingdom', day(60), day(68), day(68), ['p_aisha', 'p_carlos'], 8);
    opp('o_variant', 'hackathon', 'Genomics', 'p_rahul', 'Variant Effect Prediction Challenge', 'Teams explain the predictions of one genomic language model on a held out set of regulatory variants.',
      'Two days, prizes for the clearest explanation', 'London, United Kingdom', day(88), day(103), day(104), ['p_aisha'], 13);
    opp('o_visit', 'fellowship', 'Machine learning', 'p_lukas', 'Visiting Fellowship in Private Language Systems', 'Three months with the group, working on language model systems that a university can run on its own hardware.',
      'Three months, stipend and travel', 'Zurich, Switzerland', day(90), '', '', ['p_sofia'], 5);
    opp('o_jrf', 'fellowship', 'Law', 'p_hannah', 'Junior Research Fellowship in the Law of Digital Assets', 'For a lawyer or economist within three years of the doctorate.',
      'Two years', 'London, United Kingdom', day(46), '', '', ['p_elena'], 15);
    opp('o_postdoc', 'position', 'Genomics', 'p_rahul', 'Postdoctoral Researcher in Interpretable Genomic Foundation Models', 'A background in sequence models or statistical genetics would suit. The post starts in the spring.',
      'Two years, full time', 'London, United Kingdom', day(41), '', '', ['p_aisha', 'p_sofia'], 1);
    opp('o_rse', 'position', 'High performance computing', 'p_mei', 'Research Software Engineer, Accelerated Computing', 'Helps research groups move their code to accelerators and keep it correct.',
      'Three years, full time', 'London, United Kingdom', day(63), '', '', ['p_daniel'], 9);
    opp('o_ra', 'position', 'Economics', 'p_carlos', 'Research Assistant, Text as Data in Economics', 'Builds and documents text measures for two applied projects.',
      'One year, part time', 'London, United Kingdom', day(20), '', '', [], 12);

    /* Grants for writers. These are real, listed by The Grove itself and not by a member. The amount,
       the terms and the closing date of each were checked against the funder's own page on the day
       given in CHECKED; check them again before changing a line, and move CHECKED on when you do. */
    var CHECKED = '2026-11-30';
    function listed(id, title, funder, about, detail, place, closes, url) {
      opps.push({ id: id, kind: 'grant', area: 'Writing', owner_id: '', title: title, funder: funder, about: about, detail: detail, place: place, closes: closes, start: '', end: '', url: url, checked: CHECKED, created_at: CHECKED + 'T12:00:00.000Z' });
    }
    listed('o_franklin', 'Franklin Research Grants', 'American Philosophical Society',
      'For research travel and materials. Open to those with a doctorate or publications of doctoral quality.',
      'Up to $7,000', '', '2026-12-01', 'https://www.amphilsoc.org/grants/franklin-research-grants');
    listed('o_newberry', 'Short-Term Fellowships', 'Newberry Library',
      'A month or two of research in the collections. Open to scholars with a doctorate, independent scholars included.',
      '$3,000 a month, one to two months', 'Chicago, United States', '2026-12-04', 'https://www.newberry.org/research/fellowships/short-term-fellowships');
    listed('o_aas', 'One to Two Month Residential Academic Research Fellowships', 'American Antiquarian Society',
      'For research in American history and culture to 1900.',
      '$2,400 a month, one to two months', 'Worcester, United States', '2027-01-15', 'https://www.americanantiquarian.org/academic-research-fellowships/1-2-month-residential');
    listed('o_lcp', 'Short-Term Fellowships', 'Library Company of Philadelphia and Historical Society of Pennsylvania',
      'Four weeks of research in the two collections. One fellowship is set aside for authors and public historians with no university tie.',
      '$3,000 for four weeks', 'Philadelphia, United States', '2027-01-17', 'https://librarycompany.org/academic-programs/fellowships-2-2/short-term/');
    listed('o_barzun', 'Jacques Barzun Sabbatical Fellowship in the History of Science', 'American Philosophical Society',
      'For mid career and senior scholars on sabbatical, to finish a book on the history of science, technology or medicine.',
      '$15,000 for four months', 'Philadelphia, United States', '2027-01-25', 'https://www.amphilsoc.org/grants/jacques-barzun-sabbatical-fellowship-history-science');
    listed('o_caro', 'Robert and Ina Caro Research/Travel Fellowship', 'Biographers International Organization',
      'For biographers writing in English, towards travel to archives or to places in the life of their subject. No fee, and no publishing contract is needed.',
      'At least $2,500 each, for up to four biographers', 'Open to biographers anywhere', '2027-02-01', 'https://biographersinternational.org/topic/caro-researchtravel-fellowship');
    listed('o_nerfc', 'New England Regional Fellowship Consortium', 'Massachusetts Historical Society',
      'At least six weeks of research at three or more of the 29 institutions in the consortium, which the Society manages.',
      '$5,000 for six weeks', 'New England, United States', '2027-02-01', 'https://www.masshist.org/fellowships/nerfc');
    listed('o_aps', 'Short-Term Resident Research Fellowships', 'American Philosophical Society',
      'One to three months in residence at the Library & Museum. Open to holders of a doctorate, doctoral candidates working on the dissertation and independent scholars with a degree.',
      '$3,000 a month, one to three months', 'Philadelphia, United States', '2027-03-01', 'https://www.amphilsoc.org/grants/short-term-resident-research-fellowships');
    listed('o_moody', 'Moody Research Grants', 'LBJ Foundation',
      'Towards travel and living costs for research at the LBJ Presidential Library. This round is for research between June and December.',
      '$600 to $3,000', 'Austin, United States', '2027-03-15', 'https://www.lbjlibrary.org/foundation/grants/moody-research-grant');

    /* Journals that take papers all year. Real, and listed by The Grove like the grants above: how each takes
       submissions was read from the journal's own site on the day given in JOURNALS_CHECKED. */
    var JOURNALS_CHECKED = '2026-12-04';
    function journal(id, title, about, detail, url) {
      opps.push({ id: id, kind: 'journal', area: 'Physical sciences and engineering: Computer science', owner_id: '', title: title, funder: '', about: about, detail: detail, place: '', closes: '', start: '', end: '', url: url, checked: JOURNALS_CHECKED, created_at: JOURNALS_CHECKED + 'T12:00:00.000Z' });
    }
    journal('o_tmlr', 'Transactions on Machine Learning Research (TMLR)',
      'A journal of machine learning research with a rolling submission process and a shortened review period. Papers are sent in through OpenReview. It takes a break each December.',
      'Rolling submissions', 'https://jmlr.org/tmlr/index.html');
    journal('o_jmlr', 'Journal of Machine Learning Research (JMLR)',
      'Papers on the theory and methods of machine learning. Submissions go through the journal\u2019s own system and no deadline is set. There are no publication fees, and every paper is free to read.',
      'Rolling submissions, no fees', 'https://www.jmlr.org/author-info.html');

    var follows = [
      ['p_sofia', 'p_amara'], ['p_sofia', 'p_mei'], ['p_sofia', 'p_elena'], ['p_sofia', 'p_aisha'], ['p_sofia', 'p_lukas'],
      ['p_amara', 'p_sofia'], ['p_amara', 'p_aisha'], ['p_amara', 'p_carlos'], ['p_mei', 'p_sofia'], ['p_mei', 'p_daniel'],
      ['p_elena', 'p_sofia'], ['p_aisha', 'p_amara'], ['p_aisha', 'p_rahul'], ['p_rahul', 'p_aisha'], ['p_lukas', 'p_ingrid'],
      ['p_ingrid', 'p_lukas'], ['p_carlos', 'p_amara'], ['p_daniel', 'p_mei'], ['p_tomasz', 'p_aisha'], ['p_hannah', 'p_elena'],
      ['p_lukas', 'p_sofia'], ['p_tomasz', 'p_sofia']
    ];

    var posts = [
      { id: 'po_1', author_id: 'p_amara', kind: 'paper', created_at: ago(38),
        body: 'New preprint from the group. We annotated 14,000 parliamentary speeches for stance on asylum policy and tested whether zero shot classifiers agree with trained coders. They agree on the easy cases and split on irony. The data and the codebook are open.',
        paper: { title: 'Stance in Parliamentary Debate: What Zero Shot Classifiers Miss', venue: 'Preprint', year: 2026, url: '' }, likes: ['p_aisha', 'p_carlos', 'p_sofia', 'p_lukas'] },
      { id: 'po_2', author_id: 'p_mei', kind: 'question', created_at: ago(2 * H + 10),
        body: 'Does anyone have a reliable way to time eigendecompositions on a GPU where double precision runs at a fraction of single precision speed? Our wall clock numbers move by 20% between runs on the same node.',
        paper: null, likes: ['p_daniel', 'p_sofia'] },
      { id: 'po_3', author_id: 'p_rahul', kind: 'opportunity', created_at: ago(5 * H),
        body: 'We are recruiting a postdoc in interpretable genomic foundation models: two years, starting in the spring. A background in sequence models or statistical genetics would suit. Message me for the details.',
        paper: null, likes: ['p_aisha', 'p_tomasz', 'p_ingrid'] },
      { id: 'po_4', author_id: 'p_lukas', kind: 'update', created_at: ago(9 * H),
        body: 'Our privacy preserving course assistant went live with 300 students this week. First lesson: the quality of retrieval matters far more than the choice of model.',
        paper: null, likes: ['p_ingrid', 'p_sofia', 'p_aisha', 'p_mei', 'p_amara'] },
      { id: 'po_5', author_id: 'p_sofia', kind: 'question', created_at: ago(22 * H),
        body: 'Teaching high dimensional statistics again this term. If you have a favourite small data set where the sample covariance fails visibly, I would like to borrow it.',
        paper: null, likes: ['p_elena', 'p_mei'] },
      { id: 'po_6', author_id: 'p_hannah', kind: 'paper', created_at: ago(D + 3 * H),
        body: 'A working paper on whether a token can be owned in the way a chattel can, and what follows for insolvency if it cannot. Comments are very welcome before I send it out.',
        paper: { title: 'Who Owns a Token? Digital Assets and the Categories of Property Law', venue: 'Working paper', year: 2026, url: '' }, likes: ['p_elena'] },
      { id: 'po_7', author_id: 'p_aisha', kind: 'update', created_at: ago(D + 8 * H),
        body: 'Reviewing season. A request to authors: if your benchmark reports a single headline number, please tell us what that number is supposed to measure.',
        paper: null, likes: ['p_amara', 'p_sofia', 'p_rahul', 'p_tomasz', 'p_carlos', 'p_lukas'] },
      { id: 'po_8', author_id: 'p_carlos', kind: 'opportunity', created_at: ago(2 * D),
        body: 'Call for papers: a workshop on causal inference with text as data, in London on 14 - 15 May. Extended abstracts of two pages, due on 20 February.',
        paper: null, likes: ['p_amara'] },
      { id: 'po_9', author_id: 'p_elena', kind: 'paper', created_at: ago(2 * D + 6 * H),
        body: 'Our replication of three well known liquidity stress models is finished. Two reproduce within rounding. The third depends on a data vintage that no longer exists. The notes and the code are in the repository.',
        paper: { title: 'Three Liquidity Stress Models, Replicated', venue: 'Working paper', year: 2026, url: '' }, likes: ['p_sofia', 'p_hannah'] },
      { id: 'po_10', author_id: 'p_tomasz', kind: 'question', created_at: ago(3 * D),
        body: 'Is there a clear reference for heat kernels on hyperbolic space that does not assume a physics background? It is for a reading group next month.',
        paper: null, likes: ['p_sofia'] },
      { id: 'po_11', author_id: 'p_daniel', kind: 'question', created_at: ago(3 * D + 9 * H),
        body: 'What do people use for kernels that have to run on both AMD and NVIDIA GPUs? We are choosing between Kokkos and writing everything twice.',
        paper: null, likes: ['p_mei'] },
      { id: 'po_12', author_id: 'p_ingrid', kind: 'update', created_at: ago(4 * D + 2 * H),
        body: 'The slides from yesterday’s talk on generative AI in assessment are up. The short version: students use it to have things explained far more than to have things written.',
        paper: null, likes: ['p_lukas', 'p_aisha'] }
    ];

    var comments = [
      { id: 'co_1', post_id: 'po_1', author_id: 'p_aisha', created_at: ago(30), body: 'The irony result matches what we see in the reasoning benchmarks. Is the codebook in the repository as well?' },
      { id: 'co_2', post_id: 'po_1', author_id: 'p_amara', created_at: ago(24), body: 'Yes, with the disagreements between coders left in.' },
      { id: 'co_3', post_id: 'po_2', author_id: 'p_daniel', created_at: ago(H + 40), body: 'Pin the host threads and discard the first three runs. Most of our variance came from the CPU side.' },
      { id: 'co_4', post_id: 'po_2', author_id: 'p_sofia', created_at: ago(H + 5), body: 'Same here. We now report the median of ten and the spread next to it.' },
      { id: 'co_5', post_id: 'po_5', author_id: 'p_elena', created_at: ago(20 * H), body: 'Daily returns for 200 stocks over one year. It fails in a way students remember.' },
      { id: 'co_6', post_id: 'po_7', author_id: 'p_rahul', created_at: ago(D + 5 * H), body: 'Seconded, from the genomics side.' },
      { id: 'co_7', post_id: 'po_10', author_id: 'p_sofia', created_at: ago(2 * D + 20 * H), body: 'Davies, Heat Kernels and Spectral Theory. The part on hyperbolic space is the gentlest I know.' }
    ];

    function community(id, name, theme, description, by, channels) {
      return { id: id, name: name, theme: theme, description: description, created_by: by,
        channels: channels.map(function (c) { return { id: id.replace('c_', 'ch_') + '_' + c[0], name: c[0], topic: c[1] }; }) };
    }
    var communities = {};
    [
      community('c_eval', 'Evaluation and benchmarking', 'Methods', 'How we measure models and estimators, and what the measurements mean.', 'p_aisha',
        [['general', 'Anything about evaluation'], ['papers', 'New work worth reading'], ['methods', 'Design questions and statistics']]),
      community('c_genomics', 'Genomic foundation models', 'Life sciences', 'Sequence models of DNA: training, interpretation and variant effects.', 'p_rahul',
        [['general', 'Introductions and news'], ['papers', 'New work worth reading'], ['datasets', 'Data sets and benchmarks']]),
      community('c_law', 'AI and the law', 'Law', 'Regulation, liability and legal reasoning by and about machines.', 'p_hannah',
        [['general', 'Open discussion'], ['cases', 'Decisions and consultations'], ['reading', 'Reading group']]),
      community('c_hpc', 'HPC for statistics', 'Computing', 'Running statistical methods on clusters and accelerators.', 'p_mei',
        [['general', 'Open discussion'], ['gpu', 'Accelerators and precision'], ['help', 'Ask for help']]),
      community('c_css', 'Computational social science', 'Social sciences', 'Text, networks and surveys as data.', 'p_amara',
        [['general', 'Open discussion'], ['data', 'Corpora and data sets'], ['jobs', 'Positions and calls']]),
      community('c_geometry', 'Geometry and diffusion', 'Mathematics', 'Generative models on manifolds and the geometry behind them.', 'p_tomasz',
        [['general', 'Open discussion'], ['papers', 'New work worth reading']])
    ].forEach(function (c) { communities[c.id] = c; });
    /* Communities of an institution, for the whole of it or for one department. Anyone can read a public one; a
       private one is read only by its members, and whoever started it lets people in. */
    function local(c, institution, department, closed) { c.institution_id = institution; c.department = department; c.private = !!closed; communities[c.id] = c; }
    local(community('c_lse_computing', 'Research computing at LSE', 'Computing', 'Clusters, GPUs and storage at the School: what is available and how to get time on it.', 'p_sofia',
      [['general', 'Open discussion'], ['help', 'Ask for help']]), 'i_lse', '', false);
    local(community('c_lse_stats', 'Statistics research students and staff', 'Methods', 'Seminars, reading and questions in the Department of Statistics.', 'p_sofia',
      [['general', 'Open discussion'], ['seminars', 'Talks in the department']]), 'i_lse', 'Department of Statistics', false);
    local(community('c_lse_shrinkage', 'Shrinkage reading group', 'Mathematics', 'A small reading group on covariance shrinkage. One paper a fortnight, read before we meet.', 'p_sofia',
      [['general', 'Planning and papers']]), 'i_lse', 'Department of Statistics', true);
    local(community('c_lse_liquidity', 'Liquidity and stress testing', 'Social sciences', 'Work in progress on liquidity risk, shared before it is ready for seminars.', 'p_elena',
      [['general', 'Drafts and questions']]), 'i_lse', 'Department of Finance', true);
    local(community('c_ox_text', 'Political text at Oxford', 'Social sciences', 'Corpora, annotation and methods for political text in the department.', 'p_amara',
      [['general', 'Open discussion'], ['data', 'Corpora and data sets']]), 'i_oxford', 'Department of Politics and International Relations', false);
    /* Someone has asked to join the private reading group that the sample member started. */
    var requests = [{ community_id: 'c_lse_shrinkage', profile_id: 'p_tomasz', created_at: ago(3 * H) }];

    var memberships = [
      ['c_eval', 'p_aisha'], ['c_eval', 'p_sofia'], ['c_eval', 'p_amara'], ['c_eval', 'p_rahul'], ['c_eval', 'p_mei'], ['c_eval', 'p_tomasz'],
      ['c_genomics', 'p_rahul'], ['c_genomics', 'p_aisha'],
      ['c_law', 'p_hannah'], ['c_law', 'p_elena'],
      ['c_hpc', 'p_mei'], ['c_hpc', 'p_daniel'], ['c_hpc', 'p_sofia'], ['c_hpc', 'p_lukas'],
      ['c_css', 'p_amara'], ['c_css', 'p_carlos'], ['c_css', 'p_aisha'],
      ['c_geometry', 'p_tomasz'], ['c_geometry', 'p_sofia'],
      ['c_lse_computing', 'p_sofia'], ['c_lse_computing', 'p_elena'],
      ['c_lse_stats', 'p_sofia'],
      ['c_lse_shrinkage', 'p_sofia'],
      ['c_lse_liquidity', 'p_elena'],
      ['c_ox_text', 'p_amara'], ['c_ox_text', 'p_aisha']
    ];

    var cm = [];
    function say(channel, who, mins, body) { cm.push({ id: 'cm_' + cm.length, channel_id: channel, author_id: who, created_at: ago(mins), body: body }); }
    say('ch_eval_general', 'p_aisha', 2 * D + 4 * H, 'Welcome. Use this channel for anything that does not fit elsewhere.');
    say('ch_eval_general', 'p_amara', D + 6 * H, 'Has anyone here reported agreement between annotators alongside model accuracy in the same table? I am looking for a layout that reviewers will accept.');
    say('ch_eval_general', 'p_aisha', D + 5 * H + 30, 'We put the human ceiling in the first row and never had a complaint.');
    say('ch_eval_general', 'p_mei', 5 * H, 'Question from the systems side: when you publish a benchmark, do you record the hardware as part of the result?');
    say('ch_eval_general', 'p_sofia', 4 * H + 40, 'We do now. Device, driver, precision and thread count. It changed more conclusions than we expected.');
    say('ch_eval_general', 'p_rahul', 95, 'Useful. We only record the GPU model, which is clearly not enough.');
    say('ch_eval_papers', 'p_aisha', 3 * D, 'Sharing our checklist on construct validity. Tell me what is missing.');
    say('ch_eval_papers', 'p_tomasz', 2 * D + 2 * H, 'Read it on the train. The section on what a held out set does not tell you should be required reading.');
    say('ch_eval_methods', 'p_sofia', 26 * H, 'How do people choose the number of bootstrap resamples when each cell of the design is expensive? We settled on 2,000 over design points and I would like to hear alternatives.');
    say('ch_eval_methods', 'p_amara', 25 * H, 'Cluster on whatever you would have randomised and stop when the interval stops moving. For us that was about 1,000.');
    say('ch_hpc_general', 'p_mei', 3 * D, 'This community is for people running statistics on shared machines. Say hello and tell us what you run.');
    say('ch_hpc_general', 'p_daniel', 2 * D + 20 * H, 'Sparse solvers on an AMD cluster. Mostly waiting in the queue.');
    say('ch_hpc_gpu', 'p_sofia', 7 * H, 'Has anyone measured how much slower double precision is on the consumer cards? Our timings on a T4 look odd.');
    say('ch_hpc_gpu', 'p_mei', 6 * H + 30, 'On that card double precision runs at about a thirty second of single. For small matrices the host CPU can win.');
    say('ch_hpc_gpu', 'p_lukas', 6 * H, 'That explains a result I had written off as noise.');
    say('ch_hpc_help', 'p_daniel', 28 * H, 'Slurm question: is there a way to request a node with a particular driver version?');
    say('ch_geometry_general', 'p_tomasz', 2 * D, 'Reading group starts next month. First paper to be decided here.');
    say('ch_geometry_general', 'p_sofia', D + 12 * H, 'I can present the Brownian motion background if that helps.');
    say('ch_genomics_general', 'p_rahul', 4 * D, 'Welcome. Introduce yourself and say which genome you spend your days with.');
    say('ch_genomics_papers', 'p_aisha', 3 * D + 3 * H, 'Is anyone evaluating these models on variants outside coding regions? I would like to compare notes on the metrics.');
    say('ch_law_general', 'p_hannah', 5 * D, 'Welcome. Lawyers and technical people are equally welcome here.');
    say('ch_law_cases', 'p_elena', 2 * D + 5 * H, 'Is there a readable summary of the latest consultation on stablecoin custody?');
    say('ch_css_general', 'p_amara', 6 * D, 'Welcome to the community. Share what you are working on.');
    say('ch_css_jobs', 'p_carlos', 2 * D, 'Workshop on causal inference with text as data, London, 14 - 15 May. Abstracts due on 20 February.');
    say('ch_lse_computing_general', 'p_sofia', 2 * D + 3 * H, 'For anyone at the School who runs jobs on shared machines. Say what you run and where you queue.');
    say('ch_lse_computing_general', 'p_elena', D + 2 * H, 'Stress tests on the cluster, mostly overnight. Is anyone else waiting days for the GPU partition?');
    say('ch_lse_stats_seminars', 'p_sofia', 30 * H, 'The departmental seminar moves to Thursdays at 2pm from next term.');
    say('ch_lse_shrinkage_general', 'p_sofia', 2 * D, 'First paper: the original linear shrinkage estimator. We meet in a fortnight.');
    say('ch_lse_liquidity_general', 'p_elena', 3 * D, 'Draft of the funding liquidity section is up. Comments by Friday, please.');
    say('ch_ox_text_general', 'p_amara', 4 * D, 'Welcome. This is for anyone in the department working with political text.');
    say('ch_ox_text_data', 'p_aisha', 2 * D + 6 * H, 'We have cleaned transcripts of committee hearings if anyone needs them.');

    var conversations = [
      { id: 'cv_1', a: 'p_sofia', b: 'p_amara' },
      { id: 'cv_2', a: 'p_sofia', b: 'p_mei' },
      { id: 'cv_3', a: 'p_sofia', b: 'p_lukas' },
      { id: 'cv_4', a: 'p_sofia', b: 'p_rahul' }
    ];
    var dms = [];
    function dm(cv, who, mins, body, unread) { dms.push({ id: 'dm_' + dms.length, conversation_id: cv, sender_id: who, created_at: ago(mins), body: body, read_at: unread ? null : ago(Math.max(mins - 2, 0)) }); }
    dm('cv_1', 'p_amara', 2 * D + 3 * H, 'Sofia, would you give our methods seminar a talk in the spring? The group keeps asking about covariance shrinkage.');
    dm('cv_1', 'p_sofia', 2 * D + 2 * H, 'Gladly. Any Thursday in March works for me.');
    dm('cv_1', 'p_amara', 2 * D + H, 'Thursday 12 March, 2pm, then. I will send the room.');
    dm('cv_1', 'p_sofia', 2 * D + 50, 'In the diary. Thank you.');
    dm('cv_1', 'p_amara', 44, 'Room confirmed: the seminar room on the second floor. Could you send a title by Friday?', true);
    dm('cv_2', 'p_sofia', 8 * H, 'Are the T4 timings from last week final?');
    dm('cv_2', 'p_mei', 7 * H + 30, 'Final apart from the two runs I am repeating. The rerun finishes tonight.');
    dm('cv_2', 'p_mei', 3 * H, 'Rerun finished. The numbers hold. I have pushed the table.', true);
    dm('cv_2', 'p_mei', 3 * H - 1, 'One oddity: the host CPU beats the GPU for the smallest matrices.', true);
    dm('cv_3', 'p_lukas', 3 * D, 'Thanks for the pointer on bootstrap intervals. It tidied up our evaluation section.');
    dm('cv_3', 'p_sofia', 3 * D - 30, 'Good to hear. Send the draft when it is ready.');
    dm('cv_4', 'p_rahul', 5 * D, 'Do you know a statistician who might want a postdoc in genomics? The advert went up today.');
    dm('cv_4', 'p_sofia', 5 * D - 60, 'I will pass it to two people in our department.');

    /* Outside sources. On the hosted site a function reads each of these every night and keeps the entries current
       (SETUP.md, Sources). This list is what the pages call each source and the credit they show for it; the same
       rows go into the database through supabase/seed.sql. fills says which part of the site a source fills, and
       'lookup' is one that is only searched when a visitor asks. A source that is off here starts switched off. */
    var SOURCES_READ = '2026-12-06';
    function source(id, name, url, fills, credit, off) { return { id: id, name: name, url: url, credit: credit, fills: fills, enabled: !off, ok_at: SOURCES_READ + 'T03:23:00.000Z', rows: 0, note: '' }; }
    var sources = [
      source('ccf_deadlines', 'CCF Deadlines', 'https://ccfddl.com/', 'conferences', 'Dates and deadlines of computer science conferences, from the open list kept by the contributors to CCF Deadlines (MIT licence).'),
      source('inspire', 'INSPIRE', 'https://inspirehep.net/conferences', 'conferences', 'Conferences in high energy physics and the fields around it, from INSPIRE, whose records are in the public domain (CC0).'),
      source('mathmeetings', 'MathMeetings.net', 'https://mathmeetings.net/', 'conferences', 'Research mathematics conferences, workshops and schools, from the list that mathematicians keep at MathMeetings.net.'),
      source('philevents', 'PhilEvents', 'https://philevents.org/', 'conferences', 'Philosophy conferences from PhilEvents, a service of the PhilPapers Foundation. Each one links to its page there.'),
      source('econbiz', 'EconBiz', 'https://www.econbiz.de/', 'conferences', 'Conferences in economics and business studies, from the event calendar of EconBiz, kept by the ZBW Leibniz Information Centre for Economics.'),
      source('iupac', 'IUPAC', 'https://iupac.org/events/', 'conferences', 'Chemistry conferences endorsed by the International Union of Pure and Applied Chemistry, from its calendar.'),
      source('egu', 'European Geosciences Union', 'https://www.egu.eu/meetings/calendar/', 'conferences', 'Meetings in the Earth, planetary and space sciences, from the calendar of the European Geosciences Union.'),
      source('databio', 'Databio conference list', 'https://conferences.databio.org/', 'conferences', 'Computational biology conferences and their deadlines, from the open list kept by the Databio lab (MIT licence).'),
      source('hf_deadlines', 'Hugging Face AI Deadlines', 'https://huggingface.co/spaces/huggingface/ai-deadlines', 'conferences', 'Dates and deadlines of machine learning conferences, from the open list kept by Hugging Face and its contributors (MIT licence).'),
      source('ukri', 'UKRI Funding Finder', 'https://www.ukri.org/opportunity/', 'opportunities', 'Funding opportunities from UK Research and Innovation, used under the licence CC BY-NC-SA 4.0.'),
      source('grants_gov', 'Grants.gov', 'https://www.grants.gov/', 'opportunities', 'Funding opportunities from Grants.gov, where the government of the United States lists its grants.'),
      source('eu_portal', 'EU Funding and Tenders Portal', 'https://ec.europa.eu/info/funding-tenders/opportunities/portal/', 'opportunities', 'Calls for proposals from the Funding and Tenders Portal of the European Commission.'),
      source('jobs_ac_uk', 'jobs.ac.uk', 'https://www.jobs.ac.uk/', 'opportunities', 'Vacancies from the feeds of jobs.ac.uk. Each one links to the full advert there.', true),
      source('inspire_jobs', 'INSPIRE', 'https://inspirehep.net/jobs', 'opportunities', 'Positions and fellowships in physics, astronomy and the mathematics and computing around them, from the jobs list of INSPIRE.'),
      source('openalex_journals', 'OpenAlex', 'https://openalex.org/', 'opportunities', 'The most cited journals in each field, and what each charges authors, from OpenAlex, an open index of research (CC0). Read once a week.'),
      source('arxiv', 'arXiv', 'https://arxiv.org/', 'preprints', 'New preprints from arXiv. Thank you to arXiv for use of its open access interoperability. The Grove is not endorsed by arXiv.'),
      source('openalex', 'OpenAlex', 'https://openalex.org/', 'publications', 'Publications and citation counts from OpenAlex, an open index of research (CC0). Its marks for retracted papers come from the Retraction Watch database, which Crossref keeps open.'),
      source('hf_datasets', 'Hugging Face Hub', 'https://huggingface.co/datasets', 'datasets', 'The datasets most in use on the Hugging Face Hub at the moment.'),
      /* News on the Feed, read twice a day by the function called news (SETUP.md, News on the Feed). Imperial, Oxford
         and UCL publish no feed that can be read, so their rows start switched off. */
      source('news_conversation', 'The Conversation', 'https://theconversation.com/uk', 'news', 'Articles by academics from the education and the science and technology sections of The Conversation, published under a Creative Commons licence (CC BY-ND 4.0). The headline and the article’s own summary are shown, with a link to the article.'),
      source('news_ukri', 'UK Research and Innovation', 'https://www.ukri.org/news/', 'news', 'News from UK Research and Innovation, whose website is licensed under CC BY-NC-SA 4.0. Headlines only, each linking to the article.'),
      source('news_cambridge', 'University of Cambridge', 'https://www.cam.ac.uk/news', 'news', 'Headlines from the news feed of the University of Cambridge (CC BY-NC-SA 4.0), each linking to the article.'),
      source('news_eth', 'ETH Zurich', 'https://ethz.ch/en/news-and-events/eth-news.html', 'news', 'Headlines from the ETH News feed, each linking to the article.'),
      source('news_mit', 'MIT News', 'https://news.mit.edu/', 'news', 'Headlines from the research feed of MIT News, each linking to the article.'),
      source('news_imperial', 'Imperial College London', 'https://www.imperial.ac.uk/news/', 'news', 'Headlines from the news feed of Imperial College London, each linking to the article.', true),
      source('news_oxford', 'University of Oxford', 'https://www.ox.ac.uk/news-and-events', 'news', 'Headlines from the news feed of the University of Oxford, each linking to the article.', true),
      source('news_ucl', 'UCL', 'https://www.ucl.ac.uk/news/', 'news', 'Headlines from the UCL News feed, each linking to the article.', true),
      source('datacite', 'DataCite', 'https://datacite.org/', 'lookup', 'Details of data that has a DOI, from DataCite.'),
      source('doaj', 'DOAJ', 'https://doaj.org/', 'lookup', 'Open access journals from the Directory of Open Access Journals, whose records are in the public domain (CC0).'),
      source('gtr', 'UKRI Gateway to Research', 'https://gtr.ukri.org/', 'lookup', 'Projects funded by UK Research and Innovation, from Gateway to Research.')
    ];
    /* A few entries as the sources had them on the day above, so that the preview shows how they look. On the hosted
       site these come from the sources themselves and change as they do. */
    function from(src, key, row) { row.source = src; row.source_key = key; row.fetched_at = SOURCES_READ + 'T03:23:00.000Z'; return row; }
    conferences.push(
      from('ccf_deadlines', 'chi27', { id: 'x_ccf_chi27', name: 'CHI 2027', full: 'ACM Conference on Human Factors in Computing Systems', field: 'Human computer interaction', start: '2027-05-10', end: '2027-05-14', place: 'David L. Lawrence Convention Center, Pittsburgh, USA', url: 'https://chi2027.acm.org/', deadline: 'Paper 10 September 2026 (AoE)', due: '2026-09-10', checked: '', added_by: '' }),
      from('ccf_deadlines', 'ccs27', { id: 'x_ccf_ccs27', name: 'CCS 2027', full: 'ACM Conference on Computer and Communications Security', field: 'Security', start: '2027-10-11', end: '2027-10-15', place: 'Atlanta, USA', url: 'https://www.sigsac.org/ccs/CCS2027/', deadline: 'Cycle 1: abstract 11 January 2027, paper 15 January 2027. Cycle 2: abstract 12 April 2027, paper 19 April 2027 (AoE)', due: '2027-04-19', checked: '', added_by: '' }),
      from('econbiz', '10015625915', { id: 'x_econbiz_10015625915', name: 'ASSA 2027 Annual Meeting of the American Economic Association', full: '', field: 'Economics and business', start: '2027-01-03', end: '2027-01-05', place: 'Washington, United States', url: 'https://www.aeaweb.org/conference/', deadline: '', due: '', checked: '', added_by: '' }),
      from('databio', 'CSH Biology of Genomes, 2027', { id: 'x_databio_csh_biology_of_genomes_2027', name: 'CSH Biology of Genomes 2027', full: 'Cold Spring Harbor Biology of Genomes', field: 'Biology: Computational biology', start: '2027-05-11', end: '2027-05-15', place: 'Cold Spring Harbor, NY', url: 'https://meetings.cshl.edu/meetings.aspx?meet=GENOME', deadline: 'Abstract submission 19 February 2027', due: '2027-02-19', checked: '', added_by: '' }),
      from('inspire', 'C26-12-06.1', { id: 'x_inspire_c26_12_06_1', name: 'Bangkok School on Cosmology', full: '', field: 'Physics: Gravitation and cosmology', start: '2026-12-06', end: '2026-12-12', place: 'Bangkok, Thailand', url: 'https://indico.ictp.it/event/11129/', deadline: '', due: '', checked: '', added_by: '' }),
      from('egu', 'general-meeting-calendar-riverine@egu.eu', { id: 'x_egu_riverine_heatwaves_2027', name: 'Riverine Heatwaves Workshop: Hazard, Ecological Impact and Modeling', full: '', field: 'Earth sciences', start: '2027-02-14', end: '2027-02-17', place: 'Monte Verita, Switzerland', url: 'https://iac.ethz.ch/group/hydrology-and-climate-impacts/Riverine_Heatwaves_Workshop.html', deadline: '', due: '', checked: '', added_by: '' }),
      from('philevents', '155873', { id: 'x_phileven_155873', name: 'Ethics & Public Policy', full: '', field: 'Philosophy: Epistemology', start: '2026-12-14', end: '2026-12-15', place: 'Singapore', url: 'https://philevents.org/event/show/155873', deadline: '', due: '', checked: '', added_by: '' }),
      from('iupac', '30011', { id: 'x_iupac_30011', name: 'International N.I.C.E. Rendez-vous on Bioinspiration & Biobased Materials - winter 2026', full: '', field: 'Chemistry', start: '2026-12-08', end: '2026-12-10', place: 'Nice, France', url: 'https://www.nice-conference.com/', deadline: '', due: '', checked: '', added_by: '' }),
      from('hf_deadlines', 'cec2027', { id: 'x_hfd_cec2027', name: 'CEC 2027', full: 'IEEE Congress on Evolutionary Computation', field: 'Machine learning', start: '2027-07-25', end: '2027-07-28', place: 'Edinburgh, United Kingdom', url: 'http://ieeecec.org', deadline: 'Paper 15 January 2027 (AoE)', due: '2027-01-15', checked: '', added_by: '' })
    );
    function call(src, key, kind, area, title, funder, about, detail, place, closes, url) {
      opps.push(from(src, key, { id: 'x_' + src.split('_')[0] + '_' + key.replace(/[^a-z0-9]+/g, '_').slice(0, 40), kind: kind, area: area, owner_id: '', title: title, funder: funder, about: about, detail: detail, place: place, closes: closes, start: '', end: '', url: url, checked: '', created_at: SOURCES_READ + 'T03:23:00.000Z' }));
    }
    call('ukri', 'engineering-biology-hubs', 'grant', 'All fields', 'Engineering Biology Programme: foundational technology hubs', 'UK Research and Innovation', 'Funding for a flagship interdisciplinary programme in engineering biology that builds foundational tools and platforms. Applicants must be at an organisation eligible for UKRI funding.', 'Up to £12,000,000. Opens 11 December 2026', 'United Kingdom', '2027-03-16', 'https://www.ukri.org/opportunity/engineering-biology-programme-foundational-technology-hubs/');
    call('ukri', 'research-security-hub', 'grant', 'All fields', 'UKRI Research on Research Security Hub', 'UK Research and Innovation', 'Funding for a hub that brings researchers in the social sciences, science and security studies together with research administrators and technicians to address research security.', 'Up to £6,250,000. Opens 11 December 2026', 'United Kingdom', '2027-02-23', 'https://www.ukri.org/opportunity/ukri-research-on-research-security-hub/');
    var preprints = [
      ['Statistics', 'stat.ME', 'A preprint on methods for evaluating forecasts'], ['Statistics', 'stat.ML', 'A preprint on calibration under distribution shift'],
      ['Computer science', 'cs.CL', 'A preprint on benchmarks for reasoning in language models'], ['Computer science', 'cs.LG', 'A preprint on learning with noisy labels'],
      ['Economics', 'econ.EM', 'A preprint on inference with many instruments'], ['Quantitative finance', 'q-fin.RM', 'A preprint on measuring liquidity risk']
    ].map(function (x, i) {
      var archive = x[1].split('.')[0];
      return from('arxiv', 'sample' + i, { id: 'x_arx_sample' + i, subject: x[0], title: x[2] + ' (sample)', authors: '', summary: 'On the hosted site this line is the opening of the abstract, and the title leads to the preprint on arXiv.', category: x[1], posted: SOURCES_READ, url: 'https://arxiv.org/list/' + archive + '/new' });
    });
    /* News on the Feed: headlines as the feeds had them on 11 December 2026, each with its link. On the hosted site the
       function called news reads the feeds twice a day. Only The Conversation's licence allows its summaries. */
    var NEWS_READ = '2026-12-11';
    function headline(src, n, posted, title, url, inst, summary) {
      var s = sources.filter(function (x) { return x.id === src; })[0];
      var row = from(src, url, { id: 'x_' + src + '_' + n, title: title, summary: summary || '', url: url, posted: posted, publisher: s.name, institution_id: inst || '' });
      row.fetched_at = NEWS_READ + 'T06:41:00.000Z';
      return row;
    }
    var news = [
      headline('news_ukri', 1, '2026-12-11', '£80 million boost for Future Connectivity Hubs', 'https://www.ukri.org/news/80-million-boost-for-future-connectivity-hubs/'),
      headline('news_ukri', 2, '2026-12-10', 'New partnership to transform national knowledge exchange metrics', 'https://www.ukri.org/news/new-partnership-to-transform-national-knowledge-exchange-metrics/'),
      headline('news_ukri', 3, '2026-12-07', 'ProQure drives quantum computing towards commercial reality', 'https://www.ukri.org/news/proqure-drives-quantum-computing-towards-commercial-reality/'),
      headline('news_cambridge', 1, '2026-12-11', 'Two Cambridge-led hubs win more than £28m in funding to develop and commercialise secure, resilient networks for the UK', 'https://www.cam.ac.uk/research/news/two-cambridge-led-hubs-win-more-than-ps28m-in-funding-to-develop-and-commercialise-secure-resilient', 'i_cambridge'),
      headline('news_cambridge', 2, '2026-12-10', 'Cambridge researchers awarded European Research Council mid-career grants', 'https://www.cam.ac.uk/research/news/cambridge-researchers-awarded-european-research-council-mid-career-grants', 'i_cambridge'),
      headline('news_cambridge', 3, '2026-12-10', 'Where people and ideas meet: 10 years of making breakthroughs at the Maxwell Centre', 'https://www.cam.ac.uk/stories/decade-of-innovation', 'i_cambridge'),
      headline('news_cambridge', 4, '2026-12-10', 'Sleep hacks have kept us awake for centuries', 'https://www.cam.ac.uk/stories/sleep-hacks-cultural-history-sleep-dreaming-books', 'i_cambridge'),
      headline('news_eth', 1, '2026-12-10', 'Prestigious European Consolidator Grants for four ETH Zurich researchers', 'https://ethz.ch/en/news-and-events/eth-news/news/2026/december/prestigious-european-consolidator-grants-for-four-eth-zurich-researchers.html', 'i_eth'),
      headline('news_eth', 2, '2026-12-09', 'Most of Europe continues to warm despite a weaker Atlantic current', 'https://ethz.ch/en/news-and-events/eth-news/news/2026/december/most-of-europe-continues-to-warm-despite-a-weaker-atlantic-current.html', 'i_eth'),
      headline('news_eth', 3, '2026-12-09', 'Tracking ultrafast electrons with light and table salt', 'https://ethz.ch/en/news-and-events/eth-news/news/2026/december/tracking-ultrafast-electrons-with-light-and-table-salt.html', 'i_eth'),
      headline('news_mit', 1, '2026-12-10', 'Sophia Henneberg and Shu-Heng Shao receive Department of Energy Early Career Awards', 'https://news.mit.edu/2026/sophia-henneberg-shu-heng-shao-receive-doe-early-career-awards-1210'),
      headline('news_mit', 2, '2026-12-10', 'Reasoning system guides LLMs to choose the best problem-solving strategy', 'https://news.mit.edu/2026/reasoning-system-guides-llms-choose-best-problem-solving-strategy-1210'),
      headline('news_mit', 3, '2026-12-10', 'No GPS? No problem.', 'https://news.mit.edu/2026/no-gps-no-problem-1210'),
      headline('news_mit', 4, '2026-12-09', 'Data centers can produce pollution that is detectable from space, MIT study finds', 'https://news.mit.edu/2026/data-centers-can-produce-pollution-detectable-from-space-1208'),
      headline('news_conversation', 1, '2026-12-10', 'Growing food on the Moon and Mars could be harder than expected', 'https://theconversation.com/growing-food-on-the-moon-and-mars-could-be-harder-than-expected-298817', '', 'Can space agencies build agricultural systems for space that are reliable and resilient?'),
      headline('news_conversation', 2, '2026-12-10', 'UK under-16 social media ban: why tech’s safety tools failed and what age limits won’t fix', 'https://theconversation.com/uk-under-16-social-media-ban-why-techs-safety-tools-failed-and-what-age-limits-wont-fix-298630', '', 'After years of dialogue with tech firms, governments appear to have concluded that they need to take their own action.'),
      headline('news_conversation', 3, '2026-12-09', 'Comedy can help break down misconceptions about disabled young people who are Neet', 'https://theconversation.com/comedy-can-help-break-down-misconceptions-about-disabled-young-people-who-are-neet-293045', '', 'For young disabled people, low expectations and misconceptions remain a barrier to work.')
    ];
    /* What a search of an outside source answers in the preview, where nothing is asked of anyone: one or two examples. */
    var lookups = {
      doaj: { total: 2, results: [
        { title: 'Journal of Statistical Software (sample result)', publisher: 'Foundation for Open Access Statistics', country: 'US', subjects: ['Statistics'], fees: 'No publication fees', licence: 'CC BY', url: 'https://www.jstatsoft.org/', doaj: 'https://doaj.org/toc/1548-7660' },
        { title: 'Journal of Machine Learning Research (sample result)', publisher: 'JMLR', country: 'US', subjects: ['Electronic computers. Computer science'], fees: 'No publication fees', licence: 'CC BY', url: 'https://www.jmlr.org/', doaj: 'https://doaj.org/toc/1533-7928' }] },
      datacite: { results: [{ doi: '10.5281/zenodo.0000000', title: 'A dataset found by its DOI (sample result)', about: 'On the hosted site the title, the description, the year, the licence and the format are read from the record that DataCite holds for the DOI.', year: 2026, licence: 'CC BY 4.0', format: 'CSV', size: '', by: 'Sample entry', publisher: 'Zenodo', type: 'Dataset', url: 'https://doi.org/10.5281/zenodo.0000000' }] },
      gtr: { organisation: '', total: 2, more: 'https://gtr.ukri.org/', results: [
        { title: 'A project funded by UKRI (sample result)', funder: 'EPSRC', status: 'Active', kind: 'Research Grant', start: '2025-10-01', end: '2028-09-30', url: 'https://gtr.ukri.org/' },
        { title: 'A second project (sample result)', funder: 'ESRC', status: 'Active', kind: 'Fellowship', start: '2026-01-01', end: '2028-12-31', url: 'https://gtr.ukri.org/' }] }
    };

    /* An event posted by one of the sample researchers, to show how a member's event looks beside those The Grove
       lists. Invented like her, so it has no link, and it is always a few days ahead. */
    var events = [{ id: 'ev_sample_reading', owner_id: 'p_sofia', title: 'Reading group: shrinkage estimators for large covariance matrices', host: 'Department of Statistics, LSE',
      kind: 'Reading group', field: 'Statistics', start: day(9), end: '', time: '16:00 - 17:00, London time', place: 'LSE, London', attend: 'in person',
      about: 'We read Ledoit and Wolf on shrinkage, then compare the estimators on real data. Bring a laptop if you want to run the examples.', url: '', created_at: ago(2 * D) }];

    /* Work experience for some of the sample researchers, invented like them, to show how a profile lists it. */
    function job(id, who, role, inst, place, start, end, about) {
      return { id: id, profile_id: who, role: role, organisation: institutions[inst].name, institution_id: inst, place: place, start: start + '-01', end: end ? end + '-01' : '', about: about, created_at: ago(30 * D) };
    }
    var experience = [
      job('ex_sofia_1', 'p_sofia', 'Research Fellow in Statistics', 'i_lse', 'London', '2024-09', '',
        'Estimating large covariance matrices, and comparing estimators fairly. I teach multivariate analysis on the MSc in Statistics.'),
      job('ex_sofia_2', 'p_sofia', 'Teaching Fellow in Statistics', 'i_ucl', 'London', '2021-10', '2024-08',
        'Taught regression and multivariate methods to undergraduates, and ran the department’s computing workshops.'),
      job('ex_elena_1', 'p_elena', 'Postdoctoral Fellow in Finance', 'i_lse', 'London', '2025-01', '',
        'Replicating stress testing models and writing down what was needed to make them run.'),
      job('ex_elena_2', 'p_elena', 'Research Assistant', 'i_kcl', 'London', '2022-09', '2024-12', ''),
      job('ex_mei_1', 'p_mei', 'Research Software Engineer', 'i_ucl', 'London', '2023-04', '',
        'Moving research code to GPUs and keeping it correct, mostly eigensolvers.'),
      job('ex_mei_2', 'p_mei', 'Scientific Software Developer', 'i_eth', 'Zurich, Switzerland', '2020-06', '2023-03', '')
    ];

    /* Views: questions from the sample researchers, and the views others gave on them. Invented, like the rest. One has
       no view yet, so that the preview shows a question that is waiting for one. */
    var questions = [], answers = [];
    function ask(id, who, minutes, topic, title, details) { questions.push({ id: id, author_id: who, title: title, details: details, topic: topic, created_at: ago(minutes), edited_at: null }); }
    function answer(qid, who, minutes, body) { answers.push({ id: 'an_' + qid.slice(2) + '_' + who.slice(2), question_id: qid, author_id: who, body: body, created_at: ago(minutes), edited_at: null }); }
    ask('q_vendor', 'p_hannah', 6 * H, 'Evaluation of language models', 'What should a lawyer check before relying on a language model’s benchmark scores?',
      'Firms are being shown leaderboards to justify buying tools for contract review. I can read a statute, but I cannot tell what a benchmark score actually promises. Which questions should I put to a vendor?');
    answer('q_vendor', 'p_aisha', 4 * H, 'Start with what the benchmark is meant to measure, and then ask whether its questions resemble your work. A high score on general legal multiple choice says little about reviewing a ninety page facility agreement.\n\nThree questions are worth putting to any vendor. How were the test items written, and could they have appeared in the model’s training data? How does the score change when the wording of a question changes but its meaning does not? And how does the tool do on documents like yours, judged by your own lawyers on a sample you choose? If a vendor cannot answer the last one, the leaderboard is marketing.');
    answer('q_vendor', 'p_lukas', 2 * H + 20, 'From the systems side: ask what the tool retrieves, and from where. Most contract review products put a retrieval step in front of a language model, and in our experience that step decides most of the quality. A benchmark run on the model alone tells you nothing about it.\n\nAsk to see the clause each answer came from, every time, and test with documents that contain near duplicates, such as two versions of the same agreement. That is where retrieval goes wrong.');
    ask('q_ingrid', 'p_ingrid', 5 * H, 'AI in education', 'How can a university tell whether an AI course assistant helps students learn, rather than only helping them finish?',
      'Usage figures and satisfaction surveys look good everywhere. I am looking for designs that measure learning itself, ideally ones a department could run within a single term.');
    ask('q_iv', 'p_noor', D + 4 * H, 'Causal inference', 'Can an estimate from difference in differences be compared directly with one from an instrumental variable?',
      'Two papers estimate the effect of the same supplier policy, one with difference in differences and one with an instrument. Their estimates differ by a factor of two. Is that a contradiction, or are they answering different questions?');
    answer('q_iv', 'p_carlos', D + H, 'Very often they are answering different questions. Difference in differences estimates an average effect for the units that were treated, under parallel trends. An instrument estimates the effect for the units whose treatment it moved, the compliers, under assumptions of its own.\n\nIf the policy affects large suppliers more than small ones, and the instrument mostly moves small ones, a factor of two is unremarkable. Before calling it a contradiction, I would compare who is in each estimating sample, and whether the two papers measure the outcome over the same period.');
    answer('q_iv', 'p_sofia', 20 * H, 'One statistical point to add: check whether the two confidence intervals overlap before reading much into the ratio. Estimates from an instrument are often imprecise, and a factor of two can sit comfortably inside the uncertainty. A weak instrument also pulls the estimate towards the ordinary least squares one, so the strength of the first stage reported in that paper is worth a look.');
    ask('q_speedup', 'p_daniel', 2 * D + 3 * H, 'Reproducibility', 'Which numbers should accompany a reported GPU speedup?',
      'A reviewer asked for more than the speedup itself. What is the accepted minimum: the hardware, the baseline, the variance? I would rather report too much than have the paper sent back again.');
    answer('q_speedup', 'p_mei', 2 * D + H, 'The minimum I would expect: the exact hardware on both sides, with the driver and compiler versions; the baseline code, and whether it was tuned with the same care as yours; the problem sizes; and the distribution of run times rather than a single number. We report the median of ten runs after three discarded warm up runs, with the spread beside it.\n\nSay whether moving the data to the device is inside the timing. A speedup that leaves it out can vanish in a real workflow, and reviewers know it.');
    answer('q_speedup', 'p_elena', 2 * D - 5 * H, 'From replication work: publish the scripts that produced the timings, not only the kernels. Two of the three models we replicated could be reproduced only because their authors had left the run scripts in the repository. A short table of software versions costs a paragraph and saves a reader weeks.');
    ask('q_shrink', 'p_tomasz', 3 * D + 5 * H, 'Covariance estimation', 'When does shrinking a covariance estimate stop helping?',
      'In our experiments shrinkage helps a great deal with few samples, and the gain fades as the sample grows. Is there a rule of thumb for the ratio of variables to observations at which it is no longer worth the trouble?');
    answer('q_shrink', 'p_sofia', 3 * D, 'There is no single cut off, but the ratio of variables to observations is the right thing to watch. When it is small, below one in twenty say, the sample covariance is usually good enough and shrinkage changes little. As the ratio approaches one, the sample covariance becomes badly conditioned, and above one it cannot be inverted at all, which is where shrinkage matters most.\n\nThe structure of the true matrix matters as much as the ratio. With a few dominant factors, a factor model can beat shrinkage at any sample size. Across the 153 designs we compared, the gain depended on both.');
    ask('q_seeds', 'p_sofia', 4 * D, 'Benchmarking', 'Is it acceptable to report the best of several random seeds?',
      'A co-author wants to report the best of five runs for our method against the single published number for each baseline. It feels wrong, but I would like to be able to say why in terms that will persuade them.');
    answer('q_seeds', 'p_aisha', 3 * D + 18 * H, 'Not as a comparison, because the two numbers come from different distributions: the maximum of five runs against what is, in effect, a single run. The maximum is biased upwards, and the bias grows with the number of runs, so the method gains from being run more often rather than from being better.\n\nReport the mean or the median over seeds with the spread, and rerun the baselines the same way if you can. If you cannot, say so, and compare against the published number with that caveat.');
    answer('q_seeds', 'p_rahul', 3 * D + 6 * H, 'We had the same argument over a genomics benchmark. What settled it was showing all five runs next to the baseline: the best run was ahead, the median was not. Reviewers increasingly ask for the variation across seeds anyway, so it is easier to report it now than to be asked for it later.');

    return {
      version: 2, meId: null, profiles: profiles, pubs: pubs, experience: experience, institutions: institutions, follows: follows, posts: posts, comments: comments,
      communities: communities, memberships: memberships, requests: requests, cmessages: cm, conversations: conversations, dms: dms, conferences: conferences, attending: [],
      labs: labs, labMembers: labMembers, datasets: datasets, datasetUsers: datasetUsers, opps: opps, oppUsers: oppUsers, events: events, memberSettings: {},
      sources: sources, preprints: preprints, news: news, lookups: lookups, questions: questions, answers: answers
    };
  };
})();
