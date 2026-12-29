const KEYWORDS = Object.entries({
    energy: ['energy', 'energi', 'tenaga', 'calories', 'calorie', 'kalori'],
    protein: ['protein', 'proteins'],
    carbs: ['carbohydrate', 'carbohydrates', 'karbohidrat', 'carbs'],
    fat: ['fat', 'fats', 'lemak'],
    other: [
        'saturated', 'saturates', 'unsaturated', 'tepu', 'trans', 'monounsaturated', 'monounsaturates', 'monotaktepu',
        'polyunsaturated', 'polyunsaturates', 'politaktepu', 'mono', 'poly', 'poli', 'omega', 'acid', 'acids', 'asid',
        'cholesterol', 'kolesterol', 'sugar', 'sugars', 'gula', 'sucrose', 'lactose', 'starch', 'fibre', 'fiber', 'serat',
        'sodium', 'natrium', 'salt', 'garam', 'calcium', 'kalsium', 'potassium', 'kalium', 'iron', 'vitamin',
    ],
}).flatMap(([field, words]) => words.map((word) => [word, field]));

const FAT_EXCLUDES = /^(?:saturate|unsat|tepu|trans|mono|poly|poli|omega|acid|asid|from|daripada|chol|kole)/;
const MACROS = ['protein', 'carbs', 'fat'];
const KJ_PER_KCAL = 4.184;

const NUMBER = /(?:\d{1,3},\d{3}(?!\d)|[\dOolI]{1,5}(?:[.,][\dOolI]{1,3})?)(?![\d]|[.,]\d)/y;
const PERCENT = /[\dOolI.,]+\s?%/y;
const UNIT = /\(?\s?(?:(k[\s.]?[ckeo][ao][a-z1|]?|cals?)|(k(?:[j\])di1](?![a-z])|(?![a-z])))|(m[gq]|mcg|[uµ]g)|(m[l1i|])|(g(?:rams?)?|q))(?![a-z\d])\.?/iy;
const GLUED_UNIT = new RegExp(UNIT.source.replace('(?![a-z\\d])', '(?![a-z])'), 'iy');
const UNIT_NAMES = ['kcal', 'kj', 'mg', 'ml', 'g'];

const G_OR_ML = String.raw`(\d+(?:[.,]\d+)?)\s*(?:(m[l1i|])|g(?:rams?)?|q)(?![a-z])`;
const PER_100 = /(?:\b(?:per|setiap|tiap|each|for|bagi|dalam)|\/)\s*(?:[1lI][0OoQ]{2}\s*(?:(m[lL1iI|])|g|G|q|9))(?![a-z\d])/i;
const PER_SERVING = /(?<!sa[il1]z\s*)(?:\b(?:per|setiap|tiap|each)\s*(?:serv\w*|h[il1]dan\w+|sajian|portion)|\bseh[il1]dan\w+)/i;
const PER_AMOUNT = new RegExp(String.raw`\b(?:per|setiap)\s*${G_OR_ML}`, 'gi');
const SERVING_SIZE = /(?:serv\w*|portion)\s*s[il1]ze|sa[il1]z\s*(?:se)?(?:h[il1]dan\w+|sajian)/gi;
const TABLE_WORDS = /serv\w+\s*per|h[il1]dan\w+\s*(?:per|setiap)|(?:per|setiap)\s*[1l][0o]{2}|energy|tenaga|[ck]alor|protein|\bfat\b|lemak|[ck]arbo|\bnet\b|\bberat\b/i;

export const energyOf = ({ protein, carbs, fat }) => protein * 4 + carbs * 4 + fat * 9;
export const round = (value, places = 2) => Math.round(value * 10 ** places) / 10 ** places;
export const toNumber = (raw) => {
    const digits = raw.replace(/[Oo]/g, '0').replace(/[lI]/g, '1');
    if (/^0\d$/.test(digits)) return digits[1] / 10;
    return parseFloat(/^[1-9]\d{0,2},\d{3}$/.test(digits) ? digits.replace(',', '') : digits.replace(',', '.'));
};

function distance(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++) {
            next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        row = next;
    }
    return row[b.length];
}

function fieldOf(word) {
    let best = null;
    let lowest = Infinity;
    for (const [keyword, field] of KEYWORDS) {
        const allowed = Math.min(2, Math.floor(keyword.length / 5));
        if (Math.abs(keyword.length - word.length) > allowed) continue;
        const cost = distance(word, keyword);
        if (cost <= allowed && cost < lowest) [best, lowest] = [field, cost];
    }
    return best;
}

const clean = (text) => text
    .replace(/\r/g, '')
    .replace(/[·•]/g, '.')
    .replace(/(\d):(?=\d)/g, '$1.')
    .replace(/([a-z])([A-Z][a-z])/g, '$1 $2')
    .replace(/([A-Za-z]{3})(?=\d)/g, '$1 ')
    .replace(/(^|[^\d.,])(\d{1,3})(?: \.\s?|\.\s)(?=\d)/gm, '$1$2.')
    .replace(/\b([1-9]) (\d{3})(?=\s?kj)/gi, '$1$2');

function scan(line) {
    const tokens = [];
    const text = line
        .replace(/\bn\s*[x×*]\s*[\d.,]+/gi, ' ')
        .replace(new RegExp(PER_100.source, 'gi'), ' ')
        .replace(/\bnil\b|\btiada\b/gi, '0 g');
    let at = 0;
    const take = (regex) => {
        regex.lastIndex = at;
        const match = regex.exec(text);
        if (match) at = regex.lastIndex;
        return match;
    };
    const takeUnit = (regex) => {
        const match = take(regex);
        if (match) tokens.push({ unit: UNIT_NAMES[match.slice(1).findIndex(Boolean)] });
        return match;
    };
    while (at < text.length) {
        if (take(PERCENT)) continue;
        if (tokens.at(-1)?.raw === undefined && take(/\(\s?9[gq9]?\s?\)/y)) {
            tokens.push({ unit: 'g' });
            continue;
        }
        const start = at;
        const number = take(NUMBER);
        if (number) {
            const raw = number[0];
            tokens.push({ raw, value: toNumber(raw) });
            take(/\s*/y);
            if (takeUnit(GLUED_UNIT)) continue;
            if (/\d/.test(raw) && !/^[a-z]{2}/i.test(text.slice(start + raw.length))) continue;
            tokens.pop();
            at = start;
        }
        if (takeUnit(UNIT)) continue;
        const word = take(/[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\d]*/y);
        if (word) tokens.push({ word: word[0].toLowerCase().replace(/0/g, 'o').replace(/1/g, 'l') });
        else at++;
    }
    return tokens;
}

// A row is a label plus the number groups that follow it, on the same line or on number-only lines below it.
function readRows(lines) {
    const rows = [];
    let pending = null;
    let open = null;

    lines.forEach((line, index) => {
        const tokens = scan(line);
        if (!tokens.length) return;
        let label = [];
        let units = [];
        let row = null;
        let group = null;
        for (const token of tokens) {
            if (token.word) {
                if (token.word.length < 3) continue;
                if (group) [label, units, row, group] = [[], [], null, null];
                label.push(token.word);
            } else if (group) {
                group.push(token);
            } else if (token.unit) {
                units.push(token);
            } else {
                if (label.length) {
                    row = { ...describe(label, pending?.label), line: index, groups: [] };
                    rows.push(row);
                } else if (open) {
                    row = open;
                } else if (pending && !pending.crowded) {
                    row = { ...describe(pending.label), line: index, groups: [] };
                    units = [...pending.units, ...units];
                    rows.push(row);
                } else {
                    row = { field: null, groups: [] };
                }
                group = [...units, token];
                row.groups.push(group);
            }
        }
        if (group) [open, pending] = [row, null];
        else if (label.length) {
            const { field } = describe(label);
            // Two different labels in a row without numbers means a column was read separately, so the pairing is lost.
            const crowded = Boolean(field && pending?.field && pending.field !== field);
            [open, pending] = [null, { label, units, field, crowded }];
        }
    });
    return rows;
}

export function describe(label, previous = []) {
    const fields = label.map(fieldOf);
    let field = fields.findLast(Boolean) ?? null;
    const total = label.some((word) => /^(?:total|jumlah)$/.test(word));
    const context = total || previous.length > 5 ? label : [...previous, ...label];
    if (field === 'fat' && context.some((word) => FAT_EXCLUDES.test(word))) field = 'other';
    if (field === 'carbs' && label.some((word) => /^(?:sugar|gula|fib|serat)/.test(word))) field = 'other';
    return { field, total, calorieWord: label.some((word) => /^[ck]alor/.test(word)) };
}

const numbersOf = (group) => group.flatMap((token, i) => (token.raw === undefined
    ? []
    : [{ ...token, unit: group[i + 1]?.unit ?? null }]));
const hasUnitPrefix = (group) => group[0].unit !== undefined;

const macroGroups = (rows) => rows.filter((row) => row.field && row.field !== 'energy').flatMap((row) => row.groups);

// "7.8 g" can come out as "7.89g". That is only certain when the label otherwise prints one decimal.
function gramsReadTwice(rows) {
    const decimals = macroGroups(rows).flatMap(numbersOf).map(({ raw }) => raw.split(/[.,]/)[1]).filter(Boolean);
    const single = decimals.filter((digits) => digits.length === 1).length;
    return single >= 3 && decimals.every((digits) => digits.length === 1 || /^.9$/.test(digits));
}

function gramsLoseUnit(rows) {
    const numbers = macroGroups(rows).filter((group) => !hasUnitPrefix(group)).flatMap(numbersOf);
    const withUnit = numbers.filter((number) => number.unit === 'g').length;
    const without = numbers.filter((number) => !number.unit && !number.raw.endsWith('9')).length;
    return withUnit > 0 && withUnit > without * 2;
}

function grams(row, nineIsGram, oneDecimal) {
    return row.groups.flatMap((group) => {
        const prefix = hasUnitPrefix(group) ? group[0].unit : null;
        if (prefix && prefix !== 'g') return [];
        const numbers = [];
        for (const number of numbersOf(group)) {
            const previous = numbers.at(-1);
            if (nineIsGram && number.raw === '9' && previous && !previous.unit && !prefix) previous.unit = 'g';
            else numbers.push(number);
        }
        const strayBare = numbers.filter(({ unit }) => unit === 'g').length > 1;
        return numbers
            .filter(({ unit }) => (unit ? unit === 'g' : !strayBare))
            .map(({ raw, value, unit }) => {
                const gluedNine = (oneDecimal && /[.,]\d9$/.test(raw)) || !unit && !prefix && ((nineIsGram && /^(?:\d+|\d+[.,]\d+)9$/.test(raw)) || /^[0Oo]9$/.test(raw));
                return gluedNine ? toNumber(raw.slice(0, -1)) : value;
            });
    });
}

// Units can follow each number, lead the row, or pair up as in "1850/440 kJ/kcal".
function energies(row) {
    const found = { kcal: [], kj: [], bare: [] };
    for (const group of row.groups) {
        const runs = [];
        for (const token of group) {
            const type = token.unit ? 'units' : 'numbers';
            if (runs.at(-1)?.type !== type) runs.push({ type, items: [] });
            runs.at(-1).items.push(token.unit ?? token.value);
        }
        const unitRuns = runs.filter(({ type }) => type === 'units').length;
        const leading = runs[0].type === 'units' && runs.at(-1).type === 'numbers';
        runs.forEach(({ type, items }, i) => {
            if (type !== 'numbers') return;
            const units = (leading ? runs[i - 1] : runs[i + 1] ?? runs[i - 1])?.items ?? [];
            items.forEach((value, n) => {
                // In "5 440 kcal 132 kcal" the stray 5 has no unit of its own.
                const stray = !leading && unitRuns > 1 && units.length === 1 && n < items.length - 1;
                const unit = (stray ? null : units[n % units.length]) ?? 'bare';
                found[unit]?.push(value);
            });
        });
    }
    return found;
}

function readServing(text) {
    const amount = (match) => match && { size: toNumber(match[1]), unit: match[2] ? 'ml' : 'g' };
    const valid = (serving) => (serving?.size > 0 && serving.size <= 2000 ? serving : null);

    for (const match of text.matchAll(SERVING_SIZE)) {
        let rest = text.slice(match.index + match[0].length, match.index + match[0].length + 110);
        const end = rest.search(TABLE_WORDS);
        if (end >= 0) rest = rest.slice(0, end);
        rest = rest.replace(/(\d)[Oo]/g, '$10').replace(/\b[lI](?=\d)/g, '1');
        const serving = amount(rest.match(new RegExp(G_OR_ML, 'i')))
            ?? amount(rest.match(/\((?:[^()\n]*\s)?(\d+(?:[.,]\d+)?)\s?9\s?\)/) ?? rest.match(/^[^\d\n]*(\d{2,})9[ \t]*(?:\n|$)/));
        if (valid(serving)) return serving;
    }
    const header = text.match(new RegExp(`${PER_SERVING.source}([^\\d]{0,40})${G_OR_ML}`, 'i'));
    if (header && !TABLE_WORDS.test(header[1]) && !/(?:per|setiap)\s*$/i.test(header[1])) {
        const serving = valid(amount(header.slice(1)));
        if (serving) return serving;
    }
    for (const match of text.matchAll(PER_AMOUNT)) {
        const serving = valid(amount(match));
        if (serving && serving.size !== 100) return serving;
    }
    return null;
}

// With a known serving size, the ratio between two columns shows which one is per 100.
function per100Column(pairs, servingSize, needed) {
    const expected = Math.log(100 / servingSize);
    if (!servingSize || Math.abs(expected) < 0.15) return null;
    const votes = [0, 0];
    for (const [a, b] of pairs) {
        if (!(a > 0 && b > 0)) continue;
        const ratio = Math.log(a / b);
        if (Math.abs(ratio - expected) < 0.1) votes[0]++;
        if (Math.abs(ratio + expected) < 0.1) votes[1]++;
    }
    const column = votes[0] >= votes[1] ? 0 : 1;
    return votes[column] >= needed && votes[column] > votes[1 - column] ? column : null;
}

// OCR often drops a decimal point ("8.0 g" as "80g"). When the macros weigh more than the food itself, or carry far
// more energy than its calories, a single reading that explains both is accepted. Otherwise values that cannot be
// right are discarded, and merely odd ones are left for the user to check.
function restoreDecimals(result) {
    const { basis_amount: basis, calories } = result;
    const known = MACROS.filter((field) => result[field] !== null);
    const weight = (values) => known.reduce((sum, field) => sum + values[field], 0);
    if (basis === null) return;
    const tooHeavy = weight(result) > basis * 1.02;
    const tooRich = known.length === 3 && calories !== null && energyOf(result) - calories > Math.max(25, calories * 0.25);
    if (!tooHeavy && !tooRich) return;

    const doubtful = known.filter((field) => result[field] >= 10 && Number.isInteger(result[field]));
    if (known.length === 3 && calories !== null) {
        const matches = [];
        for (let mask = 1; mask < 2 ** doubtful.length; mask++) {
            const values = { ...result };
            doubtful.forEach((field, i) => { if (mask & (1 << i)) values[field] = round(values[field] / 10); });
            const off = Math.abs(energyOf(values) - calories);
            if (weight(values) <= basis * 1.02 && off <= Math.max(8, calories * 0.1)) matches.push(values);
        }
        if (matches.length === 1) {
            Object.assign(result, matches[0]);
            return;
        }
    }
    if (!tooHeavy) return;
    for (const field of known) if (result[field] > basis) result[field] = null;
    if (weight(result) > basis * 1.02) for (const field of doubtful) result[field] = null;
}

export function parseLabel(text) {
    const source = clean(String(text ?? ''));
    const lines = source.split('\n');
    const rows = readRows(lines);
    const nineIsGram = gramsLoseUnit(rows);
    const oneDecimal = gramsReadTwice(rows);
    for (const row of rows) row.values = row.field === 'energy' ? energies(row) : grams(row, nineIsGram, oneDecimal);

    const nutrients = rows.filter((row) => row.field);
    const head = nutrients.length ? lines.slice(0, nutrients[0].line + 1).join('\n') : source;
    const find = (regex) => head.match(regex) ?? null;
    let per100 = find(PER_100);
    let perServing = find(PER_SERVING) ?? [...head.matchAll(PER_AMOUNT)].find((match) => toNumber(match[1]) !== 100) ?? null;
    if (!per100 && !perServing) [per100, perServing] = [source.match(PER_100), source.match(PER_SERVING)];
    const serving = readServing(source);

    const lists = nutrients.flatMap(({ field, values }) => (field === 'energy' ? [values.kcal, values.kj, values.bare] : [values]));
    const pairs = lists.filter((list) => list.length >= 2);
    let column = per100Column(pairs, serving?.size, per100 && perServing ? 1 : 2);
    let basis = 100;
    const twoColumns = column !== null || Boolean(per100 && perServing && pairs.length);
    if (column === null) {
        column = twoColumns && perServing.index < per100.index ? 1 : 0;
        if (per100 && perServing && !twoColumns) basis = null;
        else if (!per100) basis = serving?.size ?? null;
    }

    const width = twoColumns ? 2 : 1;
    const pick = (list) => (list.length >= width ? list[column] : null);
    const best = (field, score) => nutrients
        .filter((row) => row.field === field)
        .map((row) => ({ row, score: score(row) }))
        .reduce((top, item) => (item.score > (top?.score ?? 0) ? item : top), null)?.row;

    const result = {
        basis_amount: basis,
        unit: (basis === 100 && per100 ? per100[1] : serving?.unit === 'ml') ? 'ml' : 'g',
        serving_size: serving?.size ?? null,
        calories: null,
        protein: null,
        carbs: null,
        fat: null,
    };
    for (const field of MACROS) {
        const row = best(field, ({ values, total }) => (pick(values) === null ? 0 : 2 + total));
        if (row) result[field] = pick(row.values);
    }

    const estimate = MACROS.some((field) => result[field] === null) ? 0 : energyOf(result);
    const energyRow = best('energy', ({ values, calorieWord }) => (pick(values.kcal) !== null ? 4
        : calorieWord && pick(values.bare) !== null ? 3
            : pick(values.kj) !== null ? 2
                : pick(values.bare) !== null ? 1 : 0));
    if (energyRow) {
        const { kcal, kj, bare } = energyRow.values;
        const unlabelled = pick(bare);
        let calories = pick(kcal);
        if (calories === null && energyRow.calorieWord) calories = unlabelled;
        if (calories === null && pick(kj) !== null) calories = round(pick(kj) / KJ_PER_KCAL, 1);
        if (calories === null && unlabelled !== null && estimate > 0) {
            const ratio = unlabelled / estimate;
            if (ratio > 0.75 && ratio < 1.35) calories = unlabelled;
            else if (ratio > 3.3 && ratio < 5.2) calories = round(unlabelled / KJ_PER_KCAL, 1);
        }
        if (calories !== null && (basis === null || calories <= basis * 9.5)) result.calories = calories;
    }
    restoreDecimals(result);

    result.missing = Object.keys(result).filter((key) => result[key] === null);
    return result;
}

const PACKET = String.raw`(?:serv[il1]ngs?|h[il1]dangan|sajian)\s*(?:per|setiap|se|dalam)\s*(?:pack\w*|conta[il1]ner|bungkus\w*|bekas|pek|paket|t[il1]n|can|kotak|box|boto[l1]|bottle)`;
const SERVINGS_BEFORE = new RegExp(String.raw`^\W*(?:about|approx\.?|kira-kira|lebih kurang)?\s*(\d+(?:[.,]\d+)?)\s*${PACKET}`, 'im');
const SERVINGS_AFTER = new RegExp(String.raw`${PACKET}[^\d\n]{0,50}?(?:(\d+(?:[.,]\d+)?)(?![\d.,]*\s*(?:g|m[l1]|%))|[:\s]([lI|])\s*$)`, 'im');
const NET_WEIGHT = /(?:\bnet\s*(?:weight|wt|contents?)|\bberat\s*bersih|\bkandungan\s*bersih|\bisi\s*(?:padu\s*)?bersih)[^\d\n]{0,30}(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)(?![a-z])/i;

/** Total amount in the packet, from the net weight or the number of servings, or null when neither is clear. */
export function readPacketSize(text, { serving_size: serving, unit }) {
    const source = String(text ?? '');
    const net = source.match(NET_WEIGHT);
    if (net) {
        const large = /^(?:kg|l)$/i.test(net[2]);
        const netUnit = /l$/i.test(net[2]) ? 'ml' : 'g';
        const size = toNumber(net[1]) * (large ? 1000 : 1);
        if (netUnit === unit && size >= (serving ?? 1)) return round(size);
    }
    const before = source.match(SERVINGS_BEFORE);
    const after = source.match(SERVINGS_AFTER);
    const servings = before ? toNumber(before[1]) : after && (after[2] ? 1 : toNumber(after[1]));
    return serving && servings >= 1 && servings <= 200 ? round(serving * servings) : null;
}

// Ranks competing readings of one photo: complete ones first, then those whose macros explain the calories.
export function labelQuality(result) {
    const { basis_amount: basis, calories } = result;
    const found = ['calories', ...MACROS].filter((key) => result[key] !== null).length;
    if (found < 4) return found + (basis ? 0.5 : 0);
    const expected = energyOf(result);
    const off = Math.abs(expected - calories);
    return found + (basis ? 0.5 : 0) + (off <= Math.max(10, 0.12 * Math.max(expected, calories)) ? 1 : 0);
}
