"""Generate website dictionary audio with senivatts-azure."""
from __future__ import annotations

import argparse
import hashlib
import importlib
import json
from pathlib import Path
import re
import sys

import yaml


ROOT = Path(__file__).resolve().parent
DEFAULT_AZURE_ROOT = Path(r"D:\git\senivatts-azure")


def audio_file_name(word: str) -> str:
    """Return a Windows-safe local name; the R2 object keeps the original word."""
    forbidden = set('<>:"/\\|?*')
    safe_word = "".join(
        f"%{ord(char):02X}" if char in forbidden or ord(char) < 32 else char
        for char in word
    )
    return safe_word + ".ogg"


def dictionary_items(dictionary_path: Path) -> list[tuple[str, str]]:
    with dictionary_path.open("r", encoding="utf-8-sig") as stream:
        dictionary = yaml.safe_load(stream) or []
    result = []
    seen = set()
    for entry in dictionary:
        pronunciations = entry.get("lx") or []
        if not pronunciations:
            continue
        word = str(pronunciations[0]).strip()
        if not word or word in seen:
            continue
        # Existing audio state was generated before pronunciation became the
        # primary lx field. Reconstruct that old lx/ph representation for the
        # fingerprint so the one-time schema migration does not schedule every
        # unchanged recording for synthesis.
        fingerprint_entry = dict(entry)
        pronunciation = list(entry.get("lx") or [])
        former_headword = list(entry.get("ph") or pronunciation)
        fingerprint_entry["lx"] = former_headword
        fingerprint_entry["ph"] = pronunciation
        serialized = json.dumps(
            fingerprint_entry, ensure_ascii=False, sort_keys=True, separators=(",", ":")
        )
        fingerprint = hashlib.sha256(serialized.encode("utf-8")).hexdigest()
        result.append((word, fingerprint))
        seen.add(word)
    return result


def load_state(path: Path) -> dict[str, str]:
    if not path.is_file():
        return {}
    payload = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(payload, dict):
        raise ValueError(f"音频状态文件格式无效：{path}")
    return {str(key): str(value) for key, value in payload.items()}


def save_state(path: Path, state: dict[str, str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(
        json.dumps(state, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    temporary.replace(path)


def prepare_full_progress(path: Path, items: list[tuple[str, str]]) -> dict[str, str]:
    target = dict(items)
    if path.is_file():
        payload = json.loads(path.read_text(encoding="utf-8-sig"))
        if payload.get("target") == target and isinstance(payload.get("completed"), dict):
            return {str(key): str(value) for key, value in payload["completed"].items()}
    save_full_progress(path, target, {})
    return {}


def save_full_progress(
    path: Path, target: dict[str, str], completed: dict[str, str],
) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(
        json.dumps(
            {"target": target, "completed": completed},
            ensure_ascii=False,
            indent=2,
            sort_keys=True,
        ) + "\n",
        encoding="utf-8",
    )
    temporary.replace(path)


def pending_words(
    dictionary_path: Path,
    audio_dir: Path,
    state_path: Path,
    replace_all: bool = False,
) -> tuple[list[tuple[str, str]], dict[str, str]]:
    items = dictionary_items(dictionary_path)
    state = load_state(state_path)
    audio_dir.mkdir(parents=True, exist_ok=True)
    pending = []
    for word, fingerprint in items:
        output = audio_dir / audio_file_name(word)
        if replace_all or not output.is_file():
            pending.append((word, fingerprint))
        elif word in state and state[word] != fingerprint:
            pending.append((word, fingerprint))
        # Legacy files without state remain valid in incremental mode.  The
        # one-time --all run seeds state for every current entry.
    return pending, state


def load_azure_modules(azure_root: Path):
    azure_root = azure_root.resolve()
    required = azure_root / "senivatts.py"
    if not required.is_file():
        raise FileNotFoundError(f"找不到 senivatts-azure：{required}")
    sys.path.insert(0, str(azure_root))
    return importlib.import_module("senivatts"), importlib.import_module("azure_usage")


def estimate_billable_characters(words, speech, profile, rate, orthographies, factor):
    proxy = 0
    for word, _ in words:
        ssml = speech.build_ssml(
            word, profile, rate, source_lang="seniva", orthographies=orthographies,
        )
        proxy += len(word)
        proxy += sum(len(value) for value in re.findall(r'ph="([^"]*)"', ssml))
    return int(proxy * factor + 0.999999)


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="使用 senivatts-azure 生成网页词典读音。")
    parser.add_argument("--dictionary", type=Path, default=ROOT / "dic.yaml")
    parser.add_argument("--audio-dir", type=Path, default=ROOT / "seniva-cute")
    parser.add_argument("--manifest", type=Path, default=ROOT / ".seniva-new-audio.txt")
    parser.add_argument("--state", type=Path, default=ROOT / ".seniva-audio-state.json")
    parser.add_argument(
        "--full-progress", type=Path,
        default=ROOT / ".seniva-audio-full-progress.json",
        help="全量合成的断点记录。",
    )
    parser.add_argument("--azure-root", type=Path, default=DEFAULT_AZURE_ROOT)
    parser.add_argument("--credentials", type=Path)
    parser.add_argument("--monitor-config", type=Path)
    parser.add_argument("--lang", default="ur")
    parser.add_argument("--voice", type=int, default=1)
    parser.add_argument("--rate", type=float, default=1.0)
    parser.add_argument("--timeout", type=float, default=30)
    parser.add_argument("--all", action="store_true", help="重新合成词典中的全部词条。")
    parser.add_argument("--list-only", action="store_true", help="只列出本次需要生成的音频。")
    parser.add_argument(
        "--estimate-only", action="store_true",
        help="只计算本批次保守字符预算，不查询 Azure、不生成音频。",
    )
    parser.add_argument("--limit", type=int, help="仅处理前 N 项，用于抽查。")
    args = parser.parse_args()

    items = dictionary_items(args.dictionary)
    full_completed = None
    if args.all:
        if (args.list_only or args.estimate_only) and not args.full_progress.is_file():
            full_completed = {}
        else:
            full_completed = prepare_full_progress(args.full_progress, items)
        state = load_state(args.state)
        pending = [
            (word, fingerprint) for word, fingerprint in items
            if full_completed.get(word) != fingerprint
        ]
    else:
        pending, state = pending_words(args.dictionary, args.audio_dir, args.state)
    if args.limit is not None:
        if args.limit < 0:
            parser.error("--limit 不能是负数。")
        pending = pending[:args.limit]
    print(f"需要生成 {len(pending)} 个音频。")
    if args.list_only:
        for word, _ in pending:
            print(word)
        return

    if not pending:
        return
    speech, usage = load_azure_modules(args.azure_root)
    config = args.azure_root / "senivatts.yml"
    orthographies = args.azure_root / "orthographies.yml"
    profile = speech.load_profile(config, args.lang, args.voice)
    monitor = usage.load_monitor_account(args.monitor_config)
    estimated = estimate_billable_characters(
        pending, speech, profile, args.rate, orthographies, monitor.billing_factor,
    )
    if args.estimate_only:
        print(f"保守字符预算：{estimated:,}")
        return
    used = usage.get_monthly_synthesized_characters(monitor, timeout=args.timeout)
    usage.assert_quota(monitor, used, estimated)
    print(
        f"Azure Speech 配额检查通过：本月已用 {used:,}，"
        f"本批预算 {estimated:,}，上限 {monitor.monthly_limit:,}。"
    )
    synthesize = speech.senivatts
    args.manifest.parent.mkdir(parents=True, exist_ok=True)
    if args.all and full_completed and (
        not args.manifest.is_file() or args.manifest.stat().st_size == 0
    ):
        args.manifest.write_text(
            "".join(
                f"{audio_file_name(word)}\t{word}.ogg\n"
                for word, fingerprint in items
                if full_completed.get(word) == fingerprint
            ),
            encoding="utf-8",
        )
    manifest_mode = "a" if args.all and full_completed and args.manifest.is_file() else "w"
    with args.manifest.open(manifest_mode, encoding="utf-8", newline="\n") as manifest:
        for index, (word, fingerprint) in enumerate(pending, start=1):
            output = (args.audio_dir / audio_file_name(word)).resolve()
            print(f"[{index}/{len(pending)}] {word}", flush=True)
            synthesize(
                word,
                lang=args.lang,
                voice=args.voice,
                rate=args.rate,
                output=output,
                config=config,
                orthographies=orthographies,
                credentials=args.credentials,
                timeout=args.timeout,
                source_lang="seniva",
            )
            manifest.write(f"{output.name}\t{word}.ogg\n")
            manifest.flush()
            state[word] = fingerprint
            save_state(args.state, state)
            if full_completed is not None:
                full_completed[word] = fingerprint
                save_full_progress(args.full_progress, dict(items), full_completed)

    if args.all and args.limit is None and args.full_progress.exists():
        args.full_progress.unlink()

    print(f"本次生成清单：{args.manifest}")
    print(f"增量状态：{args.state}")


if __name__ == "__main__":
    main()
