// Original mini-lessons and integer-valued workshops. All answer functions run on the server.
// The second case varies one underlying parameter. At thresholds the answer can jump or stay fixed.
const units = [];
let subject;
function lesson(id, title, terms, rule, example, trap, oral, build, requires = [], lab) {
  units.push({ id, subject, title, terms, rule, example, trap, oral, build, requires, lab });
}
const task = (question, answer, solution) => ({ question, answer, solution });
const choose2 = (n) => (n * (n - 1)) / 2;

subject = 'Engineering Mathematics';
lesson(
  'graphs',
  'Counting edges',
  'discrete mathematics graphs connectivity counting degree complete undirected',
  'Each edge of a simple undirected graph contributes two to the degree sum. A complete graph has every possible pair.',
  'Five vertices have 5 × 4 possible ordered pairs. Divide by two for 10 undirected edges.',
  'Counting both directions doubles the edge count. A vertex cannot connect to itself here.',
  'Why does deleting one edge lower the total degree by two?',
  (x, y) => {
    const n = 10 + x,
      m = 1 + (y % 20);
    return task(
      `A complete simple undirected graph on ${n} vertices loses ${m} different edges. How many remain?`,
      choose2(n) - m,
      `Count unordered pairs first. ${n} × ${n - 1} / 2 − ${m} = ${choose2(n) - m}.`
    );
  }
);
lesson(
  'conditional',
  'Conditional probability',
  'conditional probability bayes statistics random variables sampling',
  'Conditioning on B restricts the sample space to B. For equally likely outcomes, count the intersection and divide by the size of B.',
  'Of 80 submitted scripts, 20 are late. Among the 20 late scripts, 5 are incomplete. Given late, the chance of incomplete is 5/20.',
  'Using 80 as the denominator gives a joint probability. Reversing the condition also changes the denominator.',
  'Explain why P(A given B) can be larger than P(B given A).',
  (x, y) => {
    const n = 2 * (1 + (x % 89)),
      b = 101 + y;
    return task(
      `Of ${b + 200} logs, 200 contain warnings. ${n} of these also contain errors. What percentage of warning logs contain errors?`,
      n / 2,
      `Only the 200 warning logs qualify. ${n}/200 × 100 = ${n / 2}%.`
    );
  }
);
lesson(
  'matrix',
  'Determinants',
  'linear algebra matrices inverse linear equations eigenvalues determinant',
  'For a two by two matrix, subtract the product on the secondary diagonal from the product on the main diagonal. A zero determinant signals dependence.',
  'Rows (3, 4) and (6, 8) give 24 − 24 = 0. The second row is twice the first.',
  'A negative determinant can still be invertible. Only zero prevents inversion.',
  'What happens to the determinant when you swap two rows, and why?',
  (x, y) => {
    const a = 1 + (x % 25),
      b = 3 + (y % 15),
      c = 2 + Math.floor(y / 15),
      d = 4 + Math.floor(y / 30);
    return task(
      `A matrix has rows (${a}, ${b}) and (${c}, ${d}). Find its determinant.`,
      a * d - b * c,
      `${a} × ${d} − ${b} × ${c} = ${a * d - b * c}.`
    );
  }
);

subject = 'Digital Logic';
lesson(
  'signed',
  'Signed integers',
  'two’s complement number representations signed binary arithmetic overflow',
  'An n-bit two’s complement word has a negative weight on its highest bit. The remaining n−1 bits are positive powers of two.',
  'In eight bits, 11111101 has unsigned value 253. Subtract 256 to obtain −3.',
  'The minimum signed value has no positive counterpart at the same width.',
  'Explain why the all-ones pattern means −1 at any width.',
  (x, y) => {
    const w = 8 + (y % 7),
      u = 2 ** (w - 1) + x;
    return task(
      `Interpret the ${w}-bit word ${u.toString(2)} as a two’s complement integer. Give its decimal value.`,
      u - 2 ** w,
      `The leading bit is set. Unsigned value ${u} minus 2^${w} gives ${u - 2 ** w}.`
    );
  }
);
lesson(
  'logic',
  'Boolean functions',
  'boolean algebra karnaugh maps minimization combinational circuits minterms',
  'A truth table with n inputs has 2^n rows. Each fully specified minterm selects exactly one distinct row.',
  'With three inputs and two distinct minterms set to 1, the complementary function is true on six rows.',
  'The number of input combinations differs from the number of possible Boolean functions.',
  'What makes two distinct minterms mutually exclusive?',
  (x, y) => {
    const w = 7 + (y % 7),
      m = x + 1;
    return task(
      `A Boolean function with ${w} inputs is 1 on exactly ${m} distinct minterms. On how many inputs is its complement 1?`,
      2 ** w - m,
      `Of the ${2 ** w} input patterns, remove ${m} to get ${2 ** w - m}.`
    );
  }
);
lesson(
  'counter',
  'Counter state',
  'sequential circuits registers flip flops modulo counters',
  'A binary up-counter advances one state on each active clock edge. A modulo-m counter returns to zero after state m−1.',
  'A modulo-10 counter starting at 8 reaches 2 after four edges. The sequence is 9, 0, 1, 2.',
  'The initial state is present before the first clock edge. Counting it as an edge shifts the answer.',
  'Why can a four-bit counter have a period of ten instead of sixteen?',
  (x, y) => {
    const m = 5 + (y % 28),
      n = 40 + x,
      a = y % m;
    return task(
      `A modulo-${m} up-counter starts at ${a}. What state follows ${n} active clock edges?`,
      (a + n) % m,
      `Reduce ${a + n} modulo ${m} to obtain ${(a + n) % m}.`
    );
  }
);

subject = 'COA';
lesson(
  'cache',
  'Cache mapping',
  'cache memory direct mapped block lines tag memory hierarchy',
  'Divide a byte address by the block size, rounding down, to find the block number. Direct mapping takes this number modulo the line count.',
  'For 16-byte blocks and 8 lines, byte 147 belongs to block 9, line 1, with offset 3.',
  'Using the byte address directly as the line index confuses the offset with the block number.',
  'Why can two different memory blocks keep evicting each other from a mostly empty cache?',
  (x, y) => {
    const b = 2 ** (2 + (y % 5)),
      l = 2 ** (3 + Math.floor(y / 20)),
      p = 50 + x,
      a = p * b + (y % b);
    return task(
      `A direct-mapped cache has ${l} lines of ${b} bytes. Which zero-based line stores byte address ${a}?`,
      p % l,
      `floor(${a}/${b}) = ${p}. Block ${p} maps to line ${p % l}.`
    );
  },
  [],
  'cache'
);
lesson(
  'pipeline',
  'Instruction pipelines',
  'pipelining stalls hazards instruction throughput cycles',
  'An ideal k-stage pipeline completes its first instruction after k cycles. Subsequent instructions finish one per cycle when there are no stalls.',
  'A five-stage pipeline completing 12 instructions takes 5 + 11 = 16 cycles. Three extra stall cycles raise this to 19.',
  'Latency of one instruction and steady-state completion rate answer different questions.',
  'How could deeper pipelining improve throughput without reducing single-instruction latency?',
  (x, y) => {
    const n = 7 + x,
      k = 3 + (y % 9),
      s = Math.floor(y / 9);
    return task(
      `An empty ${k}-stage, single-issue pipeline executes ${n} instructions with ${s} extra stall cycles in total. Each stage takes one cycle. How many cycles until completion?`,
      k + n - 1 + s,
      `Fill in ${k}, finish the remaining ${n - 1}, add ${s} stall cycles.`
    );
  }
);
lesson(
  'address',
  'Instruction encoding',
  'machine instructions addressing modes opcode registers datapath control unit',
  'An instruction word has a fixed bit budget. A register selector needs enough patterns for every register. Fields for independent operands each consume bits.',
  'With 32 registers, two register selectors take ten bits. A 24-bit word with a 6-bit opcode leaves 8 bits.',
  'Byte and word counts must be converted to bits before you allocate fields.',
  'When does adding one register require an extra bit in every selector?',
  (x, y) => {
    const w = 32 + 8 * (y % 5),
      r = 3 + Math.floor(y / 20),
      n = 1 + (x % 12);
    return task(
      `A ${w}-bit instruction contains an opcode of ${n} bits, two minimum-width register fields for ${2 ** r} registers, and an immediate. How many bits remain for the immediate?`,
      w - n - 2 * r,
      `Each register needs ${r} bits. Subtract ${n} + ${2 * r} from ${w}.`
    );
  }
);

subject = 'Programming and Data Structures';
lesson(
  'array',
  'Array layout',
  'arrays row major memory address programming in c pointers',
  'Row-major layout stores each complete row contiguously. For zero-based indices, multiply the row by the column count, add the column, then scale by element size.',
  'In a five-column array of four-byte integers, element [2][3] starts 4 × (2 × 5 + 3) = 52 bytes after the base.',
  'Scaling only the row term treats the column index as a byte offset.',
  'How would column-major layout change the address calculation?',
  (x, y) => {
    const n = 5 + (y % 17),
      r = x + 1,
      c = y % n,
      s = 2 ** (1 + Math.floor(y / 35));
    return task(
      `A zero-based row-major array has 120 rows, ${n} columns and ${s}-byte elements. Find the byte offset of [${r}][${c}] from its base.`,
      (r * n + c) * s,
      `Skip ${r * n} elements, then ${c} more. Multiply by ${s} bytes.`
    );
  }
);
lesson(
  'heap',
  'Complete binary trees',
  'binary heaps trees leaves height priority queue',
  'In a one-based binary heap, children of i occupy 2i and 2i+1 when those positions exist. Nodes after floor(n/2) have no left child.',
  'With 9 entries the last internal node is 4, so positions 5 through 9 are leaves.',
  'The array representation is complete but need not be perfect. The last level may be partially occupied.',
  'Explain why adding one node sometimes leaves the leaf count unchanged.',
  (x, y) => {
    const n = 6 + x + 100 * y;
    return task(
      `A binary heap contains ${n} entries. How many nodes are leaves?`,
      Math.ceil(n / 2),
      `The last parent is at ${Math.floor(n / 2)} in one-based indexing. Subtract this from ${n}.`
    );
  }
);
lesson(
  'queue',
  'Circular queues',
  'queue stacks circular buffer modulo fifo data structures',
  'With a separate size counter, a circular buffer can use every slot. Insertions advance the next-write index and removals advance the read index.',
  'In a ring of size 8, the next-write pointer starting at 6 moves to 1 after three writes.',
  'A removal frees capacity but does not move the next-write pointer.',
  'Why can equal read and write pointers mean either full or empty?',
  (x, y) => {
    const size = 4 + (y % 32),
      p = y % size,
      n = x + 6;
    return task(
      `An empty ${size}-slot ring starts with next-write index ${p}. Perform ${n} enqueue-dequeue pairs. What is the zero-based next-write index?`,
      (p + n) % size,
      `Only enqueues move this pointer. Compute (${p} + ${n}) modulo ${size}.`
    );
  },
  ['counter']
);

subject = 'Algorithms';
lesson(
  'recurrence',
  'Divide and conquer',
  'recurrence master theorem divide conquer asymptotic recursion trees merge sort',
  'For a balanced binary split down to unit size, the depth is log₂ n. With linear combining work each nonleaf level costs n in total.',
  'For n = 8, the internal levels have costs 8, 8, 8. If leaves cost one each, the last level adds eight.',
  'Counting a single branch misses the other recursive calls. State whether the base case costs anything.',
  'Why does doubling the number of calls leave the total work at the next level unchanged?',
  (x, y) => {
    const d = 2 + (x % 13),
      c = y + 1,
      n = 2 ** d;
    return task(
      `T(1) = 0. T(n) = 2T(n/2) + ${c}n. Compute T(${n}).`,
      n * d * c,
      `There are ${d} internal levels of ${c * n} work each. Multiply to get ${n * d * c}.`
    );
  },
  [],
  'algo'
);
lesson(
  'mst',
  'Minimum spanning trees',
  'graph algorithms connected minimum spanning tree kruskal prim greedy cycles',
  'A spanning tree connects every vertex without a cycle. Every tree with n vertices contains n−1 edges regardless of their weights.',
  'A connected graph with 8 vertices and 13 edges retains seven edges in any spanning tree. Six are left out.',
  'The weights change which edges are selected but never the number selected.',
  'Why does adding one non-tree edge to a spanning tree create exactly one cycle?',
  (x, y) => {
    const n = 20 + y,
      m = n + x;
    return task(
      `A connected simple undirected weighted graph has ${n} vertices and ${m} edges. How many edges lie outside a minimum spanning tree?`,
      m - n + 1,
      `Every spanning tree uses ${n - 1} edges. ${m} − ${n - 1} = ${m - n + 1}.`
    );
  },
  ['graphs']
);
lesson(
  'search',
  'Binary search',
  'binary search divide conquer complexity comparison algorithms searching sorting',
  'Binary search compares with a midpoint and removes it and one side. With k midpoint inspections a balanced search tree can cover at most 2^k − 1 keys.',
  'Eight sorted keys need four inspections in the worst successful search. Three inspections can cover seven keys.',
  'An exact power of two crosses a boundary. Count actual midpoint inspections, including the successful one.',
  'Why does going from 15 keys to 16 increase the worst case?',
  (x, y) => {
    const n = 1 + x + y * 100,
      k = Math.floor(Math.log2(n)) + 1;
    return task(
      `Binary search with the lower midpoint runs on ${n} distinct sorted keys. What is the maximum number of midpoint inspections in a successful search?`,
      k,
      `The smallest k with 2^k − 1 ≥ ${n} is ${k}.`
    );
  }
);

subject = 'Theory of Computation';
lesson(
  'dfa',
  'Product automata',
  'regular languages finite automata dfa intersection union product construction',
  'To track two deterministic automata on the same input, store the ordered pair of current states. Each symbol updates both coordinates.',
  'With 3 and 4 states the full product has 12 pairs. For intersection, accept only pairs where both components accept.',
  'The full Cartesian product counts even unreachable pairs. Minimization may remove or merge states.',
  'Can the union and intersection constructions share the same transitions? What changes?',
  (x, y) => {
    const a = x + 2,
      b = y + 3;
    return task(
      `Complete DFAs on one alphabet have ${a} and ${b} states. How many states are in their full Cartesian product before pruning?`,
      a * b,
      `Each first state pairs with all ${b} second states. ${a} × ${b} = ${a * b}.`
    );
  }
);
lesson(
  'grammar',
  'Parse trees',
  'context free grammars cfg chomsky normal form derivation parse tree',
  'In Chomsky normal form, a production for a nonempty word either branches into two nonterminals or emits a terminal. With n terminal emissions there are n−1 binary branches.',
  'For a four-symbol word a derivation needs four emissions and three branching productions, seven applications in total.',
  'Counting only the internal branches misses every terminal-producing rule.',
  'Why is the number of rule applications fixed even for ambiguous grammars?',
  (x, y) => {
    const n = 2 + x + 96 * y;
    return task(
      `A grammar in Chomsky normal form derives a word of length ${n}. How many production applications are in a complete derivation?`,
      2 * n - 1,
      `Add ${n} terminal productions and ${n - 1} binary productions.`
    );
  }
);
lesson(
  'subset',
  'Subset construction',
  'nfa dfa determinization powerset regular expressions epsilon closure',
  'Each DFA state records a set of simultaneously possible NFA states. Each NFA state can independently be included or absent.',
  'For a three-state NFA there are eight subsets including the empty set. The empty set, if reached, traps all further input.',
  'A worst-case bound does not imply every NFA reaches every subset.',
  'What information would be lost by keeping only the number of active states?',
  (x, y) => {
    const n = 7 + (x % 12),
      d = y + 1;
    return task(
      `In a powerset construction on ${n} states, ${d} subsets have been examined. How many of all possible subsets, including the empty one, remain unexamined?`,
      2 ** n - d,
      `There are 2^${n} subsets. Subtract the ${d} already examined.`
    );
  },
  ['dfa']
);

subject = 'Compiler Design';
lesson(
  'lexer',
  'Lexical analysis',
  'lexer tokens longest match lexical analysis scanning',
  'A lexer groups characters into tokens. Longest match consumes the longest valid prefix at each position. Whitespace may separate tokens without being emitted.',
  'If both + and ++ are tokens, the input +++ becomes ++ followed by +. The lexer need not decide whether that sequence is a legal program.',
  'Token occurrences and distinct token types are different counts.',
  'Why can inserting whitespace change the token stream even if whitespace is discarded?',
  (x, y) => {
    const n = x + 1,
      r = y + 2;
    return task(
      `A lexer matches ++ and + by longest match. There are ${r} runs of ${n} plus signs each, separated by ignored spaces. How many tokens are emitted?`,
      r * Math.ceil(n / 2),
      `One run yields ceil(${n}/2) tokens. Multiply by ${r}.`
    );
  }
);
lesson(
  'parser',
  'Shift and reduce',
  'parsing lr bottom up shift reduce stack syntax analysis',
  'In bottom-up parsing a shift pushes one grammar symbol. A reduction replaces the entire right-hand side of a production by one left-hand symbol.',
  'Reducing E + T to E pops three symbols and pushes one, so the symbol count decreases by two.',
  'Do not count state entries when the problem asks for grammar symbols. The end marker may follow a different convention.',
  'What happens to stack height when a production has an empty right-hand side?',
  (x, y) => {
    const n = x + 2,
      k = 2 + (y % 8),
      r = 1 + Math.floor(y / 8),
      a = n + r * (k - 1);
    return task(
      `An LR parser holds ${a} grammar symbols. It makes ${r} valid reductions of length ${k}, with no shifts. How many grammar symbols remain?`,
      n,
      `Each reduction removes a net ${k - 1} symbols. Subtract ${r * (k - 1)} from ${a}.`
    );
  },
  ['grammar']
);
lesson(
  'blocks',
  'Basic blocks',
  'intermediate code optimization leaders control flow basic blocks',
  'Basic block leaders include the first instruction, every jump target and each instruction immediately following a jump. Take the union of these positions.',
  'For leaders at positions 1, 4, 4 and 7 there are three blocks. Repeated leader positions identify the same start.',
  'Counting every jump target separately can count the same block twice.',
  'Why can an instruction after an unconditional jump start a new block even when it is unreachable?',
  (x, y) => {
    const n = x + 2,
      b = y + 2,
      d = Math.min(b - 1, Math.floor(y / 2) + 1);
    return task(
      `A leader scan finds instruction 1, ${n} distinct jump targets, and ${b} distinct post-jump positions. Neither set contains 1. Exactly ${Math.min(d, n)} positions belong to both sets. How many basic blocks?`,
      1 + n + b - Math.min(d, n),
      `Take the union once. 1 + ${n} + ${b} − ${Math.min(d, n)}.`
    );
  }
);

subject = 'Operating Systems';
lesson(
  'fcfs',
  'CPU scheduling',
  'process management fcfs waiting time cpu scheduling processes turnaround',
  'Under non-preemptive FCFS on one CPU, each job starts at the later of its arrival and the previous finish. Waiting time counts only time spent ready before starting.',
  'If P1 runs from 0 to 8 and P2 arrives at 3, P2 starts at 8 but waits only 5. If P2 arrives at 10, it starts at 10 and waits zero.',
  'Start time equals wait only for an arrival at zero. A gap in CPU activity never creates negative waiting time.',
  'Why can delaying a process reduce its wait without changing when it finishes?',
  (x, y) => {
    const b = y + 16,
      a = x + 1;
    return task(
      `One idle CPU uses FCFS with no overhead. P1 arrives at 0 and runs ${b} ms. P2 arrives at ${a} ms. How many ms does P2 wait?`,
      Math.max(0, b - a),
      `P2 starts at max(${b}, ${a}) = ${Math.max(b, a)}. Subtract arrival ${a}.`
    );
  },
  [],
  'cpu'
);
lesson(
  'paging',
  'Virtual memory',
  'memory management pages paging page tables page offset virtual address',
  'An address selects a page and a byte within that page. Translation replaces the page number while preserving the offset.',
  'Address 4103 with 4096-byte pages has page number 1 and offset 7. Mapping to frame 8 gives physical address 32775.',
  'Page numbers use whole-page division. Offsets are remainders.',
  'Which bits remain unchanged by address translation when the page size is a power of two?',
  (x, y) => {
    const f = 1 + x,
      o = 10 + y,
      b = 2 ** (9 + (y % 5));
    return task(
      `Pages contain ${b} bytes. Virtual byte address ${b * 3 + o} maps via page 3 to frame ${f}. What is the physical byte address?`,
      f * b + o,
      `The byte offset is ${o}. Frame ${f} starts at ${f * b}, so add ${o}.`
    );
  },
  ['array']
);
lesson(
  'deadlock',
  'Resource safety',
  'deadlock synchronization concurrency banker resource allocation',
  'With identical reusable units, a blocked process needing at most k units can hold at most k−1. One extra unit beyond the maximum joint hold forces at least one process to be able to finish.',
  'Three processes each need at most four units. With nine units, each may hold three and wait. Ten guarantees that one can finish.',
  'This guarantee assumes requests one at a time, a single resource type and release on completion. Multiple resource types require a different analysis.',
  'How would you construct a deadlock with one fewer unit than the guaranteed minimum?',
  (x, y) => {
    const n = x + 2,
      k = y + 2;
    return task(
      `${n} processes each need at most ${k} identical units, requested singly and all released at completion. What minimum total guarantees no resource deadlock?`,
      n * (k - 1) + 1,
      `A blocking allocation can hold ${k - 1} per process. Add one to ${n * (k - 1)}.`
    );
  }
);

subject = 'DBMS';
lesson(
  'join',
  'Join multiplicity',
  'sql relational algebra join relation keys tuples databases',
  'An equality join pairs every matching row from one relation with every matching row from the other. Compute a product for each shared value and add across values.',
  'If key 7 occurs twice on the left and three times on the right, it contributes six rows. A key absent from either side contributes none.',
  'SQL preserves duplicates unless explicitly removed. Joining on a non-key can increase the row count.',
  'How does a uniqueness constraint on the right table bound an inner join?',
  (x, y) => {
    const a = x + 2,
      b = y + 1;
    return task(
      `An SQL inner join on K has two shared values. For A the tables contain ${a} and ${b} rows. For B they contain 3 and 4. How many result rows without DISTINCT?`,
      a * b + 12,
      `For A count ${a * b} matching pairs. B adds 12. Sum = ${a * b + 12}.`
    );
  }
);
lesson(
  'index',
  'File organization',
  'indexing blocks storage file organization blocking factor b+ tree',
  'For fixed unspanned records, each block holds floor(block bytes / record bytes) complete records. Round the total block requirement up.',
  'A 100-byte block holds three 30-byte records. Ten records need four blocks even though their combined size is only 300 bytes.',
  'Unused bytes in separate blocks cannot be combined into space for another unspanned record.',
  'When would rounding only once, after computing total bytes, underestimate the required blocks?',
  (x, y) => {
    const n = 500 + x * 64,
      s = 33 + y;
    return task(
      `How many 1024-byte blocks are needed for ${n} fixed ${s}-byte records with no spanning and no headers?`,
      Math.ceil(n / Math.floor(1024 / s)),
      `Each block stores floor(1024/${s}) = ${Math.floor(1024 / s)} records. Divide ${n} by that capacity and round up.`
    );
  }
);
lesson(
  'conflict',
  'Transaction conflicts',
  'transaction serializability concurrency precedence graph schedules',
  'An operation pair conflicts if the operations belong to different transactions, access the same item and at least one is a write. Each earlier-to-later conflict induces an ordering constraint.',
  'W1(X), R2(X), W2(X) contains two conflicting pairs across transactions but only one distinct edge from T1 to T2.',
  'Many conflicts may induce a single edge. Conflict serializability depends on cycles in the graph.',
  'Can adding a read create a cycle? Describe the write that would make this possible.',
  (x, y) => {
    const a = x + 1,
      b = y + 2;
    return task(
      `On item X, T1 performs ${a} writes and two reads. T2 performs ${b} reads and one write. How many cross-transaction operation pairs conflict?`,
      a * (b + 1) + 2,
      `Each T1 write conflicts with all ${b + 1} T2 operations. Each of the two T1 reads conflicts only with the T2 write.`
    );
  },
  ['graphs'],
  'db'
);

subject = 'Computer Networks';
lesson(
  'cidr',
  'IPv4 address blocks',
  'ipv4 addressing subnet masks cidr prefix network',
  'A prefix fixes the high-order bits of every address in a block. Each remaining bit doubles the number of addresses.',
  'A /27 prefix leaves five variable bits and therefore 32 addresses. Four disjoint /27 blocks contain 128 addresses.',
  'Total addresses and usable host addresses are different quantities. Check what is being counted.',
  'Why must two adjacent equal blocks be aligned before they can be advertised as a single shorter prefix?',
  (x, y) => {
    const n = 1 + x,
      p = 16 + (y % 15);
    return task(
      `How many IPv4 addresses in total lie in ${n} disjoint /${p} blocks? Count every address.`,
      n * 2 ** (32 - p),
      `Each block has ${32 - p} variable bits. Multiply ${2 ** (32 - p)} by ${n}.`
    );
  }
);
lesson(
  'packets',
  'Store and forward',
  'packet switching transmission delay network propagation store and forward',
  'A router must receive a whole packet before forwarding it. Equal-speed links can work concurrently on different packets.',
  'With two equal links taking 3 ms each, packet one arrives after 6 ms. Each following packet arrives 3 ms later if propagation is negligible.',
  'Multiplying the first packet latency by the packet count ignores overlap between links.',
  'What changes if the last link runs at half the speed of the others?',
  (x, y) => {
    const n = 2 + x,
      k = 2 + (y % 6),
      d = 1 + Math.floor(y / 6);
    return task(
      `${n} packets traverse ${k} identical links in a store-and-forward pipeline. Each transmission takes ${d} ms. Ignore all other delays. Sending starts immediately, back to back. When does the last bit arrive in ms?`,
      (k + n - 1) * d,
      `Packet one takes ${k * d} ms. Add ${n - 1} intervals of ${d} ms.`
    );
  },
  ['pipeline'],
  'network'
);
lesson(
  'window',
  'Transport windows',
  'tcp sliding window flow control bandwidth delay product throughput',
  'With a fixed send window, the sender may have at most that much unacknowledged data in flight. To sustain a rate, cover the data sent during one acknowledgement cycle.',
  'At 1,000 bytes per ms and a 20 ms acknowledgement cycle, at least 20,000 bytes must be allowed in flight.',
  'Watch the units. A window is measured in bytes or packets, while throughput is a rate.',
  'Why can increasing link capacity leave actual throughput unchanged?',
  (x, y) => {
    const n = x + 5,
      d = y + 2;
    return task(
      `A sender streams ${n} packets per ms. Each packet is acknowledged exactly ${d} ms after sending. What minimum window in packets sustains this rate with no losses?`,
      n * d,
      `In ${d} ms the sender issues ${n * d} packets. This many can be awaiting acknowledgement.`
    );
  },
  ['packets']
);

subject = 'General Aptitude';
lesson(
  'percent',
  'Successive changes',
  'percentages percentage quantitative aptitude ratios discounts',
  'Each percentage change multiplies the current value. Apply the factors in sequence, keeping the original base for the final comparison.',
  'Increasing 100 by 20% and reducing the result by 20% gives 96. The second change is measured on 120.',
  'Adding signed percentages assumes a common base. Consecutive changes usually have different bases.',
  'Why are equal percentage increases and decreases unable to cancel each other?',
  (x, y) => {
    const a = x + 1,
      b = y + 1;
    return task(
      `A budget of 10,000 increases by ${a}% and the new budget falls by ${b}%. What is the final amount?`,
      (100 + a) * (100 - b),
      `After the rise it is ${100 * (100 + a)}. Multiply by ${100 - b}/100 to get ${(100 + a) * (100 - b)}.`
    );
  }
);
lesson(
  'average',
  'Weighted averages',
  'mean weighted average statistics data interpretation quantitative',
  'Recover each group total by multiplying its mean by its size. Divide the combined total by the combined population.',
  'Ten people average 12 and thirty average 20. Their pooled mean is (120 + 600) / 40 = 18.',
  'A simple average of the means gives the groups equal influence even when their sizes differ.',
  'Under which conditions does the simple mean of two group means give the pooled mean?',
  (x, y) => {
    const a = 3 * x + 5,
      b = y + 1;
    return task(
      `A team of ${b} people averages ${a} points. A team of ${2 * b} averages 38. What is the combined mean?`,
      (a + 76) / 3,
      `The second team has twice the weight. (${a} + 2 × 38) / 3 = ${(a + 76) / 3}.`
    );
  }
);
lesson(
  'sets',
  'Overlapping groups',
  'analytical aptitude venn sets reasoning inclusion exclusion',
  'For two overlapping groups, the sum of their sizes counts each shared member twice. Subtract one copy of the intersection for the union.',
  'If 35 readers like fiction and 25 like history, including 10 who like both, 50 like at least one.',
  'Exactly one excludes both copies of the intersection. At least one keeps one copy.',
  'How does the answer change when “at least one” becomes “exactly one”?',
  (x, y) => {
    const a = 101 + x,
      b = y + 100,
      c = 1 + (y % 50);
    return task(
      `In a survey ${a} people use buses and ${b} use trains. ${c} use both. How many use exactly one of the two?`,
      a + b - 2 * c,
      `Exclude shared members from each count. ${a} + ${b} − 2 × ${c}.`
    );
  }
);

const byId = new Map(units.map((u) => [u.id, u]));
const version = 'workshop-1';
function exercise(id, seed, change = false) {
  const x = seed % 96,
    y = Math.floor(seed / 96) % 96;
  const build = byId.get(id).build;
  if (!change) return build(x, y);
  // Cross a search-depth boundary and make the FCFS idle interval visible.
  if (id === 'search') {
    const n = 1 + x + y * 100;
    const boundary = 2 ** Math.floor(Math.log2(n));
    const other = n === 1 ? 2 : boundary - 1;
    return build(other - 1, 0);
  }
  if (id === 'fcfs') {
    const burst = y + 16;
    return build(x + 1 < burst ? burst + (x % 8) : burst - 2 - (x % 9), y);
  }
  return build(x + 1, y);
}
module.exports = { units, byId, version, exercise };
