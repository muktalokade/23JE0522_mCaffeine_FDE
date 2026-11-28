require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');

const TEST_USERS = [
  { username: 'creator1', password: 'password123', roles: ['CREATOR'] },
  { username: 'creator2', password: 'password123', roles: ['CREATOR'] },
  { username: 'approver1', password: 'password123', roles: ['APPROVER'] },
  { username: 'lead1', password: 'password123', roles: ['CREATOR', 'APPROVER'] }
];

async function seed() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB for seeding...');

    for (const u of TEST_USERS) {
      const passwordHash = await bcrypt.hash(u.password, 10);
      await User.findOneAndUpdate(
        { username: u.username },
        { username: u.username, passwordHash, roles: u.roles },
        { upsert: true, new: true }
      );
      console.log(`Seeded user: ${u.username} (${u.roles.join(', ')})`);
    }

    console.log('Seeding complete!');
    process.exit(0);
  } catch (err) {
    console.error('Seeding error:', err);
    process.exit(1);
  }
}

seed();