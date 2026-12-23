import { openDb } from '../dist-server/db.js';
import { createApp } from '../dist-server/index.js';

let appPromise = null;

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const db = await openDb();
      return createApp(db, {});
    })().catch((error) => {
      appPromise = null;
      throw error;
    });
  }
  return appPromise;
}

function restoreOriginalPath(req) {
  try {
    const current = new URL(req.url || '/', 'http://localhost');
    const forwarded = current.searchParams.get('__p');
    if (forwarded !== null) {
      current.searchParams.delete('__p');
      const qs = current.searchParams.toString();
      req.url = `/api/${forwarded}${qs ? `?${qs}` : ''}`;
    }
  } catch {
    /* keep the original URL */
  }
}

export default async function handler(req, res) {
  try {
    restoreOriginalPath(req);
    const app = await getApp();
    return app(req, res);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Server initialization failed.';
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'server_error', message }));
  }
}
