// Suggestions only. Reviewers confirm individual mappings in the editor.
const version = 'cs-1';
const entries = [
  [
    'os.fcfs',
    'Operating Systems',
    'FCFS',
    'Compute starts and waits in arrival order.',
    ['first come first served', 'fcfs'],
    'CPU scheduling',
    [],
  ],
  [
    'os.sjf',
    'Operating Systems',
    'Shortest job first',
    'Choose the shortest eligible burst.',
    ['sjf', 'shortest job first'],
    'CPU scheduling',
    ['os.fcfs'],
  ],
  [
    'os.paging',
    'Operating Systems',
    'Paging',
    'Translate a virtual page via a page table.',
    ['paging', 'page tables'],
    'Memory management',
    [],
  ],
  [
    'coa.float',
    'COA',
    'Floating-point representation',
    'Decode sign, exponent and significand.',
    ['floating point representation'],
    'Computer arithmetic',
    [],
  ],
  [
    'coa.cache',
    'COA',
    'Cache memory',
    'Trace hit, miss and eviction decisions.',
    ['cache memory', 'cache replacement'],
    'Memory hierarchy',
    [],
  ],
  [
    'db.serial',
    'DBMS',
    'Conflict serializability',
    'Identify conflicts and test the precedence graph.',
    ['precedence graph', 'conflict serializability'],
    'Transactions',
    [],
  ],
  [
    'db.acid',
    'DBMS',
    'ACID properties',
    'Identify the relevant transaction guarantee.',
    ['acid', 'acid properties'],
    'Transactions',
    [],
  ],
  [
    'algo.model',
    'Algorithms',
    'Model a recurrence',
    'Translate a divide-and-conquer algorithm into a recurrence.',
    ['merge sort', 'strassen'],
    'Algorithm analysis',
    [],
  ],
  [
    'algo.recurrence',
    'Algorithms',
    'Recurrence relations',
    'Solve an asymptotic recurrence.',
    ['recurrence relations', 'master theorem'],
    'Algorithm analysis',
    [],
  ],
  [
    'pds.bst',
    'Programming and Data Structures',
    'Binary search trees',
    'Apply the order invariant for search and insertion.',
    ['binary search tree', 'binary search trees'],
    'Trees',
    [],
  ],
  [
    'math.integral',
    'Engineering Mathematics',
    'Definite integration',
    'Evaluate an integral over a bounded interval.',
    ['definite integrals', 'definite integration'],
    'Calculus',
    [],
  ],
  [
    'compiler.ll1',
    'Compiler Design',
    'LL(1) parsing',
    'Construct or interpret predictive parsing tables.',
    ['ll(1) parsing'],
    'Parsing',
    [],
  ],
  [
    'dl.kmap',
    'Digital Logic',
    'Karnaugh maps',
    'Identify groups in a Boolean minimisation problem.',
    ['karnaugh maps'],
    'Boolean algebra',
    [],
  ],
];
const skills = entries.map(([id, subject, name, definition, aliases, parent, prerequisites]) => ({
  id,
  subject,
  name,
  definition,
  aliases,
  parent,
  prerequisites,
  version,
}));
const norm = (s) => s?.toLowerCase().replace(/[-_]+/g, ' ').trim();
function suggest(t) {
  return skills.filter(
    (s) =>
      s.subject === t.subject && s.aliases.some((alias) => [norm(t.subtopic), norm(t.topic)].includes(alias))
  );
}
module.exports = { skills, suggest, version };
