const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true, select: false },
  sessionVersion: { type: Number, default: 0 },
  recoveryDigest: { type: String, select: false },
  role: { type: String, enum: ['USER', 'ADMIN'], default: 'USER' },
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
