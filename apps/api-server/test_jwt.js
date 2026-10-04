const jwt = require('jsonwebtoken');
const token = jwt.sign({ id: 'admin-1', role: 'ADMIN', username: 'admin' }, 'super_secret_jwt_key_123', { expiresIn: '1h' });
console.log(token);
