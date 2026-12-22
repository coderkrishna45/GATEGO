# GATEGO

Live app: [gatego.onrender.com/login](https://gatego.onrender.com/login)

GATEGO is a GATE CS question bank. Students take untimed practice and timed mock tests, then see topic-wise progress. An admin can import a question paper and its answer key, review the extracted questions, and publish them.

## How a paper gets into the bank

1. The admin uploads the question paper PDF and the matching answer key, with a year and paper set.
2. Poppler reads standard answer tables locally and renders question pages for Groq. Scans and other key layouts also use Groq vision. GATEGO validates each response and rejects missing, unexpected or duplicate question IDs before saving.
3. Poppler crops any figure whose bounds came back with the question. Figures are stored locally in development and on Cloudinary in production.
4. Every imported question stays in review. Flagged rows have to be checked one by one. Ready rows can be published together.
5. Published questions appear in practice and in mock tests. A running test does not include the official answer. Scoring follows GATE rules: a blank is unattempted, an MSQ scores only when the full set matches, a NAT accepts a number or an inclusive range, and negative marks apply only to a wrong MCQ.

## Local setup

Use Node.js 22.12+ and MongoDB. Copy `.env.example` to `.env` and set `MONGO_URI` and a random `JWT_SECRET` of at least 32 characters.

```sh
npm ci
npm ci --prefix web
npm run dev
```

In a second terminal, run `npm run web` and open the URL Vite prints. The dev proxy points to `http://127.0.0.1:5000`. Set `GATEGO_API_PROXY` in `web/.env.local` if your API uses a different port.

## Question bank

- **Practice Bank** lets you filter published questions and check answers one at a time.
- **Mock Tests** supports fresh, weak, and custom tests. The result page links to a retry of missed questions.
- **Progress** combines direct practice and mock-test answers. **Profile** lists your test attempts.
- **Admin** imports PDFs and lets you check, edit, and publish questions. Register locally, then run `npm run admin:promote -- you@example.com`. Use `npm run seed` to load labeled sample questions.

PDF import needs `GROQ_API_KEY` and Poppler's `pdfinfo` and `pdftoppm`. Install `pdftotext` too for local answer table extraction. Put the executables on `PATH` or set `POPPLER_BIN` to their directory. Import a matching question paper and answer key with a year and paper set. Compare the extracted wording, answers, and figures with the originals before publishing. You can paste or drop a replacement image into a figure field. Reimporting backfills missing crops. To regenerate an existing flagged crop on a pending question, select **Replace flagged crops** and reimport the same year and paper set.

Keep official PDFs outside git. `questionAndAns/` is ignored. The seed command loads sample questions for a local bank.

## Groq usage

Set `GROQ_API_KEY` in the server environment. Keep the organization on Groq's Free plan. The app uses standard chat completions without a paid fallback. Practice, scoring and mock tests make no AI requests.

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
| `GROQ_API_KEY` | Server-side key for PDF import and classification |

To copy a local question bank, keep the source in `MONGO_URI` in your ignored local `.env` and set `TARGET_MONGO_URI` and `CLOUDINARY_URL`. Run `npm run bank:migrate` to check the source and `npm run bank:migrate -- --apply` to copy the bank and upload its figures. Register an account on the deployment and run `npm run admin:promote -- you@example.com --target` to assign the admin role there.

## Checks

GitHub Actions runs these on every push and pull request.

```sh
npm test
npm run build
```
