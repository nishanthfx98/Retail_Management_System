const mongoose = require('mongoose');
const env = require('./env');

let cachedConnection = null;
let supportsTransactions = null;

async function detectTransactionSupport() {
  if (supportsTransactions !== null) {
    return supportsTransactions;
  }
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    supportsTransactions = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    supportsTransactions = false;
  }
  return supportsTransactions;
}

async function connectDB(uri = env.mongoUri) {
  if (cachedConnection && mongoose.connection.readyState === 1) {
    return cachedConnection;
  }

  mongoose.set('strictQuery', true);

  cachedConnection = await mongoose.connect(uri, {
    maxPoolSize: 10,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 10000,
  });

  await detectTransactionSupport();
  return cachedConnection;
}

function canUseTransactions() {
  return Boolean(supportsTransactions);
}

function resetTransactionSupportCache() {
  supportsTransactions = null;
}

module.exports = {
  connectDB,
  canUseTransactions,
  detectTransactionSupport,
  resetTransactionSupportCache,
};
