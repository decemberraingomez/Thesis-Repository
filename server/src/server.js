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
const { errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/auth');
const thesisRoutes = require('./routes/theses');

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(
  cors({
    origin: true,
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/theses', thesisRoutes);

app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

app.use(errorHandler);

const backfillThesisDuplicateKeys = async () => {
  const missing = await Thesis.find({
    $or: [{ duplicateKey: { $exists: false } }, { duplicateKey: null }, { duplicateKey: '' }],
  }).select('_id title authors year');
  let updated = 0;

  for (const thesis of missing) {
    try {
      const duplicateKey = buildDuplicateKey(thesis);
      const conflict = await Thesis.exists({ duplicateKey, _id: { $ne: thesis._id } });

      if (conflict) {
        continue;
      }

      await Thesis.updateOne({ _id: thesis._id }, { $set: { duplicateKey } });
      updated += 1;
    } catch (error) {
      console.warn('Skipping duplicate-key backfill for one thesis:', error.message);
    }
  }

  if (updated > 0) {
    console.log(`Backfilled duplicate keys for ${updated} theses`);
  }
};

const startServer = async () => {
  try {
    assertAuthSecret();

    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    try {
      await backfillThesisDuplicateKeys();
      await Thesis.syncIndexes();
      console.log('Thesis indexes synchronized');
    } catch (error) {
      console.warn('Thesis index sync skipped:', error.message);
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
