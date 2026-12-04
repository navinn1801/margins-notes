# Margins

Margins is a responsive workspace for plain-text notes, built for the Intern Full Stack Web Developer pre-task. Vue 3 handles the interface, Express 5 serves the REST API and production frontend, and SQLite stores notes on disk through Node.js's built-in SQLite module.

Create a note with a title and content, open it to make changes, or delete it after confirming. Search matches text in titles and content. You can sort notes and switch between grid and list layouts.

[Live demo](https://margins-production-c6a8c8d7.up.railway.app)

## Run locally

Use Node.js 24 or later and npm.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. The database starts empty and is created automatically at `data/notes.sqlite`. Use `PORT` to change the port or `DATABASE_PATH` to choose a different database file.

To run the production build locally:

```sh
npm run build
npm start
```

## REST API

| Method and path | Result |
| --- | --- |
| `GET /api/notes` | List notes, most recently edited first |
| `GET /api/notes/:id` | Read one note |
| `POST /api/notes` | Create a note and return it with HTTP 201 |
| `PUT /api/notes/:id` | Replace a note's title and content |
| `DELETE /api/notes/:id` | Delete the note and return HTTP 204 |

Send JSON with `title` and `content` strings when creating or updating. Titles allow up to 120 characters after trimming. Content allows up to 20,000 characters and preserves line breaks. Both fields require non-whitespace text. Invalid input returns HTTP 400. Unknown notes return HTTP 404.

## Tests

```sh
npm test
```

The API integration tests exercise the full CRUD cycle, reject invalid and malformed requests, and reopen a temporary SQLite file to verify persistence.

## Docker

```sh
docker build -t margins .
docker run --rm -p 3000:3000 -v margins-data:/data margins
```

Open http://localhost:3000. The named Docker volume keeps notes when the container is replaced.

## Deploy on Railway

1. Push this directory to a GitHub repository and create a Railway service from that repository. Railway can build the included Dockerfile.
2. Attach a persistent volume at `/data`. Set `DATABASE_PATH=/data/notes.sqlite` and `PORT=3000`.
3. Deploy one service instance. Under the service's networking settings, generate a public domain targeting port 3000.
4. Open that URL, create a temporary note, reload to verify it is saved, then delete it. Use the public URL in the assessment form.

The app is a shared workspace with no sign-in. A public demo shares one set of notes across visitors. Use sample content there.

## Development Process

AI assistance in this build came from Codex. The prompts below are excerpts from the assessment brief. The implementation and checks described here were performed by Codex and can be reproduced locally.

| Prompt excerpt | AI output | Change or verification | Reason |
| --- | --- | --- | --- |
| “Build a RESTful API to handle CRUD operations.” | Express routes backed by SQLite prepared statements | Verified CRUD through HTTP and closed and reopened the database to confirm saved notes persisted. | A successful create response alone cannot verify disk persistence. |
| “Delete a note with a confirmation prompt.” | A two-step delete flow in a Vue dialog | Used a native dialog and made Cancel return to the editor with the draft still present. Tested cancellation and confirmation in Chromium. | This prevents accidental deletion and lets the user resume editing. |
| “Use Vue.js (JavaScript-based) to create a responsive user interface for managing notes.” | A searchable notes grid with a list view and editor | Added a single-column layout for narrow screens and checked the 375 px viewport for horizontal overflow. | Search, sorting, and editing need to be usable on a phone. |
