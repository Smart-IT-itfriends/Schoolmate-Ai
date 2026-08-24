const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TRANSACTIONS_FILE = process.env.TRANSACTIONS_FILE
  || path.join(__dirname, '..', 'data', 'transactions.json');

function loadStore() {
  try {
    const raw = fs.readFileSync(TRANSACTIONS_FILE, 'utf8');
    const data = JSON.parse(raw || '{}');
    if (!Array.isArray(data.transactions)) {
      data.transactions = [];
    }
    if (!data.idempotency || typeof data.idempotency !== 'object') {
      data.idempotency = {};
    }
    return data;
  } catch {
    return { transactions: [], idempotency: {} };
  }
}

function saveStore(data) {
  fs.writeFileSync(TRANSACTIONS_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function createTransactionId() {
  return `tx_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

function appendTransaction(entry) {
  const store = loadStore();
  const transaction = {
    id: entry.id || createTransactionId(),
    user_id: String(entry.userId),
    amount: Math.abs(Number(entry.amount) || 0),
    type: entry.type === 'debit' ? 'debit' : 'credit',
    currency: entry.currency === 'stars' ? 'stars' : 'xp',
    category: String(entry.category || 'other'),
    description: String(entry.description || ''),
    balance_after: Number.isFinite(entry.balanceAfter) ? entry.balanceAfter : 0,
    created_at: entry.createdAt || new Date().toISOString(),
    metadata: entry.metadata && typeof entry.metadata === 'object' ? entry.metadata : {},
  };

  store.transactions.push(transaction);

  if (entry.idempotencyKey) {
    store.idempotency[String(entry.idempotencyKey)] = transaction.id;
  }

  saveStore(store);
  return transaction;
}

function findByIdempotencyKey(idempotencyKey) {
  if (!idempotencyKey) {
    return null;
  }

  const store = loadStore();
  const txId = store.idempotency[String(idempotencyKey)];
  if (!txId) {
    return null;
  }

  return store.transactions.find((tx) => tx.id === txId) || null;
}

function getTransactionsByUser(userId, options = {}) {
  const page = Math.max(1, Number(options.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(options.pageSize) || 10));
  const store = loadStore();
  const userKey = String(userId);

  const filtered = store.transactions
    .filter((tx) => tx.user_id === userKey)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  const totalCount = filtered.length;
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);

  return {
    items,
    page: safePage,
    pageSize,
    pageCount,
    totalCount,
  };
}

function resetStoreForTests() {
  saveStore({ transactions: [], idempotency: {} });
}

module.exports = {
  loadStore,
  saveStore,
  appendTransaction,
  findByIdempotencyKey,
  getTransactionsByUser,
  resetStoreForTests,
  createTransactionId,
  TRANSACTIONS_FILE,
};
