const env = require('./config/env');
const { connectDB, canUseTransactions } = require('./config/db');
const app = require('./app');

const PORT = process.env.PORT || env.port || 5000;

async function startServer() {
  try {
    await connectDB();
    console.log(
      `MongoDB connected (transactions: ${canUseTransactions() ? 'enabled' : 'standalone mode'})`
    );

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on port ${PORT} (${env.nodeEnv})`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
