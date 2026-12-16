import assert from 'node:assert/strict';
import test from 'node:test';
import { checkApi } from './check-api.mjs';

const row = '| `create` | `POST /api/items` | 201 | 등록 |';

function fixture() {
  const body = {
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/Item' },
        examples: { item: { value: { id: 1 } } },
      },
    },
  };
  const post = {
    operationId: 'create',
    requestBody: structuredClone(body),
    responses: { 201: body, 204: {} },
  };
  const spec = {
    components: {
      schemas: {
        Item: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'integer' } },
        },
      },
    },
    paths: { '/api/items': { post } },
  };
  return { spec, post };
}

test('문서의 API와 참조 스키마의 요청 및 응답을 검증한다', () => {
  assert.deepEqual(checkApi(fixture().spec, { guide: row }), {
    operations: 1,
    examples: 2,
  });
});

test('누락, 중복, 삭제된 함수와 잘못된 호출 정보를 거부한다', () => {
  const { spec, post } = fixture();
  assert.throws(() => checkApi(spec, {}), /표 누락/);
  assert.throws(() => checkApi(spec, { a: row, b: row }), /문서 중복/);
  assert.throws(
    () => checkApi(spec, { a: row, b: row.replace('create', 'old') }),
    /없는 함수/,
  );
  for (const [from, to] of [
    ['POST', 'GET'],
    ['items', 'item'],
    ['201', '200'],
  ]) {
    assert.throws(
      () => checkApi(spec, { guide: row.replace(from, to) }),
      /불일치/,
    );
  }
  spec.paths['/api/other'] = { post };
  assert.throws(() => checkApi(spec, { guide: row }), /operationId/);
});

test('잘못된 요청과 응답 예시의 위치를 알려준다', () => {
  for (const target of ['요청', '201']) {
    const { spec, post } = fixture();
    const body = target === '요청' ? post.requestBody : post.responses[201];
    const media = body.content['application/json'];
    media.examples.item.value.id = '1';
    assert.throws(
      () => checkApi(spec, { guide: row }),
      new RegExp(`create ${target} item: data/id`),
    );
    delete media.examples;
    assert.throws(() => checkApi(spec, { guide: row }), /예시 누락/);
  }
});

test('204에 본문을 선언하면 실패한다', () => {
  const { spec, post } = fixture();
  post.responses[204] = post.responses[201];
  assert.throws(() => checkApi(spec, { guide: row }), /204 응답/);
});
