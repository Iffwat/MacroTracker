// Reads tables by word position: panels side by side, rows that slant across a wrapper, headings in white on dark.
// Everything is cross-checked, so a table that does not add up gives null instead of a guess.
import { describe, energyOf, labelQuality, round, toNumber } from './label-parser.js';

const MACROS = ['protein', 'carbs', 'fat'];
const LETTERS = { S: '5', s: '5', O: '0', o: '0', l: '1', I: '1', '|': '1', ']': '1' };
const UNITS = [
    ['kj', /^kj$/i],
    ['kcal', /^k[a-z!|1]{2,3}$/i],
    ['mg', /^(?:m[gq9]|[uµμpyvhb]g|[a-z]ug)$/i],
    ['g', /^[gq9§]$/i],
];
const unitOf = (text) => UNITS.find(([, regex]) => regex.test(text))?.[0] ?? null;
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];

/** Turns Tesseract's nested result into flat words with their position. */
export function flatWords(blocks) {
    return (blocks ?? [])
        .flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words)))
        .filter((word) => word.confidence >= 20 && word.text.trim())
        .map(({ text, confidence, bbox }) => ({
            text: text.trim(), confidence, left: bbox.x0, right: bbox.x1, x: (bbox.x0 + bbox.x1) / 2, y: (bbox.y0 + bbox.y1) / 2, height: bbox.y1 - bbox.y0,
        }));
}

// All plausible values of one printed number, each with a cost for how much has to be assumed.
function readings(raw, unit, confidence) {
    const base = 1 - confidence / 100;
    const list = [];
    const add = (digits, valueUnit, cost) => {
        if (!/^\d+(?:[.,]\d+)?$/.test(digits)) return;
        const value = toNumber(digits);
        list.push({ value, unit: valueUnit, cost: base + cost });
        if (Number.isInteger(value) && value >= 10) list.push({ value: value / 10, unit: valueUnit, cost: base + cost + 2 });
    };
    add(raw, unit, unit ? 0 : 0.5);
    // The letter g is easily read as a 9 or 4, on its own or before the g itself.
    if ((!unit || unit === 'g') && raw.length > 1) {
        if (/[94]$/.test(raw)) add(raw.slice(0, -1), 'g', unit ? 1.5 : 1);
        if (/49$/.test(raw) && raw.length > 2) add(raw.slice(0, -2), 'g', 1.5);
    }
    return list;
}

function readNumbers(words, height) {
    const used = new Set();
    return [...words].sort((a, b) => a.left - b.left).flatMap((word) => {
        if (used.has(word)) return [];
        const match = word.text.match(/^([\dSsOolI|\]]+(?:[.,][\dOol]+)?)([a-zµμ§]{0,4})$/);
        if (!match) return [];
        const raw = match[1].replace(/[^\d.,]/g, (letter) => LETTERS[letter]);
        let unit = match[2] ? unitOf(match[2]) : null;
        if (match[2] && !unit) return [];
        if (!unit) {
            const next = words.find((other) => other !== word && other.left >= word.right - height * 0.3
                && other.left - word.right < height * 1.3 && Math.abs(other.y - word.y) < height * 0.6 && unitOf(other.text));
            if (next) {
                unit = unitOf(next.text);
                used.add(next);
            }
        }
        if (!/\d/.test(match[1]) && !unit) return [];
        return [{ x: word.x, y: word.y, readings: readings(raw, unit, word.confidence) }];
    });
}

// Words that stand next to each other form one label, such as "Energy from Fat".
function readLabels(words, height) {
    const lines = [];
    for (const word of [...words].sort((a, b) => a.left - b.left)) {
        const letters = word.text.toLowerCase().replace(/[^a-z]/g, '');
        if (letters.length < 3 || /\d/.test(word.text) || unitOf(word.text)) continue;
        const line = lines.find((item) => {
            const last = item.at(-1);
            // On a slant, "Fat" can end up level with the indented row below it.
            if (item.length === 1 && last.letters === 'fat' && /^(?:mono|poly|satur|trans)/.test(letters)) return false;
            return word.left - last.right < height * 1.5 && word.left > last.left && Math.abs(word.y - last.y) < height * 0.6;
        });
        if (line) line.push({ ...word, letters });
        else lines.push([{ ...word, letters }]);
    }
    return lines.map((line) => ({
        ...describe(line.map(({ letters }) => letters)),
        x: line.reduce((sum, { x }) => sum + x, 0) / line.length,
        y: line.reduce((sum, { y }) => sum + y, 0) / line.length,
    })).filter(({ field }) => field);
}

// Several readings of the same photo are combined into one cell for each printed number.
function mergeCells(cells, height) {
    const merged = [];
    for (const cell of cells) {
        const same = merged.find((other) => Math.abs(other.x - cell.x) < height * 1.2 && Math.abs(other.y - cell.y) < height * 0.45);
        if (same) same.readings.push(...cell.readings);
        else merged.push({ ...cell, readings: [...cell.readings] });
    }
    return merged;
}

function findColumns(cells, height) {
    const columns = [];
    for (const cell of [...cells].sort((a, b) => a.x - b.x)) {
        const column = columns.at(-1);
        if (column && cell.x - column.at(-1).x < height * 1.8) column.push(cell);
        else columns.push([cell]);
    }
    return columns.filter((column) => column.length >= 3).map((column) => ({ x: median(column.map(({ x }) => x)), cells: column }));
}

function findPanels(columns, labels) {
    const panels = [];
    columns.forEach((column, i) => {
        const from = columns[i - 1]?.x ?? -Infinity;
        const between = labels.filter(({ x }) => x > from && x < column.x);
        if (between.length >= 2) panels.push({ labels: between, columns: [column] });
        else panels.at(-1)?.columns.push(column);
    });
    return panels;
}

function fits(field, cell) {
    const units = cell.readings.map(({ unit }) => unit).filter(Boolean);
    if (!units.length || field === 'other') return true;
    return units.some((unit) => (field === 'energy' ? unit === 'kcal' || unit === 'kj' : unit === 'g'));
}

// Labels and numbers may sit on different heights. The slant that pairs most rows, with units that make sense, is used.
function alignRows({ labels, columns }, height) {
    const cellFor = (label, column, slope) => {
        const y = label.y + slope * (column.x - label.x);
        const [cell] = [...column.cells].sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y));
        return Math.abs(cell.y - y) < height * 0.7 ? { cell, off: Math.abs(cell.y - y) / height } : null;
    };
    let best = null;
    for (let step = -30; step <= 30; step++) {
        const slope = step / 200;
        let score = -Math.abs(slope);
        for (const label of labels) {
            for (const column of columns) {
                const match = cellFor(label, column, slope);
                if (match) score += fits(label.field, match.cell) ? 1 - match.off * 0.5 : -2;
            }
        }
        if (!best || score > best.score) best = { slope, score };
    }
    return labels.map((label) => ({ field: label.field, cells: columns.map((column) => cellFor(label, column, best.slope)?.cell ?? null) }));
}

// "Per 100 g" above a column. Returns the position of that column within its panel. A misread number ("300",
// "00", "WO") is accepted next to a "Per Serving" heading, because labels only pair a serving with 100 g or 100 ml.
function findPer100(words, panels, height) {
    for (const word of words) {
        if (!/^(?:[\dIl|]?[0Oo]{2}|[WYK][0O])(?:g|m[l1I])?$/.test(word.text)) continue;
        const beside = (test) => words.find((other) => Math.abs(other.y - word.y) < height * 0.6 && test(other));
        if (!beside((other) => /^\W*(?:p[aeu]r|setiap|tiap|bagi)$/i.test(other.text) && word.left - other.right < height * 1.5 && other.left < word.left)) continue;
        if (!/^[1Il|][0Oo]/.test(word.text) && !beside((other) => /^(?:s[ae]rv[il1]ng|h[il1]dangan|sajian)$/i.test(other.text))) continue;
        const after = beside((other) => /^m[l1I|]$/i.test(other.text) && other.left - word.right < height * 1.3 && other.left > word.left);
        for (const { columns } of panels) {
            const index = columns.findIndex((column) => Math.abs(column.x - word.x) < height * 3 && column.cells.filter(({ y }) => y > word.y + height).length >= 3);
            if (index >= 0) return { index, unit: after || /m/.test(word.text) ? 'ml' : 'g' };
        }
    }
    return null;
}

function cheapest(cells, accept) {
    const values = new Map();
    for (const cell of cells) {
        for (const reading of cell?.readings ?? []) {
            const value = accept(reading);
            if (value !== null && reading.cost < (values.get(value) ?? Infinity)) values.set(value, reading.cost);
        }
    }
    return [...values].map(([value, cost]) => ({ value, cost })).sort((a, b) => a.cost - b.cost).slice(0, 8);
}

const asKcal = ({ value, unit }) => (unit === 'kcal' || unit === null ? value : unit === 'kj' ? round(value / 4.184, 1) : null);
const asGrams = ({ value, unit }) => (unit === 'g' || unit === null ? value : null);

// The serving that explains most rows, allowing for the rounding on the label.
function estimateServing(rows, index) {
    const other = index === 0 ? 1 : 0;
    const half = (value) => (Number.isInteger(value) ? 0.5 : 0.05);
    const seen = new Set();
    const ranges = rows.flatMap(({ cells }) => {
        // Each reading of the photo lists its labels again, but a printed row gets one vote.
        if (seen.has(cells[index])) return [];
        seen.add(cells[index]);
        const [serving, full] = [cells[other], cells[index]].map((cell) => cell && [...cell.readings].sort((a, b) => a.cost - b.cost)[0]);
        if (!serving?.value || !full?.value || serving.cost > 0.6 || full.cost > 0.6) return [];
        return [[(serving.value - half(serving.value)) / (full.value + half(full.value)) * 100, (serving.value + half(serving.value)) / (full.value - half(full.value)) * 100]];
    });
    let best = { votes: 0, sizes: [] };
    for (let size = 1; size <= 500; size++) {
        const votes = ranges.filter(([low, high]) => size >= low && size <= high).length;
        if (votes > best.votes) best = { votes, sizes: [size] };
        else if (votes === best.votes) best.sizes.push(size);
    }
    return best.votes >= 4 && best.votes >= ranges.length * 0.6 && best.sizes.length === 1 ? best.sizes[0] : null;
}

/** Values per 100 g or ml from one or more readings (lists of flat words) of the same picture, or null. */
export function readGrid(passes) {
    const words = passes.flat();
    if (words.length < 10) return null;
    const height = median(words.map((word) => word.height));
    const labels = passes.flatMap((pass) => readLabels(pass, height));
    const cells = mergeCells(passes.flatMap((pass) => readNumbers(pass, height)), height);
    const panels = findPanels(findColumns(cells, height), labels);
    const per100 = findPer100(words, panels, height);
    if (!per100) return null;

    const rows = panels.filter(({ columns }) => columns.length > per100.index).flatMap((panel) => alignRows(panel, height));
    const options = (field, accept) => cheapest(rows.filter((row) => row.field === field).map((row) => row.cells[per100.index]), accept);
    const [protein, carbs, fat] = MACROS.map((field) => options(field, asGrams));

    let best = null;
    for (const energy of options('energy', asKcal)) {
        const allowed = Math.max(8, energy.value * 0.08);
        for (const p of protein) for (const c of carbs) for (const f of fat) {
            const values = { protein: p.value, carbs: c.value, fat: f.value };
            const off = Math.abs(energyOf(values) - energy.value) / allowed;
            if (off > 1 || p.value + c.value + f.value > 102) continue;
            const cost = energy.cost + p.cost + c.cost + f.cost + off;
            if (!best || cost < best.cost) best = { cost, values: { calories: energy.value, ...values } };
        }
    }
    if (!best) return null;

    const serving = estimateServing(rows, per100.index);
    const result = { basis_amount: 100, unit: per100.unit, serving_size: serving, serving_estimated: serving !== null, ...best.values };
    result.missing = serving === null ? ['serving_size'] : [];
    return { result, quality: labelQuality(result) };
}
