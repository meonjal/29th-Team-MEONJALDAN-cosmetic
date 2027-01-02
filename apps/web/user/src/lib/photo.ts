/** 고른 사진을 이 기기에 저장할 수 있는 크기로 줄인다 */
export async function shrink(file: File, max = 1000) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL('image/jpeg', 0.8);
}
