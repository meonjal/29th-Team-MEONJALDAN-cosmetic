import * as ts from 'typescript';
import { contractErrors } from './contracts';
import { pathOf, sources } from './source';

it('운영 코드의 UseCase, Port와 쓰기 트랜잭션 선언을 검사한다', () => {
  expect(
    sources.flatMap((source) =>
      contractErrors(pathOf(source.fileName), source),
    ),
  ).toEqual([]);
});

const tx = 'brand/application/brand.tx.ts';
const contract = 'brand/application/inbound/brand.usecase.ts';
function check(file: string, code: string) {
  return contractErrors(
    file,
    ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true),
  );
}

it.each([
  'export class BrandUseCase {}',
  'export interface BrandPort {}',
  'export type BrandPort = {}',
  '@Injectable() export abstract class BrandUseCase {}',
])('잘못된 계약 선언 거부: %s', (code) => {
  expect(check(contract, code)).toEqual([
    expect.stringContaining('추상 클래스'),
  ]);
});

it('같은 파일의 Command와 업무 오류에는 계약 규칙을 적용하지 않는다', () => {
  expect(
    check(
      contract,
      'export abstract class BrandUseCase {} class CreateCommand {} class BrandError extends Error {}',
    ),
  ).toEqual([]);
});

it('별칭과 네임스페이스를 사용해도 Tx 외부의 트랜잭션 선언을 찾는다', () => {
  const code = `import {Transactional as Atomic} from '@nestjs-cls/transactional';
 class BrandTx { @Atomic() save(){} }`;
  expect(check(tx, code)).toEqual([]);
  expect(check('brand/application/brand.service.ts', code)).toHaveLength(1);
  expect(
    check(tx, 'class BrandService { @db.Transactional() save(){} }'),
  ).toHaveLength(1);
});

it('Tx의 QueryPort 직접 참조를 거부한다', () => {
  expect(
    check(
      tx,
      "import {BrandQueryPort as Read} from './outbound/brand-query.port'",
    ),
  ).toEqual([expect.stringContaining('CommandPort')]);
});
