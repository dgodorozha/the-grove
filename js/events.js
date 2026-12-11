/* The events listed under Resources: lectures, seminars, workshops and meetings at universities, laboratories and
   research centres. The Grove enters each from the organiser's own page, and every line was checked there on the
   day given in EVENTS_CHECKED. Check an event again before changing its line, and move EVENTS_CHECKED on when you do.

   Each line gives, in order: an id; the title as the organiser writes it; who holds it; what kind of event it is;
   where it is filed, as "Discipline: area"; the first day and the last day (empty for one day); the time, local to
   the venue; the place; how it can be attended ('in person', 'online' or 'both', or empty where the page does not
   say); a line on what it is (empty where the page gives too little); what attending takes; a deadline, as what is
   due and the last day for it (or null); and the address of the organiser's page.

   Nothing here is kept in the database: the list is the same for every visitor. An event leaves the list the day
   after its last day, and a deadline turns grey the day after it passes. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  CQ.EVENTS_CHECKED = '2026-12-11';
  var list = CQ.EVENTS = [];
  function ev(id, title, host, kind, field, start, end, time, place, attend, about, take, due, url) {
    list.push({ id: id, title: title, host: host, kind: kind, field: field, start: start, end: end, time: time, place: place,
      attend: attend, about: about, take: take, due: due ? { what: due[0], by: due[1] } : null, url: url });
  }
  var LSE = 'London School of Economics and Political Science', LSE_TAKE = 'Tickets for the campus; register to watch on LSE Live';
  var RS = 'The Royal Society', RS_PLACE = 'The Royal Society, Carlton House Terrace, London';
  var SIMONS = 'Simons Institute for the Theory of Computing, UC Berkeley', SIMONS_PLACE = 'Simons Institute, Berkeley, California';
  var RADCLIFFE = 'Radcliffe Institute for Advanced Study, Harvard University', RADCLIFFE_TAKE = 'Free and open to the public';
  var HAI = 'Stanford Institute for Human-Centered Artificial Intelligence';

  /* December 2026 */
  ev('ev_stanford_liang', 'Annie Liang: AI and the Production of Ideas', HAI, 'Seminar', 'Economics and business: Economics of AI',
    '2026-12-14', '', '12:00 - 13:00 PT', 'Stanford, California', '', '', '', null, 'https://hai.stanford.edu/events/annie-liang-ai-and-the-production-of-ideas');
  ev('ev_cam_slotine', 'Stable adaptation and learning in dynamical systems', 'University of Cambridge, Department of Computer Science and Technology', 'Seminar', 'Computer science: Robotics',
    '2026-12-14', '', '15:30 - 16:30 GMT', 'Room FW26, Department of Computer Science and Technology, Cambridge', '',
    'Jean-Jacques Slotine (MIT), in the Robotics Seminar Series, on why AI and robotics still fall short of the brain in efficiency and in how many examples they need to learn.',
    '', null, 'https://talks.cam.ac.uk/talk/index/274218/');
  ev('ev_turing_cyber', 'Cyber Threat Observatory - Emerging Cyber Threats and AI Risks to Digital Public Infrastructure', 'The Alan Turing Institute', 'Workshop', 'Computer science: Security',
    '2026-12-17', '', '09:00 - 12:25 GMT', 'Online', 'online',
    'A keynote, the latest research of the Observatory, perspectives from several countries and an open discussion on what AI means for the security of digital public infrastructure.',
    '', null, 'https://www.turing.ac.uk/events/workshop-cyber-threat-observatory-emerging-cyber-threats-and-ai-risks-digital-public');

  /* January 2027 */
  ev('ev_c2d3_winter', 'AI for Problem Solving - online winter school 2027', 'University of Cambridge, Cambridge Centre for Data-Driven Discovery', 'Course', 'Computer science: Machine learning',
    '2027-01-06', '2027-01-08', '09:00 - 17:00 GMT', 'Online', 'online',
    'Three days of hands on practice and group projects in unsupervised learning, large language models and agentic systems.',
    'A paid course', ['Booking', '2026-12-21'], 'https://www.c2d3.cam.ac.uk/events/ai-problem-solving-winter-2027');
  ev('ev_lse_ai_conscious', 'Should we worry about the possibility that AI could be conscious?', LSE, 'Panel', 'Humanities: Philosophy',
    '2027-01-11', '', '18:30 - 20:00 GMT', 'LSE campus, London', 'both',
    'Jonathan Birch, Patrick Butlin, Megan Peters and Mazviita Chirimuuta on whether AI systems could have experiences, how we would know, and what would follow for their moral status.',
    LSE_TAKE, null, 'https://www.lse.ac.uk/events/ai-conscious');
  ev('ev_lse_pershing', 'A lecture by Jonathan Pershing', LSE, 'Inaugural lecture', 'Social sciences: Sustainability',
    '2027-01-12', '', '18:30 - 20:00 GMT', 'LSE campus, London', 'both',
    'The inaugural lecture of the Global School of Sustainability at LSE, given by its first Dean and chaired by Anne-Marie Slaughter.',
    LSE_TAKE, null, 'https://www.lse.ac.uk/events/inaugural-1');
  ev('ev_lse_womens_health', 'A system built without us: women’s health, hidden in plain sight', LSE, 'Panel', 'Medicine and health: Women’s health',
    '2027-01-13', '', '18:30 - 20:00 GMT', 'LSE campus, London', 'both',
    'Clinicians, researchers and a voice from lived experience on the gaps in women’s health across the life course, and what closing them would take.',
    LSE_TAKE, null, 'https://www.lse.ac.uk/events/women-health');
  ev('ev_lse_causes', 'To understand the causes of things… and then do something about them!', LSE, 'Conversation', 'Social sciences: Public policy',
    '2027-01-14', '', '18:30 - 20:00 GMT', 'LSE campus, London', 'both',
    'Martin Lewis, founder of MoneySavingExpert.com, with Larry Kramer on turning an understanding of social problems into action.',
    LSE_TAKE, null, 'https://www.lse.ac.uk/events/understand-causes');
  ev('ev_lse_inequality', 'Six challenges for the social sciences: inequality', LSE, 'Panel', 'Social sciences: Inequality',
    '2027-01-18', '', '18:30 - 20:00 GMT', 'LSE campus, London', 'both',
    'The first of a series on six challenges for the social sciences: Francisco Ferreira, Naila Kabeer and Ingrid Robeyns on how research can address inequality and shape policy.',
    LSE_TAKE, null, 'https://www.lse.ac.uk/events/inequality-2');
  ev('ev_stanford_cnds', 'CNDS Symposium 2027: Neural data science across disciplines', 'Stanford University', 'Symposium', 'Biology: Neuroscience',
    '2027-01-19', '', '12:00 - 18:00 PT', 'Stanford, California', '', '', '', null, 'https://hai.stanford.edu/events/cnds-symposium-2027-neural-data-science-across-disciplines');
  ev('ev_simons_bootcamp', 'Symmetry in Efficient Computation with Local Constraints Boot Camp', SIMONS, 'Workshop', 'Computer science: Theory of computation',
    '2027-01-19', '2027-01-22', '', SIMONS_PLACE, '',
    'The opening boot camp of the institute’s spring programme on symmetry in efficient computation with local constraints, which runs from 12 January to 30 April 2027.',
    'Registration required', null, 'https://simons.berkeley.edu/workshops/symmetry-efficient-computation-local-constraints-boot-camp');
  ev('ev_lse_ir', 'International relations in a changing world: past, present and future', LSE, 'Panel', 'Social sciences: International relations',
    '2027-01-20', '', '18:30 - 20:00 GMT', 'LSE campus, London', 'both',
    'The opening of the centenary of the Department of International Relations: Michael Cox, Kimberly Hutchings and Peter Wilson on a century of the discipline and the questions ahead.',
    LSE_TAKE, null, 'https://www.lse.ac.uk/events/international-relations-lse');
  ev('ev_ucl_miller', 'Where materials meet: how interfaces shape energy technologies', 'UCL Faculty of Engineering Sciences', 'Inaugural lecture', 'Engineering: Energy materials',
    '2027-01-20', '', '17:30 - 20:00 GMT', 'Sir Ambrose Fleming Lecture Theatre, Roberts Building, UCL, London', 'both',
    'Thomas Miller on how watching materials at work shows what happens at the interfaces inside energy technologies, and how that can be controlled.',
    'Free; booking essential', null, 'https://www.ucl.ac.uk/engineering/events/2027/jan/where-materials-meet-how-interfaces-shape-energy-technologies-professor-thomas-miller');
  ev('ev_rs_earth_twins', 'Developing a network of high-stability spectrographs to find Earth twins', RS, 'Scientific meeting', 'Physics: Astronomy',
    '2027-01-25', '2027-01-26', '09:00 - 17:00 GMT', 'Clayton Hotel, Birmingham', 'in person',
    'A Theo Murphy meeting on building a worldwide network of very stable spectrographs to find small planets on long orbits by the radial velocity method.',
    'Free; request an invitation', null, 'https://royalsociety.org/science-events-and-lectures/2027/01/finding-earths/');

  /* February 2027 */
  ev('ev_rs_visual_stress', 'The neurological basis of visual discomfort and visual stress', RS, 'Scientific meeting', 'Biology: Neuroscience',
    '2027-02-01', '2027-02-02', '', RS_PLACE, 'both', '', 'Free', null, 'https://royalsociety.org/science-events-and-lectures/2027/02/visual-comfort-and-visual-stress/');
  ev('ev_radcliffe_quantum', 'Next in Quantum Computing', RADCLIFFE, 'Talks', 'Physics: Quantum computing',
    '2027-02-01', '', '14:00 ET', 'Sheerr Room, Fay House, Cambridge, Massachusetts', 'both',
    'Early career scientists on where quantum computing goes next.', RADCLIFFE_TAKE, null, 'https://www.radcliffe.harvard.edu/event/2027-next-in-quantum-computing');
  ev('ev_ucl_remembering', 'Remembering otherwise: Memory, imagination and AI in creative research practices', 'UCL Anthropology', 'Seminar', 'Social sciences: Anthropology',
    '2027-02-02', '', '17:00 - 18:00 GMT', 'Marshgate Building, UCL East, London', 'in person',
    'Toyin Agbetu on how memory, imagination and generative AI can work together in creative research, drawing on a student project with Synthetic Memories and Google Arts & Culture.',
    'Free, open to all', null, 'https://www.ucl.ac.uk/social-historical-sciences/events/2027/feb/remembering-otherwise-memory-imagination-and-ai-creative-research-practices');
  ev('ev_radcliffe_earth', 'The Changing Earth', RADCLIFFE, 'Talk', 'Earth sciences',
    '2027-02-02', '', '16:00 ET', 'Online', 'online', '', RADCLIFFE_TAKE, null, 'https://www.radcliffe.harvard.edu/event/2027-changing-earth-virtual');
  ev('ev_radcliffe_chenoweth', 'On People Power', RADCLIFFE, 'Talk', 'Social sciences: Political science',
    '2027-02-03', '', '12:00 ET', 'Online', 'online', 'A talk by Erica Chenoweth, one of the institute’s fellows.', RADCLIFFE_TAKE, null, 'https://www.radcliffe.harvard.edu/event/2027-erica-chenoweth-fellow-presentation-virtual');
  ev('ev_rs_aviation', 'Transforming our future: Aviation', RS, 'Conference', 'Engineering: Aviation',
    '2027-02-09', '2027-02-10', '', RS_PLACE, '', '', 'Free', null, 'https://royalsociety.org/science-events-and-lectures/2027/02/future-of-aviation/');
  ev('ev_stanford_education', 'AI+Education Summit 2027', HAI, 'Summit', 'Social sciences: Education',
    '2027-02-11', '', '09:00 - 18:00 PT', 'Stanford, California', '', '', '', null, 'https://hai.stanford.edu/events/aieducation-summit-2027');
  ev('ev_radcliffe_vuong', 'Hãy Sống Đi, Em (Sister/Brother, You Must Live): Rejecting Necropolitical Vietnamese Embodiment in Written and Visual Media', RADCLIFFE, 'Lecture', 'Humanities: Literature',
    '2027-02-11', '', '16:00 ET', 'Knafel Center, Cambridge, Massachusetts', 'both', 'A lecture by Ocean Vuong.', RADCLIFFE_TAKE, null,
    'https://www.radcliffe.harvard.edu/event/hay-s-ng-i-em-sister-brother-you-must-live-rejecting-necropolitical-vietnamese-embodiment-in-written-and-visual-media');
  ev('ev_boe_leeds', 'Challenges to Monetary Policy: University of Leeds and Bank of England Workshop', 'University of Leeds and the Bank of England', 'Workshop', 'Economics and business: Monetary policy',
    '2027-02-17', '2027-02-18', '', 'Leeds', 'in person',
    'Academics and policymakers on the present and coming challenges for monetary policy and central banking.',
    'No fee', ['Papers', '2026-12-10'], 'https://www.bankofengland.co.uk/events/2027/february/challenges-to-monetary-policy-university-of-leeds-and-boe-workshop');
  ev('ev_simons_approx', 'Approximation CSPs', SIMONS, 'Workshop', 'Computer science: Theory of computation',
    '2027-02-22', '2027-02-26', '', SIMONS_PLACE, '', 'A workshop of the spring programme on symmetry in efficient computation with local constraints.',
    'Registration required', null, 'https://simons.berkeley.edu/workshops/approximation-csps');
  ev('ev_rs_media', 'Transforming our future: Science, creativity and the future of media', RS, 'Conference', 'Social sciences: Media',
    '2027-02-25', '', '', RS_PLACE, '', '', 'Free', null, 'https://royalsociety.org/science-events-and-lectures/2027/02/science-creativity-future-of-media/');

  /* March 2027 */
  ev('ev_wcs_organoids', 'Organoids and Beyond: From Development to Disease', 'Wellcome Connecting Science', 'Conference', 'Biology: Stem cells and organoids',
    '2027-03-01', '2027-03-03', '', 'Wellcome Genome Campus, Hinxton, Cambridgeshire', 'both',
    'Stem cell based and engineered tissue models such as organoids, and how they are used to study development and disease and to find new drugs.',
    'Fees apply; online from £55', ['Registration in person', '2027-02-01'], 'https://coursesandconferences.wellcomeconnectingscience.org/event/organoids-and-beyond-from-development-to-disease-20270301/');
  ev('ev_turing_twins', 'Continuous Assurance for Agentic Digital Twins', 'The Alan Turing Institute', 'Workshop', 'Computer science: AI safety',
    '2027-03-04', '2027-03-05', 'From 10:00 GMT', 'Centre for Assuring Autonomy, University of York', 'in person',
    'Researchers from several disciplines on how to keep a justified view of whether digital twins built with AI remain safe as they change after deployment.',
    '', ['Abstracts', '2027-01-08'], 'https://www.turing.ac.uk/events/continuous-assurance-agentic-digital-twins');
  ev('ev_rs_plasticity', 'Plasticity after visual system damage', RS, 'Scientific meeting', 'Biology: Neuroscience',
    '2027-03-08', '2027-03-09', '', RS_PLACE, 'both', '', 'Free', null, 'https://royalsociety.org/science-events-and-lectures/2027/03/plasticity-after-visual-damage/');
  ev('ev_simons_random', 'Random CSPs', SIMONS, 'Workshop', 'Computer science: Theory of computation',
    '2027-03-08', '2027-03-12', '', SIMONS_PLACE, '', 'A workshop of the spring programme on symmetry in efficient computation with local constraints.',
    'Registration required', null, 'https://simons.berkeley.edu/workshops/random-csps');
  ev('ev_ut_robotics', 'Texas Symposium on AI & Robotics', 'The University of Texas at Austin', 'Symposium', 'Computer science: Robotics',
    '2027-03-09', '2027-03-10', '', 'Etter-Harbin Alumni Center, UT Austin, Texas', '', '', 'Save the date: details to follow', null,
    'https://ai.utexas.edu/index.php/events/2027-03-09/save-date-texas-symposium-ai-robotics');
  ev('ev_nvidia_gtc', 'NVIDIA GTC 2027', 'NVIDIA', 'Conference', 'Computer science: Artificial intelligence',
    '2027-03-14', '2027-03-18', '', 'San Jose McEnery Convention Center, California', 'both', '', 'Registration required, in person or online', null, 'https://www.nvidia.com/en-us/gtc/');
  ev('ev_rs_materials', 'The future of materials discovery', RS, 'Scientific meeting', 'Engineering: Materials',
    '2027-03-15', '2027-03-16', '', RS_PLACE, 'both', '', 'Free', null, 'https://royalsociety.org/science-events-and-lectures/2027/03/future-of-materials-discovery/');
  ev('ev_rs_land_plants', 'The origins of land plants: genomes, development, physiology and body plans', RS, 'Scientific meeting', 'Biology: Plant biology',
    '2027-03-22', '2027-03-23', '', RS_PLACE, 'both', '', 'Free', null, 'https://royalsociety.org/science-events-and-lectures/2027/03/origins-of-land-plants/');

  /* April to September 2027 */
  ev('ev_rs_neuropeptide', 'The neuropeptide connectome: unlocking secrets of the brain’s dark matter', RS, 'Scientific meeting', 'Biology: Neuroscience',
    '2027-04-12', '2027-04-13', '', RS_PLACE, 'both', '', 'Free', null, 'https://royalsociety.org/science-events-and-lectures/2027/04/neuropeptide-connectome/');
  ev('ev_simons_qpcp', 'The Quantum PCP Conjectures: Local Hamiltonians and Nonlocal Games', SIMONS, 'Workshop', 'Computer science: Quantum computation',
    '2027-04-12', '2027-04-16', '', SIMONS_PLACE, '', 'A workshop of the spring programme on symmetry in efficient computation with local constraints.',
    'Registration required', null, 'https://simons.berkeley.edu/workshops/quantum-pcp-conjectures-local-hamiltonians-nonlocal-games');
  ev('ev_boe_spillover', 'Joint BIS, BoE, ECB and IMF 11th spillover conference: New forces and vulnerabilities in the global economy', 'Bank of England, with the BIS, the ECB and the IMF', 'Conference', 'Economics and business: International macroeconomics',
    '2027-04-27', '2027-04-28', '', 'Bank of England, London', '',
    'Theoretical and empirical work on international macroeconomics and finance, with a keynote by Ricardo Reis (LSE).',
    '', ['Papers', '2027-01-10'], 'https://www.bankofengland.co.uk/events/2027/april/joint-bis-boe-ecb-and-imf-11th-spillover-conference');
  ev('ev_embl_devbio', 'Emerging concepts in developmental biology', 'EMBO and EMBL', 'Symposium', 'Biology: Developmental biology',
    '2027-06-08', '2027-06-11', '', 'EMBL Advanced Training Centre, Heidelberg', 'both',
    'Experimentalists and theorists on the principles of biological form, and on how AI and synthetic biology are changing developmental biology.',
    '', ['Abstracts', '2027-03-02'], 'https://www.embl.org/about/info/course-and-conference-office/events/EES27-02/');
  ev('ev_cern_open_days', 'CERN Open Days 2027', 'CERN', 'Open days', 'Physics: Particle physics',
    '2027-09-25', '2027-09-26', '', 'CERN, Geneva', 'in person',
    'Two days of visits to the underground experiments and machines and to the laboratories, workshops and control rooms, with the Large Hadron Collider in the middle of its upgrade.',
    'Registration opens in June 2027', null, 'https://home.cern/cern-invites-the-public-to-its-2027-open-days/');
})();
