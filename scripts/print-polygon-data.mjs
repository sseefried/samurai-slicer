import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) {
    return a;
  }
  if (pb <= pc) {
    return b;
  }
  return c;
}

function decodePng(filePath) {
  const buffer = fs.readFileSync(filePath);
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error(`Not a PNG file: ${filePath}`);
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let compressionMethod = 0;
  let filterMethod = 0;
  let interlaceMethod = 0;
  const idatChunks = [];

  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    offset += 4;
    const type = buffer.toString("ascii", offset, offset + 4);
    offset += 4;
    const data = buffer.subarray(offset, offset + length);
    offset += length;
    offset += 4; // crc

    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      compressionMethod = data[10];
      filterMethod = data[11];
      interlaceMethod = data[12];
    } else if (type === "IDAT") {
      idatChunks.push(data);
    } else if (type === "IEND") {
      break;
    }
  }

  if (bitDepth !== 8) {
    throw new Error(`Unsupported bit depth: ${bitDepth}`);
  }
  if (!(colorType === 2 || colorType === 6)) {
    throw new Error(`Unsupported color type: ${colorType}`);
  }
  if (compressionMethod !== 0 || filterMethod !== 0 || interlaceMethod !== 0) {
    throw new Error("Unsupported PNG compression/filter/interlace configuration.");
  }

  const channels = colorType === 6 ? 4 : 3;
  const rowStride = width * channels;
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  const expectedLength = height * (rowStride + 1);
  if (inflated.length !== expectedLength) {
    throw new Error("Invalid PNG stream length.");
  }

  const raw = new Uint8Array(rowStride * height);
  let src = 0;
  let dst = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = inflated[src];
    src += 1;
    for (let x = 0; x < rowStride; x += 1) {
      const value = inflated[src + x];
      const left = x >= channels ? raw[dst + x - channels] : 0;
      const up = y > 0 ? raw[dst + x - rowStride] : 0;
      const upLeft = y > 0 && x >= channels ? raw[dst + x - rowStride - channels] : 0;
      if (filter === 0) {
        raw[dst + x] = value;
      } else if (filter === 1) {
        raw[dst + x] = (value + left) & 255;
      } else if (filter === 2) {
        raw[dst + x] = (value + up) & 255;
      } else if (filter === 3) {
        raw[dst + x] = (value + Math.floor((left + up) / 2)) & 255;
      } else if (filter === 4) {
        raw[dst + x] = (value + paethPredictor(left, up, upLeft)) & 255;
      } else {
        throw new Error(`Unsupported PNG row filter: ${filter}`);
      }
    }
    src += rowStride;
    dst += rowStride;
  }

  const rgba = new Uint8Array(width * height * 4);
  if (channels === 4) {
    rgba.set(raw);
  } else {
    for (let i = 0, j = 0; i < raw.length; i += 3, j += 4) {
      rgba[j] = raw[i];
      rgba[j + 1] = raw[i + 1];
      rgba[j + 2] = raw[i + 2];
      rgba[j + 3] = 255;
    }
  }

  return { width, height, rgba };
}

function convexHull(points) {
  if (points.length <= 3) {
    return points.slice();
  }
  const sorted = points.slice().sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower = [];
  for (let i = 0; i < sorted.length; i += 1) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], sorted[i]) <= 0) {
      lower.pop();
    }
    lower.push(sorted[i]);
  }

  const upper = [];
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], sorted[i]) <= 0) {
      upper.pop();
    }
    upper.push(sorted[i]);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function lineCross(a, b, p) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

function lineIntersectionOnSegment(segmentStart, segmentEnd, lineStart, lineEnd) {
  const startSide = lineCross(lineStart, lineEnd, segmentStart);
  const endSide = lineCross(lineStart, lineEnd, segmentEnd);
  const denominator = startSide - endSide;
  if (Math.abs(denominator) < 1e-6) {
    return { x: segmentEnd.x, y: segmentEnd.y };
  }
  const t = startSide / denominator;
  return {
    x: segmentStart.x + (segmentEnd.x - segmentStart.x) * t,
    y: segmentStart.y + (segmentEnd.y - segmentStart.y) * t
  };
}

function clipPolygonByLine(polygon, lineStart, lineEnd, keepLeft) {
  if (!polygon.length) {
    return [];
  }
  const clipped = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const current = polygon[i];
    const next = polygon[(i + 1) % polygon.length];
    const currentSide = lineCross(lineStart, lineEnd, current);
    const nextSide = lineCross(lineStart, lineEnd, next);
    const currentInside = keepLeft ? currentSide >= -1e-6 : currentSide <= 1e-6;
    const nextInside = keepLeft ? nextSide >= -1e-6 : nextSide <= 1e-6;

    if (currentInside && nextInside) {
      clipped.push({ x: next.x, y: next.y });
      continue;
    }

    if (currentInside && !nextInside) {
      clipped.push(lineIntersectionOnSegment(current, next, lineStart, lineEnd));
      continue;
    }

    if (!currentInside && nextInside) {
      clipped.push(lineIntersectionOnSegment(current, next, lineStart, lineEnd));
      clipped.push({ x: next.x, y: next.y });
    }
  }
  return clipped;
}

function splitPolygonByLine(polygon, lineStart, lineEnd) {
  const left = clipPolygonByLine(polygon, lineStart, lineEnd, true);
  const right = clipPolygonByLine(polygon, lineStart, lineEnd, false);
  return [left, right].filter((part) => part.length >= 3);
}

function polygonAverageY(points) {
  if (!points.length) {
    return 0;
  }
  const totalY = points.reduce((sum, point) => sum + point.y, 0);
  return totalY / points.length;
}

function deriveOpaqueMask({ width, height, rgba }) {
  const pixelCount = width * height;
  const labels = new Map();

  function addBorderPixel(x, y) {
    const idx = (y * width + x) * 4;
    if (rgba[idx + 3] < 20) {
      return;
    }
    const qr = rgba[idx] >> 3;
    const qg = rgba[idx + 1] >> 3;
    const qb = rgba[idx + 2] >> 3;
    const key = `${qr},${qg},${qb}`;
    const current = labels.get(key);
    if (current) {
      current.count += 1;
      return;
    }
    labels.set(key, { count: 1, r: qr * 8 + 4, g: qg * 8 + 4, b: qb * 8 + 4 });
  }

  for (let x = 0; x < width; x += 1) {
    addBorderPixel(x, 0);
    addBorderPixel(x, height - 1);
  }
  for (let y = 1; y < height - 1; y += 1) {
    addBorderPixel(0, y);
    addBorderPixel(width - 1, y);
  }

  const palette = Array.from(labels.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  function isBackgroundColor(idx) {
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    for (let i = 0; i < palette.length; i += 1) {
      const pr = palette[i].r;
      const pg = palette[i].g;
      const pb = palette[i].b;
      const distSq = (r - pr) * (r - pr) + (g - pg) * (g - pg) + (b - pb) * (b - pb);
      if (distSq <= 34 * 34) {
        return true;
      }
    }
    return false;
  }

  function isNeutralBright(idx) {
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const chroma = max - min;
    const lightness = (max + min) * 0.5;
    return chroma <= 22 && lightness >= 150;
  }

  const marked = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  let head = 0;
  let tail = 0;

  function enqueue(pixelIndex) {
    if (marked[pixelIndex]) {
      return;
    }
    const idx = pixelIndex * 4;
    if (rgba[idx + 3] < 20 || !isBackgroundColor(idx)) {
      return;
    }
    marked[pixelIndex] = 1;
    queue[tail] = pixelIndex;
    tail += 1;
  }

  for (let x = 0; x < width; x += 1) {
    enqueue(x);
    enqueue((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y += 1) {
    enqueue(y * width);
    enqueue(y * width + (width - 1));
  }

  while (head < tail) {
    const pixelIndex = queue[head];
    head += 1;
    const x = pixelIndex % width;
    const y = Math.floor(pixelIndex / width);

    if (x > 0) enqueue(pixelIndex - 1);
    if (x < width - 1) enqueue(pixelIndex + 1);
    if (y > 0) enqueue(pixelIndex - width);
    if (y < height - 1) enqueue(pixelIndex + width);
  }

  const mask = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i += 1) {
    const idx = i * 4;
    let opaque = rgba[idx + 3] >= 20;
    if (opaque && marked[i]) {
      opaque = false;
    }
    if (opaque && isBackgroundColor(idx) && isNeutralBright(idx)) {
      opaque = false;
    }
    mask[i] = opaque ? 255 : 0;
  }

  return mask;
}

function extractHull(mask, width, height, sampleStep = 2) {
  const alphaAt = (x, y) => {
    if (x < 0 || x >= width || y < 0 || y >= height) {
      return 0;
    }
    return mask[y * width + x];
  };

  const points = [];
  for (let y = 0; y < height; y += sampleStep) {
    for (let x = 0; x < width; x += sampleStep) {
      if (alphaAt(x, y) < 20) {
        continue;
      }
      const boundary =
        alphaAt(x - 1, y) < 20 ||
        alphaAt(x + 1, y) < 20 ||
        alphaAt(x, y - 1) < 20 ||
        alphaAt(x, y + 1) < 20;
      if (!boundary) {
        continue;
      }
      points.push({ x: x - width / 2, y: y - height / 2 });
    }
  }

  return convexHull(points);
}

function main() {
  const cwd = process.cwd();
  const imagePath = path.resolve(cwd, process.argv[2] ?? "samurai-big-profile.png");
  const id = process.argv[3] ?? "samurai-big-profile";
  const sampleStep = Number(process.argv[4] ?? "2");
  const cut1Start = { x: -390, y: -220 };
  const cut1End = { x: 330, y: 40 };
  const cut2Start = { x: -340, y: 80 };
  const cut2End = { x: 320, y: 320 };

  const decoded = decodePng(imagePath);
  const mask = deriveOpaqueMask(decoded);
  const hullSource = extractHull(mask, decoded.width, decoded.height, sampleStep).map((point) => ({
    x: Math.round(point.x),
    y: Math.round(point.y)
  }));

  const firstSplit = splitPolygonByLine(hullSource, cut1Start, cut1End);
  if (firstSplit.length !== 2) {
    throw new Error("First cut did not split hull into 2 polygons.");
  }
  const [firstA, firstB] = firstSplit;
  const [topPiece, lowerPiece] =
    polygonAverageY(firstA) < polygonAverageY(firstB) ? [firstA, firstB] : [firstB, firstA];

  const secondSplit = splitPolygonByLine(lowerPiece, cut2Start, cut2End);
  if (secondSplit.length !== 2) {
    throw new Error("Second cut did not split lower polygon into 2 polygons.");
  }
  const [secondA, secondB] = secondSplit;
  const [middlePiece, bottomPiece] =
    polygonAverageY(secondA) < polygonAverageY(secondB) ? [secondA, secondB] : [secondB, secondA];

  const output = {
    id,
    width: decoded.width,
    height: decoded.height,
    sampleStep,
    precomputedHullSource: hullSource,
    precomputedPiecePolygonsSource: [topPiece, middlePiece, bottomPiece],
    cuts: {
      first: { start: cut1Start, end: cut1End },
      second: { start: cut2Start, end: cut2End }
    }
  };

  process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
}

main();
