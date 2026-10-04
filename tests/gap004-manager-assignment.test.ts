import path from 'path';
process.chdir(path.join(__dirname, '../apps/api-server'));
require('../apps/api-server/tests/gap004-manager-assignment.test.ts');
