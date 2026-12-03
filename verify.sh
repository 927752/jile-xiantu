#!/bin/sh
# 极乐仙途 · 提交前自检
# 用法：在仓库根目录执行 ./verify.sh ；退出码 0 才算通过。
set -u
fail=0
say() { printf '%s\n' "$*"; }

# 1) 界面层只允许 game/js/ui.js，不许出现 ui47.js / ui48.js 这类版本副本
stray=$(ls game/js/*.js 2>/dev/null | grep -E '/ui[0-9]+\.js$')
if [ -n "$stray" ]; then
  say "✗ 发现多余的 ui 版本副本（只允许 game/js/ui.js）："
  printf '%s\n' "$stray" | sed 's/^/    /'
  fail=1
fi
[ -f game/js/ui.js ] || { say "✗ 缺少 game/js/ui.js"; fail=1; }

# 2) 扩展名重复的残尾文件
tail_files=$(find game assets -type f \( -name '*.png.png' -o -name '*.webp.webp' -o -name '*.jpg.jpg' \) 2>/dev/null)
if [ -n "$tail_files" ]; then
  say "✗ 发现扩展名重复的文件："
  printf '%s\n' "$tail_files" | sed 's/^/    /'
  fail=1
fi

# 3) index.html 里的缓存版本号必须全部一致
vers=$(grep -o '?v=[0-9]*' game/index.html | sort -u)
n=$(printf '%s\n' "$vers" | grep -c .)
if [ "$n" -ne 1 ]; then
  say "✗ game/index.html 的 ?v= 不一致（应为同一个数字）："
  printf '%s\n' "$vers" | sed 's/^/    /'
  fail=1
fi

# 4) 所有 JS 语法检查
for f in game/js/*.js; do
  node --check "$f" >/dev/null 2>&1 || { say "✗ 语法错误：$f"; fail=1; }
done

# 5) 必备文档
for f in README.md BUILD_NOTES.md AGENTS.md; do
  [ -s "$f" ] || { say "✗ 缺少 $f"; fail=1; }
done

if [ "$fail" -eq 0 ]; then
  say "✓ 全部通过（$n 处版本号：$(printf '%s' "$vers")）"
else
  say ""
  say "有问题，修完再提交。"
fi
exit "$fail"
