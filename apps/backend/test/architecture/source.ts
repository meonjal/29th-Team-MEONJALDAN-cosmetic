import { dirname, relative, resolve, sep } from 'node:path';
import * as ts from 'typescript';

const root = resolve(__dirname, '../../src');
const config = ts.readConfigFile(
  resolve(root, '../tsconfig.app.json'),
  ts.sys.readFile,
);
const { fileNames, options, errors } = ts.parseJsonConfigFileContent(
  config.config,
  ts.sys,
  dirname(root),
);
if (config.error || errors.length)
  throw Error('tsconfig.app.json을 읽을 수 없습니다.');

export const pathOf = (file: string) =>
  relative(root, file).split(sep).join('/');
export const sources = fileNames
  .filter((f) => f.startsWith(root + sep))
  .map((file) =>
    ts.createSourceFile(
      file,
      ts.sys.readFile(file)!,
      ts.ScriptTarget.Latest,
      true,
    ),
  );

export function walk(node: ts.Node, visit: (n: ts.Node) => void) {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

export function dependencies(source: ts.SourceFile) {
  const edges: { target: string; names: string[]; line: number }[] = [];
  walk(source, (n) => {
    if (!ts.isStringLiteralLike(n)) return;
    const p = n.parent;
    const declaration = ts.isImportDeclaration(p) || ts.isExportDeclaration(p);
    const call =
      ts.isCallExpression(p) &&
      p.arguments[0] === n &&
      (p.expression.kind === ts.SyntaxKind.ImportKeyword ||
        p.expression.getText() === 'require');
    const type = ts.isLiteralTypeNode(p) && ts.isImportTypeNode(p.parent);
    if (
      !(declaration && p.moduleSpecifier === n) &&
      !call &&
      !type &&
      !ts.isExternalModuleReference(p)
    )
      return;
    const resolved = ts.resolveModuleName(
      n.text,
      source.fileName,
      options,
      ts.sys,
    ).resolvedModule;
    const target =
      resolved && !resolved.isExternalLibraryImport
        ? pathOf(resolved.resolvedFileName)
        : n.text;
    const clause = ts.isImportDeclaration(p) ? p.importClause : undefined;
    const bindings = clause?.namedBindings;
    const names =
      bindings && ts.isNamedImports(bindings) && !clause?.name
        ? bindings.elements.map((e) => (e.propertyName ?? e.name).text)
        : [];
    edges.push({
      target,
      names,
      line: source.getLineAndCharacterOfPosition(n.getStart()).line + 1,
    });
  });
  return edges;
}
