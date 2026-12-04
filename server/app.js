import express from 'express';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function createApp(databasePath) {
  if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true });
  const db = new DatabaseSync(databasePath);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
  `);

  const app = express();
  app.disable('x-powered-by');
  const api = express.Router();
  api.use(express.json({ limit: '128kb' }));
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const list = db.prepare('SELECT * FROM notes ORDER BY updatedAt DESC, id DESC');
  const find = db.prepare('SELECT * FROM notes WHERE id = ?');
  const insert = db.prepare('INSERT INTO notes (title, content, createdAt, updatedAt) VALUES (?, ?, ?, ?) RETURNING *');
  const update = db.prepare('UPDATE notes SET title = ?, content = ?, updatedAt = ? WHERE id = ? RETURNING *');
  const remove = db.prepare('DELETE FROM notes WHERE id = ?');

  function validateNote(req, res, next) {
    const { title, content } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 120) {
      return res.status(400).json({ error: 'Enter a title between 1 and 120 characters.' });
    }
    if (typeof content !== 'string' || !content.trim() || content.length > 20000) {
      return res.status(400).json({ error: 'Enter note content between 1 and 20,000 characters.' });
    }
    req.note = { title: title.trim(), content };
    next();
  }

  const missing = res => res.status(404).json({ error: 'Note not found.' });
  api.param('id', (req, res, next, rawId) => {
    const id = Number(rawId);
    if (!/^[1-9]\d*$/.test(rawId) || !Number.isSafeInteger(id)) return missing(res);
    req.noteId = id;
    next();
  });

  api.get('/notes', (_req, res) => res.json(list.all()));
  api.get('/notes/:id', (req, res) => {
    const note = find.get(req.noteId);
    if (!note) return missing(res);
    res.json(note);
  });
  api.post('/notes', validateNote, (req, res) => {
    const now = new Date().toISOString();
    const note = insert.get(req.note.title, req.note.content, now, now);
    res.location(`/api/notes/${note.id}`).status(201).json(note);
  });
  api.put('/notes/:id', validateNote, (req, res) => {
    const note = update.get(req.note.title, req.note.content, new Date().toISOString(), req.noteId);
    if (!note) return missing(res);
    res.json(note);
  });
  api.delete('/notes/:id', (req, res) => {
    if (!remove.run(req.noteId).changes) return missing(res);
    res.status(204).end();
  });

  api.use((_req, res) => res.status(404).json({ error: 'API route not found.' }));
  api.use((err, _req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.status === 400) return res.status(400).json({ error: 'Invalid JSON request.' });
    if (err.status === 413) return res.status(413).json({ error: 'Request is too large.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong. Try again.' });
  });
  app.use('/api', api);
  return { app, close: () => db.close() };
}
