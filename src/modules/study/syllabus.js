// Study prompts grouped around the 2026 CS and GA outlines. IDs remain stable when labels change.
const topics = [];
function group(subject, rows) {
  for (const [id, title, ...units] of rows) topics.push({ id: 'topic-' + id, subject, title, units });
}
group('Engineering Mathematics', [
  ['logic', 'Prove a statement with quantifiers or refute it with a counterexample'],
  ['relations', 'Classify relations, functions, partial orders and lattices'],
  ['algebra', 'Test a structure for monoid and group properties'],
  ['graphs', 'Work with connectivity, matching and colouring', 'graphs'],
  ['count', 'Count arrangements using recurrences and generating functions', 'recurrence'],
  ['matrix', 'Solve linear systems using determinants and LU factors', 'matrix'],
  ['eigen', 'Connect eigenvectors to the action of a matrix', 'matrix'],
  ['calculus', 'Study limits, continuity, derivatives, extrema and the mean value theorem'],
  ['integration', 'Evaluate integrals and areas'],
  ['bayes', 'Reason about conditional events and Bayes’ rule', 'conditional'],
  ['random', 'Compare discrete and continuous distributions and summary statistics', 'average'],
]);
group('Digital Logic', [
  ['boolean', 'Simplify Boolean expressions and minimise gates', 'logic'],
  ['circuits', 'Trace combinational networks and sequential state changes', 'counter'],
  ['numbers', 'Encode and compute with fixed and floating point values', 'signed'],
]);
group('COA', [
  ['isa', 'Decode instructions and effective addresses', 'address'],
  ['alu', 'Trace ALU operations, datapath and control signals'],
  ['hazards', 'Estimate throughput and identify pipeline hazards', 'pipeline'],
  ['memory', 'Compare the cost of caches, RAM and secondary storage', 'cache'],
  ['io', 'Contrast interrupts with DMA transfers'],
]);
group('Programming and Data Structures', [
  ['c', 'Trace C programs, pointers, lifetimes and recursion', 'recurrence'],
  ['array', 'Implement stacks, queues, arrays and linked lists', 'array', 'queue'],
  ['trees', 'Compare tree, search tree and heap invariants', 'heap'],
  ['represent', 'Choose a graph representation for an operation', 'graphs'],
]);
group('Algorithms', [
  ['cost', 'Derive worst-case bounds on time and space', 'recurrence'],
  ['search', 'Choose among sort, search and hash strategies', 'search'],
  ['design', 'Justify a greedy choice or a divide and conquer split', 'mst', 'recurrence'],
  ['dp', 'Define subproblems and prove a dynamic programming recurrence'],
  ['paths', 'Trace graph traversals and shortest paths'],
  ['mst', 'Prove a minimum spanning tree choice', 'mst'],
]);
group('Theory of Computation', [
  ['finite', 'Convert between regular expressions and automata', 'dfa', 'subset'],
  ['cfg', 'Design grammars and pushdown recognisers', 'grammar'],
  ['pump', 'Use pumping arguments to separate language families'],
  ['turing', 'Reason about Turing machines and undecidable problems'],
]);
group('Compiler Design', [
  ['lexer', 'Tokenise a program and justify lexical boundaries', 'lexer'],
  ['parser', 'Construct parses and syntax-directed translations', 'parser', 'grammar'],
  ['runtime', 'Trace runtime storage and activation records'],
  ['ir', 'Generate intermediate representations and local optimisations', 'blocks'],
  ['flow', 'Solve liveness, constant propagation and repeated expression problems', 'blocks'],
]);
group('Operating Systems', [
  ['process', 'Trace system calls, threads, processes and IPC'],
  ['sync', 'Check concurrent executions and synchronisation'],
  ['safety', 'Distinguish deadlock, safety and starvation', 'deadlock'],
  ['schedule', 'Evaluate CPU and device schedules', 'fcfs'],
  ['vm', 'Translate addresses and compare memory policies', 'paging'],
  ['fs', 'Trace file allocation and directory operations'],
]);
group('DBMS', [
  ['er', 'Map entities and relationships to tables'],
  ['sql', 'Express queries with SQL, algebra and tuple calculus', 'join'],
  ['normal', 'Check constraints, dependencies and normal forms'],
  ['index', 'Compare record placement and B or B+ tree indexes', 'index'],
  ['transaction', 'Reason about interleaved transactions and isolation', 'conflict'],
]);
group('Computer Networks', [
  ['layer', 'Compare OSI and TCP/IP layers and switching methods', 'packets'],
  ['mac', 'Trace framing, error checks, medium access and Ethernet bridges'],
  ['route', 'Compare flooding, distance vector and link state routing'],
  ['ip', 'Plan IPv4 subnets, fragmentation and NAT', 'cidr'],
  ['support', 'Follow ARP, DHCP and ICMP exchanges'],
  ['transport', 'Trace TCP, UDP, sockets and congestion or flow control', 'window'],
  ['app', 'Follow DNS, web, file transfer and mail protocols'],
]);
group('General Aptitude', [
  ['english', 'Edit grammar and choose vocabulary in context'],
  ['reading', 'Read for inference and order a narrative'],
  ['data', 'Interpret plots, tables and quantitative comparisons', 'average'],
  ['quant', 'Estimate ratios, powers, logarithms and numerical sequences', 'percent'],
  ['geometry', 'Solve geometry, mensuration and elementary probability problems', 'conditional'],
  ['reason', 'Check deductions, analogies, patterns and group counts', 'sets'],
  ['spatial', 'Visualise rotations, reflections, cuts and paper folds'],
]);
const syllabus = new Map(topics.map((t) => [t.id, t]));
module.exports = { topics, syllabus };
