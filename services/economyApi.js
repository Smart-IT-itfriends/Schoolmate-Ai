const http = require('http');
const economyService = require('./economyService');

const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 50;

function parsePositiveInt(value, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.floor(parsed);
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function createApiServer(port = 3003) {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '', 'http://localhost');

      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'Method not allowed' });
        return;
      }

      if (url.pathname === '/economy/balance') {
        const userId = url.searchParams.get('userId');
        if (!userId) {
          sendJson(res, 400, { error: 'userId is required' });
          return;
        }

        const balance = economyService.getBalance(userId);
        if (!balance) {
          sendJson(res, 404, { error: 'User not found' });
          return;
        }

        sendJson(res, 200, balance);
        return;
      }

      if (url.pathname === '/economy/transactions') {
        const userId = url.searchParams.get('userId');
        if (!userId) {
          sendJson(res, 400, { error: 'userId is required' });
          return;
        }

        const page = parsePositiveInt(url.searchParams.get('page'), 1);
        const pageSize = Math.min(
          MAX_PAGE_SIZE,
          parsePositiveInt(url.searchParams.get('pageSize'), DEFAULT_PAGE_SIZE)
        );

        const history = economyService.getTransactionHistory(userId, { page, pageSize });

        sendJson(res, 200, {
          userId: String(userId),
          page: history.page,
          pageSize: history.pageSize,
          pageCount: history.pageCount,
          totalCount: history.totalCount,
          transactions: history.items,
        });
        return;
      }

      if (url.pathname === '/economy/categories') {
        sendJson(res, 200, {
          faucets: economyService.FAUCET_CATEGORIES,
          sinks: economyService.SINK_CATEGORIES,
        });
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      sendJson(res, 500, { error: err.message || 'Server error' });
    }
  });

  server.listen(port, () => {
    console.log(`Economy API running on http://localhost:${port}/economy/balance`);
  });

  server.on('error', (error) => {
    console.error('Economy API server error:', error.message || error);
  });

  return server;
}

module.exports = {
  createApiServer,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
};
