# AMC 策略大师 · 静态站

题库原文、答案与解析、单题策略、策略卡全文、规则表、决策网、错题本、刷题，合在一个入口。

## 口径（2026-12-23 起）

- 公网站 **包含题库原文 + 开发集答案/解析/记忆口诀 + 单题分析 + 策略卡**（用户明确要求公开）。
- 开发集（dev，2734 题）有答案与解析；测试集（test，2278 题）只有题干与选项，**不判分、不给答案**。
- 所有数字由 `scripts/site_build.py` 从 `data/bank.db`、`work/workbench.db`、`work/library.db`、`work/<topic>/` 只读现算。
- 纯静态：无框架、无 npm、无 CDN、无外部请求；hash 路由 + 相对路径，可部署到 `https://<user>.github.io/<repo>/` 或自定义域名子路径。

## 构建

```powershell
# 在项目根目录
python scripts/site_build.py            # 生成 site/data/
python scripts/verify_site_public.py    # 自检（文件类型/计数/测试集无答案/无外链）
```

构建基线（不一致会直接报错退出）：

```
questions=5012 dev=2734 test=2278 options=31720
topics=39 cards=46 rules=1021 edges=4867 analyses=3938 errors=570 err_types=17
```

## 本地预览

```powershell
.\start_site.bat              # http://127.0.0.1:8765/   (默认端口被占时可传参：start_site.bat 8770)
# 或
python -m http.server 8765 --bind 127.0.0.1 --directory site
```

只绑 `127.0.0.1`。子路径模拟：在项目根起 `python -m http.server 8765`，访问 `http://127.0.0.1:8765/site/`（数据走相对路径，仍能加载）。

## 路由

| 路由 | 内容 |
|---|---|
| `#/` | 首页：统计、搜索入口、topic 网格 |
| `#/bank` | 题库：关键词 / topic / 分集 / 题型 / 年份 筛选 + 分页 20；筛选条件写入 hash 可分享 |
| `#/q/<qid>` | 单题：题干、选项、开发集判分 + 答案/解析/口诀 + 本题策略（单题分析，多 topic 可切换）；测试集不判分 |
| `#/topics`、`#/topic/<name>` | 策略中心：策略卡全文（多版本切换）、规则表、决策网（节点分层/主干路径/主干边/长尾边） |
| `#/errors` | 错题本：库内 570 条（筛选 + 分页 50）+ 本机 localStorage 错题 |
| `#/practice` | 刷题：从开发集抽题，提交判分，错题写 localStorage（`amc_wrong_v1`） |
| `#/about` | 数据来源、构建时间、免责声明 |

## 数据文件（site/data/）

| 文件 | 内容 |
|---|---|
| `manifest.json` | 计数、年份、题型、topic 摘要、构建时间 |
| `questions/index.json` | 5012 题目录（含题干，用于筛选/搜索） |
| `questions/sNN.json` | 17 个分片（每片 300 题）：题干、选项、开发集答案/解析/口诀/单题分析 |
| `topics.json`、`topics/<topic>.json` | 39 个 topic：策略卡全文(HTML)与各版本、规则表、决策网（已剥掉 qids） |
| `errors.json` | 570 条错题记录 + 17 种错因类型 |

## 文件结构

```
site/
  index.html
  css/style.css
  js/app.js
  data/            ← scripts/site_build.py 生成
  README.md
```

## 上报口径

- 单题分析按 topic 存放，同一题可在多个 topic 下都有分析（3938 份文件 / 2322 道不同题）；单题页用标签切换。
- 未做 `site_local/`：因为公网版现在已包含题库，本地独立版不再需要（原「公网零题目」方案已按用户 2026-12-23 的要求调整）。
