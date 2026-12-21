const env = require('./config/env');
const { connectDB, canUseTransactions } = require('./config/db');
const app = require('./app');

async function startServer() {
  try {
    await connectDB();
    console.log(
      `MongoDB connected (transactions: ${canUseTransactions() ? 'enabled' : 'standalone mode'})`
    );

    app.listen(env.port, () => {
      console.log(`Server running on port ${env.port} (${env.nodeEnv})`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
