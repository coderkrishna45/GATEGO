# GATEGO demonstration and evaluation

**Question for the panel** — Can two students obtain the same correct answer using different reasoning? What is the smallest change that exposes the difference?

The [original audit](audit/README.md) describes the starting point at `cf76c48`. Its PDF, screenshots and interactive prototype are historical. The React app and [local results](verification.json) describe the implementation.

## Five minutes with a reviewer

Start [the local demo](../README.md#run-the-panel-demo) and leave a second browser tab available for the temporary reviewer. The learner journey and simulated review work without model calls.

| Time | Action | What to point out |
| --- | --- | --- |
| 0:00 | On the guest home page enter **6.67**. | With simultaneous arrivals, average start and average wait agree. The system withholds the solution and asks for another prediction. |
| 0:35 | In a fresh session P3 now arrives at **13**. Predict **7**. | This fits averaging start times. The CPU was idle for one millisecond. The waits are 0, 8 and 0. Their mean is 2.67. A matching number gives a possible explanation. |
| 1:10 | Choose “Average start times”, enter **0** for P3 and check the step. Open **How the case was chosen**. | Of the methods that matched the first answer, three pairs now disagree. At 6 ms only two pairs disagree. Try 6 and 14 on the slider. |
| 1:50 | Open **Verify the simulator**, compare 15,625 schedules, then save progress and register with a throwaway account. | The second implementation counts one tick at a time. The progress screen keeps the correction separate from first tries. |
| 2:30 | Under **Mocks**, select all subjects and only MSQ. Start the four matching questions. Make a choice, save and exit, resume, change the answer and submit. | Check the live preview, saved position, answered accuracy, replay and skipped retry. The full-mock tab reports the shortage. |
| 3:30 | Sign into **Admin** with the temporary account in the second tab. Review the simulated item and enter a solution and note. | The item is synthetic. Review remains mandatory. Source pages are available for real imports while the original files are retained. |
| 4:15 | Show the benchmark JSON. For an additional live exercise open DBMS and swap the final two operations. Predict a cycle. | T1 must precede T2 on X and T2 must precede T1 on Y. The fourth operation closes the cycle. Finish by describing the untested learning hypothesis. |

A student can choose another lab or skip the diagnostic. The cache lab changes references one at a time, the algorithms lab changes the number of recursive calls and the networking lab changes the outgoing link speed.

## What is measured

| Check | Local observation | Boundary |
| --- | --- | --- |
| FCFS reference | Zero disagreements in 15,625 ordered triples. Each arrival is 0–4 and each burst 1–5. | Checks order, waits and finish on that domain. The diagnostic's burst of 8 lies outside the exhaustive range. Named tests also exercise the diagnostic and shifted arrivals. |
| Seed | 32 worked solutions. The 21 MCQ keys have counts 6, 5, 5 and 5 for A through D. Answering B everywhere yields 0 net MCQ marks. | The original 16 B keys gave 17.33/24. These changes apply only to authored samples. |
| 2026 answer keys | 4/4 pages read locally, up from 0/4 in the audit. Both files yielded 65 distinct IDs and 100 marks. 130 rows matched a separate assistant transcription from rendered pages. | These two development files informed the parser. They have no independent human labels. This check excludes question OCR, figures, live model behaviour and human effort. |
| Progress requests | On 1,024 synthetic questions and 4,096 outcomes, concurrent summary plus concept map used 10,958 body bytes and 42.2 ms p95. Summary alone used 6,248 bytes and 32.5 ms p95. | One local run, one warm-up, 30 alternating runs per pattern on the same current backend. No production traffic or concurrent student load. |
| Release checks | Node 22.24, 49 Node tests with MongoDB, production build and three Chromium journeys passed locally. | Browser checks include 360 × 800 emulation, simulated disconnection, dropped acknowledgement, incomplete numerical input, reload, focus and admin review. Physical device, screen reader and campus Wi-Fi testing remain open. |

Run `npm run benchmark` for the solver and sample report. Run `npm run measure` for the paired localhost request comparison. The latter uses a disposable database. Timings vary by machine.

### Answer-key check

Keep source PDFs in the ignored `questionAndAns/` folder. Obtain the two IIT Guwahati keys for [CS-1](https://gate2026.iitg.ac.in/doc/download/2026/Keys/CS1_Keys.pdf) and [CS-2](https://gate2026.iitg.ac.in/doc/download/2026/Keys/CS2_Keys.pdf). With Poppler installed, run the following.

```sh
npm run benchmark -- CS1=questionAndAns/CS1_Keys.pdf CS2=questionAndAns/CS2_Keys.pdf
```

Compare the typed row signatures with [verification.json](verification.json). Signatures cover question identity, session, type, marks and answer values, sorting MSQ keys and comparing both numerical bounds. The project does not distribute the source PDFs or answer sheets.

For an independent evaluation, transcribe the full expected set before inspecting the predictions. Supply `CS1=path/to/key.pdf=path/to/reference.json`. A synthetic example of the file shape follows.

```json
[
  {"section":"CS","questionNumber":12,"questionType":"MSQ","marks":1,"answer":["A","C"],"session":"3","serious":false,"flagged":true,"reviewSeconds":18},
  {"section":"CS","questionNumber":13,"questionType":"NAT","marks":2,"answer":{"min":2.1,"max":2.2},"session":"3","serious":true,"flagged":true,"reviewSeconds":52}
]
```

Use `awardAll: true` for marks-to-all. Missing or duplicate predictions fail the expected identity. Unexpected rows are listed separately. Add both Boolean fields on every row to measure flags against independently assessed serious errors. Count specific issue warnings, excluding the universal review reminder. Include unflagged rows. Record active reviewer time separately from waiting. Reserve another paper with unfamiliar layouts and reconcile disputed annotations with a second reviewer.

## Optional learner pilot

The research hypothesis is that guided contrasts improve seven-day transfer relative to retrying mistakes. **No students were enrolled during implementation.** Rehearse separately, obtain the required institutional approvals and voluntary consent, and freeze the protocol before recruitment. Use a facilitator on one machine with one participant at a time.

```sh
npm run pilot -- start
npm run pilot -- follow PARTICIPANT_CODE
npm run pilot -- report
npm run pilot -- withdraw PARTICIPANT_CODE
```

- The CLI asks about prior familiarity and administers three identical pretest questions. Within each of two pretest bands, assignment is random when groups are balanced and otherwise fills the smaller group. Record the returned random code privately.
- Both groups receive the same trace format, up to three exercises and a four-minute cap. Guided practice changes P3's arrival. Retry cycles through missed pretest items, or all items if none were missed. Practice time is recorded. Differences in task difficulty, repeated exposure and feedback time can affect the result.
- After seven elapsed days the CLI opens three held-out schedules once, with no feedback between answers. Empty and timed-out responses count as incorrect. Interrupted follow-ups remain missing. The web lab uses separate examples. Keep participants away from the source and pilot answer data until evaluation ends.
- The primary outcome is each completing learner's proportion correct on the delayed set. The report gives group sizes, pretest means, missing follow-ups and guided minus retry in percentage points. A seeded 5,000-resample learner-level percentile interval appears with at least two completers per arm. Interpret small samples cautiously and disclose missing data and protocol deviations.
- The CLI stores one file per code under ignored `.gatego-private/pilot/`. It never joins app accounts. Use a restricted machine and keep any consent records separately. Set the study retention period before collecting data. A suggested default is deletion within 30 days of the final follow-up. The facilitator handles withdrawal and deletion. The CLI does not enforce automatic study retention.

## Engineering notes and limits

- **Selection** uses a shared event-driven solver in `web/lib/lab.mjs`. It scores each unused P3 arrival from 1 to 16 by disagreeing method pairs after rounding, then chooses the smallest change. Unmatched predictions reopen all four hypotheses. Explanations and student-reported methods remain distinct. The app's seven-day check is a practice heuristic.
- **Evidence** uses append-only practice outcomes, visits and submitted attempt snapshots. Accuracy uses answered items. Independent evidence counts distinct unaided first answers. The recurring-error rule requires at least three items, two mistakes and two sessions. Practice sessions use calendar days in India and tests use attempt IDs. Legacy activity without first-attempt detail cannot establish independent evidence. Review the skill definitions and the [catalog worksheet](audit/catalog-review.csv) before merging real content.
- **Timing** uses server deadlines, revision-checked edits and deduplicated retries. Failed saves stay in tab session storage. Closing a tab can lose outstanding drafts. Only accepted edits count. Event times are server receipts and each attempt retains up to 2,000 recent events. Results keep the original question version. A later edit is signalled without silently regrading.
- **Import** checks the modern 65-question, 100-mark CS manifest and GA numbering. Earlier formats can require a different manifest. A worker lease permits restart. Completed model batches are reused on resume. The job history includes successful batches and token usage when supplied. Review original symbols, missing options and cropped figures. The operator indicator compares edited text with the saved draft. Human review remains necessary.
- **Rollout** requires the server and web build together. Old clients lack the new revision fields. Allow active tests to finish first. Use a staging database for migrations, check MongoDB TTL indexes for source jobs and files, and verify deployment storage, provider limits and a complete reviewed paper before enabling a live demonstration. The demo contains neither a full official paper nor learner study results.

