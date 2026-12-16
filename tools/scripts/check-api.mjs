import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

export function checkApi(spec, guides) {
  const rows = new Map();
  const operations = new Set();
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  let examples = 0;

  for (const [file, text] of Object.entries(guides)) {
    const row =
      /^\|\s*`(\w+)`\s*\|\s*`([A-Z]+) ([^\s`]+)`\s*\|\s*(\d{3})\s*\|/gm;
    for (const [, id, method, path, status] of text.matchAll(row)) {
      if (rows.has(id))
        throw Error(`${file}: ${id} 문서 중복 (${rows.get(id).file})`);
      rows.set(id, { file, method, path, status });
    }
  }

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
      const row = rows.get(id);
      if (!row) throw Error(`${id}: docs/api 시나리오 표 누락`);
      if (
        row.method !== method ||
        row.path !== path ||
        !row.status.startsWith('2') ||
        !op.responses[row.status]
      ) {
        throw Error(
          `${row.file}: ${id} 경로 또는 성공 상태 불일치. ${method} ${path} ${Object.keys(op.responses).filter((s) => s.startsWith('2'))} 확인`,
        );
      }
      rows.delete(id);
      if (op.requestBody) validateMedia(`${id} 요청`, op.requestBody);
      for (const [status, response] of Object.entries(op.responses)) {
        if (status === '204') {
          if (response.content) throw Error(`${id}: 204 응답에 본문 존재`);
        } else validateMedia(`${id} ${status}`, response);
      }
    }
  }
  if (rows.size)
    throw Error(`OpenAPI에 없는 함수: ${[...rows.keys()].join(', ')}`);
  return { operations: operations.size, examples };
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '../..');
  const dir = resolve(root, 'docs/api');
  const guides = Object.fromEntries(
    readdirSync(dir, { recursive: true })
      .filter((f) => f.endsWith('.md'))
      .map((f) => [f, readFileSync(resolve(dir, f), 'utf8')]),
  );
  const spec = JSON.parse(
    readFileSync(resolve(root, 'apps/backend/openapi.json'), 'utf8'),
  );
  const { operations, examples } = checkApi(spec, guides);
  console.log(`API ${operations}개, 요청·응답 예시 ${examples}개 검증 완료`);
}
