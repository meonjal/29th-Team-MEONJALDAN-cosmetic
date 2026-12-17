#!/usr/bin/env node
/**
 * 문서가 코드와 어긋나지 않았는지 기계적으로 검사한다.
 * 에러 메시지는 사람과 AI 에이전트가 바로 고칠 수 있도록 "무엇을, 어떻게"를 적는다.
 *
 * 1. Markdown 상대 링크가 실제 파일을 가리키는가
 * 2. 루트 AGENTS.md의 레포 구성 표에 모든 프로젝트가 있는가 (표에 없는 경로도 없는가)
 * 3. 앱과 AGENTS.md가 있는 apps/shared/*에 CLAUDE.md -> AGENTS.md 심볼릭 링크가 있는가
 * 4. docs/adr의 모든 ADR이 docs/README.md 목록에 있는가
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  readFileSync,
  readdirSync,
  readlinkSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const errors = [];
const fail = (file, message) => errors.push(`${file}: ${message}`);

// Nx configure-ai-agents가 관리하는 파일은 검사하지 않는다.
const IGNORED =
  /^(\.agents|\.claude|\.cursor|\.codex|\.gemini|\.opencode)\/|^\.github\/(agents|prompts|skills)\//;

const markdownFiles = execFileSync(
  'git',
  ['ls-files', '--cached', '--others', '--exclude-standard', '*.md'],
  {
    cwd: root,
    encoding: 'utf8',
  },
)
  .split('\n')
  .filter(
    (file) => file && !IGNORED.test(file) && existsSync(join(root, file)),
  );

// 1. 상대 링크
const LINK = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
for (const file of markdownFiles) {
  const text = readFileSync(join(root, file), 'utf8').replace(
    /```[\s\S]*?```/g,
    '',
  );
  for (const [, target] of text.matchAll(LINK)) {
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    const path = decodeURIComponent(target.split('#')[0]);
    if (!path) continue;
    const absolute = resolve(dirname(join(root, file)), path);
    if (!existsSync(absolute)) {
      fail(
        file,
        `링크 대상 "${target}"이 없습니다. 파일을 옮겼거나 지웠다면 링크를 새 경로로 고치거나 링크를 지우세요.`,
      );
    }
  }
}

// 2. 루트 AGENTS.md 레포 구성 표
const projectDirs = ['apps', 'apps/web', 'apps/shared'].flatMap((base) =>
  existsSync(join(root, base))
    ? readdirSync(join(root, base), { withFileTypes: true })
        .filter(
          (entry) =>
            entry.isDirectory() &&
            existsSync(join(root, base, entry.name, 'package.json')),
        )
        .map((entry) => `${base}/${entry.name}`)
    : [],
);
const agents = readFileSync(join(root, 'AGENTS.md'), 'utf8');
const tablePaths = [...agents.matchAll(/^\|\s*`(apps\/[^`]+)`/gm)].map(
  ([, path]) => path,
);
const toRegExp = (pattern) =>
  new RegExp(
    `^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]+')}$`,
  );

for (const dir of projectDirs) {
  if (!tablePaths.some((pattern) => toRegExp(pattern).test(dir))) {
    fail(
      'AGENTS.md',
      `"${dir}"가 "레포 구성" 표에 없습니다. 표에 경로·역할·태그를 한 줄 추가하세요.`,
    );
  }
}
for (const pattern of tablePaths) {
  if (!projectDirs.some((dir) => toRegExp(pattern).test(dir))) {
    fail(
      'AGENTS.md',
      `"레포 구성" 표의 "${pattern}"에 해당하는 프로젝트가 없습니다. 지운 프로젝트라면 표에서도 지우세요.`,
    );
  }
}

// 3. CLAUDE.md 심볼릭 링크
for (const dir of projectDirs) {
  const isApp = !dir.startsWith('apps/shared/') && !dir.endsWith('-e2e');
  const hasAgents = existsSync(join(root, dir, 'AGENTS.md'));
  if (isApp && !hasAgents) {
    fail(
      dir,
      'AGENTS.md가 없습니다. 앱별 폴더 구조·실행·테스트 규칙을 AGENTS.md에 적으세요.',
    );
  }
  if (!hasAgents) continue;
  const claude = join(root, dir, 'CLAUDE.md');
  const isLink =
    existsSync(claude) &&
    lstatSync(claude).isSymbolicLink() &&
    readlinkSync(claude) === 'AGENTS.md';
  if (!isLink) {
    fail(
      dir,
      'CLAUDE.md가 AGENTS.md를 가리키는 심볼릭 링크가 아닙니다. 그 폴더에서 `ln -sf AGENTS.md CLAUDE.md`를 실행하세요.',
    );
  }
}

// 4. ADR 목록
const adrDir = join(root, 'docs/adr');
if (existsSync(adrDir)) {
  const index = readFileSync(join(root, 'docs/README.md'), 'utf8');
  for (const adr of readdirSync(adrDir).filter((name) =>
    /^\d{4}-.+\.md$/.test(name),
  )) {
    if (!index.includes(`adr/${adr}`)) {
      fail(
        'docs/README.md',
        `"${adr}"가 ADR 목록에 없습니다. "## ADR 목록"에 링크를 추가하세요.`,
      );
    }
  }
}

if (errors.length > 0) {
  console.error(`문서 검사 실패 (${errors.length}건)\n`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
console.log(
  `문서 검사 통과 (Markdown ${markdownFiles.length}개, 프로젝트 ${projectDirs.length}개)`,
);
