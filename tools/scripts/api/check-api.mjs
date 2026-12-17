import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

export function checkApi(spec) {
  const operations = new Set();
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  let examples = 0;

  function validateMedia(label, body) {
    const media = body.content?.['application/json'];
    const entries = Object.entries(media?.examples ?? {});
    if (!media?.schema || !entries.length)
      throw Error(`${label}: JSON 스키마 또는 예시 누락`);
    // OpenAPI의 문서 내부 참조(#/components/schemas/...)를 같은 루트에서 해석한다.
    const validate = ajv.compile({
      components: spec.components,
      ...media.schema,
    });
    for (const [name, example] of entries) {
      if (!validate(example.value))
        throw Error(`${label} ${name}: ${ajv.errorsText(validate.errors)}`);
      examples++;
    }
  }

  for (const [path, item] of Object.entries(spec.paths)) {
    for (const [verb, op] of Object.entries(item)) {
      if (!/^(get|post|put|patch|delete|head|options|trace)$/.test(verb))
        continue;
      const id = op.operationId;
      const method = verb.toUpperCase();
      if (!id || operations.has(id))
        throw Error(`${method} ${path}: operationId 누락 또는 중복 (${id})`);
      operations.add(id);
      if (op.requestBody) validateMedia(`${id} 요청`, op.requestBody);
      for (const [status, response] of Object.entries(op.responses)) {
        if (status === '204') {
          if (response.content) throw Error(`${id}: 204 응답에 본문 존재`);
        } else validateMedia(`${id} ${status}`, response);
      }
    }
  }
  return { operations: operations.size, examples };
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '../../..');
  const spec = JSON.parse(
    readFileSync(resolve(root, 'apps/backend/openapi.json'), 'utf8'),
  );
  const { operations, examples } = checkApi(spec);
  console.log(`API ${operations}개, 요청·응답 예시 ${examples}개 검증 완료`);
}
