#!/usr/bin/env python3
"""發佈前執行：python release.py 1.12.0
更新 FXLab/version.json 的版本號、檔案清單和每個檔案的 SHA-256。
沒有正確的檢查碼，面板會拒絕安裝新版。"""
import hashlib, json, pathlib, re, sys

root = pathlib.Path(__file__).parent / "FXLab"
if len(sys.argv) != 2 or not re.fullmatch(r"\d+\.\d+\.\d+", sys.argv[1]):
    sys.exit("用法：python release.py 1.12.0")
safe = re.compile(r"(index\.html|css/[\w-]+\.css|js/[\w-]+\.js|jsx/[\w-]+\.jsx|CSXS/manifest\.xml)")
files = sorted(f for f in (p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()) if safe.fullmatch(f))
# GitHub 上存的是 LF 換行，用同樣的內容算檢查碼
digest = lambda f: hashlib.sha256((root / f).read_bytes().replace(b"\r\n", b"\n")).hexdigest()
data = {"version": sys.argv[1], "files": files + ["version.json"], "sha256": {f: digest(f) for f in files}}
(root / "version.json").write_bytes((json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode())
print("v" + sys.argv[1], len(files), "個檔案")
