import { getSignedUrl } from './src/utils/storage';
import dotenv from 'dotenv';
dotenv.config();

async function run() {
  const url = await getSignedUrl('checkins', 'd441f002-5868-405b-a191-54e185429f0a/checkins/bea9c7ff-2ee0-4e9a-9c6f-e94a888f1fdc/ffe42101-3d23-4a6a-9f7d-c9466c0f6083.jpg', 60);
  console.log('Signed URL:', url);
  
  const fetch = require('node-fetch');
  const res = await fetch(url);
  console.log('Fetch status:', res.status);
  
  if (!res.ok) {
    const text = await res.text();
    console.log('Error body:', text);
  }
}
run();
