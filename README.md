# GATEGO

GATEGO builds timed GATE CS practice tests from a published question bank. It runs on MongoDB, Express, React with Vite, and Node.js.

## Run locally

Use Node.js 22.12 or later and a running MongoDB instance. Configure the root `.env` using `.env.example`. Set `JWT_SECRET` to a strong random value. `GEMINI_API_KEY` is needed for classification and PDF import.

```sh
npm ci
npm ci --prefix web
npm run dev
```

In a second terminal run `npm run web` and open the URL printed by Vite. Vite proxies API requests to `http://127.0.0.1:5000`. For a different API port, set `GATEGO_API_PROXY` in `web/.env.local`. A separately hosted API can use `VITE_API_URL` at frontend build time.

## Populate the bank

`npm run seed` upserts clearly labeled sample questions into the database configured by `MONGO_URI`. To review official papers, register a user, then run `npm run admin:promote -- you@example.com` against the intended database. Sign in again to open the Admin screen.

Upload the official question paper and matching answer key together. Enter a distinct paper set or session for each paper in a year. GATEGO sends the selected PDFs to Gemini and saves the extracted questions for review. Verify the wording, diagrams, taxonomy, marks, and answers against the originals before publishing. Cancelled and marks-to-all questions require individual review.

For automatic figures, the backend uses Poppler's `pdfinfo` and `pdftoppm`. It uses the executables on `PATH`, or the directory set by `POPPLER_BIN` in the root `.env`. Check the resulting crops in Admin Review. When a crop is missing, choose an image file, paste a screenshot into its image URL field, or drag an image onto the field. With `FIGURE_STORAGE=local`, figures go under `uploads/figures/`. With `FIGURE_STORAGE=cloudinary`, both uploads and PDF crops are stored in Cloudinary using the server's `CLOUDINARY_URL`.

Submitted attempts retain question and answer snapshots and power practice selection and progress analytics. Fresh mode prefers unseen questions. Weak mode ranks past errors, and the result page can generate a test from the incorrect answers in that attempt.

Reimport the same paper with the same exam year and paper set to fill missing images on existing questions in the review queue. Existing images and question edits are preserved.

Open **Profile** to review completed tests, resume attempts, and revisit topics where questions were missed.

Run `npm test` for grading checks and `npm run build` to compile the React app. The build is written to `web/dist`.

## Deploy on Render

Connect a Git repository containing the project to a Render **Web Service** with runtime **Docker** and health check path `/ready`. The root Dockerfile builds React and installs Poppler. Express serves the React application and API from the same URL, including direct links such as `/practice` and `/test/:id`. Render supplies `PORT`.

Set these environment variables in the service dashboard:

| Variable | Value |
| --- | --- |
| `MONGO_URI` | Hosted MongoDB URI with the target database name, such as `gatego`. In Atlas, give the service network access and use a database user scoped to this database. |
| `JWT_SECRET` | A new random value of at least 32 characters. Generate one locally with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`. |
| `FIGURE_STORAGE` | `cloudinary` |
| `CLOUDINARY_URL` | The server API environment variable from **Cloudinary Console → Settings → API Keys**. |
| `GEMINI_API_KEY` | Required for Gemini classification and PDF import. |
| `GEMINI_MODEL` | Optional model override if the account uses a different supported model. |

Set credentials as server environment variables. The single-service setup needs no frontend API URL. For a separate frontend origin, set the build-time `VITE_API_URL` and add that origin to the API service's comma-separated `CORS_ORIGINS`.

### Copy the local question bank and figures

In your local, ignored `.env`, keep `MONGO_URI` pointed at your current database. Set `TARGET_MONGO_URI` to the same hosted database the Render service uses and set `CLOUDINARY_URL` to the same account. If you use Atlas, allow your machine to connect during the migration as well as the deployed service.

```sh
npm run bank:migrate
npm run bank:migrate -- --apply
```

The first command checks the local bank and the files its questions reference. The second uploads verified local images to Cloudinary, rewrites their URLs in the destination copy, and inserts pending and published questions into the target database. Existing destination IDs are skipped on a repeat run. The source bank stays intact. Accounts, roles, and test history are outside the migration.

Register your admin account on the deployed app, then run the following from your local project with `TARGET_MONGO_URI` set. Refresh the deployed app after the role is assigned.

```sh
npm run admin:promote -- you@example.com --target
```
