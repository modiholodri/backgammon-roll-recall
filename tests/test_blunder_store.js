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
