# GATEGO • Final-year project audit

**Product, interface and engineering review · 22 December 2026 · Revision `cf76c48`**

## 01 / A correct answer can hide a mistake

GATEGO can take a paper apart, match it to a key, route uncertain questions to a reviewer and score a timed attempt. The student sees almost none of that engineering. They arrive at a login form, configure another form, get a score and can repeat the same items. A reviewer can reasonably ask what the student learned.

> **Recommended project**  
> GATEGO — Detecting hidden misconceptions in GATE CS practice through executable examples.  
> Give a student a second problem where a plausible shortcut stops working. Show the first step where the two methods disagree. Check again days later on an unseen problem.

### Three decisions that change the project

1. **Fix trust first.** I lost a selected answer by leaving immediately. One completed test produced two accuracy percentages and a recommendation to practise a topic at 100%. These are live-demo risks.
2. **Build depth in one family of problems.** Start with CPU scheduling. The live catalog contains 176 questions, but its largest exact topic group has only three. Create reviewed exercises that vary one concept at a time. Keep original papers intact.
3. **Prove the outcome.** Compare the current retry experience with the new one using unseen, delayed questions. Bring the baseline, failures and uncertainty to the viva.

### What deserves to stay

Keep the React, Express and MongoDB stack. Keep server-side grading, saved question snapshots, optimistic concurrency, explicit sample labels, Markdown and mathematics support, URL filters, the pending queue, key reconciliation and figure review. The split between AI-assisted ingestion and deterministic scoring is an especially good design decision.

### Why another question bank is a hard sell

[GATE Overflow](https://gateoverflow.in/) already offers topic practice, discussion and past-paper tests. [GateQA](https://gateqa.in/) advertises full mocks, offline practice, a calculator and analytics. This comparison uses public product descriptions. Lead with a demonstrable ability to distinguish two methods that produce the same answer.

**Start here** · Open [scheduling-lab.html](scheduling-lab.html) in a browser. Select **Try 6 ms**, then **Try 14 ms**, then **Try a new case**. It is a standalone concept demo. The deployed app is unchanged.

---

## 02 / The live catalog is too fragmented

The [public taxonomy](https://gatego.onrender.com/api/v1/taxonomy/tree) reported **176 published items in 11 subjects and 160 distinct subject / chapter / topic paths**. Counts may include samples. Paper completeness and uniqueness are unverified.

| Questions per exact path | Paths | Questions | Consequence |
|---|---:|---:|---|
| 1 | 145 | 145 | No second item under that exact filter |
| 2 | 14 | 28 | One follow-up if only one has been seen |
| 3 | 1 | 3 | The largest group in this snapshot |

**90.6% of paths are singletons.** Even perfect extraction would leave too little evidence in most groups. A learner sent back to a one-item topic can memorise the answer and raise their accuracy without solving anything new.

The [catalog-review.csv](catalog-review.csv) sheet covers all 160 paths. It groups 61 paths into 24 candidates for human review based on labels alone. No merges have been applied.

### Where the labels break down

| Subject | What the live catalog shows | What to change |
|---|---|---|
| Operating Systems | Paging appears under Main Memory, Memory Management and Virtual Memory. | Keep context tags. Check whether the tasks actually test the same skill. |
| COA | Floating Point Representation and Floating-Point Representation each have one item in Computer Arithmetic. | Map spelling variants to a stable ID. |
| Algorithms | Recurrence Relations occurs under three chapters. All 13 paths have a single item. | Link equivalent skills and separate solving from identifying a recurrence. |
| DBMS | ACID Properties spans two chapters. All 14 paths are singletons. | Review candidate merges with examples side by side. |

### Repair the model before importing hundreds more papers

1. Give each skill an ID, definition, examples, aliases, parent and optional prerequisites. Store source labels separately. Let AI suggest an existing ID or flag an unmapped item.
2. Produce a dry-run report showing merges, disagreements and counts before changing anything. A reviewer approves each ambiguous mapping. Preserve question IDs and version the mapping so history can be rebuilt.
3. Prioritise skills by **unseen, reviewed items available for a follow-up**. If none exist, offer a broader skill, a clearly labelled generated example or a later revisit. Never present a repeat as an independent check.

**Trace** · `taxonomy/taxonomy.controller.js` groups published strings. `analytics/topic-progress.js` uses the same triple. `ai/classifier.service.js` constrains subject names but accepts free-text chapters and topics. Module paths are relative to `src/modules/`.

---

## 03 / The moment to show the panel

**Begin with a question already in the project.** In `src/seed/sampleQuestions.js`, three processes arrive together. Their CPU bursts are 8, 4 and 2. Under first come, first served (FCFS), they start at 0, 8 and 12. Both the correct method and the shortcut “average the start times” return **6.67**.

> Ask the panel, “If two students both got this right, what single change would tell us whether they understood waiting time?”

### Change just one input

| P3 arrival | P3 start | P3 wait | Average start time | Average wait |
|---|---:|---:|---:|---:|
| 0 ms | 12 | 12 | 6.67 | 6.67 |
| 6 ms | 12 | 6 | 6.67 | 4.67 |
| 14 ms | 14 | 0 | 7.33 | 2.67 |

At 6 ms, the execution order and start times are identical to the first case. The entire difference comes from the time P3 was absent. At 14 ms the CPU idles for two milliseconds. This second change tests whether the student understands that a process cannot wait before it arrives.

### What the prototype does

The [offline scheduling lab](scheduling-lab.html) computes FCFS schedules, draws the timeline and compares both methods for all 17 arrival choices. Four follow-up cases include out-of-order arrivals, idle intervals and ties. On case one, enter **4.67** to trigger a targeted hint, then **2.00**. The result distinguishes assisted success from first-try success.

### What to add to the product

In real practice, **ask for the second prediction before showing the trace**. Let the student optionally choose “sure”, “unsure” or “guessing”. If their number fits a known shortcut, ask how they calculated it. Offer “something else”. A numeric match is a clue, never proof of what a student thought.

On the result screen, open the specific row where the calculations split. Ask the learner to correct it, then solve a new case without hints. Schedule a later check using a different structure. Keep the assisted result visible even after a successful retry.

---

## 04 / Fix the credibility failures first

These were reproduced on the local production build with an isolated database and the repository seed. **P0** means fix before showing the affected flow to a reviewer. The examples describe observed behaviour. Fixes and pass conditions are proposed.

| Priority and reproduction | Observed behaviour | Fix and pass condition |
|---|---|---|
| **P0 · One right, one skipped** on a fresh account | Results says 50% accuracy. Progress says 100% on answered questions. Net marks are correct. | Share one metric function. Show 1/1 answered correctly, 1/2 attempted and 1/2 marks. With no answers show a dash for accuracy. |
| **P0 · Open Progress** after that test | “Weakest practiced topic” has 100%. “Practice 1 questions” starts the same item for an hour, with a warning that 20 were requested. | Return no weak topic when evidence is insufficient or there are no errors. For one item offer an untimed check or broader scope. Match request, button and duration. |
| **P0 · All subjects, MSQ only**, default count | The form reports 32 available and promises 20. The runner starts with four and a 60-minute timer. | Use the same server filter builder for preview and start. Include year, type and difficulty. Confirm changes before the clock starts. Disable start at zero. |
| **P0 · Select an option and immediately open Profile** | The server had no saved selection. Repeating with a 700 ms wait persisted the answer. | Make pending state visible, save promptly and guard navigation until acknowledged. Test fast exit, reload and failed saves. |
| **P1 · Submit a one-minute numerical test** | It opens with a five-minute warning. The timed API counted `1/2` as an attempted wrong answer. | Use one decimal-input policy across practice and tests. Validate before submission, preserve incomplete drafts locally and use duration-aware warnings. |
| **P1 · Miss a sample in practice** | The question says “Sample” but feedback calls its key “Official answer”. Result review correctly uses “Correct answer”. | Share a source-aware answer label across all choice and feedback components. Test sample, generated and official items separately. |

**Trace** · `test/scoring.js` divides by all items, `analytics/analytics.routes.js` by answers. The latter selects the lowest non-null accuracy even at 100%. `Analytics.jsx` hardcodes 20. `GenerateForm.jsx` previews only subject, chapter and topic. `DirectQuestion.jsx` hardcodes the feedback label. Components are in `web/components/`.

---

## 05 / Make a timed attempt trustworthy

The current runner already saves answers, retries a submitted result safely and uses the server's clock. The gaps sit between those features. A student has no reliable way to know which version of an answer will count.

### A save protocol students can understand

1. **On selection**, update the UI and write a small local draft keyed by learner, attempt and question. Send a change immediately for choices. Batch numerical typing briefly and flush on blur or Next. Show “Saving”, “Saved at 10:42” or “Offline · 2 pending”.
2. **On the server**, validate against the snapshot's option keys and answer type. Acknowledge an edit ID and revision. Compare the expected revision before applying deltas. Deduplicate retries and surface stale edits across tabs. Today the client sends its whole answer map.
3. **At the deadline**, stop edits and grade the last server-accepted state. Explain any unconfirmed changes. Never backdate an offline edit using the browser clock. Finalise expired attempts on read or in a scheduled sweep, even if the tab closed.
4. **On resume**, restore the current question, visits and flags. Reconcile any outstanding draft while time remains. Clear drafts after submission and sign-out. Distinguish a temporary network problem from an expired session.

### Failure cases to automate

| Check | Current evidence | Acceptance test |
|---|---|---|
| Exit under 350 ms | Runner cleanup cancels its pending timer. Lost selection reproduced. | Navigate immediately. The choice survives or the user sees a clear unsaved warning. |
| Resume from Q3 | Q3 stayed answered. The runner reopened Q1 and its visited set started over. | Restore position and exact visited count after reload. |
| Offline at zero | The browser triggers submit. A failed zero-time request has no automatic retry loop. | Reopen later. One final score, no late changes, no misleading Resume link. |
| Last second / two tabs | The server ignores submit payloads arriving after expiry. Document concurrency alone cannot identify every stale client edit. | Introduce latency and conflicting edits. Preserve acknowledged responses and show conflicts. |

**Trace** · `TestRunner.jsx` uses a 350 ms timer, client-only position and visit state. `test/test.controller.js` implements save and submit deadlines. `Auth.jsx` signs out on any failed session lookup. A browser refresh during an outage should offer reconnection.

---

## 06 / Let a student solve something immediately

### First visit

The [live login](https://gatego.onrender.com/login) leads with credentials. The first signed-in page is called Mock Tests but says “Practice GATE questions by topic”. It opens a configuration form. The highest-value interaction is several decisions away.

**Proposed opening** · “Can you spot the scheduling mistake?” Show a single solvable example with source, expected time and an answer box. Reveal a short worked trace. Offer **Save my progress** after feedback. Keep Sign in and Browse questions available. Use a small public example set isolated from real accounts.

### Returning visit

| Screen location | What the learner sees | Behaviour |
|---|---|---|
| Top | **Resume DBMS · 08:14 remaining** | A live attempt takes precedence. An expired attempt goes to its result. |
| Primary action | **Check what stuck · 8 minutes** | Two due checks, one new problem. Explain why each was chosen and let the learner swap it. |
| Under the action | **Last time you averaged start times. Try staggered arrivals.** | Use this wording only for a confirmed method. Otherwise say “Compare two ways to calculate wait.” |
| Secondary actions | Practice / Mock tests / Progress | Move advanced configuration inside Custom test. Put history and sign-out in the account menu. |

For a new account, offer a short unscored diagnostic and a skip link. When no reviews are due, surface an unseen question in a chosen subject. When a bank is empty, give a usable sample. Remove `npm run seed` and `npm run dev` from student messages. Add password recovery before distributing accounts widely.

### A visual system with a job to do

Keep navy, white and blue. Reserve strong blue for the next action. Use teal for verified steps and amber for uncertainty, always paired with text or icons. Replace repeated gradient banners with compact page titles. Give equations, code and diagrams the space saved. Use one sans-serif family for controls and tabular digits for time and scores. Keep prose near 65–75 characters per line.

**Trace** · `web/app/App.jsx`, `web/app/Practice.jsx`, `Auth.jsx`, `Header.jsx`, `GenerateForm.jsx` and `web/lib/api.js`.

---

## 07 / Put the problem ahead of the controls

### Mobile practice

At **390 × 844**, the first question link started at **y = 881 px**. At **360 × 800** it started at **944 px**. Even the three-subject seed pushed every question below the fold. At 390 px the header packed 388 px of navigation into a 235 px scrolling region. These measurements come from Chromium emulation.

- **Bank** · Use one search field and a “Filters · 2” button opening a sheet. Put active filters in removable chips. Keep the topic tree on desktop. Show a one-line question excerpt, type, marks, source and last outcome. The current cards omit the stem even though the API sends it.
- **Practice** · Give each option a full-row hit area. Add “Show a hint”, “Save for later” and “Report a problem”. On diagrams, provide zoom, a readable transcription where appropriate and meaningful alternative text. Preserve the bank scroll position when returning.
- **Timed mode** · Replace the full site header with time, progress, save state and a question drawer. Keep Next and Review reachable. A labelled grid should distinguish unseen, visited, answered, flagged and answered-plus-flagged. Hide the topic path in a realistic simulation because it can reveal the solving method.
- **Keyboard** · In the local dialog check, focus remained outside Submit. Move focus in, contain Tab, support Escape, restore focus, and suspend background arrows. Announce time milestones instead of every timer tick. Add accessible status words to numbered buttons.

### Results should finish the lesson

Lead with net marks, attempted accuracy and coverage. Then offer filters for **wrong, skipped, marked and slow**. The current result page iterates through every question despite storing topic breakdowns, time and review flags. A skipped-only test has no targeted retry action.

Show a compact row such as **“Q12 · −0.67 · flagged · 3:26 · Review the first divergent step”**. Expand it into the student's answer, the verified key, a worked solution, the relevant source and a new exercise. Separate time spent from time actively solving. If timing is incomplete, say so.

**Pass conditions** · At 360 px expose one real question before scrolling. A keyboard-only learner can complete a mock and return from the dialog. A learner can move from a skipped question to practice in at most two actions.

**Trace** · `PracticeBank.jsx`, `FigureImages.jsx`, `TestRunner.jsx`, `Result.jsx` and `web/app/globals.css`.

---

## 08 / Make “mock test” mean something precise

The [IIT Guwahati GATE 2026 pattern](https://gate2026.iitg.ac.in/question-paper-pattern.html) gives CS a 180-minute, 100-mark paper with 15 marks for General Aptitude, 13 for Engineering Mathematics and 72 for other subject questions. Those are **marks**. GATEGO allocates **numbers of questions** using hardcoded subject weights. One- and two-mark questions are then selected without enforcing section totals.

With the live subject counts and a request for 65 questions, the current allocator selected 11 aptitude and 10 mathematics slots. The marks depend on the draw. The individual subject weights are project heuristics. Present them as adjustable practice preferences.

### Offer three distinct experiences

| Mode | Selection rule | Learner promise |
|---|---|---|
| Quick practice | By skill, due review or choice | Feedback after each item, optionally untimed |
| Custom timed set | Filters, count, duration and optional subject balance | Exact preview, including total marks and any shortfall |
| Past-paper replay | One audited year and session, original order, matching master key | Reproduce that paper. Disable replay if incomplete and list what is missing. |

For a generated full mock, make a separate constrained sampler. Select without replacement, satisfy length and section mark totals, then optimise soft targets such as subject mix. Save the seed and blueprint version. For an impossible request show the deficit and offer a smaller set. Never label a partial draw a complete paper.

### The sample set is easy to game accidentally

Of 32 seed questions, 21 are single-choice. **16 of 21 are keyed B.** Feeding B to the existing scorer for those 21 earns **17.33/24** after penalties. This finding applies only to the seed. Rotate correct locations for authored questions, improve distractors and add an answer-distribution report. Preserve official option order and references.

**Special cases** · The [official answer-key notes](https://gate2026.iitg.ac.in/QPs-answer-keys.html) define marks-to-all (MTA). The importer flags it as unresolved and grading has no equivalent award state. Add a reviewed policy for replay and exclude such items from skill evidence. Keep MCQ penalties at full precision until final totals. Pair numerical input with a tested calculator in simulation mode.

**Trace** · `test/subject-allocation.js`, `test/test.controller.js`, `test/scoring.js`, `ai/pdf.service.js` and `src/seed/sampleQuestions.js`.

---

## 09 / Turn ingestion into a measurable contribution

The importer is the project's most technically distinctive existing subsystem. It validates structured output, matches keys to questions, detects missing identities, handles page continuations, crops figures and sends uncertain rows to review. A clean JSON shape still cannot certify the wording, key or diagram.

### A real benchmark to start with

I ran the existing Poppler text path and `readKeyTable` on the official 2026 [CS-1 key](https://gate2026.iitg.ac.in/doc/download/2026/Keys/CS1_Keys.pdf) and [CS-2 key](https://gate2026.iitg.ac.in/doc/download/2026/Keys/CS2_Keys.pdf). **Zero of four pages matched the local parser.** Both files have a session column, a different column order and set-specific section labels. All four would go to vision. This tests routing only. No Groq calls were made.

### Put a reviewer in control

1. **Preflight.** Recognise layout by named columns. Parse the two new layouts locally. Normalise CS1 and CS-1 while retaining the raw session. Reject conflicting sets before fallback. Verify a paper manifest including expected sections, identities and marks. Matching two equally incomplete files can otherwise look successful.
2. **Resume.** Replace a long HTTP request, React state and a process-local busy flag with a Mongo-backed import job. Persist file fingerprints, stage, page cursor, partial rows, usage and errors. Keep source material only as needed with restricted access and a deletion policy. Retry a failed page and prove the completed rows stay unique.
3. **Verify.** Place source crop and key row beside the rendered question. Highlight changed symbols, missing options and uncertain crops. Show reviewer, edit history and source version. Require explicit disposition of flags. Give students a report button and track corrections through to affected attempts.
4. **Publish.** Separate “structurally valid” from “reviewed”. A synthetic two-option item labelled PYQ with no set or question number appeared as ready and bulk-published locally. Require provenance and complete expected options for paper imports. Give authored items a separate origin.

### Close the explanation gap

The model stores explanations. Direct practice can display them. The editor and create/update schemas omit them. An explanation sent with the local test item was dropped. None of the 32 samples includes one. Add a reviewed solution, hint, common error and source to the editor. Reference a versioned solution after submission only.

**Trace** · `ai/pdf.service.js`, `ai/pdf-pages.js`, `pyq/admin.routes.js`, `pyq/question.controller.js`, `Admin.jsx` and `web/app/App.jsx`.

---

## 10 / Build an algorithm worth defending

**Research question** · With a fixed time budget, does practising examples that distinguish plausible wrong methods improve performance on new problems a week later compared with retrying mistakes?

### Choose the next question by what it reveals

1. **Specify the skill.** Start with non-preemptive FCFS. Implement the reference calculation and a few plausible errors, such as treating start time as waiting time or assuming the CPU can start a job before it arrives. An instructor checks the examples and labels.
2. **Retain several hypotheses.** For each observation, keep track of which methods predict that answer within the question's rounding rules. Leave room for guessing and arithmetic slips. When none fit, ask for one intermediate step or fall back to a worked example.
3. **Find a distinguishing case.** Enumerate small, valid schedules. For each candidate, group the surviving methods by their predicted displayed answer. Score it by the number of method pairs that now disagree. Break ties by fewer changed inputs, smaller changes and then a stable ID. Exclude recently seen cases and reserve a separate evaluation set.
4. **Explain the choice.** “Your last problem had simultaneous arrivals. This one changes only when P3 arrives.” Reveal a trace after a prediction. If only one method remains plausible, use a new independent check. If none can be separated, report that limitation.

With four candidate rules there are six possible pairs. Predictions grouped 2 + 2 separate four pairs. A 3 + 1 split separates three. Every rule predicting the same value scores zero. The measure favours informative examples under equal weighting. It is a heuristic to test.

### Make the evidence inspectable

Store the exercise family, generator version, seed, question version, first answer, optional confidence, hints, outcome, timing quality and reason for selection. Separate **exposure**, **assisted correction**, **unseen first try** and **delayed recall**. Repeats belong in activity history. Do not let them inflate independent evidence.

For sparse topics show “1 of 1 attempted · more evidence needed”. As an initial display rule require at least three distinct unaided examples over two sessions before flagging recurring errors. Tune that threshold with pilot feedback. Offer unseen material when history is empty. A single wrong answer can trigger help immediately.

**Current baseline** · `pickQuestions` ranks past errors per question within subject buckets. `INCORRECT_RETRY` copies wrong snapshots. `analytics/analytics.routes.js` builds a hierarchy, with no prerequisite edges. These are useful baselines for comparison.

---

## 11 / Give reviewers experiments they can repeat

### Experiment A · Does learning transfer?

- **Design** · Run a small usability rehearsal first. For a pilot, recruit consenting peers, record prior familiarity and randomly assign learners within similar pretest bands to current retry or guided comparison. Use the same initial questions, solution quality, time budget and final test. Log actual practice time. Predefine the primary outcome before collecting results.
- **Measurement** · After seven days give both groups the same held-out schedules with changed arrival patterns and tie cases. No hints. Compare each learner's proportion correct on first attempts. Show group sizes, pretest scores, completion and dropout, difference in percentage points and an interval resampled at learner level. Report missing follow-ups. Treat small samples as exploratory.
- **Interpretation** · This compares two experiences. To isolate case selection, add a random-new-case condition with identical hints and timing if enough participants are available. Record wrong diagnoses and student disagreement. A null result is worth discussing.

[Butler's transfer experiments](https://pubmed.ncbi.nlm.nih.gov/20804289/) motivate testing unseen questions after a delay. They do not establish that this GATEGO design will outperform retries.

### Experiment B · Does the importer save reviewer effort?

Build a manually checked reference set spanning ordinary text, symbols, figures, continuations, ranges and variant layouts. Use two independent checks for disputed items. Keep a separate paper out of development. Compare the current pipeline with the improved parser and review UI.

| Measure | How to report it |
|---|---|
| Key fidelity | Exact type-aware match per expected ID. Include missing rows, both NAT bounds and all MSQ keys. |
| Content quality | Count wrong operators, missing options, clipped figures and unresolved pages by layout. Inspect unflagged rows too. |
| Review quality | Serious errors caught / all serious errors, and false alarms / all flags. Report zero denominators explicitly. |
| Effort | Median human seconds per verified item, model requests, tokens and elapsed time per paper. Distinguish manual work from waiting. |

### Experiment C · Can the algorithm be trusted?

**Prototype result** · The event-based FCFS solver and a separate tick-by-tick queue simulation agreed on execution order, individual waits and finish time for all **15,625** ordered triples with integer arrivals 0–4 and bursts 1–5. Reproduce it under “How can I check the solver?” This establishes agreement on those inputs only. Next test shift invariance and whether candidate examples still separate predictions after rounding. Publish seeds and failures.

---

## 12 / Engineering work that supports the claim

| Problem in this codebase | Proposed change | Demonstration |
|---|---|---|
| Progress calls summary and concept map together. Both call `getTopics`, which reads the bank and aggregates history. | Compute one summary per view, derive both presentations from it. Fetch thin projections for lists. | Compare request counts, bytes and p95 latency on the same generated dataset. |
| Test selection loads all matching documents and sorts in Node. Practice reads broad history. Practice history arrays grow with every attempt. | Project candidate IDs and metadata, sample, then load chosen content. Separate append-only outcomes and rebuildable summaries as volume warrants. | Replay the same event sequence and verify the summary. Profile query plans before adding indexes. |
| Submitting a mock creates a record for every question. “Seen” can therefore include unopened items. Tree counts use attempted items while Solved uses last correct. | Define opened, attempted, correct, skipped and due once. Persist visits. Decide how to label pre-migration history. | Open one of five, submit blank. Show one opened, zero attempted and five skipped. |
| Auth startup clears sessions on transient failure. Registration counts by IP and is limited to eight attempts per hour per process. | Offer reconnection and recovery. Test campus Wi-Fi with shared addresses. Use prepared demo accounts and monitor limits. | A temporary outage preserves the attempt. A classroom onboarding plan handles shared networks. |
| Tests cover utilities, scoring and mocked AI. CI runs an explicit file list and a build. | Add test discovery, real database integration tests and desktop/mobile browser journeys. Use synthetic fixtures in CI. | A failing preview, timing regression or dropped explanation fails CI. |

### Minimum release checks

- Register, start practice, submit, refresh and resume. Verify that an active attempt never includes a key or worked solution. Exercise same-user and different-user visibility in controlled test fixtures.
- Test expiry, duplicate submission, dropped connection, snapshot stability after edits, stale review changes, import interruption, mismatched paper keys and duplicate import.
- Show students what is saved and why. Collect confidence only when useful. Keep personal identifiers out of class charts, logs and exports. Provide a clear reset and deletion path. Set an explicit retention period for study data.
- Keep a local demonstration dataset, a reset script scoped to it, a recorded import labelled as such and a versioned reference result. Never rely on live model availability during the panel.

**Trace** · `test/progress.js`, `practice/practice.routes.js`, `practice/user-question-progress.model.js`, `auth/auth.routes.js`, `Analytics.jsx`, root `package.json` and `.github/workflows/ci.yml`.

---

## 13 / What to build and what to cut

This is an illustrative eight-week sequence. Adjust it to the team and deadline. Start study recruitment and arrange content review early enough to leave time for delayed follow-ups.

| When | Build | Evidence to leave the phase |
|---|---|---|
| Week 1 | Accuracy, weak-topic guard, exact preview, immediate-save protection, sample labels and answer distribution | Repeat every P0 reproduction successfully in browser tests. |
| Week 2 | Canonical skills for scheduling, source identity, solution authoring and reviewed examples | A reviewed mapping, a worked solution and a reserved evaluation set. |
| Weeks 3–4 | FCFS solver, competing methods, case selection, prediction, trace and retry | Separate reference simulator agrees on the test domain. A reviewer can choose a case. |
| Week 5 | Public sample, Today page, mobile question access, review filters and delayed queue | A first-time learner reaches a useful answer unaided. Rehearse pilot tasks and freeze the comparison. |
| Weeks 6–7 | Pilot and seven-day follow-up. Benchmark the importer while waiting. | Reproducible tables with counts, uncertainty, exceptions and failed cases. |
| Week 8 | Fix issues, rehearse offline, package tests, architecture and limitations | Another student can run the demo and reproduce a result from the README. |

### If time is tight

**Two weeks** · Fix P0 issues, author a few verified solutions and integrate the single scheduling demonstration. Show solver tests and usability observations. Avoid promising learning gains.

**Four weeks** · Add the case selector, independent oracle, a delayed review queue and the parser benchmark. Cut a second domain before cutting evaluation. If learner recruitment is impossible, make importer fidelity and review effort the primary research contribution.

### Only after the core works

- **DBMS** · Let a reviewer swap two operations. Recompute the precedence graph and highlight the first cycle that changes serializability. Ask for a prediction before revealing it.
- **Caching** · Change one memory reference in a short trace. Compare FIFO and LRU and reveal the first different eviction.
- **Exam replay** · Reconstruct visits and answer changes from events. Let students inspect where time went and which revisions changed marks. Never imply skipped questions would automatically earn marks.

**Defer** · Rank predictors without validation, a generic chatbot, leaderboards, streaks, animated syllabus graphs without useful edges, infrastructure rewrites and additional branches. Each takes time from the claim the panel can test.

---

## 14 / A five-minute defence

| Time | What to show | What to say |
|---|---|---|
| 0:00–0:35 | The simultaneous-arrival question | “Two students answered 6.67. How could we tell whether both understood waiting time?” |
| 0:35–1:25 | Invite a reviewer to change P3's arrival. Try 6 and then 14. | Explain why one change isolates the error and the other introduces idle time. |
| 1:25–2:05 | New case. Enter 4.67, then 2.00. | “The first number fits a known shortcut. The system asks about it and records assisted success separately.” |
| 2:05–2:55 | Run the solver comparison. Add the selection log when implemented. | Explain how the queue simulation checks the event-based solver. State the bounds of the test. |
| 2:55–3:45 | Original source, extracted question and review decision | Show one real extraction problem. Explain why a human must confirm ambiguous content. |
| 3:45–4:35 | Actual comparison results | Disclose sample size, exclusions and uncertainty. If the pilot is incomplete, present measured parser or solver results instead. |
| 4:35–5:00 | Reload a saved answer and show its history | Explain the limits of the current domain and how another skill would be added. |

### Questions worth inviting

**“How do you know what I was thinking?”** You do not. Multiple methods can fit one answer. A second prediction and learner feedback can narrow the possibilities. Show an ambiguous case.

**“Where is your original work?”** Point to the reference solver, competing methods, case-selection rule, first-differing-step explanation and evaluation. Describe the model provider's role accurately. Claim a tested contribution within this project, without claiming worldwide novelty.

**“Why should I trust generated questions?”** They are separately labelled exercises with explicit assumptions, reproducible seeds, independent checks and instructor-reviewed templates. Use this defence only after those checks exist.

### Scope of this audit

Read the application and CI at `cf76c48`. Checked the hosted login shell and public taxonomy read-only. Ran the production build locally with Chromium 159, isolated MongoDB, 32 samples and a synthetic admin item. All seven listed test files and the build passed. The screenshots in the PDF are local. No production account or data was changed. No live AI import, physical-device test, load test, formal accessibility assessment or learner study was performed. The prototype runs separately and does not persist to GATEGO.
