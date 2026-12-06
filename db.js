'use strict';

const { Pool } = require('pg');

let pool = null;

function isDbConfigured() {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
}

function getPool() {
  if (!isDbConfigured()) return null;
  if (!pool) {
    // TODO(security): Local Docker bridge / localhost connection; enable SSL/mTLS if connecting over an untrusted network.
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000
    });
  }
  return pool;
}

async function ensureSchema() {
  const p = getPool();
  if (!p) return;
  await p.query(`
    CREATE TABLE IF NOT EXISTS topics (
      key TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT 'star',
      built_in BOOLEAN NOT NULL DEFAULT FALSE,
      disabled BOOLEAN NOT NULL DEFAULT FALSE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await p.query(`
    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      topic_key TEXT NOT NULL REFERENCES topics(key) ON DELETE CASCADE,
      question TEXT NOT NULL,
      options JSONB NOT NULL,
      correct SMALLINT NOT NULL CHECK (correct >= 0 AND correct <= 3),
      difficulty TEXT NOT NULL DEFAULT 'media' CHECK (difficulty IN ('facil', 'media', 'dificil')),
      explanation TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await p.query(`
    CREATE INDEX IF NOT EXISTS idx_questions_topic_key ON questions(topic_key, sort_order);
  `);
}

async function loadTopicsFromDb() {
  const p = getPool();
  if (!p) return null;

  const [topicsRes, questionsRes] = await Promise.all([
    p.query('SELECT key, label, icon, built_in, disabled, sort_order FROM topics ORDER BY sort_order ASC, key ASC'),
    p.query(
      'SELECT id, topic_key, question, options, correct, difficulty, explanation FROM questions ORDER BY topic_key ASC, sort_order ASC, id ASC'
    )
  ]);

  const byTopic = new Map();
  for (const row of questionsRes.rows) {
    if (!byTopic.has(row.topic_key)) byTopic.set(row.topic_key, []);
    byTopic.get(row.topic_key).push({
      id: row.id,
      question: row.question,
      options: Array.isArray(row.options) ? row.options : [],
      correct: Number(row.correct),
      difficulty: row.difficulty || 'media',
      explanation: row.explanation || ''
    });
  }

  return topicsRes.rows.map((t) => ({
    key: t.key,
    label: t.label,
    icon: t.icon || 'star',
    builtIn: Boolean(t.built_in),
    disabled: Boolean(t.disabled),
    questions: byTopic.get(t.key) || []
  }));
}

async function createTopicInDb({ key, label, icon, builtIn = false, disabled = false, questions = [] }) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const orderRes = await client.query('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM topics');
    const sortOrder = Number(orderRes.rows[0].next_order) || 0;

    await client.query(
      `INSERT INTO topics (key, label, icon, built_in, disabled, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [key, label, icon, builtIn, disabled, sortOrder]
    );

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      await client.query(
        `INSERT INTO questions (id, topic_key, question, options, correct, difficulty, explanation, sort_order)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8)`,
        [q.id, key, q.question, JSON.stringify(q.options), q.correct, q.difficulty, q.explanation || '', i]
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function updateTopicInDb(key, { label, icon, disabled, questions }) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');

    const sets = ['updated_at = NOW()'];
    const params = [];
    let idx = 1;

    if (typeof label === 'string') {
      sets.push(`label = $${idx++}`);
      params.push(label);
    }
    if (typeof icon === 'string') {
      sets.push(`icon = $${idx++}`);
      params.push(icon);
    }
    if (typeof disabled === 'boolean') {
      sets.push(`disabled = $${idx++}`);
      params.push(disabled);
    }
    params.push(key);
    await client.query(`UPDATE topics SET ${sets.join(', ')} WHERE key = $${idx}`, params);

    if (Array.isArray(questions)) {
      await client.query('DELETE FROM questions WHERE topic_key = $1', [key]);
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        await client.query(
          `INSERT INTO questions (id, topic_key, question, options, correct, difficulty, explanation, sort_order)
           VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8)`,
          [q.id, key, q.question, JSON.stringify(q.options), q.correct, q.difficulty, q.explanation || '', i]
        );
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function deleteTopicInDb(key, isBuiltIn) {
  const p = getPool();
  if (isBuiltIn) {
    await p.query('UPDATE topics SET disabled = TRUE, updated_at = NOW() WHERE key = $1', [key]);
  } else {
    await p.query('DELETE FROM topics WHERE key = $1', [key]);
  }
}

async function seedTopicsInDb(topicsMap, { reset = false } = {}) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    if (reset) {
      await client.query('TRUNCATE TABLE topics CASCADE');
    }

    const entries = Object.entries(topicsMap);
    for (let tIdx = 0; tIdx < entries.length; tIdx++) {
      const [key, topic] = entries[tIdx];
      await client.query(
        `INSERT INTO topics (key, label, icon, built_in, disabled, sort_order)
         VALUES ($1, $2, $3, $4, FALSE, $5)
         ON CONFLICT (key) DO UPDATE SET
           label = EXCLUDED.label,
           icon = EXCLUDED.icon,
           built_in = EXCLUDED.built_in,
           sort_order = EXCLUDED.sort_order,
           updated_at = NOW()`,
        [key, topic.label, topic.icon || 'star', topic.builtIn !== false, tIdx]
      );

      for (let qIdx = 0; qIdx < topic.questions.length; qIdx++) {
        const q = topic.questions[qIdx];
        await client.query(
          `INSERT INTO questions (id, topic_key, question, options, correct, difficulty, explanation, sort_order)
           VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8)
           ON CONFLICT (id) DO UPDATE SET
             topic_key = EXCLUDED.topic_key,
             question = EXCLUDED.question,
             options = EXCLUDED.options,
             correct = EXCLUDED.correct,
             difficulty = EXCLUDED.difficulty,
             explanation = EXCLUDED.explanation,
             sort_order = EXCLUDED.sort_order`,
          [q.id, key, q.question, JSON.stringify(q.options), q.correct, q.difficulty || 'media', q.explanation || '', qIdx]
        );
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  isDbConfigured,
  ensureSchema,
  loadTopicsFromDb,
  createTopicInDb,
  updateTopicInDb,
  deleteTopicInDb,
  seedTopicsInDb,
  closePool
};
