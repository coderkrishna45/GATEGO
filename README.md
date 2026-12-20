# GATEGO

Live app: [gatego.onrender.com/login](https://gatego.onrender.com/login)

GATEGO is a GATE CS question bank. Students take untimed practice and timed mock tests, then see topic-wise progress. An admin can import a question paper and its answer key, review the extracted questions, and publish them.

## How a paper gets into the bank

1. The admin uploads the question paper PDF and the matching answer key, with a year and paper set.
2. Gemini transcribes both files into a fixed JSON schema. Questions are read in batches of 10, and a batch is rejected if a row is missing, duplicated, or absent from the answer key.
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

PDF import needs `GEMINI_API_KEY` and Poppler's `pdfinfo` and `pdftoppm`. Put the executables on `PATH` or set `POPPLER_BIN` to their directory. Import a matching question paper and answer key with a year and paper set. Compare the extracted wording, answers, and figures with the originals before publishing. You can paste or drop a replacement image into a figure field. Reimporting backfills missing crops. To regenerate an existing flagged crop on a pending question, select **Replace flagged crops** and reimport the same year and paper set.

Keep official PDFs outside git. `questionAndAns/` is ignored. The seed command loads sample questions for a local bank.

## Deployment

On Render, connect the repository to a Docker web service and use `/ready` for its health check. The Dockerfile includes Poppler. Express serves the production React build and API together. Production trusts one proxy hop so login limits use the visitor address rather than Render's.

| Server variable | Purpose |
| --- | --- |
| `MONGO_URI` | Hosted MongoDB connection string with the GATEGO database name |
| `JWT_SECRET` | Random secret of at least 32 characters |
| `FIGURE_STORAGE` | Set to `cloudinary` on the hosted service. Local development uses `local`. |
| `CLOUDINARY_URL` | Cloudinary API environment variable for figure uploads |
| `GEMINI_API_KEY` | PDF import and classification |
| `GEMINI_MODEL` | Optional model override |

To copy a local question bank, keep the source in `MONGO_URI` in your ignored local `.env` and set `TARGET_MONGO_URI` and `CLOUDINARY_URL`. Run `npm run bank:migrate` to check the source and `npm run bank:migrate -- --apply` to copy the bank and upload its figures. Register an account on the deployment and run `npm run admin:promote -- you@example.com --target` to assign the admin role there.

## Checks

GitHub Actions runs these on every push and pull request.

```sh
npm test
npm run build
```
