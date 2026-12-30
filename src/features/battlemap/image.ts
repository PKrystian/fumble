import { useEffect, useState } from 'react';
import { MAX_IMAGE_LENGTH } from './model';
import { storeImage } from '@/features/storage/imageStore';

export const MAX_IMAGE_SIDE = 2000;

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('read'));
    reader.readAsDataURL(file);
  });
}

export async function loadMapImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('type');
  const original = await readFile(file);
  let image = original;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (context) {
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const resized = canvas.toDataURL('image/jpeg', 0.82);
      if (resized.startsWith('data:image/') && resized.length < original.length)
        image = resized;
    }
    bitmap.close();
  } catch {
    image = original;
  }
  if (image.length > MAX_IMAGE_LENGTH) throw new Error('size');
  await storeImage(image);
  return image;
}

export function imageAspect(source: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () =>
      resolve(
        image.naturalWidth && image.naturalHeight
          ? image.naturalWidth / image.naturalHeight
          : 1,
      );
    image.onerror = () => reject(new Error('read'));
    image.src = source;
  });
}

export function useImageAspect(source: string): number | null {
  const [known, setKnown] = useState<{ source: string; aspect: number } | null>(null);
  useEffect(() => {
    if (!source) return;
    let active = true;
    imageAspect(source).then(
      (aspect) => {
        if (active) setKnown({ source, aspect });
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [source]);
  return known?.source === source ? known.aspect : null;
}
