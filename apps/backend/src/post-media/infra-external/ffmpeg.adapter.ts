import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Injectable } from '@nestjs/common';
import type { MediaInspector } from '../application/outbound/media.port';
import { InvalidMedia, checkMetadata, MediaBusy } from '../domain/media-upload';

const run = promisify(execFile);
type Probe = {
  format: { duration?: string };
  streams: {
    codec_type: string;

    width: number;
    height: number;
    duration?: string;
    disposition?: { attached_pic: number };
    side_data_list?: { rotation?: number }[];
  }[];
};
function formatFor(mime: string, b: Buffer) {
  const tag = (i: number) => b.toString('latin1', i, i + 4);
  if (mime === 'image/jpeg' && b[0] === 255 && b[1] === 216 && b[2] === 255)
    return 'jpeg_pipe';
  if (mime === 'image/png' && tag(0) === '\x89PNG') return 'png_pipe';
  if (mime === 'image/webp' && tag(0) === 'RIFF' && tag(8) === 'WEBP')
    return 'webp_pipe';
  if (
    tag(4) === 'ftyp' &&
    ((mime === 'video/mp4' &&
      /^(isom|iso[2-9]|mp4[12]|avc1|M4V |dash)$/.test(tag(8))) ||
      (mime === 'video/quicktime' && tag(8) === 'qt  '))
  )
    return 'mov';
  throw new InvalidMedia('파일 형식이 요청과 일치하지 않습니다.');
}
async function execute(binary: string, args: string[]) {
  try {
    return (
      await run(binary, args, {
        timeout: 25000,
        killSignal: 'SIGKILL',
        maxBuffer: 256 * 1024,
        env: { PATH: process.env.PATH, LC_ALL: 'C' },
      })
    ).stdout;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      throw new MediaBusy();
    throw new InvalidMedia('파일을 디코딩할 수 없습니다.');
  }
}
@Injectable()
export class FfmpegAdapter implements MediaInspector {
  async inspect(contentType: string, data: Buffer) {
    const format = formatFor(contentType, data),
      video = format === 'mov';
    const dir = await mkdtemp(join(tmpdir(), 'cosmetic-media-'));
    try {
      const file = join(dir, 'input'),
        poster = join(dir, 'poster.jpg');
      await writeFile(file, data, { mode: 0o600 });
      // 사용자 파일의 확장자나 URL을 입력으로 사용하지 않고 해석 가능한 컨테이너를 한정한다.
      const input = [
        '-v',
        'error',
        '-max_alloc',
        '268435456',
        '-protocol_whitelist',
        'file',
        '-threads',
        '1',
        '-f',
        format,
        '-i',
        file,
      ];
      const info: Probe = JSON.parse(
        await execute('ffprobe', [
          ...input,
          '-show_streams',
          '-show_format',
          '-of',
          'json',
        ]),
      );
      const streams = info.streams.filter((s) => s.codec_type === 'video');
      const stream = streams[0];
      if (streams.length !== 1 || stream.disposition?.attached_pic)
        throw new InvalidMedia('영상 트랙을 확인하세요.');
      const rotated =
        Math.abs(
          stream.side_data_list?.find((s) => s.rotation)?.rotation ?? 0,
        ) %
          180 ===
        90;
      const width = rotated ? stream.height : stream.width,
        height = rotated ? stream.width : stream.height;
      const durationMs = video
        ? Math.ceil(
            Math.max(
              Number(info.format.duration),
              Number(stream.duration ?? 0),
            ) * 1000,
          )
        : null;
      checkMetadata(video ? 'VIDEO' : 'IMAGE', width, height, durationMs);
      // 전체 프레임을 디코딩해 헤더만 정상인 파일과 실제 재생 시간이 초과된 파일을 차단한다.
      const progress = await execute('ffmpeg', [
        '-nostdin',
        '-xerror',
        ...input,
        '-progress',
        'pipe:1',
        '-map',
        '0:v:0',
        '-threads',
        '1',
        '-f',
        'null',
        '-',
        ...(video
          ? [
              '-map',
              '0:v:0',
              '-frames:v',
              '1',
              '-vf',
              'scale=480:480:force_original_aspect_ratio=decrease:force_divisible_by=2',
              '-threads',
              '1',
              poster,
            ]
          : []),
      ]);
      const frames = Number(
        [...progress.matchAll(/^frame=(\d+)/gm)].pop()?.[1],
      );
      if (!frames || (!video && frames !== 1))
        throw new InvalidMedia('정상적인 사진 또는 영상이 필요합니다.');
      if (
        video &&
        [...progress.matchAll(/^out_time_us=(\d+)/gm)].some(
          (m) => Number(m[1]) > 10000000,
        )
      )
        throw new InvalidMedia('영상은 10초 이하여야 합니다.');
      return {
        width,
        height,
        durationMs,
        thumbnail: video ? await readFile(poster) : undefined,
      };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}
