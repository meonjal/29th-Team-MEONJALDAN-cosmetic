import assert from 'node:assert/strict';
import test from 'node:test';
import { checkApi } from './check-api.mjs';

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

test('참조 스키마로 요청과 응답 예시를 검증한다', () => {
  assert.deepEqual(checkApi(fixture().spec), {
    operations: 1,
    examples: 2,
  });
});

test('operationId 누락과 중복을 거부한다', () => {
  const { spec, post } = fixture();
  post.operationId = '';
  assert.throws(() => checkApi(spec), /operationId/);
  post.operationId = 'create';
  spec.paths['/api/other'] = { post };
  assert.throws(() => checkApi(spec), /operationId/);
});

test('잘못된 요청과 응답 예시의 위치를 알려준다', () => {
  for (const target of ['요청', '201']) {
    const { spec, post } = fixture();
    const body = target === '요청' ? post.requestBody : post.responses[201];
    const media = body.content['application/json'];
    media.examples.item.value.id = '1';
    assert.throws(
      () => checkApi(spec),
      new RegExp(`create ${target} item: data/id`),
    );
    delete media.examples;
    assert.throws(() => checkApi(spec), /예시 누락/);
  }
});

test('204에 본문을 선언하면 실패한다', () => {
  const { spec, post } = fixture();
  post.responses[204] = post.responses[201];
  assert.throws(() => checkApi(spec), /204 응답/);
});
