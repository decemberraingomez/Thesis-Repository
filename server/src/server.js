/**
 * Author: Jezreel M. Onos
 * Co-author: December Rain Gomez
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { Thesis, buildDuplicateKey } = require('../../backend/dist/models/Thesis.js');
const { seedBootstrapAdmin } = require('./auth/bootstrapAdmin');
const { assertAuthSecret } = require('./auth/token');
const { resolveTrustProxy } = require('./config/trustProxy');
const { buildCorsOptions } = require('./middleware/cors');
const { errorHandler } = require('./middleware/errorHandler');
const { initializeThesisIndexes } = require('./models/thesisIndexes');
const authRoutes = require('./routes/auth');
const thesisRoutes = require('./routes/theses');

const app = express();
const port = Number(process.env.PORT) || 3000;

// A live probe of the production Render deployment (https://thesis-repository.onrender.com)
// observed three X-Forwarded-For hops in front of Express: the real client IP, the
// Cloudflare edge, and Render's internal hop. With the verified hop count (3) Express
// resolves req.ip to the first untrusted address (the real client IP when 3 proxy hops
// precede the app) and ignores client-supplied spoofed prefixes. Numeric values are
// coerced so express-rate-limit always receives a number.
// TRUST_PROXY=true is rejected because trusting every proxy would allow X-Forwarded-For
// spoofing.
app.set('trust proxy', resolveTrustProxy(process.env.TRUST_PROXY));
app.use(cors(buildCorsOptions(process.env.ALLOWED_ORIGINS)));
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/theses', thesisRoutes);

app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

app.use(errorHandler);

const startServer = async () => {
  try {
    assertAuthSecret();

    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    try {
      await initializeThesisIndexes({ Thesis, buildDuplicateKey });
    } catch (error) {
      console.warn('Thesis index initialization skipped:', error.message);
    }

    const bootstrap = await seedBootstrapAdmin();

    if (bootstrap.created) {
      console.log('Bootstrap admin created in MongoDB');
    } else if (bootstrap.skipped) {
      console.log(
        'Skipping admin bootstrap: set ADMIN_EMAIL and ADMIN_PASSWORD in .env to seed the first administrator.'
      );
    } else {
      console.log('AdminUser collection already has an administrator');
    }

    const server = app.listen(port, () => console.log(`API running on port ${port}`));

    let isShuttingDown = false;

    const shutdown = async (signal) => {
      if (isShuttingDown) {
        console.log(`${signal} received, shutdown already in progress`);
        return;
      }

      isShuttingDown = true;
      console.log(`${signal} received, shutting down gracefully`);

      const forceExit = setTimeout(() => process.exit(1), 10000);
      forceExit.unref();

      server.close((err) => {
        if (err) {
          console.error('Error while closing the HTTP server:', err.message);
          clearTimeout(forceExit);
          process.exit(1);
          return;
        }

        mongoose
          .disconnect()
          .catch(() => undefined)
          .finally(() => {
            clearTimeout(forceExit);
            process.exit(0);
          });
      });

      if (typeof server.closeIdleConnections === 'function') {
        server.closeIdleConnections();
      }
    };

    process.on('SIGINT', () => void shutdown('SIGINT'));
    process.on('SIGTERM', () => void shutdown('SIGTERM'));
  } catch (error) {
    console.error('API startup failed:', error.message);
    process.exit(1);
  }
};

startServer();

module.exports = app;
