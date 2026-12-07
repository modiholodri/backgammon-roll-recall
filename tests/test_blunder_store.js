const test = require('node:test');
const assert = require('node:assert/strict');

class Dexie {
    constructor() {}
    version() {
        return this;
    }
    stores() {
        return this;
    }
    table() {
        return {};
    }
}

global.Dexie = Dexie;

const { formatPositionEntries } = require('../src/BlunderStore.js');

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
