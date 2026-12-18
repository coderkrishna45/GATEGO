const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error('Database connection failed', error.code || error.name);
    throw new Error('Check MONGO_URI and the database network access settings');
  }
};

module.exports = connectDB;
