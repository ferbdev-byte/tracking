const { Client } = require('pg');

const client = new Client({
  connectionString: "postgresql://postgres.xeetniywuqndwmuprvck:Cuong01233141499%40@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true",
  ssl: { rejectUnauthorized: false }
});

async function main() {
  try {
    console.log('Connecting via pg to 6543 with rejectUnauthorized: false...');
    await client.connect();
    const res = await client.query('SELECT 1 as result');
    console.log('6543 SUCCESS:', res.rows);
    await client.end();
  } catch (err) {
    console.error('6543 ERROR:', err.message, err.code);
  }
}

main();
