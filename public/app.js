import { runChecks, countByLevel } from "./checks.js";
import { buildHwpx } from "./hwpx.js";
import { display, documentText, downloadPdf, save, filename, editFields } from "./output.js";
const BAND = {
  1: "1~2학년군",
  2: "1~2학년군",
  3: "3~4학년군",
  4: "3~4학년군",
  5: "5~6학년군",
  6: "5~6학년군",
};
const $ = (s) => document.querySelector(s);
const ui = {
  design: $("#designPage"),
  result: $("#resultPage"),
  s1: $("#step1Mark"),
  s2: $("#step2Mark"),
  api: $("#apiStatus"),
  data: $("#dataStatus"),
  form: $("#form"),
  grade: $("#grade"),
  semester: $("#semester"),
  subject: $("#subject"),
  areaSelect: $("#areaSelect"),
  areaCustom: $("#areaCustom"),
  areaHelp: $("#areaHelp"),
  unit: $("#unit"),
  standard: $("#standard"),
  difficulty: $("#difficulty"),
  description: $("#description"),
  bandNote: $("#bandNote"),
  box: $("#standardBox"),
  code: $("#standardCode"),
  text: $("#standardText"),
  topic: $("#achievementTopic"),
  levels: $("#levels"),
  mappingNote: $("#mappingNote"),
  coreIdeas: $("#coreIdeas"),
  contentElements: $("#contentElements"),
  explanation: $("#explanation"),
  considerations: $("#considerations"),
  elementDesigner: $("#elementDesigner"),
  elementCount: $("#elementCount"),
  elementList: $("#elementList"),
  suggest: $("#suggestElements"),
  generate: $("#generateBtn"),
  generateText: $("#generateText"),
  spinner: $("#spinner"),
  resultMeta: $("#resultMeta"),
  plan: $("#planPage"),
  answer: $("#answerPage"),
  student: $("#studentPage"),
  pages: $("#documentPages"),
  promptCard: $("#imagePromptCard"),
  prompts: $("#imagePrompts"),
  copyText: $("#copyText"),
  pdfAll: $("#pdfAll"),
  pdfStudent: $("#pdfStudent"),
  hwpxAll: $("#hwpxAll"),
  back: $("#back"),
  toast: $("#toast"),
};
let standards = [],
  curriculum = { subjects: {}, standards: {} },
  lastAssessment = null,
  lastModel = "";
function onGrade() {
  const band = BAND[ui.grade.value];
  ui.bandNote.textContent = band ? `${ui.grade.value}학년 선택 → ${band} 성취기준을 표시합니다.` : "";
  const subjects = [...new Set(standards.filter((x) => x.band === band).map((x) => x.subject))].sort((a, b) =>
    a.localeCompare(b, "ko"),
  );
  setOptions(
    ui.subject,
    "교과 선택",
    subjects.map((x) => [x, x]),
  );
  ui.subject.disabled = !subjects.length;
  resetAfterSubject();
}
function resetAfterSubject() {
  fitNote();
  setOptions(ui.standard, "성취기준 선택", []);
  ui.standard.disabled = true;
  setOptions(ui.areaSelect, "영역 선택", []);
  ui.areaSelect.disabled = true;
  ui.areaCustom.value = "";
  ui.box.classList.add("hidden");
  ui.elementDesigner.classList.add("hidden");
}
function onSubject() {
  fitNote();
  const band = BAND[ui.grade.value],
    subj = ui.subject.value;
  const list = standards.filter((x) => x.band === band && x.subject === subj);
  setOptions(
    ui.standard,
    "성취기준 선택",
    list.map((x) => [x.code, `[${x.code}] ${x.text}`]),
  );
  ui.standard.disabled = !list.length;
  const areas = curriculum.subjects?.[subj]?.areasByBand?.[band] || [];
  setOptions(
    ui.areaSelect,
    "내용 체계 영역 선택",
    areas.map((x) => [x.name, x.name]),
  );
  ui.areaSelect.disabled = !areas.length;
  ui.areaCustom.value = "";
  ui.box.classList.add("hidden");
  ui.elementDesigner.classList.add("hidden");
  ui.areaHelp.textContent = curriculum.subjects?.[subj]?.requiresManualAreaMapping
    ? "사회·과학은 성취기준의 세부 주제와 내용 체계 영역이 서로 달라 공식 자료에서 1:1 대응을 부여하지 않습니다. 문항의 초점에 맞는 내용 체계 영역을 직접 선택해 주세요."
    : "영역 직접 입력값이 있으면 최종 평가안에는 직접 입력한 이름이 우선 표시됩니다.";
}
function onStandard() {
  const s = current(),
    ctx = currentContext();
  fitNote(s);
  if (!s || !ctx) {
    ui.box.classList.add("hidden");
    ui.elementDesigner.classList.add("hidden");
    return;
  }
  if (ctx.directArea && [...ui.areaSelect.options].some((o) => o.value === ctx.directArea))
    ui.areaSelect.value = ctx.directArea;
  renderElementInputs(false);
  ui.elementDesigner.classList.remove("hidden");
  preview();
}
function current() {
  const band = BAND[ui.grade.value];
  return standards.find(
    (x) => x.band === band && x.subject === ui.subject.value && x.code === ui.standard.value,
  );
}
function currentContext() {
  return curriculum.standards?.[ui.standard.value] || null;
}
function selectedAreaData() {
  const band = BAND[ui.grade.value],
    subj = ui.subject.value,
    name = ui.areaSelect.value;
  return (curriculum.subjects?.[subj]?.areasByBand?.[band] || []).find((x) => x.name === name) || null;
}
function areaDisplay() {
  return ui.areaCustom.value.trim() || ui.areaSelect.value || currentContext()?.achievementTopic || "";
}
function curriculumPayload() {
  const ctx = currentContext() || {},
    a = selectedAreaData();
  return {
    achievementTopic: ctx.achievementTopic || "",
    selectedArea: ui.areaSelect.value || "",
    coreIdeas: a?.coreIdeas || [],
    contentElements: a?.contentElements || {},
    explanation: ctx.explanation || [],
    considerations: ctx.considerations || [],
  };
}
function preview() {
  const s = current(),
    ctx = currentContext();
  if (!s || !ctx) {
    ui.box.classList.add("hidden");
    return;
  }
  const a = selectedAreaData();
  ui.code.textContent = `[${s.code}]`;
  ui.text.textContent = s.text;
  ui.topic.innerHTML = `성취기준 주제: <strong>${esc(ctx.achievementTopic || "-")}</strong>`;
  ui.levels.innerHTML = ["A", "B", "C"]
    .map((k) => `<div class="level"><strong>${k}</strong><span>${esc(s.levels[k] || "")}</span></div>`)
    .join("");
  const manual = curriculum.subjects?.[s.subject]?.requiresManualAreaMapping;
  ui.mappingNote.classList.toggle("hidden", !(manual && !a));
  ui.mappingNote.textContent =
    manual && !a
      ? "이 교과는 성취기준 주제와 내용 체계 영역의 공식 1:1 대응 자료가 없습니다. 위에서 문항 초점에 맞는 내용 체계 영역을 선택하면 핵심 아이디어와 내용 요소가 표시됩니다."
      : "";
  ui.coreIdeas.innerHTML = listHtml(a?.coreIdeas, "내용 체계 영역을 선택하면 표시됩니다.");
  ui.contentElements.innerHTML = contentHtml(a?.contentElements);
  ui.explanation.innerHTML = listHtml(ctx.explanation, "이 성취기준에는 별도 해설이 수록되어 있지 않습니다.");
  ui.considerations.innerHTML = listHtml(ctx.considerations, "별도 적용 시 고려 사항이 없습니다.");
  ui.box.classList.remove("hidden");
}
function listHtml(items, empty) {
  return items?.length
    ? `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`
    : `<div style="font-size:11px;color:var(--muted)">${esc(empty)}</div>`;
}
function contentHtml(ce) {
  if (!ce || !Object.keys(ce).length)
    return `<div style="font-size:11px;color:var(--muted)">내용 체계 영역을 선택하면 표시됩니다.</div>`;
  return `<div class="content-three">${["지식·이해", "과정·기능", "가치·태도"].map((k) => `<div class="content-col"><b>${k}</b>${(ce[k] || []).map((x) => `<div>• ${esc(x)}</div>`).join("") || "<div>-</div>"}</div>`).join("")}</div>`;
}
function renderElementInputs(preserve) {
  refreshPlan();
  const count = Number(ui.elementCount.value) || 3;
  const old = preserve ? [...ui.elementList.querySelectorAll("input")].map((x) => x.value) : [];
  ui.elementList.innerHTML = Array.from(
    { length: count },
    (_, i) =>
      `<div class="element-input"><label for="evalElement${i + 1}">평가요소 ${i + 1}</label><input id="evalElement${i + 1}" maxlength="160" placeholder="직접 입력 또는 AI 추천" value="${attr(old[i] || "")}"></div>`,
  ).join("");
}
function elementValues() {
  return [...ui.elementList.querySelectorAll("input")].map((x) => x.value.trim());
}
function show(n) {
  const first = n === 1;
  ui.design.classList.toggle("active", first);
  ui.result.classList.toggle("active", !first);
  ui.s1.classList.toggle("active", first);
  ui.s2.classList.toggle("active", !first);
}
function setOptions(select, placeholder, items) {
  select.innerHTML = "";
  const first = document.createElement("option");
  first.value = "";
  first.textContent = placeholder;
  select.appendChild(first);
  items.forEach(([v, l]) => {
    const o = document.createElement("option");
    o.value = v;
    o.textContent = l;
    select.appendChild(o);
  });
}
function textLines(v) {
  return esc(v).replace(/\n/g, "<br>");
}
function esc(v = "") {
  return String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
function attr(v = "") {
  return esc(v).replace(/\n/g, "&#10;");
}
async function copy(text, msg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch {
    const a = document.createElement("textarea");
    a.value = text;
    a.style.position = "fixed";
    a.style.opacity = "0";
    document.body.appendChild(a);
    a.select();
    document.execCommand("copy");
    a.remove();
    toast(msg);
  }
}
let timer;
function toast(t) {
  clearTimeout(timer);
  ui.toast.textContent = t;
  ui.toast.classList.add("show");
  timer = setTimeout(() => ui.toast.classList.remove("show"), 3800);
}
function errorMsg(e) {
  return (e && e.message) || String(e || "알 수 없는 오류가 발생했습니다.");
}

const endpoint = "/.netlify/functions/generate";
const type = () => $("input[name=setType]:checked").value;
let caution = new Set(),
  pending = null,
  active = null;
function fitNote(s) {
  const note = $("#fit");
  note.classList.toggle("hidden", !s || !caution.has(s.code));
  note.textContent =
    "실기·구술 중심 성취기준입니다. 수행의 계획이나 과정에 대한 글과 실제 수행 관찰을 함께 활용하세요.";
}
function refreshPlan() {
  const p = KD.plan(type(), ui.difficulty.value, +ui.elementCount.value);
  $("#summary").textContent = `총 ${KD.sum(p, "score")}점 · 예상 ${KD.sum(p, "minutes")}분`;
  $("#flow").innerHTML = p
    .map(
      (d) =>
        `<div><div class="tag">${d.no}번 · K-DOT ${d.kdot}</div><strong>${d.func}</strong><span>${d.kind} · ${d.score}점 · ${d.minutes}분</span><small>평가요소 ${d.indices.map((i) => i + 1).join(" + ")}</small></div>`,
    )
    .join("");
}
function problem(msg = "") {
  $("#problem").textContent = msg;
  $("#problem").classList.toggle("hidden", !msg);
}
async function get(url, options = {}) {
  let r;
  try {
    r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(60000), ...options });
  } catch {
    throw Error("연결이 지연되거나 끊겼습니다. 인터넷과 Netlify 함수 상태를 확인해 주세요.");
  }
  let data;
  try {
    data = await r.json();
  } catch {
    throw Error("서버 응답을 확인해 주세요. HTTP " + r.status + " · " + url);
  }
  if (!r.ok) throw Error(data.error || "서버 오류 " + r.status);
  return data;
}
async function health() {
  try {
    const h = await get(endpoint);
    if (h.model !== "gemini-helium") throw Error();
    const ready = h.hasApiKey;
    ui.api.textContent = ready ? "Helium · 절약형" : "API 키 미설정";
    ui.api.className = "status " + (ready ? "ok" : "bad");
  } catch {
    ui.api.textContent = "AI 함수 연결 확인 필요";
    ui.api.className = "status bad";
  }
}
async function start() {
  $("#choices").innerHTML = Object.entries(KD.sets)
    .map(
      ([key, s]) =>
        `<label><input type="radio" name="setType" value="${key}" ${key === "3-analysis" ? "checked" : ""}><span>${s.title}</span></label>`,
    )
    .join("");
  refreshPlan();
  health();
  ui.grade.onchange = onGrade;
  ui.subject.onchange = onSubject;
  ui.standard.onchange = onStandard;
  ui.areaSelect.onchange = preview;
  ui.elementCount.onchange = () => renderElementInputs(true);
  $("#choices").onchange = refreshPlan;
  ui.difficulty.onchange = refreshPlan;
  ui.form.oninput = () => problem();

  ui.suggest.onclick = () => run(true);
  ui.form.onsubmit = (e) => {
    e.preventDefault();
    run(false);
  };
  $("#sample").onclick = sample;
  ui.back.onclick = () => {
    show(1);
    window.scrollTo(0, 0);
  };
  $("#resume").onclick = () => {
    show(2);
    window.scrollTo(0, 0);
  };
  ui.copyText.onclick = () => copy(documentText(), "전체 평가 자료를 복사했습니다.");
  for (const btn of [ui.pdfAll, ui.pdfStudent, ui.hwpxAll]) {
    btn.onclick = () =>
      busy(btn, "저장 중…", async () => {
        if (btn !== ui.hwpxAll) return downloadPdf(lastAssessment, btn === ui.pdfStudent);
        const response = await fetch("/assets/kdot.hwpx");
        if (!response.ok) throw Error("평가지 양식을 찾을 수 없습니다.");
        const { data, pages } = await buildHwpx(await response.arrayBuffer(), lastAssessment);
        save(data, filename(lastAssessment) + ".hwpx", "application/hwp+zip");
        toast(
          pages > 2
            ? "학생용 분량이 2쪽을 넘을 수 있습니다. 한글에서 쪽 나눔을 확인하세요."
            : "한글 파일을 저장했습니다. 인쇄 전 쪽 나눔을 확인하세요.",
        );
      });
  }
  $("#edit").onclick = toggleEdit;
  $("#review").onclick = review;
  try {
    const [s, c, notices] = await Promise.all([
      get("/data/standards.json"),
      get("/data/curriculum.json"),
      get("/data/notice.json"),
    ]);
    standards = s.standards;
    curriculum = c;
    caution = new Set(notices);
    ui.data.textContent = `1~6학년 · 성취기준 ${standards.length}개`;
    if (ui.grade.value) onGrade();
  } catch (err) {
    ui.data.textContent = "교육과정 자료 로드 실패";
    problem(err.message);
  }
}
function input() {
  const s = current();
  if (!s) throw Error("학년, 교과, 성취기준을 먼저 선택하세요.");
  return {
    type: type(),
    difficulty: ui.difficulty.value,
    grade: ui.grade.value,
    semester: ui.semester.value,
    area: areaDisplay(),
    unit: ui.unit.value.trim(),
    elements: elementValues(),
    standard: s,
    notice: caution.has(s.code),
    curriculum: curriculumPayload(),
    description: ui.description.value.trim(),
  };
}
const api = (x, action, extra = {}) =>
  get(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...x, action, ...extra }),
  });
async function busy(btn, label, fn) {
  const old = btn.textContent;
  btn.textContent = label;
  btn.disabled = true;
  try {
    await fn();
  } catch (err) {
    toast(err.message);
  } finally {
    btn.textContent = old;
    btn.disabled = false;
  }
}
async function run(suggest) {
  problem();
  const label = ui.suggest.textContent;
  try {
    const x = input();
    if (suggest && x.elements.every(Boolean)) return toast("추천받을 평가요소 칸을 비워 주세요.");
    ui.form.inert = true;
    $("#sample").disabled = true;
    ui.spinner.classList.remove("hidden");
    if (suggest) {
      ui.suggest.textContent = "추천 중…";
      const { result } = await api(x, "suggest");
      ui.elementList.querySelectorAll("input").forEach((el, i) => {
        if (!el.value.trim()) el.value = result.elements[i];
      });
      toast("빈칸에만 추천 내용을 채웠습니다.");
      return;
    }
    const key = JSON.stringify(x);
    if (pending?.key !== key) pending = { key, scores: [] };
    ui.generateText.textContent = "자료와 연결 문항 설계 중…";
    if (!pending.draft) {
      const r = await api(x, "draft");
      pending.draft = r.result;
      pending.model = r.model;
    }
    const draft = pending.draft;
    for (let index = 0; index < draft.items.length; index++) {
      if (pending.scores[index]) continue;
      ui.generateText.textContent = `${index + 1}/${draft.items.length}번 채점 기준과 예시 답안 작성 중…`;
      const r = await api({ ...x, curriculum: undefined }, "score", { index, draft });
      pending.scores[index] = r.result;
    }
    openResult(x, draft, pending.scores, pending.model);
    pending = null;
  } catch (err) {
    problem(err.message + (pending?.draft ? " 입력을 유지하고 다시 만들면 완료된 문항은 재사용합니다." : ""));
  } finally {
    ui.form.inert = false;
    ui.spinner.classList.add("hidden");
    ui.generateText.textContent = "AI로 평가도구 만들기";
    ui.suggest.textContent = label;
    $("#sample").disabled = false;
  }
}

function openResult(x, draft, scores, model) {
  const p = KD.plan(x.type, x.difficulty, x.elements.length);
  const meta = {
    grade: x.grade + "학년",
    subject: x.standard.subject,
    area: x.area,
    semester: x.semester,
    unitName: x.unit || x.curriculum.achievementTopic || x.area || "",
    year: new Date().getFullYear(),
    setLabel: "1set",
    author: "",
    difficulty: KD.difficulty[x.difficulty],
  };
  const di = p.map((d, i) => ({
    ...d,
    element: d.indices.map((idx) => draft.elements[idx]).join(" / "),
    verb: draft.items[i].verb,
    link: draft.items[i].link,
  }));
  const items = di.map((d, i) => {
    const q = draft.items[i],
      s = scores[i],
      conditions = [],
      criteria = [],
      answers = [];
    d.weights.forEach((score, j) => {
      const id = "c" + (j + 1),
        c = q.criteria[j],
        levels = [],
        examples = [];
      conditions.push({ id, text: c.condition });
      for (let n = score; n >= 0; n--) {
        const v = s[id]["p" + n];
        levels.push({ score: n, desc: v.desc });
        examples.push({
          score: n,
          examples:
            n === score
              ? ["A. " + v.example, "B. " + v.another]
              : n
                ? [v.example + " (" + v.reason + ")"]
                : [v.example, "무응답"],
        });
      }
      criteria.push({ conditionId: id, name: c.name, score, levels });
      answers.push({ conditionId: id, levels: examples });
    });
    const stem = q.stem.replace(/^\s*(?:문항\s*)?\d+[.)]\s*/, "").replace(/\s*\[\d+\s*점\]\s*$/, "");
    return {
      no: d.no,
      stem: `${d.no}. ${stem} [${d.score}점]`,
      conditions,
      rubric: { element: d.element, criteria },
      answers,
      accept: [s.accept],
      feedback: s.feedback,
    };
  });
  const materials = draft.materials.map((m, i) => ({ ...m, id: "자료" + (i + 1) }));
  const info = { content: draft.content, achievement: x.standard.levels, intent: { overall: draft.intent } };
  active = x;
  lastModel = model;
  lastAssessment = {
    meta,
    standard: x.standard,
    design: { items: di },
    commonStem: `[1~${di.length}] ` + draft.commonStem.replace(/^\[\d\s*[~～-]\s*\d\]\s*/, ""),
    materials,
    items,
    info,
    done: { items: true, answers: true },
  };
  $("#reviewNotes").replaceChildren();
  $("#editor").classList.add("hidden");
  $("#edit").textContent = "내용 수정";
  $("#resume").classList.remove("hidden");
  render();
  show(2);
  window.scrollTo(0, 0);
}
function render() {
  const s = lastAssessment,
    {
      meta: m,
      design: { items: p },
    } = s;
  s.info.materialTypes = s.materials.map((a) => ({ id: a.id, type: a.kind, keyword: a.title }));
  s.info.thinking = p.map((d) => ({ no: d.no, func: d.func + " · " + d.verb, steps: [d.link] }));
  p.forEach((d, i) => (s.items[i].rubric.element = d.element));
  ui.resultMeta.textContent = [
    m.grade,
    m.subject,
    "[" + s.standard.code + "]",
    KD.sets[active.type].title,
    m.difficulty,
    KD.sum(p, "score") + "점",
    KD.sum(p, "minutes") + "분",
    lastModel || "예시 · AI 호출 없음",
  ].join(" · ");
  display(s);
  ui.prompts.replaceChildren();
  s.materials
    .filter((m) => m.imageNote)
    .forEach((m) => {
      const b = document.createElement("button");
      b.className = "btn secondary";
      b.textContent = m.id + " 프롬프트 복사";
      b.onclick = () => copy(m.imageNote, "프롬프트를 복사했습니다.");
      const t = document.createElement("p");
      t.textContent = m.imageNote;
      ui.prompts.append(t, b);
    });
  ui.promptCard.classList.toggle("hidden", !ui.prompts.childElementCount);
  const checks = runChecks(s),
    count = countByLevel(checks);
  $("#checkCount").textContent = `K-DOT 자동 점검 · 오류 ${count.error}건 · 권고 ${count.warn}건`;
  $("#checks").innerHTML =
    checks.map((c) => `<p class="${c.level}">${esc(c.where)} · ${esc(c.message)}</p>`).join("") +
    '<p class="footnote">배포 전 자료의 사실성, 출처, 정답 노출과 학년 적합성을 직접 확인하세요.</p>';
  $("#review").disabled = !!count.error || !lastModel;
  $("#review").textContent = !lastModel
    ? "예시 · AI 검토 제외"
    : count.error
      ? "오류 수정 후 AI 검토"
      : `AI 검토 (추가 1회)`;
}
function toggleEdit() {
  const panel = $("#editor");
  if (panel.classList.contains("hidden")) {
    const draft = structuredClone(lastAssessment);
    editFields(
      panel,
      draft,
      () => {
        lastAssessment = draft;
        $("#reviewNotes").replaceChildren();
        close();
        render();
        toast("수정 내용을 모든 출력물에 반영했습니다.");
      },
      close,
    );
    panel.classList.remove("hidden");
    $("#edit").textContent = "수정 취소";
    $(".toolbar").inert = true;
    $("#review").disabled = true;
    panel.scrollIntoView();
  } else close();
  function close() {
    panel.classList.add("hidden");
    panel.replaceChildren();
    $("#edit").textContent = "내용 수정";
    $(".toolbar").inert = false;
    render();
    $("#qa").scrollIntoView();
  }
}
async function review() {
  const snapshot = lastAssessment;
  const { meta, standard, items, info, design, materials, commonStem } = snapshot;
  const set = {
    meta: { ...meta, author: undefined },
    standard,
    items,
    info,
    design,
    commonStem,
    materials: materials.map(({ image, ...m }) => m),
  };
  const btn = $("#review");
  btn.disabled = true;
  btn.textContent = "검토 중…";
  $("#edit").disabled = true;
  ui.back.disabled = true;
  try {
    const { result: r } = await api(
      { ...active, elements: active.elements.map(() => ""), unit: meta.unitName },
      "review",
      { set },
    );
    $("#reviewNotes").innerHTML =
      "<h3>AI 검토 의견</h3><p>" +
      esc(r.strength) +
      "</p>" +
      r.notes
        .map((n) => `<p><b>${esc(n.where)}</b> · ${esc(n.issue)}<br>수정 제안　${esc(n.fix)}</p>`)
        .join("");
  } catch (err) {
    toast(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = `다시 검토 (추가 1회)`;
    $("#edit").disabled = false;
    ui.back.disabled = false;
  }
}
async function sample() {
  if (
    lastAssessment &&
    lastModel &&
    !confirm("최근 평가안이 예시로 바뀝니다. 저장을 마쳤다면 확인을 눌러 주세요.")
  )
    return;
  try {
    const { draft, scores } = await get("/data/example.json");
    const standard = standards.find((t) => t.code === "6사08-03");
    if (!standard) throw Error("교육과정 자료를 불러온 후 다시 눌러 주세요.");
    const x = {
      standard,
      type: "2-eval",
      difficulty: "normal",
      grade: "6",
      area: "정치",
      unit: "민주주의와 미디어",
      elements: draft.elements,
    };
    openResult(x, draft, scores, "");
  } catch (e) {
    toast(e.message);
  }
}
start();
