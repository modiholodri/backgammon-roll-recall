let blunders = [];
let currentBlunder = -1; // start before first so showNext moves to 0
let lastCheckedBlunder = -1;

function loadBlunders(result, callback) {
    if (result && typeof result.then === 'function') {
        result.then(data => {
            blunders = Array.isArray(data) ? data : [];
            if (typeof callback === 'function') callback();
        }).catch(() => {
            blunders = [];
        });
    } else {
        blunders = Array.isArray(result) ? result : [];
        if (typeof callback === 'function') callback();
    }
}

function fetchBlundersFromStore() {
    // Ensure loadBlunders completes before continuing (without making this function async)
    const challengeOrder = document.getElementById('challengeOrder')?.value || 'level';
    const _blunders = blunderStore.getAllBlunders(challengeOrder);
    Promise.resolve(_blunders)
        .then(res => Promise.resolve(loadBlunders(res)))
        .then(() => { showNextBlunder(); })
        .catch(err => { console.error('Failed to load blunders:', err); });
}

function challengeOrderChanged() {
    currentBlunder = -1;
    fetchBlundersFromStore();
}

function collapseDigestSections() {
    collapseElements(['blunderStore', 'settings']);
    if (typeof document !== 'undefined') {
        document.body?.classList.add('digesting');
    }
}

function showNextBlunder() {
    collapseDigestSections();

    if (!Array.isArray(blunders) || blunders.length === 0) {
        console.log('No blunders available');
        return;
    }

    currentBlunder = (currentBlunder + 1) % blunders.length;
    if (typeof clearSelectedMoveArrows === 'function') {
        clearSelectedMoveArrows();
    }

    const blunder = new Blunder(blunders[currentBlunder]);
    console.log('Showing blunder:', currentBlunder, blunder);
    
    blunder.show();
    if (typeof refreshHeatMap === 'function') {
        refreshHeatMap(blunders, heatMapType);
    }
}

function showPreviousBlunder() {
    collapseDigestSections();

    if (!Array.isArray(blunders) || blunders.length === 0) {
        console.log('No blunders available');
        return;
    }

    const currentIndex = currentBlunder < 0 ? blunders.length - 1 : currentBlunder;
    currentBlunder = (currentIndex - 1 + blunders.length) % blunders.length;
    if (typeof clearSelectedMoveArrows === 'function') {
        clearSelectedMoveArrows();
    }

    const blunder = new Blunder(blunders[currentBlunder]);
    console.log('Showing previous blunder:', currentBlunder, blunder);

    blunder.show();
    if (typeof refreshHeatMap === 'function') {
        refreshHeatMap(blunders, heatMapType);
    }
}

const SWIPE_NAVIGATION_DISTANCE = 60;

function handleSwipeNavigationStart(event) {
    const touch = event && event.touches && event.touches.length ? event.touches[0] : event;
    if (!touch) {
        return;
    }

    this.__swipeStartX = touch.clientX;
    this.__swipeStartY = touch.clientY;
}

function handleSwipeNavigationEnd(event) {
    const touch = event && event.changedTouches && event.changedTouches.length ? event.changedTouches[0] : event;
    if (!touch || typeof this.__swipeStartX !== 'number' || typeof this.__swipeStartY !== 'number') {
        return;
    }

    const deltaX = touch.clientX - this.__swipeStartX;
    const deltaY = touch.clientY - this.__swipeStartY;
    this.__swipeStartX = undefined;
    this.__swipeStartY = undefined;

    if (Math.abs(deltaX) < SWIPE_NAVIGATION_DISTANCE || Math.abs(deltaX) < Math.abs(deltaY)) {
        return;
    }

    if (deltaX < 0) {
        showNextBlunder();
    } else {
        showPreviousBlunder();
    }
}

function attachSwipeNavigation(element) {
    if (!element || typeof element.addEventListener !== 'function') {
        return;
    }

    element.addEventListener('touchstart', handleSwipeNavigationStart, { passive: true });
    element.addEventListener('touchend', handleSwipeNavigationEnd, { passive: true });
    element.addEventListener('pointerdown', handleSwipeNavigationStart, { passive: true });
    element.addEventListener('pointerup', handleSwipeNavigationEnd, { passive: true });
}

if (typeof document !== 'undefined') {
    const swipeNavigationTargets = ['boardChartCanvas', 'moveDisplay'];
    swipeNavigationTargets.forEach((elementId) => {
        try {
            attachSwipeNavigation(document.getElementById(elementId));
        } catch (error) {
            console.warn?.(`Skipping swipe navigation for ${elementId}`, error);
        }
    });
}

function clearMoveOptionSelection() {
    const optionIds = ['moveOption1', 'moveOption2', 'moveOption3', 'moveOption4', 'moveOption5'];

    optionIds.forEach((id) => {
        const option = document.getElementById(id);
        if (!option) return;

        option.classList.remove('selected');
        option.classList.remove('best-move-option');
        option.dataset.selected = 'false';
        option.setAttribute('aria-pressed', 'false');
    });
}

function selectMoveOption(option) {
    const selectedOption = typeof option === 'string' ? document.getElementById(option) : option;
    if (!selectedOption) return;

    clearMoveOptionSelection();
    selectedOption.classList.add('selected');
    selectedOption.dataset.selected = 'true';
    selectedOption.setAttribute('aria-pressed', 'true');
    selectedOption.focus?.();
}

function clearBestMoveOptionHighlight() {
    clearMoveOptionSelection();
}

function highlightBestMoveOption(bestMoveNotation) {
    clearBestMoveOptionHighlight();
    if (!bestMoveNotation) return;

    const optionIds = ['moveOption1', 'moveOption2', 'moveOption3', 'moveOption4', 'moveOption5'];
    for (const id of optionIds) {
        const option = document.getElementById(id);
        if (!option) continue;

        if (option.textContent.trim() === bestMoveNotation) {
            option.classList.add('best-move-option');
            option.setAttribute('aria-pressed', 'true');
            return;
        }
    }
}

function colorMoveOptions() {
    const optionIds = ['moveOption1', 'moveOption2', 'moveOption3', 'moveOption4', 'moveOption5'];

    optionIds.forEach(id => {
        const option = document.getElementById(id);
        const notation = option.textContent.trim();

        const blunder = new Blunder(blunders[currentBlunder]);
        const moves = Array.isArray(blunder.moves) ? blunder.moves : [];
        if (moves.length === 0) {
            return;
        }
        try {
            let color = 'gray';
            moves.forEach((move, index) => {
                if (move.notation === notation) { 
                    color = moveColor(move.lostEquityValue);
                }
            });

            if (color) {
                option.style.color = color;
            } else {
                option.style.removeProperty('color');
            }
        } catch (err) {
            console.error('Failed to color move option', id, err);
        }
    });
}

function revealBestMoveOption() {
    if (lastCheckedBlunder === currentBlunder) {
        showNextBlunder();
    }
    checkSelectedMoveOption(true);
}

function checkSelectedMoveOption(revealBestMove = false) {
    collapseDigestSections();

    if (!Array.isArray(blunders) || blunders.length === 0 || currentBlunder < 0 || currentBlunder >= blunders.length) {
        console.log('No blunders available');
        return;
    }
    const moveDisplay = document.getElementById('moveDisplay');
    if (!moveDisplay) return;


    // Try to find an explicitly selected element by common patterns.
    // Buttons are stateful only when we update their selection explicitly, so
    // rely on the active element or the stored selected state instead of focus alone.
    const optionIds = ['moveOption1', 'moveOption2', 'moveOption3', 'moveOption4', 'moveOption5'];
    let selectedEl = null;

    if (document.activeElement && optionIds.includes(document.activeElement.id)) {
        selectedEl = document.activeElement;
    }
    if (!selectedEl) {
        selectedEl = document.querySelector('.selected, [data-selected="true"], button[aria-pressed="true"]');
    }

    let selectedMoveNotation = null;
    if (selectedEl) {
        selectedMoveNotation = selectedEl.textContent.trim();
    }
    if (!selectedMoveNotation && !revealBestMove) {
        console.log('No selected move notation found');
        return;
    }

    const blunder = new Blunder(blunders[currentBlunder]);
    const moves = Array.isArray(blunder.moves) ? blunder.moves : [];
    if (moves.length === 0) {
        console.log('No moves to check on current blunder');
        return;
    }

    let selectedMove = null;
    moves.forEach((move, index) => {
        if (revealBestMove) {
            if (move.isCorrect === true || (move.isCorrect === undefined && move.lostEquityValue === 0.0)) {
                selectedMove = move;
            }
        }
        else {
            if (move.notation === selectedMoveNotation) { 
                console.log(`Selected ${index + 1}. best move :`, move);
                selectedMove = move;
            }
        }
    });

    if (selectedMove) {
        const moveEvaluation = moveToTable(selectedMove);
        const moveEvaluationTable = marked.parse(moveEvaluation);
        moveDisplay.innerHTML = moveEvaluationTable;
        if (lastCheckedBlunder != currentBlunder) {
            if (!revealBestMove) {
                blunder.updateStatistics(selectedMove);
            }
            else {
                highlightBestMoveOption(selectedMove.notation);
            }
            colorMoveOptions();
            lastCheckedBlunder = currentBlunder;
        }
        if (blunder.type !== 'cube' && typeof setSelectedMoveArrows === 'function') {
            setSelectedMoveArrows(selectedMove);
        }
    }
    else {
        console.log('Selected move notation does not match any move in current blunder:', selectedMoveNotation);
    }
}




function performDeleteCurrentBlunder() {
    if (!Array.isArray(blunders) || blunders.length === 0 || currentBlunder < 0 || currentBlunder >= blunders.length) {
        console.log('No current blunder to delete');
        return;
    }

    const removed = blunders.splice(currentBlunder, 1)[0];
    console.log('Deleted blunder:', currentBlunder, removed);

    // If store provides a delete method for a single blunder, prefer that
    if (typeof blunderStore !== 'undefined') {
        try {
            // Dexie compound keys require an array key, not an object.
            if (removed.positionID == null || removed.matchID == null) return;
            const id = [removed.positionID, removed.storageMatchID || removed.matchID];
            blunderStore.deleteBlunder(id);
        } catch (e) {
            console.log('blunderStore.deleteBlunder failed', e);
        }
    }

    if (blunders.length === 0) {
        currentBlunder = -1;
        console.log('No blunders left');
        return;
    }

    // adjust currentBlunder to point to a valid index (next item takes this index)
    if (currentBlunder >= blunders.length) currentBlunder = 0;

    // show the blunder now at currentBlunder
    const blunder = new Blunder(blunders[currentBlunder]);
    blunder.show();
}

async function deleteCurrentBlunder() {
    collapseDigestSections();

    if (!Array.isArray(blunders) || blunders.length === 0 || currentBlunder < 0 || currentBlunder >= blunders.length) {
        console.log('No current blunder to delete');
        return false;
    }

    const blunder = new Blunder(blunders[currentBlunder]);
    const maxLostEquity = typeof blunderStore !== 'undefined' && typeof blunderStore.getMaxLostEquity === 'function'
        ? blunderStore.getMaxLostEquity(blunder)
        : Math.max(...(blunder.moves || []).map((move) => Number(move && move.lostEquityValue) || 0), 0);
    const confirmed = await requestUserConfirmation(`Are you sure you want to delete this blunder? Maximum lost equity: ${maxLostEquity.toFixed(3)}.`);
    if (!confirmed) {
        return false;
    }

    performDeleteCurrentBlunder();
    return true;
}