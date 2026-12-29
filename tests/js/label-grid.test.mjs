import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readGrid } from '../../resources/js/label-grid.js';

// Three readings of a real snack wrapper: two tables side by side, slanted, with white headings and misread units.
const passes = JSON.parse(readFileSync(new URL('./fixtures/side-by-side-label.json', import.meta.url), 'utf8'))
    .map((pass) => pass.map(([text, confidence, left, right, y, height]) => ({ text, confidence, left, right, x: (left + right) / 2, y, height })));
const without = (test) => passes.map((pass) => pass.filter((word) => !test(word)));

test('two slanted tables side by side are read per 100 g', () => {
    assert.deepEqual(readGrid(passes), {
        result: {
            basis_amount: 100, unit: 'g', serving_size: 22, serving_estimated: true, calories: 450, protein: 9, carbs: 68, fat: 16, missing: [],
        },
        quality: 5.5,
    });
});

test('fat stays separate from the indented row that it touches', () => {
    const touching = passes.map((pass) => {
        const next = pass.find(({ text }) => /^Monouns/.test(text));
        return pass.map((word) => (word.text === 'Fat' && word.left < 100 && next ? { ...word, y: next.y - 14 } : word));
    });
    assert.equal(readGrid(touching)?.result.fat, 16);
});

test('a misread digit in the heading is only accepted beside a serving column', () => {
    for (const text of ['300', '00', 'WO']) {
        const misread = passes.map((pass) => pass.map((word) => (/^100$/.test(word.text) && word.y < 150 ? { ...word, text } : word)));
        assert.equal(readGrid(misread)?.result.calories, 450, text);
        assert.equal(readGrid(misread.map((pass) => pass.filter((word) => !/^S.rving$/i.test(word.text)))), null, `${text} alone`);
    }
});

test('a table that cannot be confirmed gives nothing instead of a guess', () => {
    assert.equal(readGrid(without(({ y }) => y < 130)), null, 'no headings');
    assert.equal(readGrid(without(({ text }) => /^Protein$/.test(text))), null, 'no protein row');
    assert.equal(readGrid(without(({ text }) => /^450$/.test(text))), null, 'no calories');
    assert.equal(readGrid([]), null);
});

test('numbers that do not add up to the calories are refused', () => {
    const changed = passes.map((pass) => pass.map((word) => (/^68/.test(word.text) ? { ...word, text: '28' } : word)));
    assert.equal(readGrid(changed), null);
});
