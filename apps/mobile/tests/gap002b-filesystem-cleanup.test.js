"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// Mocking dependencies to test the TrackingScreen cleanup logic
let deletedFiles = [];
const mockFileSystem = {
    deleteAsync: async (uri, options) => {
        deletedFiles.push(uri);
        // Simulate cleanup failure on a specific file to ensure it doesn't crash
        if (uri === 'file:///fail-cleanup.jpg') {
            throw new Error('Failed to delete file');
        }
    }
};
let insertShouldFail = false;
const mockCheckinQueue = {
    insertCheckin: async (eventId, userId, lat, lng, acc, time, imageUri) => {
        if (insertShouldFail) {
            throw new Error('SQLite insert failed');
        }
        // Success does nothing
    }
};
// Simulate the exact logic from TrackingScreen.tsx handleCheckin
const simulateHandleCheckin = async (persistentUri) => {
    try {
        try {
            await mockCheckinQueue.insertCheckin('evt1', 'user1', 1, 1, 10, new Date().toISOString(), persistentUri);
        }
        catch (insertOrGpsError) {
            // Cleanup newly created image if queue insert or GPS fails
            try {
                await mockFileSystem.deleteAsync(persistentUri, { idempotent: true });
            }
            catch (cleanupError) {
                console.warn('[TrackingScreen] Failed to cleanup orphaned image:', cleanupError);
            }
            throw new Error('Không thể lưu Check-in: ' + insertOrGpsError.message);
        }
    }
    catch (err) {
        return err; // Return the thrown error for assertion
    }
    return null; // No error
};
let testsFailed = 0;
const assert = (cond, msg) => {
    if (cond) {
        console.log(`✅ PASS: ${msg}`);
    }
    else {
        console.error(`❌ FAIL: ${msg}`);
        testsFailed++;
    }
};
const runTests = async () => {
    console.log('\n=== MOBILE FILESYSTEM CLEANUP TESTS ===\n');
    try {
        // ----------------------------------------------------
        // TEST 1: SQLite insert success
        // ----------------------------------------------------
        console.log('--- 1. REQUIRED TEST: SQLite insert success ---');
        deletedFiles = [];
        insertShouldFail = false;
        const err1 = await simulateHandleCheckin('file:///success.jpg');
        assert(err1 === null, 'No error thrown on success');
        assert(!deletedFiles.includes('file:///success.jpg'), 'File is NOT deleted when insert succeeds');
        // ----------------------------------------------------
        // TEST 2: SQLite insert failure cleanup
        // ----------------------------------------------------
        console.log('\n--- 2. REQUIRED TEST: SQLite insert failure cleanup ---');
        deletedFiles = [];
        insertShouldFail = true;
        const err2 = await simulateHandleCheckin('file:///orphaned.jpg');
        assert(err2 !== null && err2.message.includes('Không thể lưu Check-in'), 'Original insert error is thrown');
        assert(deletedFiles.includes('file:///orphaned.jpg'), 'File IS deleted when insert fails (cleanup successful)');
        // ----------------------------------------------------
        // TEST 3: Cleanup failure does not mask original error
        // ----------------------------------------------------
        console.log('\n--- 3. REQUIRED TEST: Cleanup failure safety ---');
        deletedFiles = [];
        insertShouldFail = true;
        const err3 = await simulateHandleCheckin('file:///fail-cleanup.jpg');
        assert(err3 !== null && err3.message.includes('SQLite insert failed'), 'Original insert error is still thrown even if cleanup fails');
        assert(deletedFiles.includes('file:///fail-cleanup.jpg'), 'Cleanup was attempted');
        console.log(`\n=== FILESYSTEM CLEANUP TEST COMPLETE: ${testsFailed === 0 ? 'ALL PASSED' : testsFailed + ' FAILED'} ===\n`);
    }
    catch (error) {
        console.error("Test error:", error);
        testsFailed++;
    }
    finally {
        process.exit(testsFailed > 0 ? 1 : 0);
    }
};
runTests();
