const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function createBlunderStore({
    resetPerformance,
    records = [],
    importData = [],
    confirmSampleImport = false,
    sampleData = [],
    stubStats = true,
    blunderStoreVisible = false,
    showSaveFilePicker = true,
    saveFilePickerError = null,
}) {
    let exportedJSON = '';
    let exportedBlob = null;
    let fallbackDownload = null;
    let revokedObjectURL = null;
    let revocationCallback = null;
    let importedBlunders = [];
    let sampleFetchCount = 0;
    const table = {
        async toArray() {
            return records.map((record) => ({ ...record }));
        },
        async count() {
            return records.length;
        },
        orderBy(field) {
            return {
                async toArray() {
                    return records
                        .map((record) => ({ ...record }))
                        .sort((a, b) => Number(a[field]) - Number(b[field]));
                },
            };
        },
        async bulkPut(blunders) {
            importedBlunders = JSON.parse(JSON.stringify(blunders));
            records.push(...blunders.map((blunder) => ({ ...blunder })));
        },
        async delete(id) {
            const index = records.findIndex((record) => {
                return record.positionID === id[0] && record.matchID === id[1];
            });
            if (index === -1) {
                return;
            }
            records.splice(index, 1);
        },
        async clear() {
            records.length = 0;
        },
    };

    class FakeDexie {
        version() {
            return { stores() {} };
        }

        table() {
            return table;
        }

        async open() {}

        async transaction(_mode, _table, callback) {
            return callback();
        }
    }

    const statsElement = { innerHTML: '' };
    const blunderStoreElement = {
        classList: {
            contains(className) {
                return className === 'show' && blunderStoreVisible;
            },
        },
    };
    const browserWindow = {
        async confirm() {
            return confirmSampleImport;
        },
        atob(encoded) {
            return Buffer.from(encoded, 'base64').toString('binary');
        },
        setTimeout(callback) {
            revocationCallback = callback;
        },
        async showSaveFilePicker() {
            if (showSaveFilePicker === false) {
                return undefined;
            }
            if (saveFilePickerError) {
                throw saveFilePickerError;
            }
            return {
                async createWritable() {
                    return {
                        async write(content) {
                            exportedBlob = content;
                            exportedJSON = typeof content === 'string'
                                ? content
                                : await content.text();
                        },
                        async close() {},
                    };
                },
            };
        },
        async showOpenFilePicker() {
            return [{
                async getFile() {
                    return { async text() { return JSON.stringify(importData); } };
                },
            }];
        },
    };

    const context = vm.createContext({
        Dexie: FakeDexie,
        document: (() => {
            const dialogMessage = { textContent: '' };
            const confirmButton = { onclick: null };
            const cancelButton = { onclick: null };
            const dialog = {
                open: false,
                addEventListener() {},
                removeEventListener() {},
                close() { this.open = false; },
                showModal() {
                    this.open = true;
                    const result = typeof browserWindow.confirm === 'function'
                        ? browserWindow.confirm(dialogMessage.textContent)
                        : true;
                    if (result && typeof result.then === 'function') {
                        result.then((accepted) => {
                            if (accepted) {
                                confirmButton.onclick?.();
                            } else {
                                cancelButton.onclick?.();
                            }
                        });
                        return;
                    }
                    if (result) {
                        confirmButton.onclick?.();
                    } else {
                        cancelButton.onclick?.();
                    }
                },
            };

            return {
                getElementById(id) {
                    if (id === 'blunderStore') {
                        return blunderStoreElement;
                    }
                    if (id === 'blunderStoreStatistics') {
                        return statsElement;
                    }
                    if (id === 'confirmationPrompt') {
                        return dialog;
                    }
                    if (id === 'confirmationPromptText') {
                        return dialogMessage;
                    }
                    if (id === 'confirmationPromptConfirm') {
                        return confirmButton;
                    }
                    if (id === 'confirmationPromptCancel') {
                        return cancelButton;
                    }
                    assert.equal(id, 'resetBlunderPerformance');
                    return { checked: resetPerformance };
                },
                createElement(tagName) {
                    assert.equal(tagName, 'a');
                    return {
                        href: '',
                        download: '',
                        rel: '',
                        click() {
                            fallbackDownload = { href: this.href, download: this.download, rel: this.rel };
                        },
                    };
                },
                body: {
                    appendChild() {},
                    removeChild() {},
                },
            };
        })(),
        window: browserWindow,
        fetch: async (url) => {
            sampleFetchCount++;
            assert.equal(
                url,
                'https://api.github.com/repos/modiholodri/backgammon-roll-recall/contents/SampleBlunders.json'
            );
            const content = Buffer.from(JSON.stringify(sampleData), 'binary').toString('base64');
            return { ok: true, async json() { return { content }; } };
        },
        repoOwner: 'modiholodri',
        repoName: 'backgammon-roll-recall',
        fetchBlundersFromStore() {},
        marked: { parse(markdown) { return markdown; } },
        console: { log() {}, error() {}, warn() {} },
        Blob,
        URL: class {
            static createObjectURL() {
                return 'blob:test';
            }
            static revokeObjectURL(url) {
                revokedObjectURL = url;
            }
        },
    });
    context.globalThis = context;

    const supportingFunctionsSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'SupportingFunctions.js'), 'utf8');
    vm.runInContext(supportingFunctionsSource, context, { filename: 'SupportingFunctions.js' });
    const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'BlunderStore.js'), 'utf8');
    vm.runInContext(source, context, { filename: 'BlunderStore.js' });
    const store = vm.runInContext('blunderStore', context);
    if (stubStats) {
        store.updateLevelStats = async () => {};
    }

    return {
        store,
        context,
        getExportedBlunders: () => JSON.parse(exportedJSON),
        getExportedBlob: () => exportedBlob,
        getFallbackDownload: () => fallbackDownload,
        getRevocationCallback: () => revocationCallback,
        getRevokedObjectURL: () => revokedObjectURL,
        getImportedBlunders: () => importedBlunders,
        getSampleFetchCount: () => sampleFetchCount,
    };
}

test('sample blunders are downloaded and imported after confirmation when the store is empty', async () => {
    const sampleBlunder = { positionID: 'sample-position', matchID: 'sample-match', moves: [] };
    const harness = createBlunderStore({
        resetPerformance: false,
        sampleData: [sampleBlunder],
    });

    await new Promise((resolve) => setImmediate(resolve));
    harness.context.window.confirm = async () => true;
    const result = await harness.store.importSampleBlundersIfEmpty();

    assert.equal(result, 1);
    assert.equal(harness.getSampleFetchCount(), 1);
    assert.deepEqual(harness.getImportedBlunders(), [sampleBlunder]);
});

test('download sample blunders imports the sample data without confirmation', async () => {
    const sampleBlunder = { positionID: 'sample-position', matchID: 'sample-match', moves: [] };
    const harness = createBlunderStore({
        resetPerformance: false,
        sampleData: [sampleBlunder],
    });

    const result = await harness.store.downloadSampleBlunders();

    assert.equal(result, 1);
    assert.equal(harness.getSampleFetchCount(), 1);
    assert.deepEqual(harness.getImportedBlunders(), [sampleBlunder]);
});

test('delete indubitable blunders prompts for each candidate and keeps only the questionable ones', async () => {
    const prompts = [];
    const records = [
        { positionID: 'safe1', matchID: 'm1', moves: [{ lostEquityValue: 0.025 }, { lostEquityValue: 0.050 }] },
        { positionID: 'safe2', matchID: 'm2', moves: [{ lostEquityValue: 0.090 }] },
        { positionID: 'bad', matchID: 'm3', moves: [{ lostEquityValue: 0.120 }, { lostEquityValue: 0.200 }] },
    ];
    const harness = createBlunderStore({ resetPerformance: false, records });
    harness.context.document.getElementById = (id) => {
        if (id === 'doubtfulLostEquity') {
            return { value: '0.100' };
        }
        if (id === 'blunderStoreStatistics') {
            return { innerHTML: '' };
        }
        return { checked: false };
    };
    harness.context.window.confirm = (message) => {
        prompts.push(message);
        return true;
    };

    const deletedCount = await harness.store.deleteIndubitableBlunders();

    assert.equal(deletedCount, 2);
    assert.deepEqual(prompts.map((message) => message.includes('Maximum lost equity: 0.050') || message.includes('Maximum lost equity: 0.090')), [true, true]);
    assert.deepEqual(await harness.store.blunders.toArray(), [{ positionID: 'bad', matchID: 'm3', moves: [{ lostEquityValue: 0.120 }, { lostEquityValue: 0.200 }] }]);
});

test('blunder store statistics refresh even while the section is open', async () => {
    const records = [
        { positionID: 'l1', matchID: 'm1', level: 1, timesAsked: 3, totalLostEquity: 0.03 },
        { positionID: 'l2', matchID: 'm2', level: 2, timesAsked: 5, totalLostEquity: 0.10 },
        { positionID: 'unasked', matchID: 'm3', level: 0, timesAsked: 0, totalLostEquity: 99 },
    ];
    const harness = createBlunderStore({
        resetPerformance: false,
        records,
        stubStats: false,
        blunderStoreVisible: true,
    });

    await harness.store.updateLevelStats();

    assert.match(harness.context.document.getElementById('blunderStoreStatistics').innerHTML, /\|1\|1\|/);
    assert.match(harness.context.document.getElementById('blunderStoreStatistics').innerHTML, /\|2\|1\|/);
    assert.match(harness.context.document.getElementById('blunderStoreStatistics').innerHTML, /\|∑\|3\|/);
    assert.match(harness.context.document.getElementById('blunderStoreStatistics').innerHTML, /\|Total Asked\|8\|/);
    assert.match(harness.context.document.getElementById('blunderStoreStatistics').innerHTML, /\|Average Level\|1\.00\|/);
    assert.match(harness.context.document.getElementById('blunderStoreStatistics').innerHTML, /\|PR\|8\.1\|/);
    assert.match(harness.context.document.getElementById('blunderStoreStatistics').innerHTML, /\|ER\|16\.3\|/);
    assert.match(harness.context.document.getElementById('blunderStoreStatistics').innerHTML, /\|Ego Bruising Scale\|Intermediate\|/);
});

test('sample blunders are not downloaded when the store already has data', async () => {
    const harness = createBlunderStore({
        resetPerformance: false,
        records: [{ positionID: 'existing', matchID: 'match' }],
        confirmSampleImport: true,
        sampleData: [{ positionID: 'sample', matchID: 'match' }],
    });

    assert.equal(await harness.store.importSampleBlundersIfEmpty(), 0);
    assert.equal(harness.getSampleFetchCount(), 0);
    assert.deepEqual(harness.getImportedBlunders(), []);
});

test('sample blunders are not downloaded when import is declined', async () => {
    const harness = createBlunderStore({
        resetPerformance: false,
        confirmSampleImport: false,
        sampleData: [{ positionID: 'sample', matchID: 'match' }],
    });

    assert.equal(await harness.store.importSampleBlundersIfEmpty(), 0);
    assert.equal(harness.getSampleFetchCount(), 0);
    assert.deepEqual(harness.getImportedBlunders(), []);
});

test('import resets performance data when the option is checked', async () => {
    const blunder = {
        positionID: 'position',
        matchID: 'match',
        level: 4,
        timesAsked: 12,
        totalLostEquity: 0.36,
    };
    const harness = createBlunderStore({
        resetPerformance: true,
        importData: [blunder],
    });

    assert.equal(await harness.store.importJSON(), 1);
    assert.deepEqual(harness.getImportedBlunders(), [{
        ...blunder,
        level: 0,
        timesAsked: 0,
        totalLostEquity: 0,
    }]);
});

test('import preserves performance data when the option is unchecked', async () => {
    const blunder = {
        positionID: 'position',
        matchID: 'match',
        level: 4,
        timesAsked: 12,
        totalLostEquity: 0.36,
    };
    const harness = createBlunderStore({
        resetPerformance: false,
        importData: [blunder],
    });

    assert.equal(await harness.store.importJSON(), 1);
    assert.deepEqual(harness.getImportedBlunders(), [blunder]);
});

test('import preserves existing performance when the same blunder is imported again', async () => {
    const existingBlunder = {
        positionID: 'position',
        matchID: 'match',
        level: 5,
        timesAsked: 14,
        totalLostEquity: 0.72,
    };
    const incomingBlunder = {
        positionID: 'position',
        matchID: 'match',
        level: 2,
        timesAsked: 3,
        totalLostEquity: 0.12,
    };
    const harness = createBlunderStore({
        resetPerformance: false,
        records: [existingBlunder],
        importData: [incomingBlunder],
    });

    assert.equal(await harness.store.importJSON(), 1);
    assert.deepEqual(harness.getImportedBlunders(), [{
        ...incomingBlunder,
        level: existingBlunder.level,
        timesAsked: existingBlunder.timesAsked,
        totalLostEquity: existingBlunder.totalLostEquity,
    }]);
});

test('download sample blunders preserves existing performance when the same blunder is downloaded again', async () => {
    const existingBlunder = {
        positionID: 'sample-position',
        matchID: 'sample-match',
        level: 6,
        timesAsked: 18,
        totalLostEquity: 1.2,
    };
    const sampleBlunder = {
        positionID: 'sample-position',
        matchID: 'sample-match',
        level: 1,
        timesAsked: 2,
        totalLostEquity: 0.08,
    };
    const harness = createBlunderStore({
        resetPerformance: false,
        records: [existingBlunder],
        sampleData: [sampleBlunder],
    });

    assert.equal(await harness.store.downloadSampleBlunders(), 1);
    assert.deepEqual(harness.getImportedBlunders(), [{
        ...sampleBlunder,
        level: existingBlunder.level,
        timesAsked: existingBlunder.timesAsked,
        totalLostEquity: existingBlunder.totalLostEquity,
    }]);
});

test('export resets performance data without changing the stored blunder', async () => {
    const blunder = {
        positionID: 'position',
        matchID: 'match',
        level: 4,
        timesAsked: 12,
        totalLostEquity: 0.36,
    };
    const harness = createBlunderStore({
        resetPerformance: true,
        records: [blunder],
    });

    assert.equal(await harness.store.exportJSON(), true);
    assert.deepEqual(harness.getExportedBlunders(), [{
        ...blunder,
        level: 0,
        timesAsked: 0,
        totalLostEquity: 0,
    }]);
    assert.deepEqual(await harness.store.blunders.toArray(), [blunder]);
});

test('export preserves performance data when the option is unchecked', async () => {
    const blunder = {
        positionID: 'position',
        matchID: 'match',
        level: 4,
        timesAsked: 12,
        totalLostEquity: 0.36,
    };
    const harness = createBlunderStore({
        resetPerformance: false,
        records: [blunder],
    });

    assert.equal(await harness.store.exportJSON(), true);
    assert.deepEqual(harness.getExportedBlunders(), [blunder]);
    assert.equal(harness.getExportedBlob() instanceof Blob, true);
});

test('export fallback keeps the blob URL alive until the mobile download starts', async () => {
    const blunder = {
        positionID: 'position',
        matchID: 'match',
        level: 2,
        timesAsked: 3,
        totalLostEquity: 0.12,
    };
    const harness = createBlunderStore({
        resetPerformance: false,
        records: [blunder],
        showSaveFilePicker: false,
    });

    assert.equal(await harness.store.exportJSON(), true);
    assert.equal(harness.getRevokedObjectURL(), null);
    assert.deepEqual(harness.getFallbackDownload(), {
        href: 'blob:test',
        download: harness.getFallbackDownload().download,
        rel: 'noopener',
    });
    assert.match(harness.getFallbackDownload().download, /^blunders-\d{4}-\d{2}-\d{2}\.json$/);

    harness.getRevocationCallback()();
    assert.equal(harness.getRevokedObjectURL(), 'blob:test');
});

test('challenge ordering defaults to level', async () => {
    const harness = createBlunderStore({
        resetPerformance: false,
        records: [
            { positionID: 'higher', matchID: 'match', level: 3 },
            { positionID: 'lower', matchID: 'match', level: 1 },
        ],
    });

    const blunders = await harness.store.getAllBlunders();

    assert.deepEqual(blunders.map(({ positionID }) => positionID), ['lower', 'higher']);
});

test('performance challenge order prioritizes unasked and higher average lost equity', async () => {
    const harness = createBlunderStore({
        resetPerformance: false,
        records: [
            { positionID: 'good', matchID: 'match', level: 2, timesAsked: 4, totalLostEquity: 0.04 },
            { positionID: 'bad', matchID: 'match', level: 1, timesAsked: 2, totalLostEquity: 0.12 },
            { positionID: 'unasked', matchID: 'match', level: 0, timesAsked: 0, totalLostEquity: 0 },
            { positionID: 'tie', matchID: 'match', level: 0, timesAsked: 1, totalLostEquity: 0.05 },
        ],
    });

    const blunders = await harness.store.getAllBlunders('performance');

    assert.deepEqual(blunders.map(({ positionID }) => positionID), ['unasked', 'bad', 'tie', 'good']);
});
