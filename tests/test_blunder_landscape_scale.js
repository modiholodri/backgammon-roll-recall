const test = require('node:test');
const assert = require('node:assert/strict');

const Blunder = require('../src/Blunder.js');

test('shows the ego bruising scale in the landscape element', () => {
    const elements = {
        performanceMessage: { innerHTML: '' },
        landscapeEgoBruisingScale: { textContent: '', style: {} },
        timesAsked: { textContent: '' },
        questionLevel: { textContent: '' }
    };
    const previousDocument = global.document;
    global.document = {
        getElementById(id) {
            return elements[id];
        }
    };

    try {
        const blunder = new Blunder({
            timesAsked: 2,
            totalLostEquity: 0.02,
            level: 3
        });
        blunder.showStatistics();

        assert.equal(elements.landscapeEgoBruisingScale.textContent, 'Advanced');
    } finally {
        global.document = previousDocument;
    }
});
