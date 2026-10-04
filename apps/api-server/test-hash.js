const bcrypt = require('bcryptjs');
const hash = '$2b$10$LJ.gGbfws.yLrWpqWSczYOQhS1QqXhzCOuarhogajRrSp5VBMm0pi';

async function check() {
  const passwords = ['123', 'password123', 'admin', 'admin123', 'password'];
  for (const p of passwords) {
    if (await bcrypt.compare(p, hash)) {
      console.log('Match found:', p);
      return;
    }
  }
  console.log('No match');
}
check();
