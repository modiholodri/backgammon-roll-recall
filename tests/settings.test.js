const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('loadSettings applies stored app and board themes once', () => {
    const values = new Map([
        ['themeSelection', 'dark-theme'],
        ['boardThemeSelection', 'walnut'],
    ]);
    const elements = new Map([
        ['themeSelection', { value: '' }],
        ['challengeOrder', { value: '' }],
        ['showStatisticDetails', { checked: false }],
        ['boardThemeSelection', { value: '' }],
        ['heatMapTypeSelection', { value: '' }],
        ['acceptedLostEquity', { value: '' }],
        ['doubtfulLostEquity', { value: '' }],
        ['prettyBadLostEquity', { value: '' }],
        ['veryBadLostEquity', { value: '' }],
    ]);
    let appThemeLoads = 0;
    let boardThemeLoads = 0;
    let loadedBoardTheme = '';
    const context = vm.createContext({
        document: {
            getElementById(id) {
                return elements.get(id) || null;
            },
        },
        window: { addEventListener() {} },
        localStorage: {
            getItem(key) {
                return values.get(key) ?? null;
            },
            setItem(key, value) {
                values.set(key, String(value));
            },
        },
        themeSelectionChanged() {
            appThemeLoads++;
        },
        setBoardTheme(themeName) {
            boardThemeLoads++;
            loadedBoardTheme = themeName;
        },
    });

    const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'Settings.js'), 'utf8');
    vm.runInContext(source, context, { filename: 'Settings.js' });
    vm.runInContext('loadSettings()', context);

    assert.equal(elements.get('themeSelection').value, 'dark-theme');
    assert.equal(elements.get('boardThemeSelection').value, 'walnut');
    assert.equal(appThemeLoads, 1);
    assert.equal(boardThemeLoads, 1);
    assert.equal(loadedBoardTheme, 'walnut');
});

test('settings migrate the classic board theme and persist challenge order and statistic details', () => {
    const values = new Map([['boardThemeSelection', 'classic']]);
    const performanceMessage = { innerHTML: '' };
    const timesAsked = { textContent: '' };
    const questionLevel = { textContent: '' };
    const elements = new Map([
        ['themeSelection', { value: '' }],
        ['challengeOrder', { value: '' }],
        ['showStatisticDetails', { checked: false }],
        ['performanceMessage', performanceMessage],
        ['timesAsked', timesAsked],
        ['questionLevel', questionLevel],
        ['boardThemeSelection', { value: '' }],
        ['heatMapTypeSelection', { value: 'missedChecker' }],
        ['acceptedLostEquity', { value: '' }],
        ['doubtfulLostEquity', { value: '' }],
        ['prettyBadLostEquity', { value: '' }],
        ['veryBadLostEquity', { value: '' }],
    ]);
    const context = vm.createContext({
        document: {
            addEventListener() {},
            getElementById(id) {
                return elements.get(id);
            },
        },
        window: { addEventListener() {} },
        blunders: [{ timesAsked: 2, totalLostEquity: 0.02 }],
        currentBlunder: 0,
        performanceMessage,
        localStorage: {
            getItem(key) {
                return values.get(key) ?? null;
            },
            setItem(key, value) {
                values.set(key, String(value));
            },
        },
        themeSelectionChanged() {},
        setBoardTheme() {},
    });

    const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'Settings.js'), 'utf8');
    const blunderSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'Blunder.js'), 'utf8');
    vm.runInContext(blunderSource, context, { filename: 'Blunder.js' });
    vm.runInContext(source, context, { filename: 'Settings.js' });
    vm.runInContext('loadSettings()', context);

    assert.equal(elements.get('boardThemeSelection').value, 'moss');
    assert.equal(values.get('boardThemeSelection'), 'moss');
    assert.equal(elements.get('challengeOrder').value, 'level');
    assert.equal(elements.get('showStatisticDetails').checked, true);
    assert.equal(vm.runInContext('showStatisticDetails', context), true);
    vm.runInContext('new Blunder(blunders[0]).showStatistics()', context);
    assert.match(performanceMessage.innerHTML, />5\.0</);
    assert.match(performanceMessage.innerHTML, />10\.0</);
    assert.equal(timesAsked.textContent, '2 x Asked');
    assert.equal(questionLevel.textContent, 'Q Level 0');

    elements.get('challengeOrder').value = 'performance';
    vm.runInContext('setStatisticDetails(false)', context);
    vm.runInContext('saveSettings()', context);
    assert.equal(values.get('challengeOrder'), 'performance');
    assert.equal(values.get('showStatisticDetails'), 'false');
    assert.equal(elements.get('showStatisticDetails').checked, false);
    assert.doesNotMatch(performanceMessage.innerHTML, />5\.0</);
    assert.doesNotMatch(performanceMessage.innerHTML, />10\.0</);
    assert.equal(timesAsked.textContent, '');
    assert.equal(questionLevel.textContent, '');

    vm.runInContext('loadSettings()', context);
    assert.equal(elements.get('showStatisticDetails').checked, false);
    assert.equal(vm.runInContext('showStatisticDetails', context), false);
});

test('a 0.009 lost-equity blunder displays its performance rating', () => {
    const performanceMessage = { innerHTML: '' };
    const timesAsked = { textContent: '' };
    const questionLevel = { textContent: '' };
    const elements = new Map([
        ['performanceMessage', performanceMessage],
        ['timesAsked', timesAsked],
        ['questionLevel', questionLevel],
    ]);
    const context = vm.createContext({
        document: {
            getElementById(id) {
                return elements.get(id) || null;
            },
        },
        blunders: [{ timesAsked: 1, totalLostEquity: 0.009 }],
        currentBlunder: 0,
        showStatisticDetails: true,
        console: { log() {}, error() {} },
    });

    const blunderSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'Blunder.js'), 'utf8');
    vm.runInContext(blunderSource, context, { filename: 'Blunder.js' });
    vm.runInContext('new Blunder(blunders[0]).showStatistics()', context);

    assert.match(performanceMessage.innerHTML, />4\.5</);
    assert.match(performanceMessage.innerHTML, />9\.0</);
});

test('updating a 0.011 lost-equity answer stores and displays a 5.5 PR', async () => {
    const performanceMessage = { innerHTML: '' };
    const timesAsked = { textContent: '' };
    const questionLevel = { textContent: '' };
    let storedChanges = null;
    let levelStatsUpdates = 0;
    const elements = new Map([
        ['acceptedLostEquity', { value: '0.011' }],
        ['performanceMessage', performanceMessage],
        ['timesAsked', timesAsked],
        ['questionLevel', questionLevel],
    ]);
    const context = vm.createContext({
        document: {
            getElementById(id) {
                return elements.get(id) || null;
            },
        },
        blunderStore: {
            updateBlunder(id, changes) {
                storedChanges = changes;
                return Promise.resolve();
            },
            updateLevelStats() {
                levelStatsUpdates++;
                return Promise.resolve();
            },
        },
        showStatisticDetails: true,
        console: { log() {}, error() {} },
    });

    const blunderSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'Blunder.js'), 'utf8');
    vm.runInContext(blunderSource, context, { filename: 'Blunder.js' });
    vm.runInContext(`
        const blunder = new Blunder({
            positionID: 'pos',
            matchID: 'match',
            timesAsked: 0,
            totalLostEquity: 0,
        });
        blunder.updateStatistics({ lostEquityValue: -0.011 });
    `, context);
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(storedChanges.timesAsked, 1);
    assert.equal(storedChanges.totalLostEquity, 0.011);
    assert.equal(levelStatsUpdates, 1);
    assert.match(performanceMessage.innerHTML, />5\.5</);
});
