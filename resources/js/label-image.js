// Pixel work for label photos. Images are one gray value per pixel, row by row, with 0 as black.

const DARK = 90;
const TABLE_DARK = 120;

export function toGray(pixels) {
    const gray = new Float32Array(pixels.length / 4);
    for (let i = 0; i < gray.length; i++) {
        gray[i] = 0.299 * pixels[i * 4] + 0.587 * pixels[i * 4 + 1] + 0.114 * pixels[i * 4 + 2];
    }
    return gray;
}

// Returns mean(x, y, radius) over the pixels that `use` accepts, or null when there are fewer than `least`.
function localMean(gray, width, height, use = () => true, least = 1) {
    const stride = width + 1;
    const sums = new Float64Array(stride * (height + 1));
    const counts = new Uint32Array(stride * (height + 1));
    for (let y = 0, i = 0; y < height; y++) {
        let sum = 0;
        let count = 0;
        for (let x = 0; x < width; x++, i++) {
            if (use(i)) {
                sum += gray[i];
                count++;
            }
            const at = (y + 1) * stride + x + 1;
            sums[at] = sums[at - stride] + sum;
            counts[at] = counts[at - stride] + count;
        }
    }
    return (x, y, radius) => {
        const top = Math.max(0, y - radius) * stride;
        const bottom = Math.min(height, y + radius + 1) * stride;
        const left = Math.max(0, x - radius);
        const right = Math.min(width, x + radius + 1);
        const over = (table) => table[bottom + right] - table[bottom + left] - table[top + right] + table[top + left];
        const count = over(counts);
        return count < least ? null : over(sums) / count;
    };
}

// Evens out the lighting and stretches the contrast.
export function enhance(gray, width, height) {
    const size = width * height;
    const mean = localMean(gray, width, height);
    const radius = Math.max(8, Math.round(Math.max(width, height) / 24));
    const even = new Float32Array(size);
    const histogram = new Uint32Array(512);
    for (let y = 0, i = 0; y < height; y++) {
        for (let x = 0; x < width; x++, i++) {
            even[i] = Math.min(511, (gray[i] / (mean(x, y, radius) + 8)) * 160);
            histogram[even[i] | 0]++;
        }
    }
    const level = (share) => {
        let seen = 0;
        return histogram.findIndex((count) => (seen += count) >= size * share);
    };
    const low = level(0.01);
    const scale = 255 / Math.max(1, level(0.99) - low);
    return Uint8ClampedArray.from(even, (value) => (value - low) * scale);
}

// Groups touching dark pixels: a letter is one small shape, the lines of a table are one large one.
function shapes(image, width, height, limit) {
    const owner = new Int32Array(width * height);
    const stack = new Int32Array(width * height);
    const found = [];
    for (let start = 0; start < owner.length; start++) {
        if (owner[start] || image[start] >= limit) continue;
        const id = found.length + 1;
        const shape = { id, size: 0, left: width, top: height, right: 0, bottom: 0 };
        let waiting = 1;
        stack[0] = start;
        owner[start] = id;
        while (waiting) {
            const at = stack[--waiting];
            const x = at % width;
            const y = (at - x) / width;
            shape.size++;
            shape.left = Math.min(shape.left, x);
            shape.right = Math.max(shape.right, x);
            shape.top = Math.min(shape.top, y);
            shape.bottom = Math.max(shape.bottom, y);
            for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
                for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
                    const next = ny * width + nx;
                    if (owner[next] || image[next] >= limit) continue;
                    owner[next] = id;
                    stack[waiting++] = next;
                }
            }
        }
        shape.width = shape.right - shape.left + 1;
        shape.height = shape.bottom - shape.top + 1;
        found.push(shape);
    }
    return { owner, found };
}

/** The box around the largest ruled table in an enhanced photo, or null. */
export function findTable(enhanced, width, height) {
    const { found } = shapes(enhanced, width, height, DARK);
    const letters = found.filter((shape) => shape.size > 12 && shape.height < height * 0.08 && shape.width < width * 0.2);
    const inside = (box) => letters.filter((letter) => letter.left > box.left && letter.right < box.right
        && letter.top > box.top && letter.bottom < box.bottom).length;
    const table = found
        .filter((shape) => shape.width > width * 0.2 && shape.height > height * 0.1
            && shape.size < shape.width * shape.height * 0.25 && inside(shape) >= 25)
        .sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!table) return null;

    const margin = Math.round(Math.max(table.width, table.height) * 0.02);
    const left = Math.max(0, table.left - margin);
    const top = Math.max(0, table.top - margin);
    return {
        left,
        top,
        width: Math.min(width, table.right + margin + 1) - left,
        height: Math.min(height, table.bottom + margin + 1) - top,
    };
}

/** Rubs out the table lines and turns the background white, leaving only the text. */
export function cleanTable(gray, width, height) {
    const { owner, found } = shapes(enhance(gray, width, height), width, height, TABLE_DARK);
    const large = new Set(found.filter((shape) => shape.width > width * 0.3 || shape.height > height * 0.3).map(({ id }) => id));
    const lines = new Uint8Array(width * height);
    const spread = Math.max(2, Math.round(Math.max(width, height) / 300));
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (!large.has(owner[y * width + x])) continue;
            for (let ny = Math.max(0, y - spread); ny <= Math.min(height - 1, y + spread); ny++) {
                lines.fill(1, ny * width + Math.max(0, x - spread), ny * width + Math.min(width, x + spread + 1));
            }
        }
    }

    const base = Math.round(Math.max(width, height) / 40);
    const nearby = (mean, x, y) => {
        for (let radius = base; radius < width + height; radius *= 2) {
            const value = mean(x, y, radius);
            if (value !== null) return value;
        }
        return 255;
    };
    const average = localMean(gray, width, height, (i) => !lines[i], 30);
    const paper = localMean(gray, width, height, (i) => {
        const x = i % width;
        return !lines[i] && gray[i] > nearby(average, x, (i - x) / width) * 0.92;
    }, 30);

    const output = new Uint8ClampedArray(width * height).fill(255);
    for (let y = 0, i = 0; y < height; y++) {
        for (let x = 0; x < width; x++, i++) {
            if (!lines[i]) output[i] = ((gray[i] / nearby(paper, x, y) - 0.5) / 0.35) * 255;
        }
    }
    return output;
}
