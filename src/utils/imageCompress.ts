import type { AttachedReceipt } from '../types';

const MAX_DIMENSION = 1280;
const JPEG_QUALITY = 0.82;

export async function compressReceiptImage(file: File): Promise<AttachedReceipt> {
  const originalDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(originalDataUrl);

  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height, 1));
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const base64 = originalDataUrl.split(',')[1] ?? '';
    return {
      name: file.name,
      mimeType: file.type || 'image/jpeg',
      base64,
      previewDataUrl: originalDataUrl,
      originalSizeBytes: file.size,
      compressedSizeBytes: file.size,
    };
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const compressedDataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  const base64 = compressedDataUrl.split(',')[1] ?? '';
  const approxBytes = Math.round((base64.length * 3) / 4);

  return {
    name: file.name,
    mimeType: 'image/jpeg',
    base64,
    previewDataUrl: compressedDataUrl,
    originalSizeBytes: file.size,
    compressedSizeBytes: approxBytes,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Não foi possível ler o arquivo de imagem.'));
      }
    };
    reader.onerror = () => reject(new Error('Erro ao ler a imagem selecionada.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Formato de imagem inválido ou não suportado.'));
    img.src = src;
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1).replace('.', ',')} MB`;
}
