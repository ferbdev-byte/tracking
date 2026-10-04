const axios = require('axios');

const API_URL = 'http://localhost:4000/api/v1/location/batch';
const USER_ID = 'test-user-01';

// Base coordinates (Ho Chi Minh City)
let currentLat = 10.762622;
let currentLng = 106.660172;

async function sendLocation() {
  // Simulate movement (random drift)
  currentLat += (Math.random() - 0.5) * 0.001;
  currentLng += (Math.random() - 0.5) * 0.001;

  const payload = [
    {
      userId: USER_ID,
      latitude: currentLat,
      longitude: currentLng,
      deviceTime: new Date().toISOString(),
    }
  ];

  try {
    const res = await axios.post(API_URL, payload);
    console.log(`[${new Date().toLocaleTimeString()}] Location sent: ${currentLat.toFixed(6)}, ${currentLng.toFixed(6)} | Status: ${res.status}`);
  } catch (error) {
    console.error(`Error sending location: ${error.message}`);
  }
}

console.log(`Starting mock mobile client for User: ${USER_ID}`);
// Send location every 3 seconds
setInterval(sendLocation, 3000);
sendLocation();
