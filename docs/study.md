# Study desk

A learner can start at `/study` with an empty question bank. The default week budgets 30 minutes a day in India time. The learner chooses their own target date. There is no assumed exam date.

## A demonstration in five minutes

1. Set a target and a focus subject. Change available weekdays to see which tasks move. Open the syllabus and search for dynamic programming. Add a lecture URL, write down the subproblem definition, then choose **Add to plan**.
2. In Workshops, open Binary search. Solve the two cases, record confidence and check both answers. One case crosses a search-depth boundary. Use the worked key to explain the jump in worst-case inspections.
3. Open **Try the examiner** and defend the claim that fifteen and sixteen keys always require the same number of inspections. With Groq enabled, ask for feedback, check the quotation against the source, and answer the follow-up. In a local demo, use source review to see the authored example and fill-in prompts.
4. Edit a suggested card, save it, reveal its answer and rate recall. Reopen the plan. The review date and remaining budget should change. Open a syllabus entry to turn a passage from your own notes into more cards.
5. Generate a five-question timed sprint. Skip one problem, submit and open **Review mistakes**. Follow the original result link, retry skipped questions and answer correctly. The resolved problem leaves the queue. Cards saved from it remain available.

## Study material

The tracker organises 63 self-study prompts around the [2026 CS outline](https://gate2026.iitg.ac.in/doc/GATE2026_Syllabus/CS_2026_Syllabus.pdf) and [2026 General Aptitude outline](https://gate2026.iitg.ac.in/doc/GATE2026_Syllabus/GA_2026_Syllabus.pdf). It links to [NPTEL GATE preparation](https://gate.nptel.ac.in/). Check the applicable year's documents for changes. The prompts group related ideas. They do not claim exhaustive coverage or assign official weightage.

There are 33 authored numerical workshops across 11 subject areas. Each includes a principle, example, common error, oral question and a server-side exercise function. This is a starter course. Cases vary parameters, and templates and numbers can recur. Sprint previews fix a seed and fingerprint. Sprints draw up to 25 distinct prompts per set, store snapshots in test history and never add synthetic questions to the published bank. They are not full GATE papers. Their scores contribute to test totals. Published bank coverage is tracked separately.

The mistakes queue uses the latest result per question within the last 100 direct answers and eight submitted tests. It shows up to 50 unresolved items, prioritising wrong answers with penalties. Practice entries with superseded versions and universal-credit questions are excluded. Related workshop suggestions use skill IDs or topic words within the same subject. Inspect the original when a prompt includes figures or lengthy text.

## What the plan learns

- Every refresh projects seven days. Reviews, scheduled reading, recent mistakes, prerequisites, subject preference and untried lessons affect ordering. Tasks consume estimated minutes. Each task appears once per forecast, which updates after a check. Quiet days leave room for a mixed sprint or independent reading.
- Forgotten, assisted and guessed checks return after one day. Successful recall progresses through two, five, ten, twenty-one and forty-two days. Same-day practice cannot advance the streak repeatedly. Notebook and syllabus ratings are self-reports.
- A scored delayed observation requires a later local date and an unaided pair attempt. Both answers must match. Reopening the lesson in that attempt sets the assistance flag in the client. This is a study aid with no proctoring. Each workshop retains up to 40 delayed observations.
- With at least eight observations including both outcomes, a per-learner regularised logistic model estimates miss risk using log-transformed delay, streak and prior misses. Its delay coefficient is constrained so longer intervals alone cannot lower estimated risk. The scheduler uses this signal among due workshops. Other learners' histories and self-reported card grades are excluded.
- Before adding each eligible outcome, the server stores the model prediction and the learner's prior empirical miss rate. The plan compares mean squared probability errors (Brier scores) on subsequent observations. Lower is better. Different case difficulties, self-selection, repeated templates and small samples limit interpretation. A prospective learner study is needed to support claims about improved retention or exam scores.

## Examiner and data boundaries

The standard demo leaves Groq disabled. To enable the examiner, supply a server-side `GROQ_API_KEY` and run `npm run demo:ai` after a build, or run the configured application. The key indicator reflects configuration. Provider credentials, availability and quota are checked when a request is made.

Local review ranks authored passages with BM25 and turns excerpts into recall prompts. It does not evaluate free-form explanations. **Ask AI examiner** calls the existing Groq client with submitted text, any chosen context and selected or retrieved lesson excerpts. Notes-to-cards sends the submitted passage alone as study material. Omit sensitive information. Reference URLs are stored for the learner to open, never fetched by the server. A learner can review the text before sending. Prior conversation history is not automatically sent. Each follow-up opens a new prompt with editable context.

The server validates structured output and checks that each quotation is an exact substring of the cited source. This verifies attribution only. A model can misinterpret a passage. Suggested cards remain editable and require an explicit save. The examiner has no scoring authority. Requests are limited to 12 per learner per 15 minutes per server process. For multiple replicas, use shared quota enforcement.

Plans, completed checks, topic notes, reference URLs and saved cards are account scoped. Resetting progress or deleting the account removes these records. The server does not retain a separate examiner conversation log. Text shared with Groq is subject to that provider's handling. The browser can keep navigation state for the current session.

## Reproduce the checks

Run the checks in the [README](../README.md#checks) with a disposable local MongoDB server. The workshop test traverses 9,216 parameter seeds for each of 33 workshops, checking paired prompts, integer outputs and solution presence. Selected examples have explicit expected answers. This is a structural sweep, not independent proof of every formula. The provider test mocks HTTP, checks the outgoing structured request and rejects an invented quote. The browser test uses local review. No external quota is needed for these checks.
