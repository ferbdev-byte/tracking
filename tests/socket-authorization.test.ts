import path from 'path';
process.chdir(path.join(__dirname, '../apps/api-server'));
require('../apps/api-server/tests/socket-authorization.test.ts');
