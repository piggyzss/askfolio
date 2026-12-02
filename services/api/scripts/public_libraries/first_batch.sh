#!/usr/bin/env bash
# 第一批公共知识库 (2026-12-01 和作者定的名单, 许可证逐个核实过: docs/ideas/rag/web-docs-source.md「第一批公共知识库」)
# 建库 + 导入, 7 个库按顺序. 要 worker 开着 (导进来的页由后台任务入库).
#
#   在 services/api 里跑:  ./scripts/public_libraries/first_batch.sh
#   本机演示 (单独的数据库, 本机代理的「假 IP」要放行):
#     ASKFOLIO_DB_NAME=askfolio_public_demo ASKFOLIO_WEB_FETCH_DEV_FAKE_IP=true ./scripts/public_libraries/first_batch.sh
#
# 以后更新: 不用再跑这个文件, 对每个库再跑一次 `uv run python -m scripts.public_library import <库 id>` (抓取设置存在库上)
set -u
cd "$(dirname "$0")/../.."
PL() { uv run python -m scripts.public_library "$@" 2>&1 | grep -vE "VIRTUAL_ENV|DependencyWarning|warnings.warn|zshenv"; }
create() { PL create "$@" | tee /dev/stderr | awk '/^created/{print $2}'; }
imp() { echo "== import $1 (max $2)"; PL import "$1" --max-pages "$2" --delay 1; }

PY=$(create --name "Python 3.13 Tutorial" --description "The official Python tutorial: the language, data structures, modules, errors, classes and the standard library." \
  --source https://docs.python.org/3.13/tutorial/ --version 3.13 --license PSF-2.0 --license-url https://docs.python.org/3.13/license.html --tags python \
  --attribution "Copyright © 2001 Python Software Foundation. Licensed under the PSF License Version 2. Askfolio splits the tutorial into passages and writes practice questions from it; the tutorial text itself is not changed.")
GS=$(create --name "Google Developer Documentation Style Guide" --description "Google's guide to writing clear, consistent technical documentation: voice, word choice, formatting and accessibility." \
  --source https://developers.google.com/style --version 2026-12 --license CC-BY-4.0 --license-url https://developers.google.com/terms/site-policies --tags writing \
  --attribution "Portions of this page are modifications based on work created and shared by Google and used according to terms described in the Creative Commons 4.0 Attribution License.")
GL=$(create --name "GitLab Handbook: Product" --description "How GitLab's product team works: product principles, roadmaps, prioritization, discovery and product management processes." \
  --source https://handbook.gitlab.com/handbook/product/ --version 2026-12 --license CC-BY-SA-4.0 --license-url https://handbook.gitlab.com/handbook/about/handbook-usage/ --tags product \
  --attribution "From the GitLab Handbook by GitLab Inc., licensed under CC BY-SA 4.0. Questions and explanations Askfolio writes from it are shared under the same license.")
NX=$(create --name "Next.js 16 docs" --description "The official Next.js documentation: App Router, routing, data fetching, caching, rendering and deployment." \
  --source https://nextjs.org/docs --version 16.4 --license MIT --license-url https://github.com/vercel/next.js/blob/canary/license.md --tags frontend,javascript \
  --attribution "Next.js documentation, copyright Vercel, Inc. Used under the MIT License.")
LG=$(create --name "LangGraph docs (Python)" --description "The official LangGraph documentation for Python: graphs, state, persistence, memory, streaming and agents." \
  --source https://docs.langchain.com/oss/python/langgraph --version 1.2 --license MIT --license-url https://github.com/langchain-ai/docs/blob/main/LICENSE --tags ai,python \
  --attribution "LangGraph documentation, copyright LangChain, Inc. Used under the MIT License.")
WK=$(create --name "Wikipedia: Machine Learning" --description "Core Wikipedia articles on machine learning, picked by hand: ideas, training and evaluation, classic models, neural networks and language models." \
  --source https://en.wikipedia.org/wiki/Machine_learning --version 2026-12 --license CC-BY-SA-4.0 --license-url https://en.wikipedia.org/wiki/Wikipedia:Copyrights --tags ai,knowledge \
  --urls-file scripts/public_libraries/wikipedia-machine-learning.txt \
  --attribution "Text from Wikipedia, the free encyclopedia, licensed under CC BY-SA 4.0. Each document links to its original article, where the list of authors is kept. Questions and explanations Askfolio writes from it are shared under the same license.")
VP=""; for p in $(seq 0 7); do VP="$VP,https://learningenglish.voanews.com/z/4456?p=$p,https://learningenglish.voanews.com/z/987?p=$p"; done
VO=$(create --name "VOA Learning English: Everyday Grammar & Words and Their Stories" --description "Short English lessons written by Voice of America for English learners: everyday grammar points and the stories behind common expressions." \
  --source https://learningenglish.voanews.com/ --version 2026-12 --license public-domain --license-url https://learningenglish.voanews.com/p/6021.html --tags english \
  --index-pages "${VP#,}" --prefix https://learningenglish.voanews.com/a \
  --exclude-text '\b(Associated Press|Reuters|AFP|Agence France-Presse)\b' \
  --attribution "Source: VOA. Only lessons produced by Voice of America are included; stories based on news agency reports are left out.")

imp "$PY" 60; imp "$GS" 120; imp "$GL" 120; imp "$LG" 60; imp "$WK" 120; imp "$VO" 200; imp "$NX" 320
echo ALL DONE
