import assert from 'node:assert/strict';
import test from 'node:test';
import { suggestGoals } from '../../resources/js/goal-calculator.js';

const person = { sex: 'male', age: 30, weight: 70, height: 175, activity: 'moderate', aim: 'keep' };

test('uses Mifflin-St Jeor with the activity factor', () => {
    // 700 + 1093.75 - 150 + 5 = 1648.75; x 1.55 = 2555.6
    assert.deepEqual(suggestGoals(person), { calories: 2560, protein: 112, carbs: 337, fat: 85, note: '' });
    // 600 + 1000 - 125 - 161 = 1314; x 1.375 = 1806.75
    assert.equal(suggestGoals({ ...person, sex: 'female', age: 25, weight: 60, height: 160, activity: 'light' }).calories, 1810);
});

test('aim moves the calories down or up', () => {
    assert.equal(suggestGoals({ ...person, aim: 'lose' }).calories, 2170);
    assert.equal(suggestGoals({ ...person, aim: 'gain' }).calories, 2810);
});

test('macros add up to the calories', () => {
    for (const weight of [45, 80, 130, 250]) {
        const { calories, protein, carbs, fat } = suggestGoals({ ...person, weight, aim: 'lose' });
        assert.ok(Math.abs(protein * 4 + carbs * 4 + fat * 9 - calories) <= 4);
        assert.ok(protein * 4 <= calories * 0.36 && carbs > 0);
    }
});

test('never suggests a very low target or weight loss when underweight', () => {
    const low = suggestGoals({ sex: 'female', age: 70, weight: 50, height: 150, activity: 'sitting', aim: 'lose' });
    assert.equal(low.calories, 1200);
    assert.match(low.note, /doctor/);
    const thin = { ...person, weight: 50 };
    assert.equal(suggestGoals({ ...thin, aim: 'lose' }).calories, suggestGoals(thin).calories);
    assert.match(suggestGoals({ ...thin, aim: 'lose' }).note, /already low/);
});

test('gives nothing for missing, under-18 or impossible answers', () => {
    for (const change of [{ sex: '' }, { age: NaN }, { age: 17 }, { weight: 0 }, { height: 1.75 }, { activity: '' }, { aim: 'x' }]) {
        assert.equal(suggestGoals({ ...person, ...change }), null);
    }
});
