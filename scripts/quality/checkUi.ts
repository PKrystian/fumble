import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const theme = readFileSync('src/index.css', 'utf8');
const colors = new Map(
  [...theme.matchAll(/--color-([a-z]+-\d+):\s*(#[a-f\d]{6});/gi)].map(
    (match) => [match[1]!, match[2]!] as const,
  ),
);
const problems: string[] = [];
const DEFAULT_BREAKPOINTS = ['sm', 'md', 'lg', 'xl', '2xl'];
for (const [, name] of theme.matchAll(/@custom-variant (\w+) \{\s*@media \(width/g))
  if (!DEFAULT_BREAKPOINTS.includes(name!) && !theme.includes(`--breakpoint-${name}:`))
    problems.push(
      `src/index.css: ${name} needs --breakpoint-${name}, or it overrides larger breakpoints`,
    );
for (const file of readdirSync('src', { recursive: true }) as string[]) {
  if (!/\.(?:tsx?|css)$/.test(file) || /(?:generated|\.test\.|\.d\.ts)/.test(file))
    continue;
  const target = join('src', file);
  const source = readFileSync(target, 'utf8');
  for (const match of source.matchAll(
    /(?:text|bg|border|ring|outline|shadow|decoration|accent|fill|stroke)-((?:ink|arcane|ember)-\d+)/g,
  )) {
    if (!colors.has(match[1]!)) problems.push(`${target}: undefined color ${match[1]}`);
  }
  if (!file.endsWith('.tsx')) continue;
  const ast = ts.createSourceFile(
    target,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const visit = (node: ts.Node) => {
    if (
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      ['Button', 'IconButton', 'TextInput', 'Select', 'ToggleChip'].includes(
        node.tagName.getText(ast),
      )
    ) {
      const attribute = node.attributes.properties.find(
        (property) =>
          ts.isJsxAttribute(property) && property.name.getText(ast) === 'className',
      );
      if (
        attribute &&
        ts.isJsxAttribute(attribute) &&
        attribute.initializer &&
        ts.isStringLiteral(attribute.initializer) &&
        /(?:^|\s)(?:\w+:)*min-h-\d/.test(attribute.initializer.text)
      ) {
        problems.push(
          `${target}: use the control size prop instead of min-height overrides`,
        );
      }
    }
    if (ts.isJsxElement(node)) {
      const tag = node.openingElement.tagName.getText(ast);
      if (tag === 'Button' || tag === 'IconButton') {
        const text = node.children.map((child) => child.getText(ast)).join('');
        const line = ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1;
        for (const [, size] of text.matchAll(/<[A-Z]\w*\s[^<>]*?size=\{(\d+)\}/g))
          if (Number(size) !== 16 && Number(size) < 20)
            problems.push(`${target}:${line}: icons in buttons are 16 px`);
        if (/<([A-Z]\w*)\b[^<>]*\/>(?:\s|\{' '\})*<\1\b/.test(text))
          problems.push(`${target}:${line}: the same icon twice in one button`);
        const variant = /\bvariant=(?:"(\w+)"|\{)/.exec(
          node.openingElement.attributes.getText(ast),
        );
        const allowed = tag === 'IconButton' ? ['remove', 'danger'] : ['danger'];
        if (/<Trash2?\b/.test(text) && !allowed.includes(variant?.[1] ?? ''))
          problems.push(`${target}:${line}: use the ${allowed[0]} variant to delete`);
      }
    }
    if (ts.isJsxElement(node)) {
      const buttons = node.children
        .map((child) => child.getText(ast))
        .filter(
          (text) => /<Button\b/.test(text) && !/<(?:div|form|li|span)\b/.test(text),
        );
      const cancel = buttons.findIndex((text) => text.includes("t('common.cancel')"));
      const submit = buttons.findIndex((text) =>
        /type="submit"|variant="danger"/.test(text),
      );
      if (submit >= 0 && cancel > submit) {
        const line = ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1;
        problems.push(`${target}:${line}: Cancel comes before the main action`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(ast);
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
}

for (const [foreground, background, minimum] of [
  ['ink-50', 'ink-950', 4.5],
  ['ink-300', 'ink-900', 4.5],
  ['ink-500', 'ink-900', 4.5],
  ['ink-400', 'arcane-950', 4.5],
  ['arcane-300', 'arcane-950', 4.5],
  ['#ffffff', 'arcane-700', 4.5],
  ['#ffffff', 'arcane-600', 4.5],
  ['ink-600', 'ink-950', 3],
  ['ink-600', 'ink-900', 3],
] as const) {
  const a = luminance(colors.get(foreground) ?? foreground);
  const b = luminance(colors.get(background)!);
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  if (ratio < minimum)
    problems.push(
      `${foreground} on ${background}: contrast ${ratio.toFixed(2)} below ${minimum}`,
    );
}

if (problems.length) throw new Error(problems.join('\n'));
process.stdout.write('UI tokens, control sizes, and contrast checks passed.\n');
