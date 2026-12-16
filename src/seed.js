import { pathToFileURL } from 'node:url';
import { hashPassword } from './auth.js';
import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { newId } from './lib/ids.js';

export const SEED_USERS = [
  { name: 'Organizador A', email: 'organizador.a@catraca.test', password: 'Organizador-A-123', role: 'organizer' },
  { name: 'Organizador B', email: 'organizador.b@catraca.test', password: 'Organizador-B-123', role: 'organizer' },
  { name: 'Participante Seed', email: 'participante@catraca.test', password: 'Participante-123', role: 'participant' },
];

// Idempotente: só insere o que ainda não existe (por e-mail).
export function seedDb(db) {
  const insert = db.prepare(
    'INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING',
  );
  for (const u of SEED_USERS) insert.run(newId('usr'), u.name, u.email, hashPassword(u.password), u.role, Date.now());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = openDb(loadConfig().dbPath);
  seedDb(db);
  db.close();
  console.log('seed ok');
}
