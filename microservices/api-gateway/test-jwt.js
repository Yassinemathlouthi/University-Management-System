// Test JWT secret consistency
require('dotenv').config();
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-this-in-production-min-32-chars-12345678';

console.log('JWT_SECRET from process.env:', process.env.JWT_SECRET);
console.log('JWT_SECRET being used:', JWT_SECRET);
console.log('Are they equal?', process.env.JWT_SECRET === JWT_SECRET);

// Create a test token
const testPayload = { userId: 'test123', email: 'test@test.com', roles: ['student'] };
const token = jwt.sign(testPayload, JWT_SECRET, { expiresIn: '1h' });

console.log('\nGenerated token:', token.substring(0, 50) + '...');

// Try to verify it
try {
  const decoded = jwt.verify(token, JWT_SECRET);
  console.log('\n✅ Token verification SUCCESS');
  console.log('Decoded:', decoded);
} catch (error) {
  console.log('\n❌ Token verification FAILED:', error.message);
}
