const test = require('node:test');
const assert = require('node:assert/strict');

class Dexie {
    constructor() {
        this.tables = new Map();
        this.schemas = [];
    }
    version() {
        this.currentVersion = arguments[0];
        return this;
    }
    stores(schema) {
        this.schemas.push({ version: this.currentVersion, schema });
        return this;
    }
    table(name) {
        if (!this.tables.has(name)) {
            this.tables.set(name, new MemoryTable());
        }
        return this.tables.get(name);
    }
    async transaction(_mode, _table, callback) {
        await callback();
    }
}

class MemoryTable {
    constructor() {
        this.records = [];
    }
    async get([positionID, matchID]) {
        return this.records.find((record) => record.positionID === positionID && record.matchID === matchID);
    }
    async add(record) {
        this.records.push(record);
        return this.records.length;
    }
    async update([positionID, matchID], changes) {
        const record = this.records.find((item) => item.positionID === positionID && item.matchID === matchID);
        if (!record) return 0;
        Object.assign(record, changes);
        return 1;
    }
    async delete([positionID, matchID]) {
        this.records = this.records.filter((record) => record.positionID !== positionID || record.matchID !== matchID);
    }
    async toArray() {
        return [...this.records];
    }
    async bulkPut(records) {
        for (const record of records) {
            const existingIndex = this.records.findIndex((item) =>
                item.positionID === record.positionID && item.matchID === record.matchID
            );
            if (existingIndex >= 0) {
                this.records[existingIndex] = record;
            } else {
                this.records.push(record);
            }
        }
    }
}

global.Dexie = Dexie;

const { BlunderStore, formatPositionEntries } = require('../src/BlunderStore.js');

test('formats each unique position and match ID pair', () => {
    assert.equal(
        formatPositionEntries([
            { positionID: '4HPwATDgc/ABMA', matchID: 'cAnuAAAAAAAE' },
            { positionID: 'yPPgATDgc+EBUA', matchID: 'cAnnAAAAAAAE' },
            { positionID: '4HPwATDgc/ABMA', matchID: 'cAnuAAAAAAAE' }
        ]),
        '4HPwATDgc/ABMA:cAnuAAAAAAAE\nyPPgATDgc+EBUA:cAnnAAAAAAAE\n'
    );
});

test('omits incomplete position entries', () => {
    assert.equal(
        formatPositionEntries([
            { positionID: 'position', matchID: null },
            { positionID: '', matchID: 'match' },
            { positionID: ' position ', matchID: ' match ' }
        ]),
        'position:match\n'
    );
});

test('stores cube and checker blunders separately in the existing IndexedDB store', async () => {
    const store = new BlunderStore();
    const positionID = 'position';
    const matchID = 'match';

    await store.addBlunder({ positionID, matchID, moves: [] });
    await store.addBlunder({ positionID, matchID, type: 'cube', moves: [] });

    assert.equal(store.blunders.records.length, 2);
    assert.equal(store.schemas.length, 1);
    assert.equal(store.schemas[0].version, 2);
    assert.equal(store.schemas[0].schema.blunders, '[positionID+matchID], level');
    assert.equal(store.schemas[0].schema.cubeBlunders, undefined);

    const storedBlunders = await store.getAllStoredBlunders();
    assert.deepEqual(storedBlunders.map((blunder) => [blunder.type, blunder.matchID]), [
        ['move', matchID],
        ['cube', matchID]
    ]);
    assert.equal(storedBlunders[1].storageMatchID, `cube:${matchID}`);

    await store.updateBlunder([positionID, storedBlunders[1].storageMatchID], { level: 1 });
    assert.equal(store.blunders.records[1].level, 1);
    assert.equal(await store.deleteBlunder([positionID, storedBlunders[1].storageMatchID]), true);
    assert.equal((await store.getAllBlunders()).length, 1);
});

test('shows the number of sample blunders downloaded and updated', async () => {
    const previousGlobals = {
        alert: global.alert,
        document: global.document,
        fetch: global.fetch,
        fetchBlundersFromStore: global.fetchBlundersFromStore,
        repoName: global.repoName,
        repoOwner: global.repoOwner,
        window: global.window
    };

    let message;
    let refreshCount = 0;
    global.alert = (alertMessage) => { message = alertMessage; };
    global.document = {
        getElementById(id) {
            if (id === 'resetBlunderPerformance') {
                return { checked: false };
            }
            return null;
        }
    };
    global.window = {
        atob,
        showMessage: async (dialogMessage) => { message = dialogMessage; }
    };
    global.repoOwner = 'modiholodri';
    global.repoName = 'backgammon-roll-recall';
    global.fetchBlundersFromStore = () => { refreshCount += 1; };
    global.fetch = async () => ({
        ok: true,
        json: async () => ({
            content: Buffer.from(JSON.stringify([
                { positionID: 'position-1', matchID: 'match-1', moves: [] },
                { positionID: 'position-2', matchID: 'match-2', moves: [] }
            ])).toString('base64')
        })
    });

    try {
        const store = new BlunderStore();
        const count = await store.downloadSampleBlunders();

        assert.equal(count, 2);
        assert.equal(refreshCount, 1);
        assert.equal(message, 'Downloaded and updated 2 sample blunders.');
    } finally {
        for (const [name, value] of Object.entries(previousGlobals)) {
            if (value === undefined) {
                delete global[name];
            } else {
                global[name] = value;
            }
        }
    }
});
