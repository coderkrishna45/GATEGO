const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const User = require('./user.model');
const { createRateLimiter } = require('./rate-limit');
const { fail } = require('../../utils/http');

const loginAttempts = createRateLimiter({ limit: 20, windowMs: 15 * 60 * 1000 });
const registerAttempts = createRateLimiter({ limit: 8, windowMs: 60 * 60 * 1000 });

function enforceLimit(res, result) {
  if (!result.limited) return;
  res.set('Retry-After', String(result.retryAfterSeconds));
  throw fail(429, 'Too many attempts. Try again later.');
}

const credentials = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z.string().min(8).refine((value) => Buffer.byteLength(value) <= 72),
});
const registration = credentials.extend({ name: z.string().trim().min(1).max(100) });
const options = { issuer: 'gatego', audience: 'gatego-web' };

function secret() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw fail(503, 'JWT authentication is not configured');
  }
  return process.env.JWT_SECRET;
}

function profile(user) {
  return { id: String(user._id), name: user.name, email: user.email, role: user.role };
}

function session(user, key) {
  const token = jwt.sign({}, key, { ...options, subject: String(user._id), expiresIn: '8h', algorithm: 'HS256' });
  return { user: profile(user), token };
}

async function protect(req, res, next) {
  const token = req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) throw fail(401, 'Sign in to continue');
  const key = secret();
  let id;
  try {
    id = jwt.verify(token, key, { ...options, algorithms: ['HS256'] }).sub;
  } catch {
    throw fail(401, 'Your session has expired or is invalid');
  }
  req.user = await User.findById(id);
  if (!req.user) throw fail(401, 'Your account is unavailable');
  next();
}

function adminOnly(req, res, next) {
  if (req.user?.role !== 'ADMIN') throw fail(403, 'Admin access required');
  next();
}

const router = express.Router();

router.post('/register', async (req, res) => {
  enforceLimit(res, registerAttempts.hit(req.ip));
  const key = secret();
  const input = registration.parse(req.body);
  const password = await bcrypt.hash(input.password, 12);
  let user;
  try {
    user = await User.create({ ...input, password });
  } catch (error) {
    if (error.code === 11000) throw fail(409, 'An account already uses this email');
    throw error;
  }
  res.status(201).json({ success: true, data: session(user, key) });
});

router.post('/login', async (req, res) => {
  enforceLimit(res, loginAttempts.hit(req.ip));
  const key = secret();
  const input = credentials.parse(req.body);
  const user = await User.findOne({ email: input.email }).select('+password');
  if (!user || !await bcrypt.compare(input.password, user.password)) {
    throw fail(401, 'Incorrect email or password');
  }
  res.json({ success: true, data: session(user, key) });
});

router.get('/me', protect, (req, res) => res.json({ success: true, data: profile(req.user) }));

module.exports = { router, protect, adminOnly };
