import * as ts from 'typescript';
import { walk } from './source';

export function contractErrors(file: string, source: ts.SourceFile) {
  const errors: string[] = [];
  const txFile = /^[^/]+\/application\/[^/]+\.tx\.ts$/.test(file);
  const transactional = new Set(['Transactional']);
  function report(node: ts.Node, reason: string) {
    const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    errors.push(`${file}:${line} ${reason}`);
  }
  // 별칭을 사용해도 원래 계약 이름을 검사한다.
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const item of bindings.elements) {
      const original = (item.propertyName ?? item.name).text;
      if (original === 'Transactional') transactional.add(item.name.text);
      if (txFile && /QueryPort$/.test(original))
        report(item, 'Tx에서 QueryPort 대신 CommandPort 사용');
    }
  }
  walk(source, (node) => {
    if (
      (ts.isClassDeclaration(node) ||
        ts.isInterfaceDeclaration(node) ||
        ts.isTypeAliasDeclaration(node)) &&
      node.name &&
      file.includes('/application/') &&
      /(UseCase|Port)$/.test(node.name.text)
    ) {
      if (
        !ts.isClassDeclaration(node) ||
        !node.modifiers?.some(
          (m) => m.kind === ts.SyntaxKind.AbstractKeyword,
        ) ||
        ts.getDecorators(node)?.length
      )
        report(node, `${node.name.text}는 데코레이터 없는 추상 클래스로 선언`);
    }
    if (!ts.isDecorator(node)) return;
    const expr = ts.isCallExpression(node.expression)
      ? node.expression.expression
      : node.expression;
    const name = ts.isPropertyAccessExpression(expr)
      ? expr.name.text
      : expr.getText();
    if (!transactional.has(name)) return;
    const method = node.parent;
    if (
      !txFile ||
      !ts.isMethodDeclaration(method) ||
      !ts.isClassDeclaration(method.parent) ||
      !method.parent.name?.text.endsWith('Tx')
    )
      report(
        node,
        '@Transactional은 application/*.tx.ts의 Tx 클래스 메서드에서만 사용',
      );
  });
  return errors;
}
