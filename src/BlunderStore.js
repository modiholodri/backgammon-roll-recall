if (typeof Dexie === 'undefined') {
    throw new Error('Dexie is required and should be loaded before this script');
}

const DB_NAME = 'RollRecallDB';
const DB_VERSION = 2;
const TABLE_NAME = 'blunders';

function getBlunderMaxLostEquity(blunder) {
    if (!blunder || !Array.isArray(blunder.moves)) {
        return 0;
    }

    const values = blunder.moves
        .map((move) => Number(move && move.lostEquityValue))
        .filter((value) => Number.isFinite(value));

    return values.length > 0 ? Math.max(...values) : 0;
}

function getEgoBruisingScale(normalizedRate) {
    if (normalizedRate <= 0.002) return 'Supernatural';
    if (normalizedRate <= 0.005) return 'World Class';
    if (normalizedRate <= 0.008) return 'Expert';
    if (normalizedRate <= 0.012) return 'Advanced';
    if (normalizedRate <= 0.018) return 'Intermediate';
    if (normalizedRate <= 0.026) return 'Hobbyist';
    if (normalizedRate <= 0.035) return 'Beginner';
    return 'Awful';
}

function formatPositionEntries(blunders) {
    if (!Array.isArray(blunders)) {
        return '';
    }

    const seen = new Set();
    const entries = [];

    for (const blunder of blunders) {
        if (!blunder || blunder.positionID == null || blunder.matchID == null) {
            continue;
        }

        const positionID = String(blunder.positionID).trim();
        const matchID = String(blunder.matchID).trim();
        if (!positionID || !matchID) {
            continue;
        }

        const key = `${positionID}:${matchID}`;
        if (seen.has(key)) {
            continue;
        }

        seen.add(key);
        entries.push(key);
    }

    return entries.length ? `${entries.join('\n')}\n` : '';
}

class BlunderStore extends Dexie {
    constructor() {
        super(DB_NAME);
        this.version(DB_VERSION).stores({
            blunders: '[positionID+matchID], level'
        });
        this.blunders = this.table(TABLE_NAME);
    }

    toStoredBlunder(blunder) {
        const { storageMatchID, boardMatchID, ...storedBlunder } = blunder;
        if (blunder.type !== 'cube') {
            return storedBlunder;
        }

        return {
            ...storedBlunder,
            matchID: storageMatchID || `cube:${blunder.matchID}`,
            boardMatchID: blunder.matchID,
            type: 'cube'
        };
    }

    async getAllStoredBlunders() {
        return (await this.blunders.toArray()).map((blunder) => {
            if (blunder.type === 'cube') {
                const matchID = blunder.boardMatchID ||
                    (blunder.matchID.startsWith('cube:')
                        ? blunder.matchID.slice('cube:'.length)
                        : blunder.matchID);
                const { boardMatchID, ...cubeBlunder } = blunder;
                return {
                    ...cubeBlunder,
                    matchID,
                    storageMatchID: blunder.matchID,
                    type: 'cube'
                };
            }
            return { ...blunder, type: blunder.type || 'move' };
        });
    }

    async putBlunders(blunders) {
        const storedBlunders = blunders.map((blunder) => this.toStoredBlunder(blunder));
        await this.transaction('rw', this.blunders, async () => {
            await this.blunders.bulkPut(storedBlunders);
        });
    }

    async init() {
        try {
            await this.open();
            return true;
        } catch (error) {
            console.error('BlunderStore init failed', error);
            return false;
        }
    }

    async addBlunder(blunder) {
        if (!blunder || typeof blunder !== 'object') {
            throw new Error('Invalid blunder object');
        }

        if (blunder.positionID == null || blunder.matchID == null) {
            throw new Error('Blunder must include positionID and matchID');
        }

        const type = blunder.type || 'move';
        const storedBlunder = this.toStoredBlunder({ ...blunder, type });
        const existing = await this.blunders.get([storedBlunder.positionID, storedBlunder.matchID]);

        if (existing) {
            return existing;
        }

        return this.blunders.add(storedBlunder);
    }

    async mergeImportedBlunders(blunders) {
        const existingBlunders = await this.getAllStoredBlunders();
        const existingByKey = new Map();

        existingBlunders.forEach((existingBlunder) => {
            if (existingBlunder && existingBlunder.positionID != null && existingBlunder.matchID != null) {
                const type = existingBlunder.type || 'move';
                existingByKey.set(`${existingBlunder.positionID}:${existingBlunder.matchID}:${type}`, existingBlunder);
            }
        });

        const resetPerformance = document.getElementById('resetBlunderPerformance').checked;

        return blunders.map((blunder) => {
            const type = blunder.type || 'move';
            const key = `${blunder.positionID}:${blunder.matchID}:${type}`;
            const existingBlunder = existingByKey.get(key);

            if (!existingBlunder) {
                if (resetPerformance) {
                    return { ...blunder, type, level: 0, timesAsked: 0, totalLostEquity: 0 };
                }
                return { ...blunder, type };
            }

            if (resetPerformance) {
                return {
                    ...blunder,
                    ...existingBlunder,
                    type,
                    level: 0,
                    timesAsked: 0,
                    totalLostEquity: 0,
                };
            }

            return {
                ...blunder,
                type,
                level: existingBlunder.level ?? blunder.level,
                timesAsked: existingBlunder.timesAsked ?? blunder.timesAsked,
                totalLostEquity: existingBlunder.totalLostEquity ?? blunder.totalLostEquity,
            };
        });
    }

    async downloadSampleBlunders() {
        try {
            const response = await fetch(
                `https://api.github.com/repos/${repoOwner}/${repoName}/contents/SampleBlunders.json`
            );
            if (!response.ok) {
                throw new Error(`Failed to download sample blunders: ${response.status}`);
            }

            const file = await response.json();
            if (typeof file.content !== 'string') {
                throw new Error('Invalid sample blunders response: missing file content');
            }

            const data = JSON.parse(window.atob(file.content));
            if (!Array.isArray(data)) {
                throw new Error('Invalid sample blunders format: expected an array');
            }

            const sampleBlunders = data.filter((item) => {
                return item && typeof item === 'object' && item.positionID != null && item.matchID != null;
            });
            if (sampleBlunders.length === 0) {
                throw new Error('The sample blunders file contains no valid blunders');
            }

            const importBlunders = await this.mergeImportedBlunders(sampleBlunders);

            await this.putBlunders(importBlunders);

            await this.updateLevelStats();
            fetchBlundersFromStore();
            await this.showDownloadMessage(`Downloaded and updated ${importBlunders.length} sample blunders.`);
            return importBlunders.length;
        } catch (error) {
            const message = error && typeof error.message === 'string'
                ? error.message
                : 'Failed to download and update sample blunders.';
            await this.showDownloadMessage(message);
            throw error;
        }
    }

    async showDownloadMessage(message) {
        if (typeof window !== 'undefined' && typeof window.showMessage === 'function') {
            await window.showMessage(message);
        } else if (typeof alert === 'function') {
            alert(message);
        }
    }

    async importSampleBlundersIfEmpty() {
        if (await this.blunders.count() > 0) {
            return 0;
        }

        const confirmed = await requestUserConfirmation(
            'Your Blunder Store is empty. Would you like to download and import the sample blunders?'
        );
        if (!confirmed) {
            return 0;
        }

        return this.downloadSampleBlunders();
    }

    async getAllBlunders(order = 'level') {
        const blunders = await this.getAllStoredBlunders();
        if (order === 'performance') {
            return blunders.sort((a, b) => {
                const timesAskedA = Number(a.timesAsked) || 0;
                const timesAskedB = Number(b.timesAsked) || 0;
                if (timesAskedA === 0 && timesAskedB !== 0) return -1;
                if (timesAskedB === 0 && timesAskedA !== 0) return 1;

                const performanceA = timesAskedA > 0 ? (Number(a.totalLostEquity) || 0) / timesAskedA : 0;
                const performanceB = timesAskedB > 0 ? (Number(b.totalLostEquity) || 0) / timesAskedB : 0;
                return performanceB - performanceA || (Number(a.level) || 0) - (Number(b.level) || 0);
            });
        }

        return blunders.sort((a, b) => (Number(a.level) || 0) - (Number(b.level) || 0));
    }

    // Returns a statistics string like "L0:1 L1:21 L2:12" counting blunders per level
    async updateLevelStats() {
        const blunderStoreStatistics = document.getElementById('blunderStoreStatistics');
        if (!blunderStoreStatistics) {
            return;
        }

        const all = await this.getAllStoredBlunders();
        const counts = all.reduce((acc, b) => {
            const lvl = (b && b.level != null) ? b.level : 0;
            acc[lvl] = (acc[lvl] || 0) + 1;
            return acc;
        }, {});

        const parts = Object.keys(counts)
            .map(k => ({ k: Number(k), v: counts[k] }))
            .sort((a, b) => a.k - b.k)
            .map(entry => `|${entry.k}|${entry.v}|`);

        const total = all.length;
        const totalAsked = all.reduce((sum, b) => sum + (Number(b?.timesAsked) || 0), 0);
        const levelTotal = all.reduce((sum, b) => sum + (Number(b?.level) || 0), 0);
        const averageLevel = total > 0 ? levelTotal / total : 0;
        const answeredBlunders = all.filter((b) => (Number(b?.timesAsked) || 0) > 0);
        const answeredAsked = answeredBlunders.reduce((sum, b) => sum + (Number(b.timesAsked) || 0), 0);
        const answeredLostEquity = answeredBlunders.reduce((sum, b) => sum + (Number(b.totalLostEquity) || 0), 0);
        const averageLostEquity = answeredAsked > 0 ? answeredLostEquity / answeredAsked : 0;
        const performanceRating = averageLostEquity * 500.0;
        const errorRate = averageLostEquity * 1000.0;
        const egoBruisingScale = answeredAsked > 0
            ? getEgoBruisingScale(averageLostEquity)
            : 'Unrated';
        let levels = '';
        if (total > 0) levels = parts.join('\n') + '\n';
        const statisticsTable = `|Level|Blunders|\n|:-:|:-:|\n${levels}|∑|${total}|\n\n|Metric|Value|\n|:-:|:-:|\n|Total Asked|${totalAsked}|\n|Average Level|${averageLevel.toFixed(2)}|\n|PR|${answeredAsked > 0 ? performanceRating.toFixed(1) : 'Unrated'}|\n|ER|${answeredAsked > 0 ? errorRate.toFixed(1) : 'Unrated'}|\n|Ego Bruising Scale|${egoBruisingScale}|`;
        const htmlStatisticsTable = marked.parse(statisticsTable);

        blunderStoreStatistics.innerHTML = htmlStatisticsTable;
    }

    async updateBlunder(id, changes) {
        const key = Array.isArray(id) ? id.slice(0, 2) : id;
        return this.blunders.update(key, changes);
    }

    getMaxLostEquity(blunder) {
        return getBlunderMaxLostEquity(blunder);
    }

    async getIndubitableBlunders() {
        const doubtfulLostEquity = Math.abs(Number(document.getElementById('doubtfulLostEquity')?.value || 0));
        const allBlunders = await this.getAllStoredBlunders();

        return allBlunders.filter((blunder) => this.getMaxLostEquity(blunder) <= doubtfulLostEquity);
    }

    async deleteIndubitableBlunders() {
        const indubitableBlunders = await this.getIndubitableBlunders();
        if (indubitableBlunders.length === 0) {
            return 0;
        }

        let deletedCount = 0;
        for (const blunder of indubitableBlunders) {
            const maxLostEquity = this.getMaxLostEquity(blunder);
            const confirmed = await requestUserConfirmation(
                `Delete this indubitable blunder? Maximum lost equity: ${maxLostEquity.toFixed(3)}.`
            );

            if (!confirmed) {
                continue;
            }

            const id = [blunder.positionID, blunder.storageMatchID || blunder.matchID];
            const deleted = await this.deleteBlunder(id);
            if (deleted) {
                deletedCount++;
            }
        }

        await this.updateLevelStats();
        fetchBlundersFromStore();
        return deletedCount;
    }

    async deleteBlunder(id) {
        if (id == null) {
            console.warn('deleteBlunder called with invalid id', id);
            return false;
        }

        try {
            const key = Array.isArray(id) ? id.slice(0, 2) : id;
            await this.blunders.delete(key);
            return true;
        } catch (error) {
            console.error('deleteBlunder failed', error);
            return false;
        }
    }

    async deleteAllBlunders() {
        const confirmed = await requestUserConfirmation('Are you sure you want to delete all blunders?');
        if (!confirmed) {
            return false;
        }

        return this.blunders.clear();
    }

    async exportJSON() {
        try {
            const blunders = (await this.getAllStoredBlunders()).map(({ storageMatchID, ...blunder }) => blunder);
            const resetPerformance = document.getElementById('resetBlunderPerformance').checked;
            const blundersToExport = resetPerformance
                ? blunders.map((blunder) => ({ ...blunder, level: 0, timesAsked: 0, totalLostEquity: 0 }))
                : blunders;
            const jsonData = JSON.stringify(blundersToExport, null, 2);
            const fileName = `blunders-${new Date().toISOString().split('T')[0]}.json`;

            if (window.showSaveFilePicker) {
                try {
                    const handle = await window.showSaveFilePicker({
                        suggestedName: fileName,
                        types: [{
                            description: 'JSON Files',
                            accept: { 'application/json': ['.json'] }
                        }]
                    });

                    const writable = await handle.createWritable();
                    await writable.write(new Blob([jsonData], { type: 'application/json' }));
                    await writable.close();
                    return true;
                } catch (error) {
                    if (error.name === 'AbortError') {
                        return false;
                    }
                    console.warn('showSaveFilePicker failed, falling back to download link', error);
                }
            }

            // fallback in case the file saving does not work
            const blob = new Blob([jsonData], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = fileName;
            anchor.rel = 'noopener';
            document.body.appendChild(anchor);
            anchor.click();
            document.body.removeChild(anchor);
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);

            return true;
        } catch (error) {
            if (error.name !== 'AbortError') {
                console.error('Export failed', error);
            }
            return false;
        }
    }

    async exportPositions() {
        try {
            const blunders = await this.getAllStoredBlunders();
            const positionData = formatPositionEntries(blunders);
            const fileName = 'positions.txt';

            if (window.showSaveFilePicker) {
                try {
                    const handle = await window.showSaveFilePicker({
                        suggestedName: fileName,
                        types: [{
                            description: 'Text Files',
                            accept: { 'text/plain': ['.txt'] }
                        }]
                    });

                    const writable = await handle.createWritable();
                    await writable.write(new Blob([positionData], { type: 'text/plain' }));
                    await writable.close();
                    return true;
                } catch (error) {
                    if (error.name === 'AbortError') {
                        return false;
                    }
                    console.warn('showSaveFilePicker failed, falling back to download link', error);
                }
            }

            const blob = new Blob([positionData], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = fileName;
            anchor.rel = 'noopener';
            document.body.appendChild(anchor);
            anchor.click();
            document.body.removeChild(anchor);
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);

            return true;
        } catch (error) {
            if (error.name !== 'AbortError') {
                console.error('Position export failed', error);
            }
            return false;
        }
    }

    async importJSON() {
        try {
            let file;

            if (window.showOpenFilePicker) {
                const [handle] = await window.showOpenFilePicker({
                    types: [{
                        description: 'JSON Files',
                        accept: { 'application/json': ['.json'] }
                    }],
                    multiple: false
                });

                file = await handle.getFile();
            } else {
                file = await new Promise((resolve, reject) => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = 'application/json';
                    input.style.display = 'none';

                    input.addEventListener('change', () => {
                        if (input.files && input.files[0]) {
                            resolve(input.files[0]);
                        } else {
                            reject(new Error('No file selected'));
                        }
                    });

                    input.addEventListener('cancel', () => reject(new Error('File selection canceled')));
                    document.body.appendChild(input);
                    input.click();
                    document.body.removeChild(input);
                });
            }

            const text = await file.text();
            const data = JSON.parse(text);

            if (!Array.isArray(data)) {
                throw new Error('Invalid JSON format: expected an array of blunders');
            }

            const blundersToImport = data.filter((item) => {
                return item && typeof item === 'object' && item.positionID != null && item.matchID != null;
            });

            if (!blundersToImport.length) {
                return 0;
            }

            const mergedBlundersToImport = await this.mergeImportedBlunders(blundersToImport);

            await this.putBlunders(mergedBlundersToImport);

            await this.updateLevelStats();
            fetchBlundersFromStore();
            return blundersToImport.length;
        } catch (error) {
            if (error.name === 'AbortError') {
                return 0;
            }
            console.error('Import failed', error);
            return 0;
        }
    }

}




if (typeof module !== 'undefined' && module.exports) {
    module.exports = { BlunderStore, formatPositionEntries };
}

if (typeof window !== 'undefined') {
    const blunderStore = window.blunderStore = new BlunderStore();

    blunderStore.init().then(async (initialized) => {
        if (!initialized) {
            fetchBlundersFromStore();
            return;
        }

        console.log('BlunderStore initialized successfully');
        try {
            await blunderStore.importSampleBlundersIfEmpty();
        } catch (error) {
            console.error('Failed to import sample blunders', error);
        }

        fetchBlundersFromStore();
    }).catch((error) => {
        console.error('Failed to initialize BlunderStore', error);
        fetchBlundersFromStore();
    });
}
