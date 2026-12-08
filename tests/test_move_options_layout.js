const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '../src/RollRecall.css'), 'utf8');

function getRule(source, selector) {
    const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rule = source.match(new RegExp(`${escapedSelector}\\s*\\{([^}]*)\\}`));
    assert.ok(rule, `Expected CSS rule for ${selector}`);
    return rule[1];
}

test('move option buttons are larger and constrained to their container', () => {
    const options = getRule(css, '#moveOptions');
    const buttons = getRule(css, '#moveOptions .btn-outline-primary');

    assert.match(options, /width:\s*100%/);
    assert.match(options, /max-width:\s*100%/);
    assert.match(buttons, /width:\s*100%/);
    assert.match(buttons, /max-width:\s*100%/);
    assert.match(buttons, /margin-inline:\s*0/);
    assert.match(buttons, /font-size:\s*clamp\(1\.375rem,/);
});

test('landscape option column can shrink within the viewport', () => {
    const landscape = css.match(/@media \(orientation: landscape\) and \(max-height: 600px\)\s*\{([\s\S]*)\}\s*$/);
    assert.ok(landscape, 'Expected landscape layout rules');

    const playArea = getRule(landscape[1], '#landscapePlayArea');
    const options = getRule(landscape[1], '#moveOptions .btn-outline-primary');

    assert.match(playArea, /grid-template-columns:\s*minmax\(0,\s*0\.8fr\)\s+minmax\(0,\s*3fr\)\s+minmax\(0,\s*1\.2fr\)/);
    assert.match(options, /font-size:\s*clamp\(1\.375rem,/);
});

test('blunder info text uses a slightly smaller font', () => {
    const blunderInfo = getRule(css, '#blunderInfo .form-control');
    const landscape = css.match(/@media \(orientation: landscape\) and \(max-height: 600px\)\s*\{([\s\S]*)\}\s*$/);
    assert.ok(landscape, 'Expected landscape layout rules');
    const landscapeBlunderInfo = getRule(landscape[1], '#blunderInfo .form-control');

    assert.match(blunderInfo, /font-size:\s*0\.95rem/);
    assert.match(landscapeBlunderInfo, /font-size:\s*var\(--landscape-choice-font-size\)/);
    assert.match(landscape[1], /--landscape-choice-font-size:\s*clamp\(0\.9rem,\s*2\.7vh,\s*1\.1rem\)/);
});
