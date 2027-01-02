// SPDX-License-Identifier: MPL-2.0
import {
  File, FileArchive, FileCode, FileImage, FilePdf, FileText, FileXls, FolderOpen, FolderSimple,
} from '@phosphor-icons/react';
import type { EntryItem } from '@/types';
import { classifyEntry } from '@/utils/paths';
import { cn } from '@/lib/utils';

interface FileGlyphProps {
  item: Pick<EntryItem, 'name' | 'dir'>;
  open?: boolean;
  size?: number;
  framed?: boolean;
  frameClassName?: string;
}

const icons = {
  folder: FolderSimple, doc: FileText, pdf: FilePdf, code: FileCode,
  media: FileImage, sheet: FileXls, archive: FileArchive, other: File,
};

export function FileGlyph({ item, open, size = 18, framed, frameClassName }: FileGlyphProps) {
  const { category } = classifyEntry(item);
  const Icon = item.dir && open ? FolderOpen : icons[category];
  return (
    <span className={cn('file-glyph', framed && 'framed', frameClassName)} aria-hidden="true"
      style={{ '--glyph': 'var(--glyph-' + category + ')' } as React.CSSProperties}>
      <Icon size={size} weight={item.dir && !open ? 'fill' : 'duotone'} />
    </span>
  );
}
