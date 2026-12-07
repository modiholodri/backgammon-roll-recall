const test = require('node:test');
const assert = require('node:assert/strict');

const { parseCubeDecision, ReadHTML } = require('../src/ExtractBlunders.js');
const Blunder = require('../src/Blunder.js');

function cubeAnalysis(properAction, rows) {
    return [
        '<table class="cubedecision">',
        '<tr><td colspan="4">Cubeful equities:</td></tr>',
        ...rows,
        `<tr><td colspan="2">Proper cube action:</td><td colspan="2" class="cubeaction">${properAction}</td></tr>`,
        '</table>'
    ];
}

const standardRows = [
    '<tr><td>1.</td><td>Double, take</td><td class="cubeequity">+0.932</td><td>&nbsp;</td></tr>',
    '<tr><td>2.</td><td>Double, pass</td><td class="cubeequity">+1.000</td><td>+0.068</td></tr>',
    '<tr><td>3.</td><td>No double</td><td class="cubeequity">+0.860</td><td>-0.072</td></tr>'
];

const noDoubleRows = [
    '<tr><td>1.</td><td>No double</td><td class="cubeequity">+0.005</td><td>&nbsp;</td></tr>',
    '<tr><td>2.</td><td>Double, pass</td><td class="cubeequity">+1.000</td><td>+0.995</td></tr>',
    '<tr><td>3.</td><td>Double, take</td><td class="cubeequity">-0.332</td><td>-0.337</td></tr>'
];

function cubePositionHtml(moveNumber, positionID, matchID, properAction, rows) {
    return [
        '<!-- Header -->',
        `<p><a name="game1.move${moveNumber}">Move number ${moveNumber}:</a></p>`,
        '<!-- End Header -->',
        '<!--  Board -->',
        `<span class="positionid">Position ID: <tt>${positionID}</tt> Match ID: <tt>${matchID}</tt><br/>`,
        '<!-- End Board -->',
        '<!-- Cube Analysis -->',
        ...cubeAnalysis(properAction, rows),
        '<!-- End Cube Analysis -->'
    ];
}

test('extracts four cube choices and uses GNUbg equity losses', () => {
    const decision = parseCubeDecision(cubeAnalysis('Double, take', standardRows));

    assert.deepEqual(decision.moves.map(({ notation, lostEquityValue, isCorrect }) => ({
        notation,
        lostEquityValue,
        isCorrect
    })), [
        { notation: 'No Double, Take', lostEquityValue: 0.072, isCorrect: false },
        { notation: 'Double, Take', lostEquityValue: 0, isCorrect: true },
        { notation: 'Double, Pass', lostEquityValue: 0.068, isCorrect: false },
        { notation: 'Too Good to Double', lostEquityValue: 0.072, isCorrect: false }
    ]);
});

test('treats Too Good to Double as the no-double equity but keeps it a distinct answer', () => {
    const decision = parseCubeDecision(cubeAnalysis('No double, take (25.3%)', noDoubleRows));

    assert.equal(decision.moves[0].lostEquityValue, 0);
    assert.equal(decision.moves[3].lostEquityValue, 0);
    assert.equal(decision.moves[0].isCorrect, true);
    assert.equal(decision.moves[3].isCorrect, false);
});

test('does not advance a level for the incorrect zero-equity cube label', async () => {
    const previousDocument = global.document;
    const previousStore = global.blunderStore;
    const updatedIds = [];
    global.document = {
        getElementById() {
            return { value: '0.005' };
        }
    };
    global.blunderStore = {
        updateBlunder(id) {
            updatedIds.push(id);
            return Promise.resolve();
        }
    };

    try {
        const blunder = new Blunder({ positionID: 'position', matchID: 'match', type: 'cube', level: 2 });
        blunder.showStatistics = () => {};
        blunder.updateStatistics({ isCorrect: false, lostEquityValue: 0 });
        await new Promise((resolve) => setImmediate(resolve));

        assert.equal(blunder.level, 1);
        assert.deepEqual(updatedIds, [['position', 'match']]);
    } finally {
        global.document = previousDocument;
        global.blunderStore = previousStore;
    }
});

test('shows no dice on cube questions', () => {
    const globalNames = ['document', 'matchInfo', 'setPositionID', 'readMatchID', 'addCubeToBoard', 'addDiceToBoard', 'addAwayToBoard', 'boardChart'];
    const previousGlobals = new Map(globalNames.map((name) => [name, global[name]]));
    let diceAtRender;
    global.document = { getElementById: () => ({ innerHTML: '' }) };
    global.matchInfo = { FirstDice: 4, SecondDice: 5 };
    global.setPositionID = () => {};
    global.readMatchID = () => {
        global.matchInfo.FirstDice = 4;
        global.matchInfo.SecondDice = 5;
    };
    global.addCubeToBoard = () => {};
    global.addDiceToBoard = () => {
        diceAtRender = [global.matchInfo.FirstDice, global.matchInfo.SecondDice];
    };
    global.addAwayToBoard = () => {};
    global.boardChart = { update() {} };

    try {
        const blunder = new Blunder({ positionID: 'position', matchID: 'match', type: 'cube', moves: [] });
        blunder.populateMoveOptions = () => {};
        blunder.showStatistics = () => {};
        blunder.show();

        assert.deepEqual(diceAtRender, [0, 0]);
    } finally {
        for (const [name, value] of previousGlobals) {
            if (value === undefined) delete global[name];
            else global[name] = value;
        }
    }
});

test('rejects cube analyses without all three GNUbg outcomes', () => {
    assert.equal(parseCubeDecision(cubeAnalysis('Double, take', standardRows.slice(0, 2))), null);
});

test('stores only positions adjacent to a No Double-to-Double transition', async () => {
    const previousDocument = global.document;
    const previousStore = global.blunderStore;
    const previousBlunder = global.Blunder;
    const addedBlunders = [];
    global.document = {
        getElementById() {
            return { value: '0.005' };
        }
    };
    global.Blunder = Blunder;
    global.blunderStore = {
        addBlunder(blunder) {
            addedBlunders.push(blunder);
            return Promise.resolve(1);
        }
    };
    const html = [
        ...cubePositionHtml(1, 'before-transition', 'match-1', 'No double, take (25.3%)', noDoubleRows),
        ...cubePositionHtml(2, 'at-transition', 'match-2', 'Double, take', standardRows),
        ...cubePositionHtml(3, 'far-from-transition', 'match-3', 'No double, take (20.0%)', noDoubleRows)
    ].join('\n');

    try {
        assert.equal(await ReadHTML(html), 2);

        assert.equal(addedBlunders.length, 2);
        assert.equal(addedBlunders[0].type, 'cube');
        assert.equal(addedBlunders[0].positionID, 'before-transition');
        assert.equal(addedBlunders[0].matchID, 'match-1');
        assert.equal(addedBlunders[0].moves.length, 4);
        assert.equal(addedBlunders[1].positionID, 'at-transition');
        assert.equal(addedBlunders.some((blunder) => blunder.positionID === 'far-from-transition'), false);
    } finally {
        global.document = previousDocument;
        global.blunderStore = previousStore;
        global.Blunder = previousBlunder;
    }
});
