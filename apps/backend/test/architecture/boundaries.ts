const layers = new Set([
  'domain',
  'application',
  'presentation',
  'infra-persistence',
  'infra-external',
]);
const sharedPresentation = new Set([
  'auth/presentation/csrf.guard.ts',
  'auth/presentation/session.guard.ts',
  'brand/presentation/dto/brand.response.ts',
  'interest/presentation/dto/interest.response.ts',
]);

// 공용 가드가 위치한 파일에서 DB 연결 객체까지 가져오는 것은 금지한다.
export function violation(
  from: string,
  to: string,
  names: string[] = [],
): string | undefined {
  const [owner, layer] = from.split('/');
  const [other, target] = to.split('/');
  // app은 실행 모듈별 컨트롤러와 DB 연결을 조립하는 최상위 구성 지점이다.
  if (owner === 'app') return;
  const wiring = /^[^/]+\/[^/]+\.module\.ts$/.test(from);
  if (!layers.has(layer) && !wiring) return;
  if (layer === 'domain') {
    if ((owner === other && target === 'domain') || to === 'node:crypto')
      return;
    return '도메인은 같은 업무의 domain과 node:crypto만 참조';
  }
  if (
    /^(drizzle-orm|pg|postgres)(\/|$)/.test(to) &&
    layer !== 'infra-persistence'
  )
    return 'DB 접근은 infra-persistence에서만 허용';
  if (to.startsWith('@aws-sdk/') && layer !== 'infra-external')
    return '스토리지 SDK는 infra-external에서만 허용';
  if (other === 'app' || other === 'database') {
    if (wiring || layer === 'infra-persistence') return;
    if (
      layer === 'presentation' &&
      (to.startsWith('app/http/') ||
        (to === 'app/persistence.module.ts' &&
          names.length &&
          names.every((n) => n === 'DatabaseGuard')))
    )
      return;
    return '공통 DB 구현 또는 앱 구성 직접 참조 금지';
  }
  if (!to.endsWith('.ts')) return;
  if (wiring && (owner === other || to.endsWith('.module.ts'))) return;
  if (to === `${other}/application/index.ts`) return;
  if (owner !== other) {
    if (layer === 'presentation' && sharedPresentation.has(to)) return;
    return '다른 업무의 application/index.ts 사용';
  }
  if (layer === target) return;
  if (layer === 'application' && target === 'domain') return;
  if (
    layer.startsWith('infra-') &&
    (target === 'application' || target === 'domain')
  )
    return;
  if (
    (from === 'auth/presentation/session.guard.ts' ||
      from === 'auth/presentation/auth.controller.ts') &&
    to === 'auth/application/outbound/session.port.ts' &&
    names.length &&
    names.every((n) => n === 'SessionPort')
  )
    return;
  return '계층 의존 방향 위반';
}

export function cycles(graph: Map<string, string[]>) {
  const visited = new Set<string>(),
    stack: string[] = [],
    result: string[] = [];
  function visit(file: string) {
    const index = stack.indexOf(file);
    if (index >= 0) {
      result.push([...stack.slice(index), file].join(' → '));
      return;
    }
    if (visited.has(file)) return;
    visited.add(file);
    stack.push(file);
    for (const target of graph.get(file) ?? []) visit(target);
    stack.pop();
  }
  for (const file of graph.keys()) visit(file);
  return result;
}
