#!/usr/bin/env bash
#
# fix-zod.sh 
#
# 修 dsh 0.3.0-rc.1 的 zod 缺口，做两件事（都在 pnpm 的 links 树上）：
#   1) 给 @deepseek-ai/dsh-web、@deepseek-ai/dsh-file-reference 的 package.json
#      补上 dependencies.zod（它们的 lib/typert.host.js 直接 import zod，却三处都没声明）
#   2) 给「lib 里 import zod、但虚拟目录里没有 node_modules/zod」的包补软链
#
# 路径与版本都不写死，全部由命令现取：
#   links 树   ← `dirname $(command -v dsh)` 推出的 $PNPM_HOME/store/*/links
#                （备选：`pnpm root -g`、`dsh plugin --profile web store path`）
#   zod 版本   ← 现有 zod 链接的多数派（没有链接时取 store 里的最高版本）
#
# 幂等：已声明的清单、已存在的链接都会跳过。
#
set -euo pipefail

TARGETS=(dsh-web dsh-file-reference)

command -v dsh >/dev/null 2>&1 || { echo "需要 dsh 在 PATH 里" >&2; exit 1; }
command -v node >/dev/null 2>&1 || { echo "需要 node" >&2; exit 1; }

# ---------------------------------------------------------------- 定位 links 树
find_links() {
  local base cand
  local bases=()
  bases+=("$(dirname "$(dirname "$(command -v dsh)")")")                 # $PNPM_HOME
  if command -v pnpm >/dev/null 2>&1; then
    cand=$(pnpm root -g 2>/dev/null | tail -1)                           # $PNPM_HOME/global/<v>
    [ -n "$cand" ] && bases+=("$(dirname "$(dirname "$cand")")")
  fi
  cand=$(dsh plugin --profile web store path 2>/dev/null | tail -1)       # profile 自己的 store
  [ -n "$cand" ] && bases+=("$cand")

  for base in "${bases[@]}"; do
    for cand in "$base"/store/*/links "$base"/links; do
      [ -d "$cand/@/zod" ] && { printf '%s\n' "$cand"; return 0; }
    done
  done
  return 1
}

LINKS=$(find_links) || { echo "找不到 pnpm 的 links 树（试过 command -v dsh、pnpm root -g、dsh plugin store path）" >&2; exit 1; }

# ---------------------------------------------------------------- 定位 zod 版本
zod_version() {
  local v
  v=$(find "$LINKS"/@deepseek-ai -maxdepth 6 -name zod -type l -exec readlink {} \; 2>/dev/null \
      | sed -n 's#.*/zod/\([^/]*\)/.*#\1#p' | sort | uniq -c | sort -rn | head -1 | awk '{print $2}')
  [ -n "$v" ] || v=$(ls "$LINKS"/@/zod | sort -V | tail -1)
  printf '%s\n' "$v"
}

ZOD_VERSION=$(zod_version)
ZOD_REAL=$(ls -d "$LINKS"/@/zod/"$ZOD_VERSION"/*/node_modules/zod 2>/dev/null | head -1)
[ -n "$ZOD_REAL" ] && [ -f "$ZOD_REAL/package.json" ] || { echo "找不到 zod@$ZOD_VERSION" >&2; exit 1; }

# ---------------------------------------------------------------- 1) 声明依赖
edited=0
for pkg in "${TARGETS[@]}"; do
  manifest=$(ls -d "$LINKS"/@deepseek-ai/"$pkg"/*/*/node_modules/@deepseek-ai/"$pkg"/package.json 2>/dev/null | head -1)
  [ -n "$manifest" ] || { echo "跳过 $pkg：没有安装目录" >&2; continue; }

  report=$(node - "$manifest" "$ZOD_VERSION" <<'NODE'
const fs = require('node:fs')
const [file, ver] = process.argv.slice(2)
const text = fs.readFileSync(file, 'utf8')
const pkg = JSON.parse(text)
if (pkg.dependencies && pkg.dependencies.zod) {
  console.log('SKIP 跳过 ' + pkg.name + ' 已声明 dependencies.zod=' + pkg.dependencies.zod)
  process.exit(0)
}
// 只插入需要的行，其余字节原样保留（不重新序列化整个 JSON）
const eol = text.includes('\r\n') ? '\r\n' : '\n'
const lines = text.split(/\r?\n/)
const depIdx = lines.findIndex(line => /^\s*"dependencies"\s*:\s*\{/.test(line))
let next
if (depIdx >= 0) {
  const member = lines[depIdx].match(/^\s*/)[0] + '  '
  const out = lines.slice()
  out.splice(depIdx + 1, 0, `${member}"zod": "${ver}",`)
  next = out.join(eol)
} else {
  const anchor = (() => {
    const dev = lines.findIndex(line => /^\s*"devDependencies"\s*:\s*\{/.test(line))
    if (dev >= 0) return dev
    return lines.findIndex(line => /^\s*"peerDependencies"\s*:\s*\{/.test(line))
  })()
  if (anchor < 0) { console.error('失败 ' + pkg.name + '：找不到插入位置'); process.exit(2) }
  const indent = lines[anchor].match(/^\s*/)[0]
  const out = lines.slice()
  out.splice(anchor, 0, `${indent}"dependencies": {`, `${indent}  "zod": "${ver}"`, `${indent}},`)
  next = out.join(eol)
}
JSON.parse(next) // 自校验
if (!fs.existsSync(file + '.bak')) fs.copyFileSync(file, file + '.bak')
fs.writeFileSync(file, next)
console.log('EDIT 修改 ' + pkg.name + ' 增加 dependencies.zod=' + ver)
NODE
  )
  echo "$report"
  case "$report" in EDIT*) edited=$((edited + 1)) ;; esac
done

# ---------------------------------------------------------------- 2) 补软链接
linked=0
for vdir in "$LINKS"/@deepseek-ai/*/*/*/node_modules; do
  if [ -e "$vdir/zod" ] || [ -L "$vdir/zod" ]; then continue; fi
  hit=0
  for pkgdir in "$vdir"/@deepseek-ai/*/; do
    [ -d "$pkgdir/lib" ] || continue
    if grep -rqs "from ['\"]zod['\"]" "$pkgdir/lib"; then hit=1; break; fi
  done
  [ "$hit" -eq 1 ] || continue
  ln -s "$(realpath --relative-to="$vdir" "$ZOD_REAL")" "$vdir/zod" && linked=$((linked + 1))
done

echo "完成：links=$LINKS zod=$ZOD_VERSION 清单修改 $edited 个，新建 zod 链接 $linked 个"
