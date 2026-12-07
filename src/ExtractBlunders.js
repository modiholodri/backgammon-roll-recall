let actualMove = false;

// temp blunder info
let positionID = null;
let matchID = null;
let moves = [];
let actualLostEquity = 0.000;
let cubeAnalysisLines = [];

function ResetTempBlunderInfo()
{
    positionID = null;
    matchID = null;
    moves = [];
    actualLostEquity = 0.000;
    cubeAnalysisLines = [];
}

// temp move info
let move = '';
let equity = '';
let lostEquity = '';
let chances = '';

function ResetTempMoveInfo()
{
    move = '';
    equity = '';
    lostEquity = '';
    chances = '';
}


//* Position ID & Match ID

//! <span class="positionid">Position ID: <tt>72xBKAB9AAAAAA</tt> Match ID: <tt>cAmrAAAAAAAE</tt><br/>
const rgxPositionMatchID = new RegExp('^<span class="positionid">Position ID: <tt>(.+)</tt> Match ID: <tt>(.+)</tt><br/>');
function ExtractPositionMatchID(line)
{
    if (line.match(rgxPositionMatchID))
    {
        const mPositionMatchID = line.match(rgxPositionMatchID);
        positionID = mPositionMatchID[1];
        matchID = mPositionMatchID[2];
    }
}


//* Detect Actual Move 

//! <td class="movenumber">&bull; </td>
//! <td class="movenumber">&nbsp;</td>
const rgxUsedMove = new RegExp('^<td class="movenumber">&bull;');
const rgxNotUsedMove = new RegExp('^<td class="movenumber">&nbsp;');

function DetectActualMove(line)
{
    if (line.match(rgxUsedMove))
    {
        actualMove = true;
    }

    if (line.match(rgxNotUsedMove))
    {
        actualMove = false;
    }
}


//** Move Move

//! <td class="movemove">8/3 7/3</td>
const rgxMoveMove = new RegExp('^<td class="movemove');

function ExtractMoveMove(line)
{
    if (line.match(rgxMoveMove))
    {
        move = Middle(line, 21, 5);
    }
}

//* Move Equity

//! <td class="moveequity">+0.035</td>
//! <td class="moveequity">+0.030 (-0.006)</td>
const rgxMoveEquity = new RegExp('^<td class="moveequity');

function ExtractMoveEquity(line)
{
    if (line.match(rgxMoveEquity))
    {
        const sMoveEquity = Middle(line, 23, 5);
        [equity, lostEquity] = sMoveEquity.split(' ');
        if ( lostEquity === undefined ) lostEquity = '';
        
        if ( actualMove ) {
            actualLostEquity = Number(lostEquity.match(rgxLostEquity));
        }
    }
}



//* Move Chances

//! <td colspan = "3" > &nbsp;</td>
//! <td> 42.8   7.7   0.0 -  57.2   5.0   0.1</td>
const rgxBeforeMoveChances = new RegExp('^<td colspan="3">&');
let moveChancesNext = false;
function ExtractMoveChances(line)
{
    if (moveChancesNext)
    {
        chances = Middle(line, 4, 5);
        actualMove = false;
        moveChancesNext = false;
        if (moves.length < 5) {
            moves.push(new Move(move, chances, equity, lostEquity));
        }
        ResetTempMoveInfo();
    }
    if (rgxBeforeMoveChances.test(line))
    {
        moveChancesNext = true;
    }
}

function parseCubeDecision(lines)
{
    const html = lines.join('\n');
    const cubeRows = [];
    const rowRegex = /<tr>\s*<td>\s*(\d+)\.\s*<\/td>\s*<td>\s*([^<]+?)\s*<\/td>\s*<td class="cubeequity">\s*([^<]+?)\s*<\/td>\s*<td>\s*([^<]*?)\s*<\/td>\s*<\/tr>/g;
    let rowMatch;

    while ((rowMatch = rowRegex.exec(html)) !== null) {
        const rank = Number(rowMatch[1]);
        const action = rowMatch[2].trim().toLowerCase();
        const equity = rowMatch[3].trim();
        const delta = rowMatch[4].replace(/&nbsp;/g, '').trim();
        const deltaValue = Number((delta.match(/[+-]?(?:\d+(?:\.\d*)?|\.\d+)/) || [])[0]);

        if (!Number.isFinite(rank) || !equity || (rank > 1 && !Number.isFinite(deltaValue))) {
            continue;
        }

        const lostEquityValue = rank === 1 ? 0 : Math.abs(deltaValue);
        const notation = action === 'no double'
            ? 'No Double, Take'
            : action === 'double, take'
                ? 'Double, Take'
                : action === 'double, pass'
                    ? 'Double, Pass'
                    : null;
        if (notation) {
            cubeRows.push({ notation, equity, lostEquityValue, rank });
        }
    }

    const properActionMatch = html.match(/<td colspan="2">Proper cube action:<\/td>\s*<td colspan="2" class="cubeaction">([\s\S]*?)<\/td>/i);
    if (!properActionMatch) {
        return null;
    }

    const properAction = properActionMatch[1].replace(/<[^>]*>/g, '').trim().toLowerCase();
    let correctNotation = null;
    if (/too good to double/.test(properAction)) {
        correctNotation = 'Too Good to Double';
    } else if (/no double/.test(properAction)) {
        correctNotation = 'No Double, Take';
    } else if (/double,\s*take/.test(properAction)) {
        correctNotation = 'Double, Take';
    } else if (/double,\s*pass/.test(properAction)) {
        correctNotation = 'Double, Pass';
    }

    if (!correctNotation) {
        return null;
    }

    const cubeRowByNotation = new Map(cubeRows.map((row) => [row.notation, row]));
    const noDouble = cubeRowByNotation.get('No Double, Take');
    if (!noDouble || !cubeRowByNotation.has('Double, Take') || !cubeRowByNotation.has('Double, Pass')) {
        return null;
    }

    const choices = [
        noDouble,
        cubeRowByNotation.get('Double, Take'),
        cubeRowByNotation.get('Double, Pass'),
        { ...noDouble, notation: 'Too Good to Double' }
    ];

    return {
        correctNotation,
        actionClass: correctNotation === 'Double, Take' || correctNotation === 'Double, Pass'
            ? 'double'
            : 'no-double',
        moves: choices.map((choice) => ({
            type: 'cube',
            notation: choice.notation,
            chances: '',
            equity: choice.equity,
            lostEquity: `(${choice.lostEquityValue.toFixed(3)})`,
            lostEquityValue: choice.lostEquityValue,
            isCorrect: choice.notation === correctNotation
        }))
    };
}


//* Parse the HTML file

const rgxComment = /^<!-- /;
const rgxEnd = /^<!-- End /;
async function ReadHTML(file)
{
    let addedBlunders = 0;
    const pendingWrites = [];

    let inHeader = false;
    let inBoard = false;
    let inMoveAnalysis = false;
    let inCubeAnalysis = false;
    let currentGameID = null;
    const cubeCandidates = [];

    const acceptedLostEquityElement = document.getElementById('acceptedLostEquity');
    const acceptedLostEquity = Math.abs(Number(acceptedLostEquityElement.value));

    const lines = file.split('\n');
    for (let i = 0; i < lines.length; i++)
    {
        let line = lines[i];
        if (line != null)
        {
            if (line == "") continue;

            if (line.match(rgxComment))
            {
                if (!inHeader && !inMoveAnalysis && !inCubeAnalysis)
                {
                    if (line == "<!-- Header -->") {
                        ResetTempBlunderInfo();
                        inHeader = true;
                        currentGameID = null;
                    }
                    if (line == "<!--  Board -->") {
                        inBoard = true;
                    }
                    if (line == "<!-- Move Analysis -->") {
                        inMoveAnalysis = true;
                    }
                    if (line == "<!-- Cube Analysis -->") {
                        inCubeAnalysis = true;
                        cubeAnalysisLines = [];
                    }
                    if (line == "<!-- Game Statistics -->") break;
                }
                else if (line.match(rgxEnd))
                {
                    if (inCubeAnalysis)
                    {
                        const cubeDecision = parseCubeDecision(cubeAnalysisLines);
                        if (cubeDecision) {
                            cubeCandidates.push({
                                gameID: currentGameID,
                                positionID,
                                matchID,
                                cubeDecision,
                                maxLostEquity: Math.max(...cubeDecision.moves.map((cubeMove) => cubeMove.lostEquityValue))
                            });
                        }
                    }

                    inHeader = false;
                    inBoard = false;
                    inCubeAnalysis = false;

                    if (inMoveAnalysis)
                    {
                        readMatchID(matchID);
                                                                        //! not sure if needed or not
                        if ( actualLostEquity > acceptedLostEquity && matchInfo.FirstDice !== 0 && matchInfo.SecondDice !== 0 ) {
                            addedBlunders++;
                            const blunder = new Blunder({ positionID, matchID, moves });
                            pendingWrites.push(blunderStore.addBlunder(blunder).then((id) => {
                                console.log('Blunder added with ID:', positionID, ':', matchID);
                            }).catch((error) => {
                                console.error('Failed to add blunder', error);
                                throw error;
                            }));
                        }

                        inMoveAnalysis = false;
                    }
                    continue;
                }
            }

            if (inHeader) {
                const gameMatch = line.match(/name="([^"]+)\.move\d+"/);
                if (gameMatch) {
                    currentGameID = gameMatch[1];
                }
            }

            if (inBoard)
            {
                ExtractPositionMatchID(line);
            }

            if (inCubeAnalysis)
            {
                cubeAnalysisLines.push(line);
            }

            if (inMoveAnalysis)
            {
                DetectActualMove(line);
                ExtractMoveMove(line);
                ExtractMoveChances(line);
                ExtractMoveEquity(line);
            }

        }
    }

    const selectedCubeCandidates = new Set();
    for (let i = 1; i < cubeCandidates.length; i++) {
        const previous = cubeCandidates[i - 1];
        const current = cubeCandidates[i];
        if (previous.gameID &&
            previous.gameID === current.gameID &&
            previous.cubeDecision.actionClass === 'no-double' &&
            current.cubeDecision.actionClass === 'double') {
            selectedCubeCandidates.add(i - 1);
            selectedCubeCandidates.add(i);
        }
    }

    for (const index of selectedCubeCandidates) {
        const candidate = cubeCandidates[index];
        if (candidate.maxLostEquity <= acceptedLostEquity) {
            continue;
        }

        addedBlunders++;
        const blunder = new Blunder({
            positionID: candidate.positionID,
            matchID: candidate.matchID,
            moves: candidate.cubeDecision.moves,
            type: 'cube'
        });
        pendingWrites.push(blunderStore.addBlunder(blunder).then((id) => {
            console.log('Cube blunder added with ID:', candidate.positionID, ':', candidate.matchID);
        }).catch((error) => {
            console.error('Failed to add cube blunder', error);
            throw error;
        }));
    }

    await Promise.all(pendingWrites);
    return addedBlunders;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { parseCubeDecision, ReadHTML };
}

async function extractBlunders() {
    try {
        // Open the native system file picker for multiple HTML files
        const fileHandles = await window.showOpenFilePicker({
            multiple: true,
            types: [
                {
                    description: 'HTML files',
                    accept: {
                        'text/html': ['.html', '.htm']
                    }
                }
            ]
        });

        let addedBlunders = 0;
        for (const fileHandle of fileHandles) {
            console.log("Extracting blunders from " + fileHandle.name);
            const file = await fileHandle.getFile();
            const contents = await file.text();
            addedBlunders += await ReadHTML(contents);
        }

        // Update blunder store statistics
        fetchBlundersFromStore();
        await blunderStore.updateLevelStats();
        
        alert("Finished parsing GNU HTML analysis file(s). Added " + addedBlunders + " blunders to the Blunder Store.");
    } 
    catch (err) {
        console.error("User cancelled or file access failed:", err);
    }
}

function Middle(line, startFromBeginning, endFromEnd)
{
    if (typeof line !== 'string') return '';
    const beginIndex = Math.max(0, startFromBeginning);
    const endIndex = Math.max(beginIndex, line.length - Math.max(0, endFromEnd));
    return line.substring(beginIndex, endIndex);
}