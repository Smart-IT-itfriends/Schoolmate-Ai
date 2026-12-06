const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const SCHEMA_PATH = path.join(__dirname, '..', 'db', 'schema.sql');
const DEFAULT_PATH = path.join(__dirname, '..', 'data', 'analytics_events.json');

let pool;
let poolResolved = false;
let schemaPromise = null;

function eventsFile() {
  return process.env.ANALYTICS_FILE || DEFAULT_PATH;
}

function readEvents() {
  try {
    const parsed = JSON.parse(fs.readFileSync(eventsFile(), 'utf8') || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeEvents(events) {
  const filePath = eventsFile();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(events, null, 2), 'utf8');
}

function getPool() {
  if (poolResolved) {
    return pool;
  }
  poolResolved = true;
  if (!process.env.DATABASE_URL) {
    pool = null;
    return null;
  }
  try {
    const { Pool } = require('pg');
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    return pool;
  } catch (error) {
    console.error('PostgreSQL adapter unavailable, analytics stays in JSON:', error.message);
    pool = null;
    return null;
  }
}

function ensureSchema(db) {
  if (!schemaPromise) {
    const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    schemaPromise = db.query(schemaSql).catch((error) => {
      schemaPromise = null;
      console.error('Failed to ensure analytics schema:', error.message);
      throw error;
    });
  }
  return schemaPromise;
}

function mirrorEvent(event) {
  const db = getPool();
  if (!db) {
    return;
  }
  ensureSchema(db)
    .then(() => db.query(
      `INSERT INTO analytics_events (id, user_id, event_name, payload)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [event.id, event.userId, event.eventName, JSON.stringify(event.payload || {})]
    ))
    .catch((error) => {
      console.error('Failed to mirror analytics event:', error.message);
    });
}

function trackEvent(userId, eventName, payload = {}) {
  const event = {
    id: randomUUID(),
    userId: String(userId),
    eventName: String(eventName || '').trim(),
    payload: payload && typeof payload === 'object' ? payload : {},
    createdAt: new Date().toISOString(),
  };
  if (!event.eventName) {
    return null;
  }
  const events = readEvents();
  events.push(event);
  writeEvents(events);
  mirrorEvent(event);
  return event;
}

function listEvents(userId, eventName) {
  return readEvents().filter((event) => {
    if (userId !== undefined && userId !== null && String(event.userId) !== String(userId)) {
      return false;
    }
    if (eventName && event.eventName !== eventName) {
      return false;
    }
    return true;
  });
}

module.exports = {
  trackEvent,
  listEvents,
  eventsFile,
};
