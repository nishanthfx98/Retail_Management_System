const mongoose = require('mongoose');
const { canUseTransactions, detectTransactionSupport } = require('../config/db');

/**
 * Runs a multi-document operation inside a MongoDB ACID transaction when supported
 * (MongoDB Atlas / replica set). Falls back to direct execution on standalone local MongoDB.
 */
async function withDbTransaction(work) {
  await detectTransactionSupport();

  if (!canUseTransactions()) {
    return work(null);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

function sessionOpt(session) {
  return session ? { session } : {};
}

module.exports = {
  withDbTransaction,
  sessionOpt,
};
