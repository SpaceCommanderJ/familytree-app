import { squareOf, type Crop } from '../model/crop';

const SIZE = 256;

/** Reads a picture the right way up. Throws if the browser can't read the file as a picture. */
export const openPicture = (file: File): Promise<ImageBitmap> =>
  createImageBitmap(file, { imageOrientation: 'from-image' });

/** Cuts the chosen square out of the full-size picture, resizes it to 256px and returns it as a data URL. */
export function cropPhoto(picture: ImageBitmap, crop: Crop): string {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is not available');

  const { x, y, side } = squareOf(picture, crop);
  context.fillStyle = '#ffffff'; // JPEG has no transparency
  context.fillRect(0, 0, SIZE, SIZE);
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, x, y, side, side, 0, 0, SIZE, SIZE);
  return canvas.toDataURL('image/jpeg', 0.85);
}
