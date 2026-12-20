# GATEGO 

#liveLink - https://gatego.onrender.com/login

GATEGO is a GATE CS question bank with untimed practice, timed mock tests, and topic-wise progress. Admins can import question papers and answer keys with Gemini, review the extracted questions, and publish them to the bank.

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

## Deployment

On Render, connect the repository to a Docker web service and use `/ready` for its health check. The Dockerfile includes Poppler. Express serves the production React build and API together.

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

```sh
npm test
npm run build
```
