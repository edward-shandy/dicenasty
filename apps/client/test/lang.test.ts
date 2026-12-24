import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { BOARD, DICE, FORTUNE_TEXT, LUCK_TEXT, SKILL_TEXT, WORLD_TEXT } from '@dicenasty/engine';
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../src/i18n';
import type { Dictionary, Language } from '../src/i18n';
import es from '../src/lang/es';
import id from '../src/lang/id';
import ja from '../src/lang/ja';
import zh from '../src/lang/zh';

const FILES: Record<Exclude<Language, 'en'>, Dictionary> = { id, es, ja, zh };

/** Every text the code passes to `say`, the way `say` looks it up. */
function spoken(): Set<string> {
  const root = fileURLToPath(new URL('../src/', import.meta.url));
  const found = new Set<string>();
  for (const path of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    if (!path.endsWith('.ts') || path === 'i18n.ts') continue;
    const file = ts.createSourceFile(path, readFileSync(root + path, 'utf8'), ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && node.expression.getText() === 'say' && ts.isStringLiteralLike(node.arguments[0])) found.add(node.arguments[0].text.trim());
      if (ts.isTaggedTemplateExpression(node) && node.tag.getText() === 'say') {
        const { template } = node;
        found.add((ts.isNoSubstitutionTemplateLiteral(template) ? template.text : template.head.text + template.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join('')).trim());
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return found;
}

/** The rule book's texts, and those the room server sends in English. */
function told(): Set<string> {
  const room = readFileSync(fileURLToPath(new URL('../../../packages/room/src/room.ts', import.meta.url)), 'utf8');
  const profile = readFileSync(fileURLToPath(new URL('../../../packages/room/src/profile.ts', import.meta.url)), 'utf8');
  return new Set([
    ...BOARD.map((t) => t.name),
    ...[FORTUNE_TEXT, LUCK_TEXT, SKILL_TEXT, WORLD_TEXT].flatMap((table) => Object.values(table).flatMap((x) => [x.title, x.text])),
    ...Object.values(DICE).flatMap((d) => [d.ability?.title, d.ability?.text, d.luckTitle].filter((x): x is string => !!x)),
    ...[...room.matchAll(/(?:fail|refuse|error)\w*\([^'"\n]*(['"])([A-Z].*?)\1\)/gi)].map((m) => m[2]),
    ...[...profile.matchAll(/label: '([^']+)'/g)].map((m) => m[1]),
  ]);
}

const all = [...spoken(), ...told()];
const slots = (text: string) => [...new Set(text.match(/\{\d+\}/g))].sort();

describe('languages', () => {
  it('finds the texts', () => expect(all.length).toBeGreaterThan(600));

  for (const [code, dictionary] of Object.entries(FILES)) {
    it(`has every text in ${LANGUAGES[code as Language]}`, () => expect(all.filter((text) => !dictionary[text])).toEqual([]));
    it(`keeps every value in ${LANGUAGES[code as Language]}`, () => expect(Object.entries(dictionary).filter(([k, v]) => `${slots(k)}` !== `${slots(v)}`)).toEqual([]));
  }
});
