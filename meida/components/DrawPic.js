import { DRAW, drawKind } from '@/lib/draw';

// ציור למוצר בלי תמונה, לפי השם (ובמעבדה גם לפי סוג החלק)
export default function DrawPic({ name, part }) {
  return <svg className="dr" viewBox="0 0 48 48" aria-hidden="true" dangerouslySetInnerHTML={{ __html: DRAW[drawKind(name, part)] }} />;
}
