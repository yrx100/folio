// SPDX-License-Identifier: MPL-2.0
import mark from '@/assets/folio-mark.svg';

export function BrandMark({ size = 22 }: { size?: number }) {
  return <img className="brand-mark" src={mark} width={size} height={size} draggable={false} alt="" />;
}
