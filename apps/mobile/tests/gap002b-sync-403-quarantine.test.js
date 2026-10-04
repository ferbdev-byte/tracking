"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const ASYNC_STORAGE_FILE = path_1.default.join(__dirname, 'mock_async_storage_403.json');
const DB_FILE = path_1.default.join(__dirname, 'tracking_403.db');
let asyncStorageData = {};
const loadAsyncStorage = () => {
    if (fs_1.default.existsSync(ASYNC_STORAGE_FILE)) {
        asyncStorageData = JSON.parse(fs_1.default.readFileSync(ASYNC_STORAGE_FILE, 'utf8'));
    }
};
const saveAsyncStorage = () => fs_1.default.writeFileSync(ASYNC_STORAGE_FILE, JSON.stringify(asyncStorageData));
const cleanup = () => {
    if (currentDb) {
        try {
            currentDb.exec("DELETE FROM checkins;");
        }
        catch (e) { }
    }
    if (fs_1.default.existsSync(ASYNC_STORAGE_FILE))
        fs_1.default.unlinkSync(ASYNC_STORAGE_FILE);
    asyncStorageData = {};
    global.deletedFiles = [];
};
// MOCK SETUP
const mockAsyncStorage = {
    getItem: async (k) => asyncStorageData[k] || null,
    setItem: async (k, v) => { asyncStorageData[k] = v; saveAsyncStorage(); },
    removeItem: async (k) => { delete asyncStorageData[k]; saveAsyncStorage(); }
};
let currentDb = null;
const mockSQLite = {
    openDatabaseAsync: async (name) => {
        if (!currentDb)
            currentDb = new better_sqlite3_1.default(DB_FILE);
        return {
            execAsync: async (sql) => {
                if (!currentDb)
                    currentDb = new better_sqlite3_1.default(DB_FILE);
                currentDb.exec(sql);
            },
            prepareAsync: async (sql) => {
                if (!currentDb)
                    currentDb = new better_sqlite3_1.default(DB_FILE);
                const stmt = currentDb.prepare(sql);
                return {
                    executeAsync: async (params = []) => { stmt.run(...params); },
                    finalizeAsync: async () => { }
                };
            },
            getAllAsync: async (sql, params = []) => {
                if (!currentDb)
                    currentDb = new better_sqlite3_1.default(DB_FILE);
                return currentDb.prepare(sql).all(...params);
            }
        };
    }
};
const mockFileSystem = {
    deleteAsync: async (uri) => {
        global.deletedFiles.push(uri);
    }
};
// OVERRIDE REQUIRE CACHE
const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id) {
    if (id === '@react-native-async-storage/async-storage')
        return mockAsyncStorage;
    if (id === 'expo-sqlite')
        return mockSQLite;
    if (id === 'expo-file-system/legacy')
        return mockFileSystem;
    if (id === 'expo-location')
        return {};
    if (id === 'expo-task-manager')
        return { defineTask: () => { } };
    if (id === 'react-native')
        return { Platform: { OS: 'ios' } };
    if (id === 'expo-constants')
        return { executionEnvironment: 'bare', default: { executionEnvironment: 'bare' } };
    if (id === 'axios')
        return {
            post: async (url, data) => {
                // Simulate different responses based on eventId inside FormData
                // FormData is mocked if it's sent from SyncService
                let eventId = '';
                if (data && data._parts) {
                    const eventIdPart = data._parts.find((p) => p[0] === 'eventId');
                    if (eventIdPart)
                        eventId = eventIdPart[1];
                }
                global.networkRequests.push({ url, eventId });
                if (eventId === 'chk-403') {
                    const error = new Error('Forbidden');
                    error.response = { status: 403 };
                    throw error;
                }
                if (eventId === 'chk-network') {
                    throw new Error('Network error');
                }
                return { status: 200 };
            }
        };
    return originalRequire.apply(this, arguments);
};
// mock FormData for Node environment
global.FormData = class FormData {
    _parts = [];
    append(k, v) { this._parts.push([k, v]); }
};
// NOW IMPORT MODULES
const CheckinQueue_1 = require("../src/services/CheckinQueue");
const SyncService_1 = require("../src/services/SyncService");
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
    console.log('\n=== MOBILE 403 SYNC QUARANTINE TESTS ===\n');
    try {
        // ----------------------------------------------------
        // TEST 1: 403 quarantine & isolation
        // ----------------------------------------------------
        console.log('--- 1. REQUIRED TEST: 403 quarantine and isolation ---');
        // Init DB structure
        currentDb = new better_sqlite3_1.default(DB_FILE);
        await (0, CheckinQueue_1.initCheckinDatabase)();
        cleanup();
        global.networkRequests = [];
        global.deletedFiles = [];
        // User A login
        await mockAsyncStorage.setItem('auth_token', 'tokenA');
        await mockAsyncStorage.setItem('user', JSON.stringify({ id: 'userA' }));
        // Create offline events with photos
        await (0, CheckinQueue_1.insertCheckin)('chk-403', 'userA', 1, 1, 10, new Date().toISOString(), 'file:///403.jpg');
        await (0, CheckinQueue_1.insertCheckin)('chk-success', 'userA', 1, 1, 10, new Date().toISOString(), 'file:///success.jpg');
        await (0, CheckinQueue_1.insertCheckin)('chk-network', 'userA', 1, 1, 10, new Date().toISOString(), 'file:///network.jpg');
        // Run sync
        await (0, SyncService_1.syncCheckins)('userA');
        // Verify 403 quarantine (synced = -1) and image kept
        const chk403 = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-403'").get();
        assert(chk403.synced === -1, '403 record is quarantined (synced = -1)');
        assert(!global.deletedFiles.includes('file:///403.jpg'), '403 local image is NOT deleted');
        // Verify success (synced = 1) and image deleted
        const chkSuccess = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-success'").get();
        assert(chkSuccess.synced === 1, 'Success record is marked synced (synced = 1)');
        assert(global.deletedFiles.includes('file:///success.jpg'), 'Success local image IS deleted');
        // Verify network error (synced = 0) and image kept
        const chkNetwork = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-network'").get();
        assert(chkNetwork.synced === 0, 'Network error record is retried later (synced = 0)');
        assert(!global.deletedFiles.includes('file:///network.jpg'), 'Network error local image is NOT deleted');
        // ----------------------------------------------------
        // TEST 2: Re-sync does not upload 403 again
        // ----------------------------------------------------
        console.log('\n--- 2. REQUIRED TEST: Re-sync behavior ---');
        global.networkRequests = [];
        await (0, SyncService_1.syncCheckins)('userA');
        // Check network requests - should only contain 'chk-network' since 403 and success are excluded
        const attemptedEvents = global.networkRequests.map((r) => r.eventId);
        assert(!attemptedEvents.includes('chk-403'), 'Quarantined 403 record is NOT uploaded again');
        assert(!attemptedEvents.includes('chk-success'), 'Synced record is NOT uploaded again');
        assert(attemptedEvents.includes('chk-network'), 'Network error record IS uploaded again');
        console.log(`\n=== 403 SYNC TEST COMPLETE: ${testsFailed === 0 ? 'ALL PASSED' : testsFailed + ' FAILED'} ===\n`);
    }
    catch (error) {
        console.error("Test error:", error);
        testsFailed++;
    }
    finally {
        if (currentDb) {
            currentDb.close();
        }
        if (fs_1.default.existsSync(DB_FILE))
            fs_1.default.unlinkSync(DB_FILE);
        process.exit(testsFailed > 0 ? 1 : 0);
    }
};
runTests();
