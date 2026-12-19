// הקטנת תמונה לפני העלאה (מהיר יותר, וחוסך מקום)
export async function shrink(file, max = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.85));
  } finally { URL.revokeObjectURL(url); }
}
// מעלים כמה תמונות, אחת אחרי השנייה. onStep(כמה הועלו, מתוך כמה)
export async function uploadPhotos(kitchen, files, upload, onStep) {
  const out = [];
  for (const f of files) {
    if (!f.type.startsWith('image')) continue;
    try { out.push(await upload(kitchen, await shrink(f), 'jpg', 'image/jpeg')); } catch {}
    onStep?.(out.length, files.length);
  }
  return out;
}
