import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function traceSoftPetal(ctx: CanvasRenderingContext2D, len: number, wid: number): void {
  ctx.beginPath();
  ctx.moveTo(0, len * 0.42);
  ctx.bezierCurveTo(
    -wid * 0.62,
    len * 0.24,
    -wid * 0.68,
    -len * 0.26,
    -wid * 0.2,
    -len * 0.56
  );
  ctx.quadraticCurveTo(-wid * 0.04, -len * 0.54, 0, -len * 0.44);
  ctx.quadraticCurveTo(wid * 0.04, -len * 0.54, wid * 0.2, -len * 0.56);
  ctx.bezierCurveTo(
    wid * 0.68,
    -len * 0.26,
    wid * 0.62,
    len * 0.24,
    0,
    len * 0.42
  );
  ctx.closePath();
}

/**
 * Soft notched Japanese cherry blossom petal texture (zero dark strokes)
 * color-matched to Stillwater's natural sakura palette.
 */
export function createSinglePetalTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.translate(size * 0.5, size * 0.52);

  const grad = ctx.createLinearGradient(0, 48, 0, -56);
  grad.addColorStop(0, '#dc7b9b');
  grad.addColorStop(0.32, '#f2b8cb');
  grad.addColorStop(0.76, '#fbe2ea');
  grad.addColorStop(1, '#fff7fa');

  traceSoftPetal(ctx, 108, 86);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft defocused pastel sakura petal for subtle near-camera lens depth-of-field.
 */
export function createSoftBokehPetalTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 56);
  g.addColorStop(0, 'rgba(255, 232, 240, 0.85)');
  g.addColorStop(0.42, 'rgba(242, 184, 203, 0.48)');
  g.addColorStop(0.76, 'rgba(220, 123, 155, 0.14)');
  g.addColorStop(1, 'rgba(220, 123, 155, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
