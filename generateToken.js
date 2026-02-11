const jwt = require('jsonwebtoken');

const token = jwt.sign(
  { userId: '11111111-1111-1111-1111-111111111111', role: 'pilgrim' },
  'magh_mela_2026_super_secret_key_change_this_in_production',
  { expiresIn: '7d' }
);

console.log(token);
