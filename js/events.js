/* The events that The Grove lists under Resources: lectures, seminars, talks, courses and open days at universities,
   laboratories and research centres. Conferences, workshops, symposia and scientific meetings are listed with the
   conferences instead (the lines that begin meeting( in js/seed.js). Members post events of their own, which are kept
   in the database and shown beside these.

   The Grove enters each line from the organiser's own page, and every line was checked there on the day given in
   EVENTS_CHECKED. Check an event again before changing its line, and move EVENTS_CHECKED on when you do.

   Each line gives, in order: an id; the title as the organiser writes it; who holds it; what kind of event it is;
   where it is filed, as "Discipline: area"; the first day and the last day (empty for one day); the time, local to
   the venue; the place; how it can be attended ('in person', 'online' or 'both', or empty where the page does not
   say); a line on what it is (empty where the page gives too little); what attending takes; a deadline, as what is
   due and the last day for it (or null); and the address of the organiser's page.

   These lines are not kept in the database: they are the same for every visitor. An event leaves the list the day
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
  var RADCLIFFE = 'Radcliffe Institute for Advanced Study, Harvard University', RADCLIFFE_TAKE = 'Free and open to the public';

  /* December 2026 */
  ev('ev_stanford_liang', 'Annie Liang: AI and the Production of Ideas', 'Stanford Institute for Human-Centered Artificial Intelligence', 'Seminar', 'Economics and business: Economics of AI',
    '2026-12-14', '', '12:00 - 13:00 PT', 'Stanford, California', '', '', '', null, 'https://hai.stanford.edu/events/annie-liang-ai-and-the-production-of-ideas');
  ev('ev_cam_slotine', 'Stable adaptation and learning in dynamical systems', 'University of Cambridge, Department of Computer Science and Technology', 'Seminar', 'Computer science: Robotics',
    '2026-12-14', '', '15:30 - 16:30 GMT', 'Room FW26, Department of Computer Science and Technology, Cambridge', '',
    'Jean-Jacques Slotine (MIT), in the Robotics Seminar Series, on why AI and robotics still fall short of the brain in efficiency and in how many examples they need to learn.',
    '', null, 'https://talks.cam.ac.uk/talk/index/274218/');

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
  ev('ev_lse_ir', 'International relations in a changing world: past, present and future', LSE, 'Panel', 'Social sciences: International relations',
    '2027-01-20', '', '18:30 - 20:00 GMT', 'LSE campus, London', 'both',
    'The opening of the centenary of the Department of International Relations: Michael Cox, Kimberly Hutchings and Peter Wilson on a century of the discipline and the questions ahead.',
    LSE_TAKE, null, 'https://www.lse.ac.uk/events/international-relations-lse');
  ev('ev_ucl_miller', 'Where materials meet: how interfaces shape energy technologies', 'UCL Faculty of Engineering Sciences', 'Inaugural lecture', 'Engineering: Energy materials',
    '2027-01-20', '', '17:30 - 20:00 GMT', 'Sir Ambrose Fleming Lecture Theatre, Roberts Building, UCL, London', 'both',
    'Thomas Miller on how watching materials at work shows what happens at the interfaces inside energy technologies, and how that can be controlled.',
    'Free; booking essential', null, 'https://www.ucl.ac.uk/engineering/events/2027/jan/where-materials-meet-how-interfaces-shape-energy-technologies-professor-thomas-miller');

  /* February 2027 */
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
  ev('ev_radcliffe_vuong', 'Hãy Sống Đi, Em (Sister/Brother, You Must Live): Rejecting Necropolitical Vietnamese Embodiment in Written and Visual Media', RADCLIFFE, 'Lecture', 'Humanities: Literature',
    '2027-02-11', '', '16:00 ET', 'Knafel Center, Cambridge, Massachusetts', 'both', 'A lecture by Ocean Vuong.', RADCLIFFE_TAKE, null,
    'https://www.radcliffe.harvard.edu/event/hay-s-ng-i-em-sister-brother-you-must-live-rejecting-necropolitical-vietnamese-embodiment-in-written-and-visual-media');

  /* September 2027 */
  ev('ev_cern_open_days', 'CERN Open Days 2027', 'CERN', 'Open days', 'Physics: Particle physics',
    '2027-09-25', '2027-09-26', '', 'CERN, Geneva', 'in person',
    'Two days of visits to the underground experiments and machines and to the laboratories, workshops and control rooms, with the Large Hadron Collider in the middle of its upgrade.',
    'Registration opens in June 2027', null, 'https://home.cern/cern-invites-the-public-to-its-2027-open-days/');
})();
