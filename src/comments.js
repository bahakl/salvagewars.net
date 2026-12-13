// Public player comments: /api/comments (list, post, report) and a small /admin page.
// Moderation: the game's bad-word list (rejected, not starred), at most 3 posts per 10 minutes from one
// connection (an IP hash, never the IP itself), comments hidden automatically after 3 reports, and the
// admin page (needs the ADMIN_KEY secret) to hide, show or delete any comment.

import { BAD_WORDS } from './badwords.js';

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

const STRONG = ['fuck', 'shit', 'cunt', 'twat', 'wank', 'jizz', 'slut', 'porn', 'сука', 'хуй', 'пизд', 'ебат', 'бляд', 'блят'];
const ALLOW = ['assassin', 'class', 'classic', 'pass', 'passage', 'passion', 'grass', 'glass', 'bass', 'mass', 'brass',
  'cocktail', 'scunthorpe', 'therapist', 'analysis', 'analyst', 'shitake', 'dickens', 'hancock', 'sussex', 'essex',
  'cumulus', 'document', 'title', 'button', 'skyscraper', 'assist', 'assault', 'embassy', 'harass', 'canal', 'grape',
  'drape', 'scrape', 'trapeze', 'scatter', 'spicy', 'raccoon', 'cocoon', 'cockpit', 'peacock', 'pakistan', 'therapy',
  'shuttle', 'buttress', 'rebuttal', 'constitution', 'titan'];
const PHRASES = BAD_WORDS.filter(w => w.includes(' '));
const SHORT = new Set(BAD_WORDS.filter(w => !w.includes(' ') && w.length <= 4));
const LONG = BAD_WORDS.filter(w => !w.includes(' ') && w.length > 4).concat(STRONG);

const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' };

function words(text) {
  return text.toLowerCase().replace(/[013457@$]/g, c => LEET[c] || c).split(/[^\p{L}]+/u).filter(Boolean);
}

export function isOffensive(text) {
  const lower = ' ' + text.toLowerCase().replace(/\s+/g, ' ') + ' ';
  if (PHRASES.some(p => lower.includes(' ' + p + ' '))) return true;
  const ws = words(text);
  // Single letters spaced out ("f u c k") joined back into one word.
  const joined = [];
  let run = '';
  for (const w of ws) {
    if (w.length === 1) { run += w; continue; }
    if (run.length > 1) joined.push(run);
    run = '';
    joined.push(w);
  }
  if (run.length > 1) joined.push(run);
  for (const w of joined) {
    if (SHORT.has(w)) return true;
    if (ALLOW.some(a => w.includes(a))) continue;
    const squeezed = w.replace(/(.)\1+/g, '$1');
    if (LONG.some(b => w.includes(b) || squeezed.includes(b))) return true;
  }
  return false;
}

let ready = false;
async function ensureTable(env) {
  if (ready) return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    parent_id INTEGER,
    nickname TEXT NOT NULL,
    message TEXT NOT NULL,
    ip_hash TEXT,
    reports INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0)`).run();
  ready = true;
}

async function ipHash(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const data = new TextEncoder().encode('salvagewars-comments:' + ip);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}

const clean = (v, max) => typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '';
const cleanMultiline = (v, max) => typeof v === 'string' ? v.trim().replace(/\n{3,}/g, '\n\n').slice(0, max) : '';

async function list(env) {
  const { results } = await env.DB.prepare(
    'SELECT id, created_at, parent_id, nickname, message FROM comments WHERE hidden = 0 ORDER BY id DESC LIMIT 300'
  ).all();
  return reply({ comments: results });
}

async function post(request, data, env) {
  const nickname = clean(data.nickname, 30);
  const message = cleanMultiline(data.message, 1000);
  const parent = Number.isInteger(data.parent_id) ? data.parent_id : null;
  if (!nickname) return reply({ error: 'Enter a nickname.' }, 400);
  if (message.length < 3) return reply({ error: 'Write a few words.' }, 400);
  if (data.consent !== true) return reply({ error: 'Tick the box to agree to the privacy policy.' }, 400);
  if (isOffensive(nickname) || isOffensive(message)) return reply({ error: 'Please keep it friendly - the comment has words we don\'t allow.' }, 400);
  if (/https?:\/\/|www\./i.test(message)) return reply({ error: 'Links aren\'t allowed in comments.' }, 400);

  const hash = await ipHash(request);
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM comments WHERE ip_hash = ? AND created_at > ?').bind(hash, since).first();
  if (recent && recent.n >= 3) return reply({ error: 'You\'re posting a lot - wait a few minutes and try again.' }, 429);

  if (parent !== null) {
    const p = await env.DB.prepare('SELECT id, parent_id FROM comments WHERE id = ? AND hidden = 0').bind(parent).first();
    if (!p) return reply({ error: 'That comment is gone.' }, 400);
    if (p.parent_id !== null) return reply({ error: 'Reply to the first comment of the thread.' }, 400);
  }
  await env.DB.prepare('INSERT INTO comments (created_at, parent_id, nickname, message, ip_hash) VALUES (?, ?, ?, ?, ?)')
    .bind(new Date().toISOString(), parent, nickname, message, hash).run();
  return reply({ message: 'Posted. Thanks!' });
}

async function report(data, env) {
  if (!Number.isInteger(data.id)) return reply({ error: 'No comment given.' }, 400);
  await env.DB.prepare('UPDATE comments SET reports = reports + 1, hidden = CASE WHEN reports + 1 >= 3 THEN 1 ELSE hidden END WHERE id = ?')
    .bind(data.id).run();
  return reply({ message: 'Reported. Thank you - we\'ll take a look.' });
}

async function admin(data, env) {
  if (!env.ADMIN_KEY || data.key !== env.ADMIN_KEY) return reply({ error: 'Wrong key.' }, 403);
  if (data.action === 'list') {
    const { results } = await env.DB.prepare(
      'SELECT id, created_at, parent_id, nickname, message, reports, hidden FROM comments ORDER BY id DESC LIMIT 500').all();
    return reply({ comments: results });
  }
  if (!Number.isInteger(data.id)) return reply({ error: 'No comment given.' }, 400);
  if (data.action === 'hide') await env.DB.prepare('UPDATE comments SET hidden = 1 WHERE id = ?').bind(data.id).run();
  else if (data.action === 'show') await env.DB.prepare('UPDATE comments SET hidden = 0, reports = 0 WHERE id = ?').bind(data.id).run();
  else if (data.action === 'delete') await env.DB.prepare('DELETE FROM comments WHERE id = ? OR parent_id = ?').bind(data.id, data.id).run();
  else return reply({ error: 'Unknown action.' }, 400);
  return reply({ message: 'Done.' });
}

export async function handleComments(request, pathname, env, readJson) {
  if (!env.DB) return reply({ error: 'Comments aren\'t open yet. Try again soon.' }, 503);
  await ensureTable(env);
  if (pathname === '/api/comments' && request.method === 'GET') return list(env);
  if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
  const data = await readJson(request);
  if (!data || typeof data !== 'object') return reply({ error: 'The form data was not valid. Reload the page and try again.' }, 400);
  if (data.website) return reply({ message: 'Posted. Thanks!' }); // bot trap
  if (pathname === '/api/comments') return post(request, data, env);
  if (pathname === '/api/comments/report') return report(data, env);
  if (pathname === '/api/admin') return admin(data, env);
  return reply({ error: 'Not found.' }, 404);
}
