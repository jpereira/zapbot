/*
 * The image of "I'm not a robot" on the web login: a few letters and digits drawn as strokes of our own (no font of
 * the system, nothing external), each one turned, stretched and moved, over lines and dots, made into a PNG by sharp.
 * It is a PNG on purpose: an SVG would carry the shapes that a script reads back. The characters that look alike
 * (O/0, I/1, B/8, S/5, Z/2, G/6, Q) are left out.
 */

const crypto = require('crypto');
const sharp = require('sharp');

// Each character: polylines on a grid 10 wide and 14 tall
const GLYPHS = {
    A: [[[0, 14], [5, 0], [10, 14]], [[2, 9], [8, 9]]],
    C: [[[10, 2], [7, 0], [3, 0], [0, 3], [0, 11], [3, 14], [7, 14], [10, 12]]],
    D: [[[0, 0], [0, 14], [6, 14], [10, 10], [10, 4], [6, 0], [0, 0]]],
    E: [[[10, 0], [0, 0], [0, 14], [10, 14]], [[0, 7], [7, 7]]],
    F: [[[10, 0], [0, 0], [0, 14]], [[0, 7], [7, 7]]],
    H: [[[0, 0], [0, 14]], [[10, 0], [10, 14]], [[0, 7], [10, 7]]],
    J: [[[3, 0], [10, 0]], [[7, 0], [7, 11], [5, 14], [2, 14], [0, 11]]],
    K: [[[0, 0], [0, 14]], [[10, 0], [0, 8]], [[3, 6], [10, 14]]],
    L: [[[0, 0], [0, 14], [10, 14]]],
    M: [[[0, 14], [0, 0], [5, 8], [10, 0], [10, 14]]],
    N: [[[0, 14], [0, 0], [10, 14], [10, 0]]],
    P: [[[0, 14], [0, 0], [7, 0], [10, 3], [10, 5], [7, 8], [0, 8]]],
    R: [[[0, 14], [0, 0], [7, 0], [10, 3], [10, 5], [7, 8], [0, 8]], [[5, 8], [10, 14]]],
    T: [[[0, 0], [10, 0]], [[5, 0], [5, 14]]],
    U: [[[0, 0], [0, 11], [3, 14], [7, 14], [10, 11], [10, 0]]],
    V: [[[0, 0], [5, 14], [10, 0]]],
    W: [[[0, 0], [2, 14], [5, 5], [8, 14], [10, 0]]],
    X: [[[0, 0], [10, 14]], [[10, 0], [0, 14]]],
    Y: [[[0, 0], [5, 7], [10, 0]], [[5, 7], [5, 14]]],
    3: [[[0, 1], [3, 0], [8, 0], [10, 3], [8, 6], [4, 7], [8, 8], [10, 11], [8, 14], [3, 14], [0, 13]]],
    4: [[[7, 14], [7, 0], [0, 10], [10, 10]]],
    7: [[[0, 0], [10, 0], [4, 14]], [[3, 7], [8, 7]]],
    9: [[[10, 5], [7, 8], [3, 8], [0, 5], [0, 3], [3, 0], [7, 0], [10, 3], [10, 10], [7, 14], [2, 14]]]
};
const CHARS = Object.keys(GLYPHS);
const LENGTH = 5;
const WIDTH = 220;
const HEIGHT = 70;

const rand = (min, max) => min + (crypto.randomInt(0, 1_000_000) / 1_000_000) * (max - min);
const pick = (list) => list[crypto.randomInt(0, list.length)];

// The answer, and the PNG (a data: URL, for the page's <img>; the CSP takes data: images)
async function captchaImage() {
    const answer = Array.from({ length: LENGTH }, () => pick(CHARS)).join('');
    const ink = () => `hsl(${Math.round(rand(0, 360))}, ${Math.round(rand(55, 85))}%, ${Math.round(rand(25, 42))}%)`;
    const parts = [];
    // the background: a light tint, dots and a few curves under the letters
    parts.push(`<rect width="${WIDTH}" height="${HEIGHT}" fill="hsl(${Math.round(rand(0, 360))}, 40%, 94%)"/>`);
    for (let i = 0; i < 160; i++) {
        parts.push(`<circle cx="${rand(0, WIDTH).toFixed(1)}" cy="${rand(0, HEIGHT).toFixed(1)}" r="${rand(0.5, 1.8).toFixed(1)}" fill="${ink()}" opacity="${rand(0.2, 0.55).toFixed(2)}"/>`);
    }
    const curve = (width, opacity) => {
        const y = () => rand(8, HEIGHT - 8).toFixed(1);
        parts.push(`<path d="M 0 ${y()} C ${rand(40, 90).toFixed(1)} ${y()}, ${rand(120, 180).toFixed(1)} ${y()}, ${WIDTH} ${y()}" stroke="${ink()}" stroke-width="${width}" fill="none" opacity="${opacity}"/>`);
    };
    for (let i = 0; i < 3; i++) curve(rand(1, 2).toFixed(1), 0.6);
    // the characters: each turned, scaled, skewed and moved, with its own color and stroke
    const step = (WIDTH - 30) / LENGTH;
    [...answer].forEach((c, i) => {
        const x = 15 + i * step + rand(0, step - 26);
        const y = rand(14, 24);
        const scale = rand(2.6, 3.4);
        const transform = `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rand(-25, 25).toFixed(1)} 5 7) skewX(${rand(-12, 12).toFixed(1)}) scale(${(scale / 1.6).toFixed(2)} ${(scale / 1.6).toFixed(2)})`;
        const d = GLYPHS[c].map(line => line.map(([px, py], k) => `${k ? 'L' : 'M'} ${(px + rand(-0.6, 0.6)).toFixed(2)} ${(py + rand(-0.6, 0.6)).toFixed(2)}`).join(' ')).join(' ');
        parts.push(`<path d="${d}" transform="${transform}" stroke="${ink()}" stroke-width="${rand(1.5, 2.2).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`);
    });
    // one curve over the letters, thin, so the shapes are not cut out by their color alone
    curve(rand(1.2, 1.8).toFixed(1), 0.8);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">${parts.join('')}</svg>`;
    const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: true }).toBuffer();
    return { answer, image: `data:image/png;base64,${png.toString('base64')}` };
}

// What was typed against the answer: case and spaces do not matter
const sameAnswer = (typed, answer) => String(typed ?? '').replace(/\s+/g, '').toUpperCase() === answer;

module.exports = { CHARS, LENGTH, captchaImage, sameAnswer };
