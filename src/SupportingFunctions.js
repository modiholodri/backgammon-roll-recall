const repoOwner = 'modiholodri';
const repoName = 'backgammon-roll-recall';  

// Synchronously fetch the RatingList Markdown file and return its content
function fetchMarkDownFromRepoSync(fileName, elementName) {
    const url = `https://api.github.com/repos/${repoOwner}/${repoName}/contents/${fileName}.md?timestamp=${Date.now()}`;
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, false); // false for synchronous request
    xhr.setRequestHeader('Content-Type', 'text/markdown');
    xhr.send(null);

    if (xhr.status === 200) {
        const data = JSON.parse(xhr.responseText);
        if (data.content) {
            const fileContent = decodeURIComponent(escape(window.atob(data.content)));
            const element = document.getElementById(elementName);
            if (element) {
                element.innerHTML = marked.parse(highlightYourNameInTable(fileContent));
            }
            return fileContent;
        }
    }
    console.log(`Failed to fetch file ${fileName}.md!`);
    return '';
}

// Fetch a Markdown file from the repository
function fetchMarkDownFromRepo(fileName, elementName) {
    const url = `https://api.github.com/repos/${repoOwner}/${repoName}/contents/${fileName}.md?timestamp=${Date.now()}`;

    const options = {
        headers: {
            'Content-Type': 'text/markdown',
        }
    };

    fetch(url, options)
    .then(response => response.json())
    .then(data => {
        if (data.content) {
            const fileContent = decodeURIComponent(escape(window.atob( data.content )));
            const element = document.getElementById(elementName);
            if (element) {
                element.innerHTML = marked.parse(fileContent);
            }
            return fileContent;
        } else {
            console.log(`Failed to fetch file ${fileName}.md!`);
        }
    })
    .catch(error => console.error('Error:', error));
}

//* Theme Handling

// Theme Selection Changed
function themeSelectionChanged() {
    let theme = document.getElementById('themeSelection').value;

    if (theme === 'system-theme') { // Check the system theme
        const systemTheme = window.matchMedia('(prefers-color-scheme: light)');
        const isLightMode = systemTheme.matches;
        if (typeof systemTheme.addEventListener === 'function' && !systemTheme.themeChangeListenerAdded) {
            systemTheme.addEventListener('change', () => {
                if (document.getElementById('themeSelection')?.value === 'system-theme') {
                    themeSelectionChanged();
                }
            });
            systemTheme.themeChangeListenerAdded = true;
        }
        if (isLightMode) theme = 'light-theme';
        else theme = 'dark-theme';
    }
    document.body.classList.toggle('light-theme', theme === 'light-theme');
}

// Fullscreen Changed
function fullscreenChanged() {
    let fullscreen = document.getElementById('fullscreen').checked;

    try {
        if (fullscreen) {
            document.documentElement.requestFullscreen();
        }
        else if (document.fullscreenElement) {
            document.exitFullscreen();
        }
    }
    catch (error) {
        console.error('Error toggling fullscreen mode:', error);
    }
}

const requestUserConfirmation = async (message) => {
    const globalHandler = typeof globalThis !== 'undefined' ? globalThis.confirmAction : undefined;
    if (typeof globalHandler === 'function' && globalHandler !== requestUserConfirmation) {
        return globalHandler(message);
    }

    const windowHandler = typeof window !== 'undefined' ? window.confirmAction : undefined;
    if (typeof windowHandler === 'function' && windowHandler !== requestUserConfirmation) {
        return windowHandler(message);
    }

    if (typeof document === 'undefined') {
        return Promise.resolve(typeof window !== 'undefined' && typeof window.confirm === 'function'
            ? window.confirm(message)
            : false);
    }

    const dialog = document.getElementById('confirmationPrompt');
    const dialogMessage = document.getElementById('confirmationPromptText');
    const confirmButton = document.getElementById('confirmationPromptConfirm');
    const cancelButton = document.getElementById('confirmationPromptCancel');

    if (!dialog || !dialogMessage || !confirmButton || !cancelButton || typeof dialog.showModal !== 'function') {
        return Promise.resolve(typeof window !== 'undefined' && typeof window.confirm === 'function'
            ? window.confirm(message)
            : false);
    }

    return new Promise((resolve) => {
        let settled = false;

        const finish = (accepted) => {
            if (settled) {
                return;
            }

            settled = true;
            confirmButton.onclick = null;
            cancelButton.onclick = null;
            dialog.removeEventListener('close', onClose);
            if (dialog.open) {
                dialog.close();
            }
            resolve(Boolean(accepted));
        };

        const onClose = () => {
            if (!settled) {
                finish(false);
            }
        };

        dialog.addEventListener('close', onClose, { once: true });
        dialogMessage.textContent = message;
        confirmButton.onclick = () => finish(true);
        cancelButton.onclick = () => finish(false);
        dialog.showModal();
    });
};

const showMessage = async (message) => {
    if (typeof document === 'undefined') {
        if (typeof window !== 'undefined' && typeof window.alert === 'function') {
            window.alert(message);
        }
        return;
    }

    const dialog = document.getElementById('messagePrompt');
    const dialogMessage = document.getElementById('messagePromptText');
    const okButton = document.getElementById('messagePromptOk');

    if (!dialog || !dialogMessage || !okButton || typeof dialog.showModal !== 'function') {
        if (typeof window !== 'undefined' && typeof window.alert === 'function') {
            window.alert(message);
        }
        return;
    }

    await new Promise((resolve) => {
        let settled = false;
        const finish = () => {
            if (settled) {
                return;
            }
            settled = true;
            okButton.onclick = null;
            dialog.removeEventListener('close', onClose);
            if (dialog.open) {
                dialog.close();
            }
            resolve();
        };
        const onClose = () => finish();

        dialog.addEventListener('close', onClose, { once: true });
        dialogMessage.textContent = message;
        okButton.onclick = finish;
        dialog.showModal();
    });
};

if (typeof window !== 'undefined') {
    const hasExistingWindowHandler = typeof window.confirmAction === 'function' && window.confirmAction !== requestUserConfirmation;
    if (!hasExistingWindowHandler) {
        window.confirmAction = requestUserConfirmation;
    }
    window.showMessage = showMessage;
}

if (typeof globalThis !== 'undefined') {
    const hasExistingGlobalHandler = typeof globalThis.confirmAction === 'function' && globalThis.confirmAction !== requestUserConfirmation;
    if (!hasExistingGlobalHandler) {
        globalThis.confirmAction = requestUserConfirmation;
    }
}

function setupFullscreenPrompt() {
    const dialog = document.getElementById('fullscreenPrompt');
    const enterFullscreenButton = document.getElementById('enterFullscreen');
    const errorMessage = document.getElementById('fullscreenPromptError');

    if (!dialog || !enterFullscreenButton || !errorMessage || typeof dialog.showModal !== 'function') {
        console.error('Fullscreen prompt could not be initialized.');
        return;
    }

    enterFullscreenButton.addEventListener('click', async () => {
        try {
            await document.documentElement.requestFullscreen();
            dialog.close();
        } catch (error) {
            const message = error && typeof error.message === 'string' ? error.message : String(error);
            errorMessage.textContent = `Unable to enter fullscreen: ${message}`;
            console.error(`Error entering fullscreen mode: ${message}`);
        }
    });

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        const landscapeQuery = window.matchMedia('(orientation: landscape)');
        let wasLandscape = landscapeQuery.matches;

        const onOrientationChange = (event) => {
            const isLandscape = event.matches;
            if (shouldPromptForFullscreen(wasLandscape, isLandscape, Boolean(document.fullscreenElement))) {
                if (!dialog.open) {
                    errorMessage.textContent = '';
                    dialog.showModal();
                }
            } else if (!isLandscape && dialog.open) {
                dialog.close();
            }
            wasLandscape = isLandscape;
        };

        if (typeof landscapeQuery.addEventListener === 'function') {
            landscapeQuery.addEventListener('change', onOrientationChange);
        } else if (typeof landscapeQuery.addListener === 'function') {
            landscapeQuery.addListener(onOrientationChange);
        }
    }

    dialog.showModal();
}

function shouldPromptForFullscreen(wasLandscape, isLandscape, isFullscreen) {
    return !wasLandscape && isLandscape && !isFullscreen;
}


// Linear Congruential Generator (LCG) for pseudo-random number generation
class LCG {
    constructor(seed) {
        this.seed = seed;
        // Optimal parameters for a 32-bit LCG (from Numerical Recipes)
        this.m = Math.pow(2, 31); // Modulus
        this.a = 1103515245;      // Multiplier
        this.c = 12345;           // Increment
    }

    // Generates the next pseudo-random integer
    next() {
        this.seed = (this.a * this.seed + this.c) % this.m;
        return this.seed;
    }

    // Generates a pseudo-random float between 0 (inclusive) and 1 (exclusive)
    random() {
        return this.next() / this.m;
    }
}

const generator = new LCG(Date.now()); // Initialize with current time as seed

// Fisher-Yates Shuffle using the LCG
function fisherYatesShuffle(arr) {
    let n = arr.length;
    for (let i = n - 1; i > 0; i--) {
        let j = Math.floor(generator.random() * (i + 1)); // Random index from 0 to i
        [arr[i], arr[j]] = [arr[j], arr[i]]; // Swap elements
    }
    return arr;
}

function scrollToElement(element) {
    const targetElement = document.getElementById(element);

    targetElement.scrollIntoView({
        behavior: 'smooth', // Optional: for smooth scrolling animation
        block: 'start'      // Optional: aligns the element to the top of the viewport
    });
}

// Format the UTC time stamp in a nicer way
const formatTimestamp = (timestamp)=> {
    const datetime = new Date(timestamp)
    const dateString = datetime.toISOString().split('T')[0];
    const timeString = datetime.toTimeString().split(' ')[0];
    return `${dateString} ${timeString}`;
}

// Convert a string to Title Case
function toTitleCase(str) {
    return str.replace(
        /\w\S*/g,
        text => text.charAt(0).toUpperCase() + text.substring(1).toLowerCase()
    );
}

function checkLocalStorageAvailable() {
    try {
        localStorage.setItem('test', 'test');
        localStorage.removeItem('test');
    } catch (e) {
        const crappleWarning = document.getElementById('crappleWarning');
        if (crappleWarning) crappleWarning.style.display = 'block';
    }
}

let cachedTipOfTheDayFiles = null;  // cache for tip of the day files


function showTipOfTheDay() {
    const tipSection = document.getElementById('tipOfTheDay');
    const tipContent = document.getElementById('tipContent');
    if (!tipSection || !tipContent) return;

    const loadTip = () => {
        if (!cachedTipOfTheDayFiles || cachedTipOfTheDayFiles.length === 0) {
            throw new Error('No tip of the day files available');
        }

        const randomTip = cachedTipOfTheDayFiles[Math.floor(generator.random() * cachedTipOfTheDayFiles.length)];
        fetch(`${randomTip.url}`)
            .then(response => {
                if (!response.ok) {
                    throw new Error('Failed to fetch tip markdown');
                }
                return response.json();
            })
            .then(data => {
                const fileContent = data.content ? decodeURIComponent(escape(window.atob(data.content))) : '';
                tipContent.innerHTML = marked.parse(fileContent);
                tipSection.style.display = 'block';
                autoCollapse('tipOfTheDay');
                // scroll to the end of the Tip of the Day section so the tip is visible
                setTimeout(() => {
                    const tipOfTheDaySeparator = document.getElementById('tipOfTheDaySeparator');
                    try {
                        tipOfTheDaySeparator.scrollIntoView({ behavior: 'smooth', block: 'end' });
                    } catch (e) {
                        tipOfTheDaySeparator.scrollIntoView();
                    }
                }, 100);
            })
            .catch(() => {
                tipSection.style.display = 'none';
            });
    };

    // If files are already cached, load a random tip directly
    if (cachedTipOfTheDayFiles && Array.isArray(cachedTipOfTheDayFiles) && cachedTipOfTheDayFiles.length > 0) {
        loadTip();
    } else {
        // Load the list of tip files first, then load a random tip
        fetch(`https://api.github.com/repos/${repoOwner}/backgammon-tips/contents/Tips`)
            .then(response => {
                if (!response.ok) {
                    throw new Error('Tips folder not found');
                }
                return response.json();
            })
            .then(files => {
                if (!Array.isArray(files) || files.length === 0) {
                    throw new Error('No tips available');
                }

                cachedTipOfTheDayFiles = files.filter(file => file.type === 'file' && file.name.toLowerCase().endsWith('.md'));
                if (cachedTipOfTheDayFiles.length === 0) {
                    throw new Error('No tip of the day files found');
                }
                loadTip();
            });
    }
}

function restTipOfTheDay() {
    const tipContent = document.getElementById('tipContent');
    if (tipContent) tipContent.innerHTML = ``;
}   

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        setupFullscreenPrompt,
        shouldPromptForFullscreen
    };
}

function scrollToElement(element) {
    const targetElement = document.getElementById(element);

    targetElement.scrollIntoView({
        behavior: 'smooth', // Optional: for smooth scrolling animation
        block: 'start'      // Optional: aligns the element to the top of the viewport
    });
}
