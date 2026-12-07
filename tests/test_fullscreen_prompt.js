const test = require('node:test');
const assert = require('node:assert/strict');

const { setupFullscreenPrompt, shouldPromptForFullscreen } = require('../src/SupportingFunctions.js');

test('shows the fullscreen prompt at startup', () => {
    let showModalCalls = 0;
    const dialog = {
        open: false,
        showModal() {
            showModalCalls += 1;
            this.open = true;
        },
        close() {
            this.open = false;
        }
    };
    const button = { addEventListener() {} };
    const errorMessage = { textContent: '' };
    const previousDocument = global.document;
    const previousWindow = global.window;

    global.document = {
        fullscreenElement: null,
        documentElement: { requestFullscreen: async () => {} },
        getElementById(id) {
            return {
                fullscreenPrompt: dialog,
                enterFullscreen: button,
                fullscreenPromptError: errorMessage
            }[id];
        }
    };
    global.window = {
        matchMedia() {
            return { matches: false, addEventListener() {} };
        }
    };

    try {
        setupFullscreenPrompt();
        assert.equal(showModalCalls, 1);
    } finally {
        global.document = previousDocument;
        global.window = previousWindow;
    }
});

test('prompts when entering landscape while windowed', () => {
    assert.equal(shouldPromptForFullscreen(false, true, false), true);
});

test('does not prompt when landscape change is already fullscreen', () => {
    assert.equal(shouldPromptForFullscreen(false, true, true), false);
});

test('does not prompt while remaining in or moving to portrait', () => {
    assert.equal(shouldPromptForFullscreen(false, false, false), false);
    assert.equal(shouldPromptForFullscreen(true, true, false), false);
    assert.equal(shouldPromptForFullscreen(true, false, false), false);
});
