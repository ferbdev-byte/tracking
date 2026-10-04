const assert = require('assert');

// Mock Expo Location
let isTaskRunning = false;
let startCount = 0;
let stopCount = 0;

const Location = {
  hasStartedLocationUpdatesAsync: async (task) => {
    // Simulate delay
    await new Promise(r => setTimeout(r, 10));
    return isTaskRunning;
  },
  startLocationUpdatesAsync: async (task, options) => {
    // Simulate start delay
    await new Promise(r => setTimeout(r, 50));
    isTaskRunning = true;
    startCount++;
  },
  stopLocationUpdatesAsync: async (task) => {
    // Simulate stop delay
    await new Promise(r => setTimeout(r, 20));
    isTaskRunning = false;
    stopCount++;
  }
};

// --- BEFORE MUTEX (The Bug) ---
async function startBug() {
  const isRunning = await Location.hasStartedLocationUpdatesAsync();
  if (isRunning) return;
  await Location.startLocationUpdatesAsync();
}
async function stopBug() {
  const isRunning = await Location.hasStartedLocationUpdatesAsync();
  if (!isRunning) return;
  await Location.stopLocationUpdatesAsync();
}

// --- AFTER MUTEX (The Fix) ---
let bgMutex = Promise.resolve();
async function startFix() {
  let release;
  const lock = new Promise(r => release = r);
  const prev = bgMutex;
  bgMutex = prev.then(() => lock);

  await prev;
  try {
    const isRunning = await Location.hasStartedLocationUpdatesAsync();
    if (!isRunning) await Location.startLocationUpdatesAsync();
  } finally {
    release();
  }
}
async function stopFix() {
  let release;
  const lock = new Promise(r => release = r);
  const prev = bgMutex;
  bgMutex = prev.then(() => lock);

  await prev;
  try {
    const isRunning = await Location.hasStartedLocationUpdatesAsync();
    if (isRunning) await Location.stopLocationUpdatesAsync();
  } finally {
    release();
  }
}

async function runTest() {
  // TEST BUG
  isTaskRunning = false;
  startCount = 0; stopCount = 0;
  
  startBug(); // Fire and forget
  stopBug(); // Fire and forget immediately
  
  await new Promise(r => setTimeout(r, 200));
  console.log('BUG RESULT: isTaskRunning =', isTaskRunning, 'startCount =', startCount, 'stopCount =', stopCount);
  // Expected BUG result: isTaskRunning = true (Zombie task)

  // TEST FIX
  isTaskRunning = false;
  startCount = 0; stopCount = 0;
  
  startFix();
  stopFix();
  
  await new Promise(r => setTimeout(r, 200));
  console.log('FIX RESULT: isTaskRunning =', isTaskRunning, 'startCount =', startCount, 'stopCount =', stopCount);
  // Expected FIX result: isTaskRunning = false
}

runTest();
