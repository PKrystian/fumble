import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFCheckBox, PDFDocument } from 'pdf-lib';
import { afterEach, expect, it, vi } from 'vitest';
import { createCharacter } from './model';
import { fillCharacterSheetPdf } from './pdfExport';

const read = (path: string) =>
  new Uint8Array(readFileSync(join(process.cwd(), 'public', path)));

afterEach(() => vi.unstubAllGlobals());

it.each(['2024', '2014'] as const)(
  'leaves the empty boxes of the %s sheet as the template draws them',
  async (edition) => {
    vi.stubGlobal('fetch', async (url: string) => ({
      ok: true,
      arrayBuffer: async () => read(url).buffer,
    }));
    const character = createCharacter('Aria');
    character.savingThrowProficiencies = ['int'];
    const template = await PDFDocument.load(read(`character-sheets/dnd${edition}.pdf`));
    const blob = await fillCharacterSheetPdf(character, edition);
    const filled = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()));
    const boxes = (doc: PDFDocument) =>
      doc
        .getForm()
        .getFields()
        .filter((field) => field instanceof PDFCheckBox);
    const drawings = (field: PDFCheckBox) =>
      field.acroField
        .getWidgets()
        .map((widget) => String(widget.getAppearances()?.normal).match(/\/\w+/g));
    const before = boxes(template);
    const after = boxes(filled);
    const checked = after.filter((field) => field.isChecked());
    expect(checked.length).toBeGreaterThan(0);
    after.forEach((field, index) => {
      if (!field.isChecked())
        expect(drawings(field), field.getName()).toEqual(drawings(before[index]!));
    });
  },
);
