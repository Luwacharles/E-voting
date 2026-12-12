export const demoPositions = [
  {
    id: 'president',
    name: 'President',
    description: 'Lead the association and represent the student body.',
    mandatory: true,
    candidates: [
      {
        id: 'amara-demo',
        name: 'Amara Sample',
        department: 'Mass Communication',
        level: '400',
        initials: 'AS',
        manifesto: 'Build a more responsive association with regular student forums, transparent priorities, and stronger representation across faculties.',
      },
      {
        id: 'tobi-demo',
        name: 'Tobi Example',
        department: 'Computer Science',
        level: '300',
        initials: 'TE',
        manifesto: 'Make student services easier to access and publish clear progress updates on association commitments.',
      },
    ],
  },
  {
    id: 'general-secretary',
    name: 'General Secretary',
    description: 'Coordinate association communications and records.',
    mandatory: true,
    candidates: [
      {
        id: 'nnenna-demo',
        name: 'Nnenna Example',
        department: 'English',
        level: '300',
        initials: 'NE',
        manifesto: 'Improve how meeting outcomes and student association updates are shared with the university community.',
      },
      {
        id: 'segun-demo',
        name: 'Segun Sample',
        department: 'Accounting',
        level: '400',
        initials: 'SS',
        manifesto: 'Create a consistent, accessible record of association decisions and upcoming student activities.',
      },
    ],
  },
  {
    id: 'welfare-director',
    name: 'Welfare Director',
    description: 'Bring student welfare concerns to the association.',
    mandatory: false,
    candidates: [
      {
        id: 'zara-demo',
        name: 'Zara Sample',
        department: 'Nursing',
        level: '300',
        initials: 'ZS',
        manifesto: 'Create clearer channels for welfare feedback and work with relevant university offices on student concerns.',
      },
      {
        id: 'david-demo',
        name: 'David Example',
        department: 'Law',
        level: '400',
        initials: 'DE',
        manifesto: 'Support practical, student-informed welfare initiatives and make available resources easier to find.',
      },
    ],
  },
]

export const demoRegistrationRequests = [
  {
    id: 'request-demo-001',
    firstName: 'Adaobi',
    lastName: 'Sample',
    matricNumber: 'ACU/DEMO/1001',
    email: 'adaobi.sample@example.test',
    department: 'Agricultural Sciences',
    level: '200',
    submittedAt: '2026-11-18',
  },
  {
    id: 'request-demo-002',
    firstName: 'Kunle',
    lastName: 'Example',
    matricNumber: 'ACU/DEMO/1002',
    email: 'kunle.example@example.test',
    department: 'Economics',
    level: '300',
    submittedAt: '2026-11-19',
  },
]
