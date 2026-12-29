import { suggestGoals } from './goal-calculator.js';

const $ = (selector) => document.querySelector(selector);

document.addEventListener('submit', (event) => {
    const message = event.target.dataset.confirm;
    if (message && !confirm(message)) event.preventDefault();
});

const logForm = $('#log-form');
if (logForm) {
    const food = JSON.parse(logForm.dataset.food);
    const { amount, measure, eaten_on: day } = logForm.elements;
    const { currency, left, label, day: budgetDay } = logForm.dataset;
    const money = (value) => `${currency} ${value.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const showCost = (eaten) => {
        const line = $('#cost');
        if (!line) return;
        const cost = (food.price * eaten) / food.package_size;
        line.textContent = money(cost);
        const note = $('#budget-note');
        // The amount left was worked out for the day the page opened on.
        note.hidden = left === undefined || day.value !== budgetDay || left - cost >= 0;
        if (!note.hidden) note.textContent = `This would put you ${money(cost - left)} over your food budget ${label}.`;
    };
    const update = () => {
        const eaten = (parseFloat(amount.value) || 0) * (measure.value === 'serving' ? food.serving_size : 1);
        for (const out of logForm.querySelectorAll('[data-out]')) {
            const macro = out.dataset.out;
            const value = (food[macro] * eaten) / food.basis_amount;
            out.textContent = value.toLocaleString('en', { maximumFractionDigits: macro === 'calories' ? 0 : 1 });
        }
        showCost(eaten);
    };
    measure.addEventListener('change', () => {
        const serving = food.serving_size;
        const value = parseFloat(amount.value) || 0;
        amount.value = +(measure.value === 'serving' ? value / serving : value * serving).toFixed(2);
        update();
    });
    amount.addEventListener('input', update);
    day.addEventListener('change', update);
    update();
}

const foodForm = $('#food-form');
if (foodForm) {
    const fields = foodForm.elements;
    const note = $('#energy-check');

    // Protein and carbs give about 4 kcal per gram and fat about 9, so a misread number shows up here.
    const checkEnergy = () => {
        const [calories, protein, carbs, fat] = ['calories', 'protein', 'carbs', 'fat'].map((key) => parseFloat(fields[key].value));
        const expected = protein * 4 + carbs * 4 + fat * 9;
        const off = Math.abs(expected - calories);
        note.hidden = !(off > 25 && off > Math.max(expected, calories) * 0.25);
        if (!note.hidden) {
            note.textContent = `These macros add up to about ${Math.round(expected)} kcal, not ${Math.round(calories)}. Check the numbers against the label. High-fibre, sugar-free or alcoholic foods can differ.`;
        }
    };
    foodForm.addEventListener('input', (event) => {
        event.target.closest('.field')?.classList.remove('check');
        checkEnergy();
    });
    checkEnergy();

    const photo = $('#label-photo');
    photo?.addEventListener('change', async () => {
        const file = photo.files[0];
        if (!file) return;
        const button = $('#label-button');
        const progress = $('#scan-progress');
        const status = $('#scan-status');
        const busy = (on) => {
            photo.disabled = on;
            button.setAttribute('aria-disabled', on);
            progress.hidden = !on;
        };
        busy(true);
        progress.value = 0;
        status.textContent = 'Reading the label. The first time takes longer.';
        try {
            const { readLabel } = await import('./label-reader.js');
            const { text, result } = await readLabel(file, (value) => (progress.value = value));
            const required = ['basis_amount', 'calories', 'protein', 'carbs', 'fat'];
            for (const key of [...required, 'serving_size']) {
                fields[key].value = result[key] ?? '';
                fields[key].closest('.field').classList.toggle('check', required.includes(key) && result[key] == null);
            }
            fields.unit.value = result.unit ?? 'g';
            if (result.package_size) fields.package_size.value = result.package_size;
            const found = required.slice(1).filter((key) => result[key] != null).length;
            status.textContent = found === 4 && result.basis_amount
                ? `Label read. Check the numbers against the packet, then add the name${fields.package_size.value ? ' and price' : ', price and packet size'}.${result.serving_estimated ? ` The ${result.serving_size} ${fields.unit.value} serving was worked out from the two columns, so check that too.` : ''}`
                : found
                    ? 'Some values could not be read. Fill in the marked boxes, or try a closer photo.'
                    : 'No nutrition values found. Try a closer, flatter photo of just the table.';
            $('#scan-details').hidden = false;
            $('#scan-text').textContent = text.trim() || 'No text was read.';
            button.textContent = 'Try another photo';
            checkEnergy();
        } catch (error) {
            console.error(error);
            status.textContent = 'The photo could not be read. Try another photo, or type the values in below.';
        } finally {
            busy(false);
            photo.value = '';
        }
    });
}

const calculator = $('#calculator-form');
if (calculator) {
    let suggestion = null;
    calculator.addEventListener('input', () => {
        const { sex, activity, aim, ...numbers } = Object.fromEntries(new FormData(calculator));
        const [age, weight, height] = ['age', 'weight', 'height'].map((key) => parseFloat(numbers[key]));
        suggestion = suggestGoals({ sex, activity, aim, age, weight, height });
        $('#suggestion').hidden = !suggestion;
        if (!suggestion) return;
        for (const out of calculator.querySelectorAll('[data-suggest]')) {
            out.textContent = suggestion[out.dataset.suggest].toLocaleString('en');
        }
        $('#suggestion-note').hidden = !suggestion.note;
        $('#suggestion-note').textContent = suggestion.note;
    });
    calculator.addEventListener('submit', (event) => {
        event.preventDefault();
        if (!suggestion) return;
        const goals = $('#goals-form');
        for (const macro of ['calories', 'protein', 'carbs', 'fat']) goals.elements[`goal_${macro}`].value = suggestion[macro];
        goals.scrollIntoView({ block: 'start' });
        goals.elements.goal_calories.focus({ preventScroll: true });
    });
}
