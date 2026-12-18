require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./user.model');

async function main() {
  const [emailInput, target, ...extra] = process.argv.slice(2);
  const email = emailInput?.trim().toLowerCase();
  if (!email || extra.length || (target && target !== '--target')) throw new Error('Usage: npm run admin:promote -- email@example.com [--target]');
  const uri = target ? process.env.TARGET_MONGO_URI : process.env.MONGO_URI;
  if (!uri) throw new Error(`Set ${target ? 'TARGET_MONGO_URI' : 'MONGO_URI'} before promoting an account`);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 }).catch(() => { throw new Error('Cannot connect to the selected MongoDB'); });
  const result = await User.updateOne({ email }, { $set: { role: 'ADMIN' } });
  if (!result.matchedCount) throw new Error('Register the account before promoting it');
  console.log('Admin role assigned');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
