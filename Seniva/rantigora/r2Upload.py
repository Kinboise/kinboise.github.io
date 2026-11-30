import argparse
from pathlib import Path
import shutil
import subprocess
import os
import hashlib
import json
from concurrent.futures import ThreadPoolExecutor, as_completed
import time
import sys


ROOT = Path(__file__).resolve().parent


def files_from_manifest(manifest: Path, audio_dir: Path) -> list[tuple[Path, str]]:
    result = []
    for line in manifest.read_text(encoding='utf-8').splitlines():
        record = line.strip()
        if not record:
            continue
        parts = record.split('\t', 1)
        name = parts[0]
        remote_name = parts[1] if len(parts) == 2 else name
        candidate = (audio_dir / name).resolve()
        if (candidate.parent != audio_dir.resolve() or candidate.suffix.lower() != '.ogg'
                or '/' in remote_name or '\\' in remote_name or not remote_name.endswith('.ogg')):
            raise ValueError(f'清单中包含无效文件名：{name}')
        if not candidate.is_file():
            raise FileNotFoundError(candidate)
        result.append((candidate, remote_name))
    return result


def main() -> None:
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    parser = argparse.ArgumentParser(description='将帜和语读音上传到 Cloudflare R2。')
    parser.add_argument('--audio-dir', type=Path, default=ROOT / 'seniva-cute')
    parser.add_argument('--manifest', type=Path, help='只上传清单中的文件；省略则上传目录内全部 OGG。')
    parser.add_argument('--bucket', default='guc-bise')
    parser.add_argument('--prefix', default='seniva-cute')
    parser.add_argument('--dry-run', action='store_true')
    parser.add_argument('--workers', type=int, default=8, help='并行上传数量，默认 8。')
    parser.add_argument('--retries', type=int, default=3, help='单个文件失败后的尝试次数。')
    parser.add_argument(
        '--progress', type=Path, default=ROOT / '.seniva-r2-upload-progress.json',
        help='远程上传的断点记录。',
    )
    args = parser.parse_args()

    if args.manifest:
        files = files_from_manifest(args.manifest, args.audio_dir)
    else:
        files = [(file, file.name) for file in sorted(args.audio_dir.glob('*.ogg'))]

    wrangler = shutil.which('wrangler')
    command_prefix = [wrangler] if wrangler else None
    if command_prefix is None:
        npm_cache = Path(os.environ.get('LOCALAPPDATA', '')) / 'npm-cache' / '_npx'
        cached = sorted(npm_cache.glob('*/node_modules/.bin/wrangler.cmd'))
        if cached:
            command_prefix = [str(cached[-1])]
    if command_prefix is None:
        npx = shutil.which('npx.cmd') or shutil.which('npx')
        if npx:
            command_prefix = [npx, '--yes', 'wrangler']
    if command_prefix is None and not args.dry_run:
        raise RuntimeError('找不到 wrangler。请先安装并登录 Cloudflare Wrangler。')

    batch_source = '\n'.join(
        f'{file.name}\t{remote_name}\t{file.stat().st_size}\t{file.stat().st_mtime_ns}'
        for file, remote_name in files
    )
    batch = hashlib.sha256(batch_source.encode('utf-8')).hexdigest()
    completed = set()
    if args.progress.is_file():
        payload = json.loads(args.progress.read_text(encoding='utf-8-sig'))
        if payload.get('batch') == batch:
            completed = set(payload.get('completed', []))
    pending = [(file, name) for file, name in files if name not in completed]

    print(f'准备上传 {len(pending)} 个音频（总清单 {len(files)} 个）。')
    if args.workers < 1:
        parser.error('--workers 须至少为 1。')

    def upload_one(file: Path, remote_name: str) -> str:
        object_name = f'{args.bucket}/{args.prefix}/{remote_name}'
        command = (command_prefix or ['wrangler']) + [
            'r2', 'object', 'put', object_name, f'--file={file}', '--remote'
        ]
        if not args.dry_run:
            error = None
            for attempt in range(1, args.retries + 1):
                try:
                    result = subprocess.run(
                        command, cwd=ROOT, text=True, capture_output=True,
                        encoding='utf-8', errors='replace', timeout=90,
                    )
                    if result.returncode == 0:
                        return remote_name
                    error = result.stderr or result.stdout
                except subprocess.TimeoutExpired:
                    error = 'Wrangler 上传超过 90 秒。'
                if attempt < args.retries:
                    time.sleep(attempt * 2)
            raise RuntimeError(f'{remote_name}: {error}')
        return remote_name

    with ThreadPoolExecutor(max_workers=args.workers) as executor:
        futures = {
            executor.submit(upload_one, file, remote_name): remote_name
            for file, remote_name in pending
        }
        for index, future in enumerate(as_completed(futures), start=1):
            remote_name = future.result()
            print(f'[{index}/{len(pending)}] {args.prefix}/{remote_name}', flush=True)
            if not args.dry_run:
                completed.add(remote_name)
                temporary = args.progress.with_suffix(args.progress.suffix + '.tmp')
                temporary.write_text(
                    json.dumps(
                        {'batch': batch, 'completed': sorted(completed)},
                        ensure_ascii=False,
                        indent=2,
                    ) + '\n',
                    encoding='utf-8',
                )
                temporary.replace(args.progress)
    if not args.dry_run and args.progress.is_file():
        args.progress.unlink()


if __name__ == '__main__':
    main()
