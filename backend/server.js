require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  credentials: true
}));
app.use(express.json());

let isConnected = false;
async function connectDB() {
  if (isConnected && mongoose.connection.readyState === 1) return;
  await mongoose.connect(process.env.MONGODB_URI);
  isConnected = true;
  console.log(`[${new Date().toISOString()}] Connected to MongoDB`);
}

app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error(`[${new Date().toISOString()}] MongoDB error:`, err.message);
    res.status(503).json({ error: 'Database connection failed.' });
  }
});

const authRoutes = require('./routes/auth');
app.use('/api/auth', authRoutes);

const poRoutes = require('./routes/pos');
app.use('/api/pos', poRoutes);

app.get('/health', async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) throw new Error('DB not connected');
    await mongoose.connection.db.admin().ping();
    res.status(200).json({ status: 'OK', database: 'connected', timestamp: new Date().toISOString() });
  } catch (err) {
    console.error(`[${new Date().toISOString()}] Health check failed:`, err.message);
    res.status(503).json({ status: 'ERROR', database: 'disconnected' });
  }
});

app.use((err, req, res, next) => {
  console.error(`[${new Date().toISOString()}] Error:`, err.message);
  res.status(err.status || 500).json({ error: err.publicMessage || 'Something went wrong.' });
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => console.log(`[${new Date().toISOString()}] Server running on port ${PORT}`));
}

module.exports = app;