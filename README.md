# GATEGO

GATEGO connects GATE CS study planning, concept workshops, an optional AI examiner, personal notes, spaced recall and timed practice. [Open the study desk walkthrough and evaluation notes](docs/study.md).

Start with the public CPU scheduling diagnostic. Two different methods give the same answer until the lab changes a single arrival time. Predict again, inspect the trace, correct a step and check recall on a fresh case a week later.

[Demonstration and evaluation guide](docs/defence.md) · [Original audit](docs/audit/README.md) · [Recorded development checks](docs/verification.json)

## Run the panel demo

Use Node 22.12+ and a local MongoDB server on port 27017. For another port export `TEST_MONGO_URI=mongodb://127.0.0.1:29813` with the appropriate port. The demo accepts only a loopback host with no database path.

```sh
npm ci
npm ci --prefix web
npm run build
npm run demo
```

Open [localhost on port 29814](http://127.0.0.1:29814). Start as a guest or create a throwaway learner. The terminal prints a temporary reviewer password. The demo uses a fresh database with 32 samples and a simulated pending import. It skips the import worker and does not read the production .env file. Stop with Ctrl-C to drop this demo database. Restart to reset. The [standalone scheduling prototype](docs/audit/scheduling-lab.html) also runs directly in a browser.

Sign in and choose **Open study plan**. The local demo includes the syllabus tracker, workshops, generated sprints, notebook and local source search. For live examiner feedback, use `npm run demo:ai` with a server-side `GROQ_API_KEY`. This opt-in demo reads only that key from the environment or the root .env file. It still uses the disposable local database. Normal `npm run dev` and `npm start` use the configured server key.

## Personal study materials

Sign in and open **Study → Materials → Add material**, or drop several files onto the library. Import UTF-8 Markdown (`.md`, up to 8 MiB) and DRM-free, reflowable EPUB 2 or 3 books (up to 90 MiB, 180 MiB unpacked). The reader supports sections, internal links, embedded EPUB images, Markdown tables, fenced code and maths. It excludes scripts, publisher CSS and remote images.

- Search by title, author, filename or subject. Use the three-dot menu to edit a title, assign a subject, download the original or remove the local copy.
- Each book reopens at the last section. Use **Mark complete** to record progress. Resetting progress retains files. Deleting the account removes its files from the current browser.
- IndexedDB holds a copy of each original and its metadata under the signed-in account ID and file digest. Importing a renamed copy keeps the existing entry. No book data is sent to Render, MongoDB or the AI examiner. No new deployment settings, disk or migration are needed.
- This is local storage for one browser profile and site origin. It does not sync across devices or between a Render URL and a custom domain. Keep originals and reimport them when moving. Downloads contain the original file only. Private browsing, clearing site data or browser eviction can erase the library. Account separation in the UI does not encrypt browser data. Use separate browser profiles on shared computers.

Try both files in [samples/study-materials](samples/study-materials). The [subnetting note](samples/study-materials/gate-cs-subnetting.md) includes a worked GATE CS example. The [EPUB](samples/study-materials/introduction-to-networking.epub) is an unmodified copy of [*Introduction to Networking* by Charles Severance](https://www.net-intro.com/), illustrated by Mauro Toselli, distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The browser tests import these fixtures directly. They are outside the production web bundle.

## How a paper gets into the bank

1. The admin uploads a question paper PDF and matching answer key with the year and paper set. A background worker claims the job, checks the key manifest, and stores completed batches in MongoDB. The admin can resume or restart a failed job. Import jobs and original files expire after seven days.
2. Poppler reads standard answer tables locally and renders question pages for Groq. Scans and other key layouts also use Groq vision. GATEGO validates each response and rejects missing, unexpected or duplicate question IDs before saving.
3. Poppler crops any figure whose bounds came back with the question. Figures are stored locally in development and on Cloudinary in production.
4. All imports enter review. Compare the source page and key row, correct the question, add a solution and record the review decision. Reviewed rows can be published together. Pending rows, question revisions and cropped figures outlive the temporary import files.
5. Published questions appear in practice and in mock tests. A running test does not include the official answer. Scoring follows GATE rules: a blank is unattempted, an MSQ scores only when the full set matches, a NAT accepts a number or an inclusive range, and negative marks apply only to a wrong MCQ.

## Local setup

Use Node.js 22.12+ and MongoDB. Copy `.env.example` to `.env` and set `MONGO_URI` and a random `JWT_SECRET` of at least 32 characters.

```sh
npm ci
npm ci --prefix web
npm run dev
```

In a second terminal, run `npm run web` and open the URL Vite prints. The dev proxy points to `http://127.0.0.1:5000`. Set `GATEGO_API_PROXY` in `web/.env.local` if your API uses a different port.

## Official GATE CS papers

The [source manifest](src/seed/gate-cs/papers.json) covers 975 questions across all 15 sessions from 2017 through 2026. Each session contains 10 General Aptitude and 55 CS questions for 100 marks. The two-session years are 2017, 2021, 2024, 2025 and 2026.

Use **Practice → Paper → All official papers**, then choose a year or session. The zoomable original shows the complete wording and choices. The extracted text supports search and can contain OCR or formula errors. Topic and difficulty labels are study aids. New entries default to Medium. Two questions marked MTA are available for reading and receive automatic credit in paper replay. They do not count toward practice accuracy or the unsolved queue.

To load a fresh database or complete a partial import, run the following from the project root with `MONGO_URI` configured.

```sh
npm run bank:official
npm run bank:official -- --apply
```

The first command previews changes. Add `--target` to use `TARGET_MONGO_URI` instead. Applying inserts missing records and updates unreviewed imports with matching source keys, saving prior versions and keeping IDs. Reviewed or edited records stay intact. The loader checks the saved papers against the keys. It uses the included data files and hosted image URLs. No model calls or PDF uploads are needed. The disposable demo and sample seed remain separate.

The papers and keys come from the [official archive](https://gate2026.iitg.ac.in/download.html) and [2026 master papers](https://gate2026.iitg.ac.in/QPs-answer-keys.html). The archive includes keys within the older PDFs. The 2017 CS1 archive file had a damaged PDF header. The original question images and the two key pages were recovered from the intact page objects. The manifest records the original file hashes. The 2019 and 2021 key tables were transcribed from scans.

The bank uses unique positions 1–65 with GA first. In 2017 the printed CS questions ran from 1–55 followed by GA 56–65. In 2018–2021 CS numbering restarted at 1. Labels and replay account for these differences. The archived key row preserves the printed number. Run `node --test tests/official.test.js` to check completeness, marks, key mappings, alternative answers and full-score submissions.

## Question bank

- Press `/` or `Ctrl/⌘ K` outside a test to find labs, pages and questions. Use the arrow keys and Enter to open a result. The theme button cycles through light, dark and warm, and remembers the choice on this device.
- **Study activity** shows the last 7 or 28 days in your browser’s time zone. Pick a day to see practice answers, mock answers and scheduling predictions. Mocks count on submission. Older practice totals without dated events appear only in the all-time summary.
- **Test preview** shows the subject mix and time per question. Select a question in the results chart to open its review.
- **Today** prioritises active attempts, delayed checks and unseen examples. **Labs** includes FCFS, conflict serializability, FIFO versus LRU, recursion trees and store-and-forward networks. Only FCFS tracks learning history.
- **Practice** supports text search, removable filters, hints, saved exercises, issue reporting and figure zoom. Guests have three isolated examples at `/samples`.
- **Study** provides a seven-day plan, 63 syllabus prompts, 33 workshops, recent mistake review, a personal notebook and a source-grounded examiner.
- **Generated sprint** creates a timed numerical set independently of the bank. It works even before any questions are published.
- **Mocks** offers custom sets, original-order paper replay and a 65-question, 100-mark simulation. A complete reviewed bank is required for the latter two modes. The demo seed deliberately falls short. Submitted results include an interactive event timeline, mark changes and separate retries for mistakes and skips.
- **Progress** separates answered accuracy from coverage, independent attempts, corrections and delayed recall. **Profile** includes history, a one-time recovery code, progress reset and account deletion. Generate the code before losing your password.
- **Admin** supports imports, review, correction history, skill mapping and student reports. Register locally and run `npm run admin:promote -- you@example.com`. Use `npm run seed` on a development bank to upsert samples. Re-seeding updates the options and answer keys of existing samples. Do not run it against official content.

PDF import needs `GROQ_API_KEY` and Poppler's `pdfinfo` and `pdftoppm`. Install `pdftotext` too for local answer table extraction. Put the executables on `PATH` or set `POPPLER_BIN` to their directory. Import a matching question paper and answer key with a year and paper set. Compare the extracted wording, answers, and figures with the originals before publishing. You can paste or drop a replacement image into a figure field. Reimporting backfills missing crops. To regenerate an existing flagged crop on a pending question, select **Replace flagged crops** and reimport the same year and paper set.

Keep official PDFs outside git. `questionAndAns/` is ignored. The seed command loads sample questions for a local bank.

## Groq usage

Set `GROQ_API_KEY` in the server environment. Keep the organization on Groq's Free plan. The app uses standard chat completions without a paid fallback. The learner examiner contacts Groq when a signed-in learner selects **Ask AI examiner**. The examiner sends the submitted material and matched excerpts. Practice scoring, workshop keys, review scheduling and mock tests work locally.

| Task | Groq model | Typical request pattern |
| --- | --- | --- |
| Classify or reclassify a single question | `openai/gpt-oss-120b` | One text request, up to 512 completion tokens |
| Read question papers and nonstandard answer keys | `qwen/qwen3.8-27b` | One image per request, up to 1,000 completion tokens. Dense pages can take multiple requests. |

Both support [strict JSON output](https://console.groq.com/docs/structured-outputs). Groq [lists free limits](https://console.groq.com/docs/rate-limits) of 10 requests/min, 100 requests/day, 8,000 tokens/min and 200,000 tokens/day per model. Check the organization's [actual limits](https://console.groq.com/settings/limits) for additional input and output caps. The importer spaces requests using reported consumption, allows 1,000 output tokens/min and observes short retry delays. It stops on exhausted quota. A full paper can take several minutes. The completion banner reports successful requests and total tokens.

For example, a synthetic two-question page with a matching text key used one request and 2,446 tokens. At that rate, 30 similar pages would use about 73,400 tokens. Longer questions, scanned keys and additional batches increase usage.

## Deployment

On Render, connect the repository to a Docker web service and use `/ready` for its health check. The Dockerfile includes Poppler. Express serves the production React build and API together. Production trusts one proxy hop so login limits use the visitor address rather than Render's.

| Server variable | Purpose |
| --- | --- |
| `MONGO_URI` | Hosted MongoDB connection string with the GATEGO database name |
| `JWT_SECRET` | Random secret of at least 32 characters |
| `FIGURE_STORAGE` | Set to `cloudinary` on the hosted service. Local development uses `local`. |
| `CLOUDINARY_URL` | Cloudinary API environment variable for figure uploads |
| `GROQ_API_KEY` | Server-side key for the learner examiner, PDF import and classification |

To copy a local question bank, keep the source in `MONGO_URI` in your ignored local `.env` and set `TARGET_MONGO_URI` and `CLOUDINARY_URL`. Run `npm run bank:migrate` to check the source and `npm run bank:migrate -- --apply` to copy the bank and upload its figures. Register an account on the deployment and run `npm run admin:promote -- you@example.com --target` to assign the admin role there.

## Checks

GitHub Actions provisions MongoDB, runs the tests and builds the production app before the Chromium journeys. Reproduce locally with the following commands.

```sh
export TEST_MONGO_URI=mongodb://127.0.0.1:27017
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run benchmark
npm run measure
```

Without `TEST_MONGO_URI`, the Node test suite skips its database group. Set `CHROMIUM_BIN` to an existing executable to use system Chromium. Stop the demo before browser tests because they share port 29814. See the [guide](docs/defence.md) for the optional PDF benchmark, pilot and limitations.
