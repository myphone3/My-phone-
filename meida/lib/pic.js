// תמונה מאתר החנות מוצגת דרך /api/pic. כל כתובת אחרת נשארת כמו שהיא
const SITE = 'https://kosher-phone.com/';
export const picSrc = (u) => (typeof u === 'string' && u.startsWith(SITE) ? '/api/pic?p=' + encodeURIComponent(u.slice(SITE.length - 1)) : u);
