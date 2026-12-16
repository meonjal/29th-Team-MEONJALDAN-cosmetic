import * as ts from 'typescript';
import { dependencies, pathOf, sources } from './source';
import { cycles, violation } from './boundaries';

it('운영 코드의 계층, 업무 경계와 순환 의존을 검사한다', () => {
  const graph = new Map<string, string[]>();
  const errors: string[] = [];
  for (const source of sources) {
    const file = pathOf(source.fileName);
    const edges = dependencies(source);
    graph.set(
      file,
      edges.map((e) => e.target),
    );
    for (const { target, names, line } of edges) {
      const reason = violation(file, target, names);
      if (reason) errors.push(`${file}:${line} → ${target} (${reason})`);
    }
  }
  expect(graph.has('brand/domain/brand.ts')).toBe(true);
  expect(errors).toEqual([]);
  expect(cycles(graph)).toEqual([]);
});

it.each([
  ['a/domain/a.ts', '@nestjs/common'],
  ['a/domain/a.ts', 'drizzle-orm/pg-core'],
  ['a/application/a.service.ts', 'a/infra-persistence/query/a.ts'],
  ['a/application/a.tx.ts', 'a/presentation/a.ts'],
  ['a/presentation/a.controller.ts', 'a/application/outbound/a.port.ts'],
  ['a/presentation/a.controller.ts', 'a/infra-persistence/query/a.ts'],
  ['a/application/a.service.ts', 'b/application/b.service.ts'],
  ['a/a.module.ts', 'b/infra-persistence/command/b.ts'],
])('%s → %s 금지', (from, to) => expect(violation(from, to)).toBeDefined());

it('공개 진입점과 DB 가드만 허용하고 별칭으로 가져온 DB 객체도 탐지한다', () => {
  const file = 'a/presentation/a.controller.ts';
  expect(violation(file, 'b/application/index.ts')).toBeUndefined();
  const source = ts.createSourceFile(
    'test.ts',
    `
 import {DatabaseGuard} from 'app/persistence.module.ts';
 import {Database as Db} from 'app/persistence.module.ts';
 export * from 'a/infra-persistence/a.ts';
 const db = import('pg');
 `,
    ts.ScriptTarget.Latest,
    true,
  );
  const edges = dependencies(source);
  expect(edges).toHaveLength(4);
  expect(edges.map((e) => !!violation(file, e.target, e.names))).toEqual([
    false,
    true,
    true,
    true,
  ]);
});

it('간접 순환 경로를 표시한다', () => {
  expect(
    cycles(
      new Map([
        ['a', ['b']],
        ['b', ['c']],
        ['c', ['a']],
      ]),
    ),
  ).toEqual(['a → b → c → a']);
});
