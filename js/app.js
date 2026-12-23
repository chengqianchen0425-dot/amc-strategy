(function () {
  "use strict";

  var app = document.getElementById("app");
  var base = new URL(".", location.href).href;
  var cache = new Map();
  var manifest = null, indexData = null, topicsCache = null;
  var WRONG_KEY = "amc_wrong_v1";
  var practice = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n) { return Number(n || 0).toLocaleString("zh-CN"); }
  function dataUrl(p) { return new URL("data/" + p, base).href; }

  function getJSON(p) {
    if (cache.has(p)) return cache.get(p);
    var pr = fetch(dataUrl(p)).then(function (res) {
      if (!res.ok) throw new Error("数据加载失败：" + p + " (" + res.status + ")");
      return res.json();
    });
    cache.set(p, pr);
    pr.catch(function () { cache.delete(p); });
    return pr;
  }
  function getManifest() { return manifest ? Promise.resolve(manifest) : getJSON("manifest.json").then(function (m) { manifest = m; return m; }); }
  function getTopics() { return topicsCache ? Promise.resolve(topicsCache) : getJSON("topics.json").then(function (d) { topicsCache = d.topics || []; return topicsCache; }); }
  function getIndex() { return indexData ? Promise.resolve(indexData) : getJSON("questions/index.json").then(function (d) { indexData = d; return d; }); }
  function getShard(n) { return getJSON("questions/s" + String(n).padStart(2, "0") + ".json"); }

  var SPLIT_LABEL = { dev: "开发集 dev", test: "测试集 test" };
  function splitChip(sp) {
    return sp === "dev" ? '<span class="chip ok">开发集 dev · 有答案</span>' : '<span class="chip warn">测试集 test · 无答案</span>';
  }
  function topicTitle(topics, name) {
    var t = null;
    (topics || []).forEach(function (x) { if (x.topic === name) t = x; });
    return t && t.title ? t.title : name;
  }

  /* ---------------- routing ---------------- */
  function parseRoute() {
    var raw = (location.hash || "#/").replace(/^#/, "");
    var parts = raw.split("?");
    var segs = parts[0].split("/").filter(Boolean);
    return { segs: segs, q: new URLSearchParams(parts[1] || "") };
  }
  function hashWithQuery(path, params) {
    var sp = new URLSearchParams();
    Object.keys(params).forEach(function (k) {
      var v = params[k];
      if (v !== "" && v != null) sp.set(k, v);
    });
    var s = sp.toString();
    return "#" + path + (s ? "?" + s : "");
  }
  function go(hash) {
    if (location.hash === hash) render(); else location.hash = hash;
  }
  function setActiveNav(name) {
    document.querySelectorAll(".nav a").forEach(function (a) { a.classList.toggle("on", a.getAttribute("data-nav") === name); });
  }
  function setTitle(t) { document.title = t ? t + " · AMC 策略大师" : "AMC 策略大师"; }

  function renderNotFound(msg) {
    app.innerHTML = '<div class="card"><h1>找不到页面</h1><p class="hint">' + esc(msg || "地址不对，或者这道题不存在。") + '</p><p><a class="btn" href="#/">返回首页</a></p></div>';
    setTitle("找不到页面");
  }

  async function render() {
    var r = parseRoute();
    var head = r.segs[0] || "";
    setActiveNav(head === "" ? "home" : head === "q" ? "bank" : head === "topic" ? "topics" : head);
    try {
      if (!head) await renderHome();
      else if (head === "bank") await renderBank(r.q);
      else if (head === "q" && r.segs[1]) await renderQuestion(decodeURIComponent(r.segs[1]));
      else if (head === "topics") await renderTopics();
      else if (head === "topic" && r.segs[1]) await renderTopic(decodeURIComponent(r.segs[1]), r.q);
      else if (head === "errors") await renderErrors(r.q);
      else if (head === "practice") await renderPractice();
      else if (head === "about") await renderAbout();
      else renderNotFound();
    } catch (e) {
      console.error(e);
      app.innerHTML = '<div class="card"><h1>加载失败</h1><p class="error-text">' + esc(e.message || e) + '</p><p><a class="btn" href="#/">返回首页</a></p></div>';
      setTitle("加载失败");
    }
    window.scrollTo(0, 0);
  }

  /* ---------------- home ---------------- */
  async function renderHome() {
    var m = await getManifest();
    var topics = await getTopics();
    var c = m.counts;
    var sorted = topics.slice().sort(function (a, b) { return b.questions - a.questions; });
    setTitle("题库 × 策略卡");
    app.innerHTML =
      '<section class="hero">' +
        '<h1>AMC 策略大师</h1>' +
        '<p>题库原文、答案与解析、单题策略、策略卡全文与决策网，合在一个入口。所有数字由数据现算。</p>' +
        '<form class="hero-search" id="heroSearch"><input name="kw" type="search" placeholder="搜题干关键词，例如 cough / chest pain / 4-year-old" aria-label="搜题干"><button type="submit">搜题库</button></form>' +
        '<div class="links"><a class="btn primary" href="#/bank">进入题库</a><a class="btn" href="#/topics">策略中心</a><a class="btn" href="#/practice">开始刷题</a><a class="btn" href="#/errors">错题本</a></div>' +
      '</section>' +
      '<div class="kpis">' +
        '<div class="kpi"><b>' + fmt(c.questions) + '</b><span>道题（开发集 ' + fmt(c.dev) + ' / 测试集 ' + fmt(c.test) + '）</span></div>' +
        '<div class="kpi"><b>' + fmt(c.topics) + '</b><span>个 topic</span></div>' +
        '<div class="kpi"><b>' + fmt(c.cards) + '</b><span>张策略卡 · ' + fmt(c.rules) + ' 条规则</span></div>' +
        '<div class="kpi"><b>' + fmt(c.edges) + '</b><span>条决策边</span></div>' +
        '<div class="kpi"><b>' + fmt(c.analyses) + '</b><span>份单题分析（覆盖 ' + fmt(c.analysis_questions) + ' 题）</span></div>' +
        '<div class="kpi"><b>' + fmt(c.errors) + '</b><span>条错题记录 · ' + fmt(c.err_types) + ' 种错因</span></div>' +
        '<div class="kpi"><b>' + fmt(c.options) + '</b><span>个选项</span></div>' +
        '<div class="kpi"><b>' + fmt(m.shards) + '</b><span>个题目分片</span></div>' +
      '</div>' +
      '<div class="section-title"><h2>策略中心 · ' + topics.length + ' 个 topic</h2><small>点击查看策略卡全文、规则表、决策网</small></div>' +
      '<div class="topic-grid">' + sorted.map(function (t) {
        return '<a class="topic-card" href="#/topic/' + encodeURIComponent(t.topic) + '">' +
          '<div class="tt"><b>' + esc(t.title || t.topic) + '</b><span>' + esc(t.topic) + '</span></div>' +
          '<div class="tm">' + fmt(t.questions) + ' 题 · ' + fmt(t.analyses) + ' 份分析<br>' + t.cards + ' 个卡版本' + (t.cards > 1 ? '（' + esc(t.versions.join("/")) + '）' : '') + ' · ' + fmt(t.edges) + ' 边（主干 ' + fmt(t.main_edges) + '）· ' + fmt(t.main_paths) + ' 主干路径</div>' +
        '</a>';
      }).join("") + '</div>';
    var hs = document.getElementById("heroSearch");
    hs.addEventListener("submit", function (e) {
      e.preventDefault();
      var kw = hs.querySelector('input[name="kw"]').value.trim();
      go("#/bank" + (kw ? "?kw=" + encodeURIComponent(kw) : ""));
    });
  }

  /* ---------------- bank ---------------- */
  async function renderBank(q) {
    var res = await Promise.all([getManifest(), getIndex(), getTopics()]);
    var m = res[0], idx = res[1], topics = res[2];
    var kw = (q.get("kw") || "").trim();
    var topic = q.get("topic") || "";
    var split = q.get("split") || "";
    var qtype = q.get("qtype") || "";
    var year = q.get("year") || "";
    var page = Math.max(1, parseInt(q.get("page") || "1", 10) || 1);
    var PER = 20;
    var kwl = kw.toLowerCase();
    var items = idx.items.filter(function (it) {
      if (topic && (it.topics || []).indexOf(topic) < 0) return false;
      if (split && it.split !== split) return false;
      if (qtype && it.qtype !== qtype) return false;
      if (year && String(it.year) !== year) return false;
      if (kwl && it.stem.toLowerCase().indexOf(kwl) < 0) return false;
      return true;
    });
    var pages = Math.max(1, Math.ceil(items.length / PER));
    var cur = Math.min(page, pages);
    var slice = items.slice((cur - 1) * PER, cur * PER);
    setTitle("题库");

    function build(over) {
      var p = { kw: kw, topic: topic, split: split, qtype: qtype, year: year, page: cur === 1 ? "" : cur };
      Object.keys(over || {}).forEach(function (k) { p[k] = over[k]; });
      if (p.page === 1) p.page = "";
      return hashWithQuery("/bank", p);
    }

    var topicOpts = '<option value="">全部 topic</option>' + topics.slice().sort(function (a, b) { return b.questions - a.questions; }).map(function (t) {
      return '<option value="' + esc(t.topic) + '"' + (t.topic === topic ? " selected" : "") + '>' + esc((t.title || t.topic) + ' · ' + t.topic) + '</option>';
    }).join("");
    var yearOpts = '<option value="">全部年份</option>' + (m.years || []).slice().sort().reverse().map(function (y) {
      return '<option value="' + esc(y) + '"' + (String(y) === year ? " selected" : "") + '>' + esc(y) + '</option>';
    }).join("");
    var qtypeOpts = '<option value="">全部题型</option>' + (m.qtypes || []).map(function (t) {
      return '<option value="' + esc(t) + '"' + (t === qtype ? " selected" : "") + '>' + esc(t) + '</option>';
    }).join("");
    var splitOpts = '<option value="">开发集 + 测试集</option>' +
      '<option value="dev"' + (split === "dev" ? " selected" : "") + '>开发集 dev（有答案）</option>' +
      '<option value="test"' + (split === "test" ? " selected" : "") + '>测试集 test（无答案）</option>';

    app.innerHTML =
      '<div class="crumbs"><a href="#/">首页</a><span>/</span><b>题库</b></div>' +
      '<div class="card">' +
        '<form id="bankFilters" class="filters">' +
          '<label>关键词（题干）<input name="kw" type="search" value="' + esc(kw) + '" placeholder="cough / 4-year-old"></label>' +
          '<label>topic<select name="topic">' + topicOpts + '</select></label>' +
          '<label>分集<select name="split">' + splitOpts + '</select></label>' +
          '<label>题型<select name="qtype">' + qtypeOpts + '</select></label>' +
          '<label>年份<select name="year">' + yearOpts + '</select></label>' +
          '<label>&nbsp;<button class="btn primary" type="submit" style="width:100%">筛选</button></label>' +
        '</form>' +
        '<div class="filter-actions">' +
          '<span class="hint">共 <b>' + fmt(items.length) + '</b> 题 · 第 ' + cur + ' / ' + pages + ' 页</span>' +
          '<a class="btn small ghost" href="#/bank">清空筛选</a>' +
        '</div>' +
        (slice.length ? '<div class="q-list">' + slice.map(function (it) {
          return '<article class="q-item">' +
            '<div class="q-top">' + splitChip(it.split) +
              (it.year ? '<span class="chip">' + esc(it.year) + '</span>' : '') +
              (it.qtype ? '<span class="chip">' + esc(it.qtype) + '</span>' : '') +
              (it.topics || []).map(function (t) { return '<a class="chip" href="#/bank?topic=' + encodeURIComponent(t) + '">' + esc(topicTitle(topics, t)) + ' · ' + esc(t) + '</a>'; }).join("") +
              (it.ana ? '<span class="chip blue">' + ((it.topics || []).length > 1 ? it.topics.length + ' 份分析' : '有单题分析') + '</span>' : '<span class="chip">未分析</span>') +
            '</div>' +
            '<div class="q-stem">' + esc(it.stem) + '</div>' +
            '<div class="q-foot"><a href="#/q/' + encodeURIComponent(it.id) + '">查看题目与策略 →</a><span class="mono">' + esc(it.id) + '</span>' + (it.n ? '<span>第 ' + esc(it.n) + ' 题</span>' : '') + '</div>' +
          '</article>';
        }).join("") + '</div>' :
        '<div class="empty">没有符合条件的题目。试试<a href="#/bank">清空筛选</a>。</div>') +
        '<div class="pager">' +
          (cur > 1 ? '<a class="btn small" href="' + build({ page: cur - 1 }) + '">← 上一页</a>' : '') +
          '<span class="info">第 ' + cur + ' / ' + pages + ' 页</span>' +
          (cur < pages ? '<a class="btn small" href="' + build({ page: cur + 1 }) + '">下一页 →</a>' : '') +
        '</div>' +
      '</div>';

    var form = document.getElementById("bankFilters");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      go(build({
        kw: form.kw.value.trim(),
        topic: form.topic.value,
        split: form.split.value,
        qtype: form.qtype.value,
        year: form.year.value,
        page: ""
      }));
    });
  }

  /* ---------------- question ---------------- */
  function analysisNegatives(negs) {
    return (negs || []).map(function (n) {
      if (typeof n === "string") return '<li><span class="txt">' + esc(n) + '</span></li>';
      var label = n.label || n.dim || "";
      return '<li>' + (label ? '<span class="lbl">' + esc(label) + '</span>' : '') + '<span class="txt">' + esc(n.text || "") + '</span>' + (n.why ? '<span class="why">' + esc(n.why) + '</span>' : '') + '</li>';
    }).join("");
  }

  function analysisBody(a, topics) {
    var j = a.data || {};
    var cues = (j.cues || []).map(function (c) {
      return '<li><span class="lbl">' + esc(c.label || c.dim || "") + '</span><span class="txt">' + esc(c.text || "") + '</span>' + (c.why ? '<span class="why">' + esc(c.why) + '</span>' : '') + '</li>';
    }).join("");
    var negsHtml = analysisNegatives(j.negatives);
    var flow = (j.flow || []).map(function (f) {
      return '<li><span class="if">' + esc(f.if || "") + ' →</span> <span class="then">' + esc(f.then || "") + '</span>' + (f.rule ? '<span class="rulechip">' + esc(f.rule) + '</span>' : '') + '</li>';
    }).join("");
    var optRows = (j.options || []).map(function (o) {
      var ok = o.verdict === "correct";
      return '<tr><td class="mono">' + esc(o.key) + '</td><td><span class="v ' + (ok ? "correct" : "wrong") + '">' + (ok ? "对" : "错") + '</span></td><td>' + esc(o.why || "") + '</td><td>' + (o.trap && o.trap !== "无" ? '<span class="trap">' + esc(o.trap) + '</span>' : '—') + '</td></tr>';
    }).join("");
    var edgeRows = (j.edges || []).map(function (e) {
      return '<tr><td class="mono">' + esc(e.from) + '</td><td class="mono">' + esc(e.to) + '</td><td>' + (e.rule ? '<span class="rulechip">' + esc(e.rule) + '</span>' : '—') + '</td></tr>';
    }).join("");
    return '<div class="keybox"><b>钥匙</b>' + esc(j.key || "—") + '</div>' +
      '<h3>字眼 cues · ' + (j.cues || []).length + '</h3>' + (cues ? '<ul class="cues">' + cues + '</ul>' : '<p class="hint">未标注</p>') +
      '<h3>阴性 negatives · ' + (j.negatives || []).length + '</h3>' + (negsHtml ? '<ul class="cues">' + negsHtml + '</ul>' : '<p class="hint">未标注</p>') +
      '<h3>条件流 flow · ' + (j.flow || []).length + '</h3>' + (flow ? '<ol class="flow">' + flow + '</ol>' : '<p class="hint">未标注</p>') +
      '<h3>选项判定</h3><div class="tblwrap"><table><thead><tr><th>选项</th><th>判定</th><th>为什么</th><th>陷阱</th></tr></thead><tbody>' + optRows + '</tbody></table></div>' +
      '<h3>决策边 edges · ' + (j.edges || []).length + '</h3>' + (edgeRows ? '<div class="tblwrap"><table><thead><tr><th>从</th><th>到</th><th>规则</th></tr></thead><tbody>' + edgeRows + '</tbody></table></div>' : '<p class="hint">未标注</p>') +
      '<h3>命中规则</h3><p>' + ((j.rules || []).map(function (r) { return '<span class="rulechip">' + esc(r) + '</span>'; }).join(" ") || "—") + '</p>' +
      '<p class="hint">来源：work/' + esc(a.topic) + '/analysis/' + esc(a.file || "") + '</p>';
  }

  function loadWrong() {
    try { var a = JSON.parse(localStorage.getItem(WRONG_KEY) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function saveWrong(qid, chosen, topic) {
    try {
      var arr = loadWrong().filter(function (x) { return x.qid !== qid; });
      arr.unshift({ qid: qid, chosen: chosen, topic: topic || "", at: Date.now() });
      localStorage.setItem(WRONG_KEY, JSON.stringify(arr.slice(0, 300)));
    } catch (e) { /* ignore */ }
  }

  async function renderQuestion(qid) {
    var res = await Promise.all([getIndex(), getTopics()]);
    var idx = res[0], topics = res[1];
    var pos = -1;
    for (var i = 0; i < idx.items.length; i++) { if (idx.items[i].id === qid) { pos = i; break; } }
    if (pos < 0) return renderNotFound("找不到这道题：" + qid);
    var meta = idx.items[pos];
    var shard = await getShard(Math.floor(pos / idx.shard_size));
    var item = shard.items[qid];
    if (!item) return renderNotFound("找不到这道题：" + qid);
    var isDev = item.split === "dev";
    var topicsOfQ = item.topics || [];
    setTitle("第 " + (item.n || "?") + " 题");

    var metaChips = splitChip(item.split) +
      (item.year ? '<span class="chip">' + esc(item.year) + '</span>' : '') +
      (item.source ? '<span class="chip">来源：' + esc(item.source) + '</span>' : '') +
      (item.qtype ? '<span class="chip">' + esc(item.qtype) + '</span>' : '') +
      topicsOfQ.map(function (t) { return '<a class="chip" href="#/topic/' + encodeURIComponent(t) + '">' + esc(topicTitle(topics, t)) + ' · ' + esc(t) + '</a>'; }).join("");

    var optsHtml = (item.options || []).map(function (o) {
      return '<label class="opt" data-key="' + esc(o.k) + '"><input type="radio" name="opt" value="' + esc(o.k) + '"><span class="k">' + esc(o.k) + '</span><span class="t">' + esc(o.en) + (o.zh ? '<small>' + esc(o.zh) + '</small>' : '') + '</span><span class="flag"></span></label>';
    }).join("");

    var anas = item.analyses || [];
    var anaBlock = anas.length ?
      (anas.length > 1 ? '<div class="tabs" id="anaTabs">' + anas.map(function (a, i) { return '<button type="button" data-i="' + i + '" class="' + (i ? "" : "on") + '">' + esc(topicTitle(topics, a.topic)) + ' · ' + esc(a.topic) + '</button>'; }).join("") + '</div>' : '') +
      anas.map(function (a, i) { return '<div class="ana-pane" data-i="' + i + '"' + (i ? " hidden" : "") + '>' + analysisBody(a, topics) + '</div>'; }).join("")
      : '<p class="hint">这道题还没有单题分析（未分析）。</p>';

    var railTopicCards = topicsOfQ.map(function (t) {
      var ts = null; topics.forEach(function (x) { if (x.topic === t) ts = x; });
      if (!ts) return "";
      return '<div class="card"><h2>' + esc(ts.title || ts.topic) + '</h2>' +
        '<p class="hint" style="margin:0 0 6px">' + esc(ts.topic) + ' · ' + ts.cards + ' 个卡版本 · ' + fmt(ts.edges) + ' 边（主干 ' + fmt(ts.main_edges) + '）· ' + fmt(ts.main_paths) + ' 主干路径</p>' +
        '<a class="btn" href="#/topic/' + encodeURIComponent(ts.topic) + '">打开策略卡全文 →</a>' +
        '<a class="btn ghost" href="#/bank?topic=' + encodeURIComponent(ts.topic) + '">同 topic 题目</a></div>';
    }).join("");

    app.innerHTML =
      '<div class="crumbs"><a href="#/">首页</a><span>/</span><a href="#/bank">题库</a>' +
        (topicsOfQ.length ? '<span>/</span><a href="#/bank?topic=' + encodeURIComponent(topicsOfQ[0]) + '">' + esc(topicTitle(topics, topicsOfQ[0])) + '</a>' : '') +
        '<span>/</span><b>第 ' + esc(item.n || "?") + ' 题</b></div>' +
      '<div class="layout"><div class="stack">' +
        '<article class="card" id="qcard">' +
          '<div class="chips">' + metaChips + '<span class="chip mono">' + esc(item.id) + '</span></div>' +
          '<h1>第 ' + esc(item.n || "?") + ' 题</h1>' +
          '<p class="stem">' + esc(item.stem) + '</p>' +
          '<div class="opts" id="opts" role="radiogroup" aria-label="选项">' + optsHtml + '</div>' +
          (isDev ?
            '<div class="actions"><button class="btn primary" id="submit" type="button">提交作答</button><button class="btn ghost" id="reveal" type="button">直接看答案与策略</button><span class="hint" id="hint">选好选项后提交，显示判分、解析和本题策略。</span></div>' :
            '<div class="note">测试集：不判分、不提供答案与解析。可以先独立作答，再查看策略。</div>' +
            '<div class="actions" style="margin-top:12px"><button class="btn primary" id="reveal" type="button">查看本题策略</button></div>') +
        '</article>' +
        '<section class="card" id="answerPanel" hidden>' +
          '<div class="anshead"><span class="badge ok">正确答案 ' + esc(item.answer || "") + '</span><span class="badge soft" id="pickBadge"></span></div>' +
          '<h3>解析</h3><div class="ansbody" id="explBody"></div>' +
          '<h3>记忆口诀 / 来源备注</h3><p class="mem" id="memBody"></p>' +
        '</section>' +
        '<section class="card" id="strategyPanel" hidden>' +
          '<h2>本题策略 <small>单题分析</small></h2>' +
          '<div id="anaBox">' + anaBlock + '</div>' +
        '</section>' +
      '</div><aside class="rail">' +
        '<div class="card"><h2>本题归属</h2>' +
          '<div class="hint">' + esc(SPLIT_LABEL[item.split] || item.split) + (item.year ? ' · ' + esc(item.year) : '') + (item.qtype ? ' · ' + esc(item.qtype) : '') + '</div>' +
          '<div class="statrow"><div class="stat"><b>' + esc(item.n || "—") + '</b><span>题号</span></div><div class="stat"><b>' + esc(item.options ? item.options.length : 0) + '</b><span>选项</span></div><div class="stat"><b>' + esc(anas.length) + '</b><span>份分析</span></div></div>' +
          '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">' +
            (pos > 0 ? '<a class="btn small" href="#/q/' + encodeURIComponent(idx.items[pos - 1].id) + '">← 上一题</a>' : '') +
            (pos < idx.items.length - 1 ? '<a class="btn small" href="#/q/' + encodeURIComponent(idx.items[pos + 1].id) + '">下一题 →</a>' : '') +
          '</div>' +
        '</div>' + railTopicCards +
      '</aside></div>';

    var opts = document.getElementById("opts");
    var picked = null;
    var answered = false;
    var submitBtn = document.getElementById("submit");
    var revealBtn = document.getElementById("reveal");
    var aPanel = document.getElementById("answerPanel");
    var sPanel = document.getElementById("strategyPanel");
    var hint = document.getElementById("hint");

    function selectOpt(label) {
      if (answered) return;
      picked = label.getAttribute("data-key");
      Array.prototype.forEach.call(opts.querySelectorAll(".opt"), function (o) { o.classList.toggle("sel", o === label); });
      var inp = label.querySelector("input"); if (inp) inp.checked = true;
      if (hint) hint.textContent = "已选择 " + picked + "，点「提交作答」看判分。";
    }
    opts.addEventListener("click", function (e) {
      var label = e.target.closest(".opt");
      if (label) selectOpt(label);
    });

    function showAnswer(sel) {
      answered = true;
      Array.prototype.forEach.call(opts.querySelectorAll(".opt"), function (o) {
        var k = o.getAttribute("data-key");
        var flag = o.querySelector(".flag");
        if (isDev && k === item.answer) { o.classList.add("right"); if (flag) flag.textContent = "正确答案"; }
        else if (sel && k === sel) { o.classList.add("wrong"); if (flag) flag.textContent = "你的选择 · 错"; }
        else { o.classList.add("dim"); }
        o.classList.remove("sel");
      });
      if (isDev) {
        aPanel.hidden = false;
        document.getElementById("explBody").textContent = item.explanation || "（无解析）";
        document.getElementById("memBody").textContent = item.memory || "—";
        var pickBadge = document.getElementById("pickBadge");
        if (sel) {
          var ok = sel === item.answer;
          pickBadge.textContent = "你的选择：" + sel + (ok ? " · 回答正确" : " · 回答错误");
          pickBadge.className = "badge " + (ok ? "soft" : "warn");
          if (!ok) saveWrong(item.id, sel, topicsOfQ[0] || "");
        } else {
          pickBadge.textContent = "未作答 · 直接查看答案";
          pickBadge.className = "badge soft";
        }
        if (submitBtn) submitBtn.disabled = true;
        if (revealBtn) revealBtn.disabled = true;
        if (hint) hint.textContent = sel ? (sel === item.answer ? "回答正确。下面是解析与本题策略。" : "已显示正确答案、解析与本题策略。") : "已显示答案与本题策略。";
      } else if (hint) {
        hint.textContent = "已显示本题策略。";
      }
      sPanel.hidden = false;
      var tabs = document.getElementById("anaTabs");
      if (tabs) {
        tabs.addEventListener("click", function (e) {
          var b = e.target.closest("button[data-i]");
          if (!b) return;
          Array.prototype.forEach.call(tabs.querySelectorAll("button"), function (x) { x.classList.toggle("on", x === b); });
          Array.prototype.forEach.call(document.querySelectorAll(".ana-pane"), function (p) { p.hidden = p.getAttribute("data-i") !== b.getAttribute("data-i"); });
        });
      }
      aPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    if (submitBtn) submitBtn.addEventListener("click", function () {
      if (!picked) { if (hint) hint.textContent = "先选一个选项，再提交。"; return; }
      showAnswer(picked);
    });
    if (revealBtn) revealBtn.addEventListener("click", function () { showAnswer(null); });
  }

  /* ---------------- topics ---------------- */
  async function renderTopics() {
    var topics = await getTopics();
    var sorted = topics.slice().sort(function (a, b) { return b.questions - a.questions; });
    setTitle("策略中心");
    app.innerHTML =
      '<div class="crumbs"><a href="#/">首页</a><span>/</span><b>策略中心</b></div>' +
      '<div class="section-title"><h2>' + topics.length + ' 个 topic 策略</h2><small>策略卡全文 · 规则表 · 决策网（节点分层、主干路径、边）</small></div>' +
      '<div class="topic-grid">' + sorted.map(function (t) {
        return '<a class="topic-card" href="#/topic/' + encodeURIComponent(t.topic) + '">' +
          '<div class="tt"><b>' + esc(t.title || t.topic) + '</b><span>' + esc(t.topic) + '</span></div>' +
          '<div class="tm">' + fmt(t.questions) + ' 题 · ' + fmt(t.analyses) + ' 份分析<br>' + t.cards + ' 个卡版本' + (t.cards > 1 ? '（' + esc(t.versions.join("/")) + '）' : '') + ' · ' + fmt(t.nodes) + ' 节点 · ' + fmt(t.edges) + ' 边（主干 ' + fmt(t.main_edges) + '）· ' + fmt(t.main_paths) + ' 主干路径' + (t.complete ? '' : ' · 未完成') + '</div>' +
        '</a>';
      }).join("") + '</div>';
  }

  async function renderTopic(name, q) {
    var res = await Promise.all([getJSON("topics/" + encodeURIComponent(name) + ".json"), getTopics(), getManifest()]);
    var data = res[0], topics = res[1];
    var versions = data.versions || [];
    if (!versions.length) return renderNotFound("没有这个 topic 的策略卡：" + name);
    var want = q.get("v") || versions[versions.length - 1].version;
    var ver = versions[versions.length - 1];
    versions.forEach(function (v) { if (v.version === want) ver = v; });
    var rules = (data.rules || []).filter(function (r) { return r.version === ver.version; });
    var net = data.net || {};
    var nodes = net.nodes || [], edges = net.edges || [], paths = net.paths || [];
    var mainEdges = edges.filter(function (e) { return e.tier === "main"; });
    var tailEdges = edges.filter(function (e) { return e.tier === "tail"; });
    var mainPaths = paths.filter(function (p) { return p.tier === "main"; });
    var layers = net.layers || {};
    var order = ["cue", "gate", "action"];
    var summaries = {};
    var ts = null; topics.forEach(function (x) { if (x.topic === name) ts = x; });
    setTitle((data.title || name) + " · 策略卡");

    var versionTabs = versions.length > 1 ? '<div class="tabs">' + versions.map(function (v) {
      return '<a class="btn small' + (v.version === ver.version ? ' primary' : '') + '" href="#/topic/' + encodeURIComponent(name) + '?v=' + encodeURIComponent(v.version) + '">' + esc(v.version) + '</a>';
    }).join("") + '</div>' : '';

    var nodeCols = order.map(function (lk) {
      var ns = nodes.filter(function (n) { return n.layer === lk; }).sort(function (a, b) { return (b.support || 0) - (a.support || 0); });
      var chips = ns.map(function (n) {
        return '<span class="nodechip"><b>' + esc(n.id) + '</b> ' + esc(n.label || "") + ' <em>' + esc(n.support) + '</em></span>';
      }).join("");
      var label = (layers[lk] && layers[lk].label) || lk;
      return '<div class="nodecol"><h4>' + esc(label) + ' · ' + ns.length + '</h4>' + (chips || '<span class="hint">无</span>') + '</div>';
    }).join("");

    var rulesRows = rules.map(function (r) {
      return '<tr><td class="mono">' + esc(r.rule_id) + '</td><td>' + esc(r.one_liner) + '</td><td>' + esc(r.trigger || "") + '</td><td>' + esc(r.status || "") + '</td></tr>';
    }).join("");

    var pathRows = mainPaths.slice().sort(function (a, b) { return (b.support || 0) - (a.support || 0); }).map(function (p) {
      return '<tr><td class="mono">' + esc(p.from) + '</td><td class="mono">' + esc(p.via) + '</td><td class="mono">' + esc(p.to) + '</td><td>' + esc(p.support) + '</td></tr>';
    }).join("");

    function edgeTable(list) {
      return '<div class="tblwrap"><table><thead><tr><th>from</th><th>to</th><th>support</th><th>rules</th></tr></thead><tbody>' + list.slice().sort(function (a, b) { return (b.support || 0) - (a.support || 0); }).map(function (e) {
        return '<tr><td class="mono">' + esc(e.from) + '</td><td class="mono">' + esc(e.to) + '</td><td>' + esc(e.support) + '</td><td>' + esc((e.rules || []).join(", ")) + '</td></tr>';
      }).join("") + '</tbody></table></div>';
    }

    app.innerHTML =
      '<div class="crumbs"><a href="#/">首页</a><span>/</span><a href="#/topics">策略中心</a><span>/</span><b>' + esc(data.title || name) + '</b></div>' +
      '<div class="card" style="margin-bottom:16px">' +
        '<div class="chips">' +
          '<span class="chip">' + esc(data.topic) + '</span>' +
          '<span class="chip ok">策略卡 v' + esc(ver.version) + '</span>' +
          '<span class="chip">' + fmt(ver.n_rules) + ' 条规则</span>' +
          '<span class="chip">' + fmt(ver.n_edges) + ' 条边</span>' +
          '<span class="chip">' + fmt(ver.n_nodes) + ' 节点</span>' +
          '<span class="chip">' + fmt(net.n_questions) + ' 题来源</span>' +
          (ts ? '<a class="chip blue" href="#/bank?topic=' + encodeURIComponent(name) + '">该 topic ' + fmt(ts.questions) + ' 道题 →</a>' : '') +
        '</div>' +
        '<h1>' + esc(data.title || name) + ' 策略卡 <small style="font-size:13px;color:var(--muted);font-weight:400">' + esc(name) + '</small></h1>' +
        '<p class="hint">构建时间 ' + esc(String(net.generated_at || "").slice(0, 19).replace("T", " ")) + ' · complete=' + esc(net.complete) + ' · sha256 ' + esc((ver.sha256 || "").slice(0, 16)) + '…</p>' +
        versionTabs +
      '</div>' +
      '<div class="layout"><div class="stack">' +
        '<section class="card" id="fullStrategy">' +
          '<h2>策略卡全文 <small>' + esc(name) + ' v' + esc(ver.version) + ' · ' + fmt(ver.body_chars) + ' 字</small></h2>' +
          '<div class="md">' + ver.body_html + '</div>' +
        '</section>' +
        '<section class="card" id="ruleTable">' +
          '<h2>规则表 <small>v' + esc(ver.version) + ' · ' + rules.length + ' 条</small></h2>' +
          (rules.length ? '<div class="tblwrap"><table><thead><tr><th>规则</th><th>一句话</th><th>触发 trigger</th><th>状态</th></tr></thead><tbody>' + rulesRows + '</tbody></table></div>' : '<p class="hint">这个版本没有规则记录。</p>') +
        '</section>' +
        '<section class="card" id="decisionNet">' +
          '<h2>决策网 <small>' + nodes.length + ' 节点 · ' + edges.length + ' 边（主干 ' + mainEdges.length + '）· ' + mainPaths.length + ' 条主干路径 · ' + Object.keys(net.branches || {}).length + ' 个分支</small></h2>' +
          '<h3>节点分层</h3><div class="nodecols">' + nodeCols + '</div>' +
          '<h3>主干路径 <small style="font-weight:400;color:var(--muted)">tier=main · ' + mainPaths.length + ' 条</small></h3>' +
          (pathRows ? '<div class="tblwrap"><table><thead><tr><th>字眼 from</th><th>判据 via</th><th>动作 to</th><th>support</th></tr></thead><tbody>' + pathRows + '</tbody></table></div>' : '<p class="hint">无主干路径。</p>') +
          '<h3>主干边 <small style="font-weight:400;color:var(--muted)">tier=main · ' + mainEdges.length + ' 条</small></h3>' +
          '<details class="details"><summary>展开 / 收起 ' + mainEdges.length + ' 条主干边</summary>' + edgeTable(mainEdges) + '</details>' +
          '<h3>长尾边 <small style="font-weight:400;color:var(--muted)">tier=tail · ' + tailEdges.length + ' 条（不进卡正文）</small></h3>' +
          '<details class="details"><summary>展开 / 收起 ' + tailEdges.length + ' 条长尾边</summary>' + edgeTable(tailEdges) + '</details>' +
        '</section>' +
      '</div><aside class="rail">' +
        (ts ? '<div class="card"><h2>该 topic</h2><p class="hint" style="margin:0 0 8px">' + fmt(ts.questions) + ' 道题 · ' + fmt(ts.analyses) + ' 份单题分析 · ' + ts.cards + ' 个卡版本</p><a class="btn primary" href="#/bank?topic=' + encodeURIComponent(name) + '">看该 topic 题目 →</a></div>' : '') +
        '<div class="card"><h2>版本</h2>' + versions.map(function (v) {
          return '<p class="hint" style="margin:4px 0"><a href="#/topic/' + encodeURIComponent(name) + '?v=' + encodeURIComponent(v.version) + '">v' + esc(v.version) + '</a> · ' + fmt(v.n_rules) + ' 规则 · ' + fmt(v.n_edges) + ' 边 · ' + (v.frozen ? "frozen" : "未冻结") + '</p>';
        }).join("") + '</div>' +
        '<div class="card"><h2>页内导航</h2><p class="hint" style="line-height:2"><a href="#/topic/' + encodeURIComponent(name) + '?v=' + encodeURIComponent(ver.version) + '">↑ 策略卡全文</a><br>规则表 · 决策网在同一页下方</p></div>' +
      '</aside></div>';
  }

  /* ---------------- errors ---------------- */
  async function renderErrors(q) {
    var res = await Promise.all([getJSON("errors.json"), getTopics()]);
    var data = res[0], topics = res[1];
    var topic = q.get("topic") || "";
    var trap = q.get("trap") || "";
    var kw = (q.get("kw") || "").trim().toLowerCase();
    var items = data.items.filter(function (e) {
      if (topic && e.topic !== topic) return false;
      if (trap && e.trap !== trap) return false;
      if (kw && !((e.qid || "") + " " + (e.reason || "") + " " + (e.trap || "")).toLowerCase().includes(kw)) return false;
      return true;
    });
    var traps = (data.types || []).map(function (t) { return t.label || t.code; });
    setTitle("错题本");
    var wrongLocal = loadWrong();
    var page = Math.max(1, parseInt(q.get("page") || "1", 10) || 1);
    var PER = 50;
    var pages = Math.max(1, Math.ceil(items.length / PER));
    var cur = Math.min(page, pages);
    var slice = items.slice((cur - 1) * PER, cur * PER);
    function build(over) {
      var p = { topic: topic, trap: trap, kw: kw, page: cur === 1 ? "" : cur };
      Object.keys(over || {}).forEach(function (k) { p[k] = over[k]; });
      if (p.page === 1) p.page = "";
      return hashWithQuery("/errors", p);
    }
    app.innerHTML =
      '<div class="crumbs"><a href="#/">首页</a><span>/</span><b>错题本</b></div>' +
      '<div class="card" style="margin-bottom:16px">' +
        '<h1>错题本</h1>' +
        '<p class="hint">库内错题记录 ' + fmt(data.items.length) + ' 条 · ' + fmt((data.types || []).length) + ' 种错因类型；下面另列出你在本机浏览器里做错的题（只存本机 localStorage）。</p>' +
        '<form id="errFilters" class="filters" style="grid-template-columns:2fr 1fr 1fr 1fr">' +
          '<label>关键词 / qid<input name="kw" type="search" value="' + esc(q.get("kw") || "") + '" placeholder="qid 或原因"></label>' +
          '<label>topic<select name="topic"><option value="">全部 topic</option>' + (data.topics || []).map(function (t) { return '<option value="' + esc(t) + '"' + (t === topic ? " selected" : "") + '>' + esc(topicTitle(topics, t) + " · " + t) + '</option>'; }).join("") + '</select></label>' +
          '<label>错因<select name="trap"><option value="">全部错因</option>' + traps.map(function (t) { return '<option value="' + esc(t) + '"' + (t === trap ? " selected" : "") + '>' + esc(t) + '</option>'; }).join("") + '</select></label>' +
          '<label>&nbsp;<button class="btn primary" type="submit" style="width:100%">筛选</button></label>' +
        '</form>' +
        '<div class="filter-actions"><span class="hint">共 <b>' + fmt(items.length) + '</b> 条 · 第 ' + cur + ' / ' + pages + ' 页</span><a class="btn small ghost" href="#/errors">清空筛选</a></div>' +
        (slice.length ? '<div class="tblwrap"><table class="err-table"><thead><tr><th>#</th><th>topic</th><th>批次</th><th>掌握</th><th>选择</th><th>陷阱</th><th>原因</th><th>状态</th><th>题目</th></tr></thead><tbody>' +
          slice.map(function (e) {
            return '<tr><td>' + esc(e.id) + '</td>' +
              '<td><a href="#/topic/' + encodeURIComponent(e.topic || "") + '">' + esc(topicTitle(topics, e.topic)) + '</a><br><span class="mono">' + esc(e.topic) + '</span></td>' +
              '<td>' + esc(e.batch) + '</td><td>' + esc(e.level) + '</td><td class="mono">' + esc(e.chosen || "—") + '</td>' +
              '<td>' + (e.trap ? '<span class="trap">' + esc(e.trap) + '</span>' : "—") + '</td>' +
              '<td>' + esc(e.reason || "") + '</td><td>' + esc(e.status || "") + '</td>' +
              '<td><a href="#/q/' + encodeURIComponent(e.qid || "") + '">' + esc((e.qid || "").slice(0, 8)) + '…</a></td></tr>';
          }).join("") + '</tbody></table></div><div class="pager">' +
            (cur > 1 ? '<a class="btn small" href="' + build({ page: cur - 1 }) + '">← 上一页</a>' : '') +
            '<span class="info">第 ' + cur + ' / ' + pages + ' 页</span>' +
            (cur < pages ? '<a class="btn small" href="' + build({ page: cur + 1 }) + '">下一页 →</a>' : '') +
          '</div>' : '<div class="empty">没有符合条件的错题记录。</div>') +
      '</div>' +
      '<div class="card"><h2>我本机做错的题 <small>localStorage · ' + wrongLocal.length + ' 条</small></h2>' +
        (wrongLocal.length ? '<ul class="local-wrong">' + wrongLocal.map(function (w) {
          return '<li><a href="#/q/' + encodeURIComponent(w.qid) + '">' + esc(w.qid) + '</a> · 你选了 <b>' + esc(w.chosen || "?") + '</b>' + (w.topic ? ' · <a href="#/topic/' + encodeURIComponent(w.topic) + '">' + esc(w.topic) + '</a>' : '') + ' · ' + esc(new Date(w.at || Date.now()).toLocaleString("zh-CN", { hour12: false })) + '</li>';
        }).join("") + '</ul>' : '<p class="hint">还没有本机错题。去 <a href="#/practice">刷题</a> 或 <a href="#/bank?split=dev">题库（开发集）</a> 做几题就会有。</p>') +
      '</div>';
    var ef = document.getElementById("errFilters");
    ef.addEventListener("submit", function (e) {
      e.preventDefault();
      go(build({ kw: ef.kw.value.trim(), topic: ef.topic.value, trap: ef.trap.value, page: "" }));
    });
  }

  /* ---------------- practice ---------------- */
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  async function renderPractice() {
    var res = await Promise.all([getIndex(), getTopics()]);
    var idx = res[0], topics = res[1];
    if (!practice) practice = { phase: "setup", qids: [], i: 0, score: 0, wrong: [], topic: "", picked: null, answered: false, detail: null };
    setTitle("刷题");

    if (practice.phase === "setup") {
      var devItems = idx.items.filter(function (it) { return it.split === "dev"; });
      var ts = topics.slice().sort(function (a, b) { return b.questions - a.questions; });
      app.innerHTML =
        '<div class="crumbs"><a href="#/">首页</a><span>/</span><b>刷题</b></div>' +
        '<div class="card"><h1>刷题（开发集）</h1>' +
          '<p class="hint">从开发集（有答案）抽题，提交后立即判分并显示答案/解析；做错的题会自动记到本机错题本（localStorage）。</p>' +
          '<form id="pracForm" class="filters" style="grid-template-columns:2fr 1fr 1fr">' +
            '<label>topic<select name="topic"><option value="">全部 topic（随机）</option>' + ts.map(function (t) { return '<option value="' + esc(t.topic) + '"' + (t.topic === practice.topic ? " selected" : "") + '>' + esc((t.title || t.topic) + " · " + t.topic + "（" + t.questions + " 题）") + '</option>'; }).join("") + '</select></label>' +
            '<label>题数<select name="count"><option value="10">10 题</option><option value="20">20 题</option><option value="5">5 题</option></select></label>' +
            '<label>&nbsp;<button class="btn primary" type="submit" style="width:100%">开始刷题</button></label>' +
          '</form>' +
          '<p class="hint" style="margin-top:10px">开发集共 ' + fmt(devItems.length) + ' 题可选。</p>' +
        '</div>';
      var pf = document.getElementById("pracForm");
      pf.addEventListener("submit", async function (e) {
        e.preventDefault();
        var topic = pf.topic.value;
        var count = parseInt(pf.count.value, 10) || 10;
        var pool = idx.items.filter(function (it) { return it.split === "dev" && (!topic || (it.topics || []).indexOf(topic) >= 0); });
        if (!pool.length) { alert("这个 topic 没有开发集题"); return; }
        var qids = shuffle(pool).slice(0, Math.min(count, pool.length)).map(function (x) { return x.id; });
        practice = { phase: "question", qids: qids, i: 0, score: 0, wrong: [], topic: topic, picked: null, answered: false, detail: null };
        await loadPracticeQuestion();
        if ((location.hash || "").indexOf("#/practice") === 0) renderPractice();
      });
      return;
    }

    if (practice.phase === "question") {
      var d = practice.detail;
      var item = d.item;
      app.innerHTML =
        '<div class="crumbs"><a href="#/">首页</a><span>/</span><a href="#/practice">刷题</a><span>/</span><b>第 ' + (practice.i + 1) + ' / ' + practice.qids.length + ' 题</b></div>' +
        '<div class="card">' +
          '<div class="practice-progress">进度 ' + (practice.i + 1) + ' / ' + practice.qids.length + ' · 已得分 ' + practice.score + '</div>' +
          '<div class="chips">' + splitChip(item.split) + (item.year ? '<span class="chip">' + esc(item.year) + '</span>' : '') + (item.qtype ? '<span class="chip">' + esc(item.qtype) + '</span>' : '') + (item.topics || []).map(function (t) { return '<span class="chip">' + esc(topicTitle(topics, t)) + '</span>'; }).join("") + '</div>' +
          '<p class="practice-q">' + esc(item.stem) + '</p>' +
          '<div class="opts" id="pracOpts">' + (item.options || []).map(function (o) {
            return '<label class="opt" data-key="' + esc(o.k) + '"><input type="radio" name="popt" value="' + esc(o.k) + '"><span class="k">' + esc(o.k) + '</span><span class="t">' + esc(o.en) + '</span><span class="flag"></span></label>';
          }).join("") + '</div>' +
          '<div class="actions">' +
            (practice.answered ? '' : '<button class="btn primary" id="pracSubmit" type="button">提交</button>') +
            (practice.answered ? '<button class="btn primary" id="pracNext" type="button">' + (practice.i + 1 >= practice.qids.length ? "看成绩 →" : "下一题 →") + '</button>' : '') +
            '<a class="btn ghost" href="#/q/' + encodeURIComponent(item.id) + '">看单题详情（策略）</a>' +
            '<span class="hint" id="pracHint">' + (practice.answered ? "" : "选一个选项后提交。") + '</span>' +
          '</div>' +
          '<div id="pracResult" ' + (practice.answered ? '' : 'hidden') + '>' +
            '<div class="anshead" style="margin-top:14px"><span class="badge ok">正确答案 ' + esc(item.answer || "") + '</span><span class="badge ' + (practice.lastOk ? 'soft' : 'warn') + '">' + (practice.lastOk ? "回答正确" : "回答错误") + '</span></div>' +
            '<h3>解析</h3><div class="ansbody">' + esc(item.explanation || "（无解析）") + '</div>' +
            '<h3>记忆口诀 / 来源备注</h3><p class="mem">' + esc(item.memory || "—") + '</p>' +
          '</div>' +
        '</div>';

      var opts = document.getElementById("pracOpts");
      var picked = practice.answered ? practice.picked : null;
      function paintPicked(k) {
        Array.prototype.forEach.call(opts.querySelectorAll(".opt"), function (o) {
          var key = o.getAttribute("data-key");
          o.classList.toggle("sel", key === k && !practice.answered);
          if (practice.answered) {
            var flag = o.querySelector(".flag");
            o.classList.remove("sel");
            if (key === item.answer) { o.classList.add("right"); if (flag) flag.textContent = "正确答案"; }
            else { o.classList.add("dim"); if (key === picked) { o.classList.remove("dim"); o.classList.add("wrong"); if (flag) flag.textContent = "你的选择"; } }
          }
        });
      }
      if (practice.answered) paintPicked(picked);
      if (!practice.answered) {
        opts.addEventListener("click", function (e) {
          var label = e.target.closest(".opt");
          if (!label) return;
          picked = label.getAttribute("data-key");
          paintPicked(picked);
        });
        var sb = document.getElementById("pracSubmit");
        sb.addEventListener("click", function () {
          if (!picked) { document.getElementById("pracHint").textContent = "先选一个选项。"; return; }
          practice.picked = picked;
          practice.answered = true;
          practice.lastOk = picked === item.answer;
          if (practice.lastOk) practice.score += 1;
          else { practice.wrong.push({ qid: item.id, chosen: picked, answer: item.answer }); saveWrong(item.id, picked, (item.topics || [])[0] || ""); }
          renderPractice();
        });
      } else {
        document.getElementById("pracNext").addEventListener("click", async function () {
          practice.i += 1;
          if (practice.i >= practice.qids.length) { practice.phase = "done"; renderPractice(); return; }
          practice.answered = false; practice.picked = null; practice.lastOk = false;
          await loadPracticeQuestion();
          if ((location.hash || "").indexOf("#/practice") === 0) renderPractice();
        });
      }
      return;
    }

    // done
    var total = practice.qids.length;
    app.innerHTML =
      '<div class="crumbs"><a href="#/">首页</a><span>/</span><b>刷题结果</b></div>' +
      '<div class="card" style="text-align:center">' +
        '<h1>本轮成绩</h1>' +
        '<div class="score">' + practice.score + ' / ' + total + '</div>' +
        '<p class="hint">正确率 ' + Math.round((practice.score / Math.max(1, total)) * 100) + '% · 错题已记入本机错题本</p>' +
        (practice.wrong.length ? '<div class="tblwrap" style="text-align:left"><table><thead><tr><th>题目</th><th>你选</th><th>答案</th></tr></thead><tbody>' + practice.wrong.map(function (w) {
          return '<tr><td><a href="#/q/' + encodeURIComponent(w.qid) + '">' + esc(w.qid) + '</a></td><td class="mono">' + esc(w.chosen) + '</td><td class="mono">' + esc(w.answer) + '</td></tr>';
        }).join("") + '</tbody></table></div>' : '<p class="hint">全对。</p>') +
        '<div class="actions" style="justify-content:center;margin-top:14px"><button class="btn primary" id="pracAgain" type="button">再刷一轮</button><a class="btn" href="#/errors">看错题本</a></div>' +
      '</div>';
    document.getElementById("pracAgain").addEventListener("click", function () { practice = null; renderPractice(); });
  }

  async function loadPracticeQuestion() {
    var idx = await getIndex();
    var qid = practice.qids[practice.i];
    var pos = -1;
    for (var i = 0; i < idx.items.length; i++) { if (idx.items[i].id === qid) { pos = i; break; } }
    if (pos < 0) { practice.detail = { item: { id: qid, stem: "（找不到这道题）", options: [], split: "dev" } }; return; }
    var shard = await getShard(Math.floor(pos / idx.shard_size));
    practice.detail = { item: shard.items[qid], pos: pos };
  }

  /* ---------------- about ---------------- */
  async function renderAbout() {
    var m = await getManifest();
    var c = m.counts;
    setTitle("关于");
    app.innerHTML =
      '<div class="crumbs"><a href="#/">首页</a><span>/</span><b>关于</b></div>' +
      '<div class="card"><h1>关于本站</h1>' +
        '<p>AMC 策略大师把题库（题干、选项、开发集答案/解析/记忆口诀）与策略库（策略卡全文、规则表、决策网、单题分析、错题本）合在一个纯静态站里。</p>' +
        '<h3>数据与口径</h3>' +
        '<ul>' +
          '<li>题目 ' + fmt(c.questions) + ' 道（开发集 ' + fmt(c.dev) + ' / 测试集 ' + fmt(c.test) + '），选项 ' + fmt(c.options) + ' 个。</li>' +
          '<li>开发集提供答案、解析、记忆口诀与单题分析；测试集不判分、不给答案。</li>' +
          '<li>策略层：' + fmt(c.topics) + ' 个 topic、' + fmt(c.cards) + ' 张策略卡（含多版本）、' + fmt(c.rules) + ' 条规则、' + fmt(c.edges) + ' 条决策边、' + fmt(c.analyses) + ' 份单题分析文件、' + fmt(c.errors) + ' 条错题记录。</li>' +
          '<li>所有数字由 <code>scripts/site_build.py</code> 从 <code>data/bank.db</code>、<code>work/workbench.db</code>、<code>work/library.db</code>、<code>work/&lt;topic&gt;/</code> 只读构建时现算。</li>' +
          '<li>构建时间：' + esc(m.generated_at || "") + '</li>' +
        '</ul>' +
        '<h3>免责声明</h3>' +
        '<p class="hint">仅供个人研究学习使用；题库与教材版权归原出版方。策略卡只含流程，不含病名、药名、剂量；不构成医疗建议。</p>' +
        '<h3>怎么更新</h3>' +
        '<p class="hint">在项目根运行 <code>python scripts/site_build.py</code>，再 <code>python scripts/verify_site_public.py</code>。</p>' +
      '</div>';
  }

  /* ---------------- boot ---------------- */
  var menuBtn = document.getElementById("menuBtn");
  if (menuBtn) menuBtn.addEventListener("click", function () {
    var nav = document.getElementById("nav");
    var open = nav.classList.toggle("open");
    menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
  });
  document.getElementById("nav").addEventListener("click", function (e) {
    if (e.target.closest("a")) { document.getElementById("nav").classList.remove("open"); if (menuBtn) menuBtn.setAttribute("aria-expanded", "false"); }
  });
  var gs = document.getElementById("gsearch");
  gs.addEventListener("submit", function (e) {
    e.preventDefault();
    var kw = document.getElementById("gq").value.trim();
    go("#/bank" + (kw ? "?kw=" + encodeURIComponent(kw) : ""));
  });
  window.addEventListener("hashchange", render);
  render();
})();
