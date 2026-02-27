function convexHull(points) {
  if (points.length <= 3) {
    return points.slice();
  }

  const sorted = points
    .slice()
    .sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));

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

function createCutoutCanvas(sourceImage) {
  const width = sourceImage.width;
  const height = sourceImage.height;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(sourceImage, 0, 0);

  const imageData = context.getImageData(0, 0, width, height);
  const data = imageData.data;
  const pixelCount = width * height;
  const labels = new Map();

  function addBorderPixel(x, y) {
    const idx = (y * width + x) * 4;
    const alpha = data[idx + 3];
    if (alpha < 20) {
      return;
    }
    const qr = data[idx] >> 3;
    const qg = data[idx + 1] >> 3;
    const qb = data[idx + 2] >> 3;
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
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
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

  function isNeutralBright(r, g, b) {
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
    if (data[idx + 3] < 20 || !isBackgroundColor(idx)) {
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

    if (x > 0) {
      enqueue(pixelIndex - 1);
    }
    if (x < width - 1) {
      enqueue(pixelIndex + 1);
    }
    if (y > 0) {
      enqueue(pixelIndex - width);
    }
    if (y < height - 1) {
      enqueue(pixelIndex + width);
    }
  }

  for (let i = 0; i < pixelCount; i += 1) {
    if (marked[i]) {
      data[i * 4 + 3] = 0;
    }
  }

  for (let i = 0; i < pixelCount; i += 1) {
    const idx = i * 4;
    if (data[idx + 3] < 20) {
      continue;
    }
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    if (isBackgroundColor(idx) && isNeutralBright(r, g, b)) {
      data[idx + 3] = 0;
    }
  }

  context.putImageData(imageData, 0, 0);
  return canvas;
}

function extractHullFromCanvas(canvas, sampleStep = 2) {
  const width = canvas.width;
  const height = canvas.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const data = context.getImageData(0, 0, width, height).data;
  const points = [];

  function alphaAt(x, y) {
    if (x < 0 || x >= width || y < 0 || y >= height) {
      return 0;
    }
    return data[(y * width + x) * 4 + 3];
  }

  for (let y = 0; y < height; y += sampleStep) {
    for (let x = 0; x < width; x += sampleStep) {
      if (alphaAt(x, y) < 20) {
        continue;
      }
      const isBoundary =
        alphaAt(x - 1, y) < 20 ||
        alphaAt(x + 1, y) < 20 ||
        alphaAt(x, y - 1) < 20 ||
        alphaAt(x, y + 1) < 20;
      if (!isBoundary) {
        continue;
      }
      points.push({
        x: x - width / 2,
        y: y - height / 2
      });
    }
  }

  return convexHull(points);
}

export function getOrBuildPolygonAsset(scene, config) {
  const {
    sourceTextureKey,
    cutoutTextureKey,
    sampleStep = 2,
    precomputedHullSource = null,
    precomputedPiecePolygonsSource = null
  } = config;

  const sourceImage = scene.textures.get(sourceTextureKey).getSourceImage();
  if (!scene.textures.exists(cutoutTextureKey)) {
    const cutoutCanvas = createCutoutCanvas(sourceImage);
    scene.textures.addCanvas(cutoutTextureKey, cutoutCanvas);
  }

  const cutoutSource = scene.textures.get(cutoutTextureKey).getSourceImage();
  const hullSource = Array.isArray(precomputedHullSource) && precomputedHullSource.length >= 3
    ? precomputedHullSource
    : extractHullFromCanvas(cutoutSource, sampleStep);

  return {
    width: cutoutSource.width,
    height: cutoutSource.height,
    hullSource,
    piecePolygonsSource: precomputedPiecePolygonsSource
  };
}
