(function () {
  // Largest remainders keep the total exact even for uneven ratios.
  function quotas(total, weights) {
    const sum = weights.reduce((a,b) => a+b, 0);
    const raw = weights.map(w => total*w/sum);
    const counts = raw.map(Math.floor);
    const order = raw.map((v,i) => i).sort((a,b) => (raw[b]%1)-(raw[a]%1));
    order.slice(0, total-counts.reduce((a,b) => a+b,0)).forEach(i => counts[i]++);
    return counts;
  }

  function plan(total, types, chapters, strict) {
    if (!Number.isInteger(total) || total < 1) throw Error("请输入正整数题量。");
    if (!types.length || !chapters.length) throw Error("请至少选择一个章节和一种题型。");
    if ([...types,...chapters].some(r => !Number.isInteger(r.weight) || r.weight<1 || r.weight>1000))
      throw Error("已选项目的比例请填写 1 至 1000 的整数。");
    const need = quotas(total, types.map(t => t.weight));
    const targets = strict && quotas(total, chapters.map(c => c.weight));
    const caps = types.map(t => chapters.map(c => t.pool.get(c.key)?.length || 0));
    const rows = caps.map(row => row.map(() => 0));
    caps.forEach((row,i) => {
      const available = row.reduce((a,b) => a+b,0);
      if (need[i]>available) throw Error(types[i].key+"需要 "+need[i]+" 题，所选章节只有 "+available+" 题。请降低比例或增加章节。");
    });
    // Reassign earlier picks through residual edges when two quotas compete.
    const used = chapters.map(() => 0);
    function place(i, seen) {
      if (seen.has(i)) return false;
      seen.add(i);
      const choices = chapters.map((_,j) => j).filter(j => rows[i][j]<caps[i][j])
        .sort((a,b) => strict ? (targets[b]-used[b])-(targets[a]-used[a]) : used[a]-used[b]);
      for (const j of choices) {
        if (!strict || used[j]<targets[j]) {
          rows[i][j]++;
          used[j]++;
          return true;
        }
        for (let k=0;k<types.length;k++) {
          if (rows[k][j] && place(k,seen)) {
            rows[k][j]--;
            rows[i][j]++;
            return true;
          }
        }
      }
      return false;
    }
    need.forEach((n,i) => {
      for (let k=0;k<n;k++) if (!place(i,new Set()))
        throw Error("章节配额与题型库存冲突。请调整比例，或关闭章节比例让系统自动分配。");
    });
    return {rows,used,need};
  }

  if (typeof module !== "undefined") { module.exports = {plan}; return; }
  const app = window.QuestionBankAppShared;
  const bank = app.getBank();
  const prefix = app.STORAGE_KEY + ":papers:";
  const el = app.createElement;
  const keyFor = s => prefix + (s.paperId || s.createdAt);
  function save(s) {
    if (!s?.questionIds?.length) return;
    try {
      localStorage.setItem(keyFor(s),JSON.stringify(s));
    } catch (error) {
      window.alert("本地存储空间不足或不可用，试卷未能保存。请检查浏览器存储设置。");
      throw error;
    }
  }
  const persist = app.persistMockExamPracticeSession;
  app.persistMockExamPracticeSession = function(state, session) {
    persist(state,session);
    save(session);
  };
  function start(session) {
    const state = app.loadState();
    save(app.getMockExamPracticeStore(state).lastSession);
    save(session);
    app.resetMockExamPracticeState(state);
    app.setMockExamPracticePendingSession(state,session);
    location.replace("index.html");
  }
  function fresh(ids,label) {
    return {mode:"exam",source:"mockExam",label,questionIds:ids,currentIndex:0,answered:{},
      scopeChapterKey:"",createdAt:new Date().toISOString(),paperId:crypto.randomUUID?.() || Date.now()+"-"+Math.random()};
  }
  function summary(s) {
    const answers = Object.values(s.answered);
    const right = answers.filter(a => a.result==="correct").length;
    return "已答 "+answers.length+" / "+s.questionIds.length+" · 答对 "+right+" · 正确率 "+
      (answers.length ? Math.round(100*right/answers.length)+"%" : "—");
  }
  function history(host) {
    const last = app.getMockExamPracticeStore(app.loadState()).lastSession;
    if (last && !localStorage.getItem(keyFor(last))) save(last);
    const papers = Object.keys(localStorage).filter(k => k.startsWith(prefix))
      .map(k => JSON.parse(localStorage.getItem(k))).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
    host.append(el("h2","section-title","考试记录 · "+papers.length),
      el("p","muted","保存在本浏览器，正确率按已提交的题目计算。"));
    const map = app.getQuestionMap();
    for (const s of papers) {
      const row = el("article","paper-record");
      const done = Object.keys(s.answered).length===s.questionIds.length;
      const button = el("button","secondary-button",done?"再做一遍":"继续答题");
      button.disabled = !s.questionIds.every(id => map[id]);
      if (button.disabled) button.textContent="题库已变更";
      button.onclick = () => start(done?fresh(s.questionIds,s.label):s);
      const review = el("details");
      review.append(el("summary","","查看答题明细"));
      review.ontoggle = () => {
        if (!review.open || review.children.length>1) return;
        if (!Object.keys(s.answered).length) review.append(el("p","muted","尚未提交答案"));
        s.questionIds.forEach((id,i) => {
          const a=s.answered[id], q=map[id];
          if (!a || !q) return;
          const value = Array.isArray(a.userAnswer)?a.userAnswer.join("、"):String(a.userAnswer??"");
          const text = q.type==="判断题"?({true:"正确",false:"错误"}[value]||value):value;
          review.append(el("p","", (i+1)+". "+q.stem),
            el("div","muted",(a.result==="correct"?"答对":"答错")+" · 你的答案 "+(text||"未填")+" · 参考答案 "+app.describeAnswer(q)));
        });
      };
      row.append(el("strong","",s.label),el("div","muted",new Date(s.createdAt).toLocaleString("zh-CN")),
        el("p","",summary(s)),button,review);
      host.append(row);
    }
  }
  window.CustomExam = {save,summary, restart:s=>start(fresh(s.questionIds,s.label)),mount};
  function mount() {
    const main = document.querySelector(".layout-two main");
    const aside = document.querySelector(".layout-two aside");
    const panel = document.getElementById("exam-status-panel");
    aside.querySelector("h2").textContent="固定试卷";
    aside.querySelector("h2").after(document.querySelector(".hero-meta"));
    aside.parentElement.append(panel);
    panel.replaceChildren();
    history(panel);
    const form = el("form","panel paper-form");
    main.prepend(form);
    form.innerHTML = `
      <div class="paper-heading"><h2 class="section-title">自定义试卷</h2>
      <label>总题量 <input type="number" min="1" value="30" required id="paper-size"></label></div>
      <h3>题型比例</h3>
      <p class="muted">按相对比例分配题量，例如 2 比 1 会分成 20 题和 10 题（共 30 题）。</p>
      <div id="paper-types"></div>
      <div class="paper-heading"><h3>章节范围</h3><button type="button" class="ghost-button">全不选</button></div>
      <label><input type="checkbox" id="paper-strict"> 自定章节比例（默认均衡抽题）</label>
      <div id="paper-chapters"></div>
      <div class="paper-heading paper-footer"><strong role="status"></strong>
      <button class="primary-button">开始自定义考试</button></div>`;
    const size=form.querySelector("#paper-size"), strict=form.querySelector("#paper-strict");
    const status=form.querySelector("[role=status]"), submit=form.querySelector(".primary-button");
    function control(host,key,title) {
      const row=el("div","paper-row"), label=el("label"), check=el("input"), weight=el("input"), count=el("span","muted");
      check.type="checkbox";
      check.checked=true;
      weight.type="number";
      weight.min=1;
      weight.max=1000;
      weight.value=1;
      weight.setAttribute("aria-label",title+"比例");
      label.append(check,el("span","",title));
      row.append(label,weight,count);
      form.querySelector(host).append(row);
      return {key,check,weight,count,pool:new Map()};
    }
    const types=bank.questionTypes.filter(t=>t!=="简答题").map(t=>control("#paper-types",t,t));
    const chapters=bank.chapters.map(c=>control("#paper-chapters",c.key,c.title));
    for (const q of bank.questions) {
      const t=types.find(t=>t.key===q.type);
      if (!t) continue;
      if (!t.pool.has(q.chapterKey)) t.pool.set(q.chapterKey,[]);
      t.pool.get(q.chapterKey).push(q.id);
    }
    const toggle=form.querySelector("button[type=button]");
    toggle.onclick=()=>{
      const select=chapters.some(c=>!c.check.checked);
      chapters.forEach(c=>c.check.checked=select);
      preview();
    };
    function preview() {
      toggle.textContent=chapters.every(c=>c.check.checked)?"全不选":"全选";
      function active(list,weighted) {
        return list.filter(r=>{
          r.count.textContent="";
          r.weight.hidden=!weighted;
          r.weight.disabled=!weighted||!r.check.checked;
          return r.check.checked;
        }).map(r=>({...r,weight:weighted?Number(r.weight.value):1}));
      }
      const ts=active(types,true), cs=active(chapters,strict.checked);
      submit.disabled=true;
      try {
        const {rows,need,used}=plan(Number(size.value),ts,cs,strict.checked);
        ts.forEach((t,i)=>t.count.textContent=need[i]+" 题");
        cs.forEach((c,j)=>c.count.textContent=used[j]+" 题");
        status.textContent=used.filter(Boolean).length+" 章 · "+need.filter(Boolean).length+" 种题型 · 共 "+size.value+" 题";
        submit.disabled=false;
        return {rows,ts,cs};
      } catch(e) { status.textContent=e.message; }
    }
    form.oninput=preview;
    form.onsubmit=e=>{
      e.preventDefault();
      const result=preview();
      if (!result) return;
      const {ts,cs,rows}=result;
      const shuffle=app.core.shuffleArray;
      const ids=ts.flatMap((t,i)=>shuffle(cs.flatMap((c,j)=>shuffle(t.pool.get(c.key)||[]).slice(0,rows[i][j]))));
      start(fresh(ids,"自定义模拟考试 · "+ids.length+" 题"));
    };
    preview();
  }
})();
