const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, trim: true },
  passwordHash: { type: String, required: true },
  roles: {
    type: [String],
    enum: ['CREATOR', 'APPROVER'],
    required: true
  }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);