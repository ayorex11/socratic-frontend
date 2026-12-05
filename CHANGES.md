# SocraSeek frontend v2: learn by being asked

The product moved from "generate summaries/PDFs/audio/quizzes" to **Q&A study sets studied Socratically**.

| Route | What it is |
|---|---|
| `/dashboard` | your study sets, live generation progress, "N cards due today" |
| `/upload` | create a set from notes (+ optional past questions) |
| `/sets/:id` | overview: mastery, topics, test history, all questions (cover/reveal answers, print) |
| `/sets/:id/study` | answer -> hint -> Socratic tutor -> reveal -> go deeper -> self-grade; missed cards return in-session |
| `/sets/:id/test` | no hints, self-graded, scored by the server, per-topic breakdown |
| `/sets/:id/voice` | browser speech reads the question, think timer, reads the answer, you grade |
| `/browse` | community sets |

Removed: PDF viewer, audio player, flashcards and multiple-choice quiz views, `vue-pdf-embed`/`pdfjs`.
Old `/quiz/:id` and `/flashcards/:id` links redirect. `/documents` redirects to `/dashboard`.

Build: `npm install && npm run dev` (dev proxy -> http://localhost:8080) / `npm run build` with `VITE_API_ORIGIN` set.
`node src/study/queue.test.mjs` runs the session-queue tests.
Voice uses the browser's Web Speech API (voices vary by device; no server cost).
