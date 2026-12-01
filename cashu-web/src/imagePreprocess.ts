const MAX_WIDTH = 1800;

// Receipts are often small, grey and low contrast. Scaling the photo and
// boosting its contrast before OCR noticeably improves Tesseract's accuracy.
export async function preprocessImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);

  const scale = Math.min(1, MAX_WIDTH / bitmap.width);

  const width = Math.round(bitmap.width * scale);

  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");

  canvas.width = width;

  canvas.height = height;

  const context = canvas.getContext("2d");

  if (!context) {
    return file;
  }

  context.drawImage(bitmap, 0, 0, width, height);

  const image = context.getImageData(0, 0, width, height);

  const pixels = image.data;

  const contrast = 1.5;

  for (let index = 0; index < pixels.length; index += 4) {
    const grey =
      0.299 * pixels[index] + 0.587 * pixels[index + 1] + 0.114 * pixels[index + 2];

    const boosted = Math.max(0, Math.min(255, (grey - 128) * contrast + 128));

    pixels[index] = boosted;

    pixels[index + 1] = boosted;

    pixels[index + 2] = boosted;
  }

  context.putImageData(image, 0, 0);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob ?? file), "image/png");
  });
}
