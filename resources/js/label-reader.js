import { createWorker, PSM } from 'tesseract.js';
import { flatWords, readGrid } from './label-grid.js';
import { cleanTable, enhance, findTable, toGray } from './label-image.js';
import { labelQuality, parseLabel, readPacketSize } from './label-parser.js';

const LONG_SIDE = 2000;
const MAX_UPSCALE = 2;
const TABLE_SIDE = 1200;
const TABLE_MAX_UPSCALE = 3;
const WIDE = 2.5;
const COMPLETE = 5.5;
const LOADING_SHARE = 0.2;

// A cleaned-up table has no lines left, so it reads well as plain text. The whole photo is the fallback.
const TABLE_ATTEMPTS = [
    { mode: PSM.SINGLE_COLUMN, rotateAuto: true },
    { mode: PSM.SINGLE_BLOCK, rotateAuto: false },
    { mode: PSM.SPARSE_TEXT, rotateAuto: true },
];
// Tables side by side or on a slanted wrapper are put together from several readings, so these share one picture size.
// The inverted one is for headings printed in white.
const GRID_ATTEMPTS = [
    { mode: PSM.SPARSE_TEXT, inverted: true },
    { mode: PSM.SINGLE_BLOCK, inverted: false },
    { mode: PSM.SPARSE_TEXT, inverted: false },
];
const PHOTO_ATTEMPTS = [
    { mode: PSM.SINGLE_COLUMN, rotateAuto: true },
    { mode: PSM.SPARSE_TEXT, rotateAuto: true },
    { mode: PSM.SPARSE_TEXT, rotateAuto: false },
];

// Tesseract may read table columns as separate blocks, so rows are rebuilt from the word positions.
export function layoutText(blocks) {
    const lines = (blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines));
    const words = lines.flatMap((line) => line.words)
        .filter((word) => word.confidence >= 20 && word.text.trim())
        .map(({ text, bbox }) => ({ text, x: bbox.x0, middle: (bbox.x0 + bbox.x1) / 2, y: (bbox.y0 + bbox.y1) / 2, height: bbox.y1 - bbox.y0 }));
    if (!words.length) return '';

    const median = (values) => values.sort((a, b) => a - b)[values.length >> 1];
    const height = median(words.map((word) => word.height));
    const slopes = lines
        .map(({ words: [first, ...rest] }) => [first?.bbox, rest.at(-1)?.bbox])
        .filter(([first, last]) => last && last.x0 - first.x0 > height * 5)
        .map(([first, last]) => (last.y0 + last.y1 - first.y0 - first.y1) / (last.x0 + last.x1 - first.x0 - first.x1));
    const slope = slopes.length ? median(slopes) : 0;
    for (const word of words) word.y -= slope * word.middle;

    const rows = [];
    for (const word of words.sort((a, b) => a.y - b.y)) {
        const row = rows.at(-1);
        if (row && word.y - row.y < height * 0.6) {
            row.words.push(word);
            row.y += (word.y - row.y) / row.words.length;
        } else rows.push({ y: word.y, words: [word] });
    }
    return rows.map((row) => row.words.sort((a, b) => a.x - b.x).map((word) => word.text).join(' ')).join('\n');
}

async function decode(file) {
    try {
        return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
        const image = new Image();
        image.src = URL.createObjectURL(file);
        try {
            await image.decode();
            return image;
        } finally {
            URL.revokeObjectURL(image.src);
        }
    }
}

// Draws part of the photo at a size that suits OCR and returns its gray pixels.
function grayscale(image, box, longSide, maxUpscale) {
    const scale = Math.min(maxUpscale, longSide / Math.max(box.width, box.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(box.width * scale);
    canvas.height = Math.round(box.height * scale);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, box.left, box.top, box.width, box.height, 0, 0, canvas.width, canvas.height);
    const gray = toGray(context.getImageData(0, 0, canvas.width, canvas.height).data);
    return { gray, canvas, scale, width: canvas.width, height: canvas.height };
}

function paint({ canvas, width, height }, gray) {
    const context = canvas.getContext('2d');
    const output = context.createImageData(width, height);
    for (let i = 0; i < gray.length; i++) {
        output.data.fill(gray[i], i * 4, i * 4 + 3);
        output.data[i * 4 + 3] = 255;
    }
    context.putImageData(output, 0, 0);
    return canvas;
}

// The headings of a wide label are often printed on a band just above its lines, so some room is added there.
function withHeading({ left, top, width, height }, image) {
    const x = Math.max(0, left - width * 0.03);
    const y = Math.max(0, top - height * 0.45);
    return {
        left: x,
        top: y,
        width: Math.min(image.width, left + width * 1.03) - x,
        height: Math.min(image.height, top + height * 1.1) - y,
    };
}

async function prepare(file) {
    const image = await decode(file);
    const photo = grayscale(image, { left: 0, top: 0, width: image.width, height: image.height }, LONG_SIDE, MAX_UPSCALE);
    const enhanced = enhance(photo.gray, photo.width, photo.height);
    const attempts = [];
    const found = findTable(enhanced, photo.width, photo.height);
    const wide = (found ?? photo).width > (found ?? photo).height * WIDE;
    let close = photo;
    if (found) {
        const box = Object.fromEntries(Object.entries(found).map(([key, value]) => [key, value / photo.scale]));
        if (wide) close = grayscale(image, withHeading(box, image), LONG_SIDE, TABLE_MAX_UPSCALE);
        const table = grayscale(image, box, TABLE_SIDE, TABLE_MAX_UPSCALE);
        const canvas = paint(table, cleanTable(table.gray, table.width, table.height));
        attempts.push(...TABLE_ATTEMPTS.map((attempt) => ({ ...attempt, canvas })));
    }
    image.close?.();
    const { gray, width, height } = close;
    const canvas = paint(photo, enhanced);
    const pictures = new Map();
    const cleaned = (inverted) => {
        if (!pictures.has(inverted)) {
            const pixels = cleanTable(inverted ? gray.map((value) => 255 - value) : gray, width, height);
            const copy = Object.assign(document.createElement('canvas'), { width, height });
            pictures.set(inverted, paint({ canvas: copy, width, height }, pixels));
        }
        return pictures.get(inverted);
    };
    const grid = GRID_ATTEMPTS.map(({ mode, inverted }) => ({ mode, rotateAuto: false, grid: true, get canvas() { return cleaned(inverted); } }));
    attempts.push(...PHOTO_ATTEMPTS.map((attempt) => ({ ...attempt, canvas })));
    return wide ? [...grid, ...attempts] : [...attempts, ...grid];
}

// createWorker never settles when a language file fails to load, so its error handler has to end the wait.
function startWorker(logger) {
    const base = `${location.origin}/vendor/tesseract`;
    return new Promise((resolve, reject) => {
        createWorker(['eng', 'msa'], 1, {
            workerPath: `${base}/worker.min.js`,
            corePath: base,
            langPath: `${base}/lang`,
            workerBlobURL: false,
            logger,
            errorHandler: (error) => reject(new Error(String(error))),
        }).then(resolve, (error) => reject(new Error(String(error ?? 'The text reader could not start'))));
    });
}

export async function readLabel(file, onProgress = () => {}) {
    let attempt = 0;
    let reported = 0;
    const report = (value) => {
        reported = Math.max(reported, Math.min(1, value));
        onProgress(reported);
    };
    report(0);

    const attempts = await prepare(file);
    const worker = await startWorker(({ status, progress }) => {
        if (status === 'recognizing text') {
            report(LOADING_SHARE + (1 - LOADING_SHARE) * ((attempt + progress) / attempts.length));
        } else if (status === 'loading language traineddata') {
            report(LOADING_SHARE * progress);
        }
    });

    try {
        let best = null;
        const passes = [];
        for (const { mode, rotateAuto, grid, canvas } of attempts) {
            await worker.setParameters({ tessedit_pageseg_mode: mode });
            const { data } = await worker.recognize(canvas, { rotateAuto }, { text: true, blocks: true });
            const text = layoutText(data.blocks);
            const result = parseLabel(text);
            const quality = labelQuality(result);
            if (!best || quality > best.quality) best = { text, result, quality };
            if (grid) {
                passes.push(flatWords(data.blocks));
                const table = readGrid(passes);
                if (table && table.quality > best.quality) best = { text, ...table };
            }
            if (best.quality >= COMPLETE) break;
            attempt++;
        }
        report(1);
        return { text: best.text, result: { ...best.result, package_size: readPacketSize(best.text, best.result) } };
    } finally {
        await worker.terminate();
    }
}
