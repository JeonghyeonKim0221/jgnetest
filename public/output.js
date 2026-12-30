const $ = (s) => document.querySelector(s);
const h = (s = "") =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("\n", "<br>");
const block = (body, cls = "") => `<div class="piece ${cls}">${body}</div>`;
const table = (head, rows) =>
  `<table>${head.length ? "<thead><tr>" + head.map((x) => "<th>" + h(x) + "</th>").join("") + "</tr></thead>" : ""}<tbody>${rows.map((row) => "<tr>" + row.map((x) => "<td>" + h(x) + "</td>").join("") + "</tr>").join("")}</tbody></table>`;
const label = (k, v) => block(`<b>${h(k)}</b><div>${h(v)}</div>`, "kv");
const title = (t, n) => block(`<div class="toptag">${h(n)}</div><h2>${h(t)}</h2>`, "heading");
const name = (d) => `${d.no}번　${d.element} (${d.score}점)`;
function material(m) {
  const body = m.image
    ? `<img alt="${h(m.title)}" src="${m.image.dataUrl}">`
    : m.kind === "표" && m.body.includes("|")
      ? table(
          [],
          m.body
            .split("\n")
            .filter(Boolean)
            .map((row) =>
              row
                .trim()
                .replace(/^\||\|$/g, "")
                .split("|")
                .slice(0, 12),
            ),
        )
      : h(m.body);
  return block(`<strong>&lt;${h(m.id)}&gt; ${h(m.title)}</strong><div>${body}</div>`, "material");
}
export function display(s) {
  const {
    standard: st,
    meta: m,
    info,
    materials,
    items,
    design: { items: di },
  } = s;
  $("#planPage").innerHTML =
    title("문항 정보", "교사용 · 평가 설계") +
    label(
      "교과와 단원",
      [m.grade, m.semester, m.subject, m.area, m.unitName, m.author ? "출제자 " + m.author : ""]
        .filter(Boolean)
        .join("  ·  "),
    ) +
    label("성취기준", `[${st.code}] ${st.text}`) +
    ["A", "B", "C"].map((l) => label("성취수준 " + l, st.levels[l])).join("") +
    label("지식·이해", info.content.knowledge) +
    label("과정·기능", info.content.skills) +
    label("가치·태도", info.content.values) +
    label("출제 의도", info.intent.overall) +
    block(
      `<h3>연결 문항 설계　·　${m.difficulty}　${KD.sum(di, "score")}점　${KD.sum(di, "minutes")}분</h3>`,
      "keep",
    ) +
    di
      .map((d) =>
        block(
          `<strong>${h(name(d))}</strong><div>K-DOT ${d.kdot}　${d.func}　·　${d.kind}　·　${d.minutes}분　·　${h(d.verb)}</div>${h(d.link)}`,
          "designRow",
        ),
      )
      .join("") +
    materials.map((a) => label(a.id + " · " + a.kind, a.title + " — " + a.source)).join("");
  const subject = m.subject.endsWith("과") ? m.subject : m.subject + "과";
  $("#studentPage").innerHTML =
    title(subject + " 평가지", [m.grade, m.unitName].filter(Boolean).join("　·　")) +
    block(
      '<div class="identity"><b>학년</b><span></span><b>반</b><span></span><b>번호</b><span></span><b>이름</b><span></span></div>' +
        h(s.commonStem),
      "intro",
    ) +
    materials.map(material).join("") +
    items
      .map((it, i) =>
        block(
          `<strong>${h(it.stem)}</strong><div class="conditions"><b>조건</b>${it.conditions.map((c, j) => "<div>" + "①②③"[j] + " " + h(c.text) + "</div>").join("")}</div><b>［답］</b>${'<div class="line"></div>'.repeat(di[i].kind === "서술형" ? 4 : 9)}`,
          "question",
        ),
      )
      .join("");
  for (const answers of [false, true]) {
    $(answers ? "#examples" : "#answerPage").innerHTML =
      title(answers ? "예시 답안과 피드백" : "채점 기준표", "교사용 · " + m.grade + " " + m.subject) +
      items
        .map(
          (it, i) =>
            block("<h3>" + h(name(di[i])) + "</h3>", "keep") +
            it.rubric.criteria
              .map((c, j) =>
                block(
                  `<div class="pair"><b>${it.no}번　${"①②③"[j]} ${h(c.name)} · ${c.score}점</b>${answers ? "" : "<br>" + h(it.conditions[j].text)}</div>` +
                    table(
                      ["배점", answers ? "예시 답안" : "수행 특성"],
                      c.levels.map((l, k) => [
                        l.score + "점",
                        answers ? it.answers[j].levels[k].examples.join("\n") : l.desc,
                      ]),
                    ),
                  "criterion",
                ),
              )
              .join("") +
            label(answers ? "피드백 질문" : "인정 범위", answers ? it.feedback : it.accept.join(" / ")),
        )
        .join("");
  }
}
export const documentText = () =>
  [...document.querySelectorAll(".paper")].map((el) => el.innerText).join("\n\n");
export const filename = (s) =>
  [s.meta.year, s.meta.subject, s.meta.grade, "서논술형", s.meta.setLabel, "V01"]
    .join("_")
    .replace(/[\\/:*?"<>|]/g, "_");
export function save(data, file, mime) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type: mime }));
  a.download = file;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
// A4 폭에서 다시 조판한다. 조건과 답란 및 각 채점요소는 한 덩어리로 넘긴다.
export async function downloadPdf(s, student) {
  const { jsPDF } = window.jspdf,
    pdf = new jsPDF({ format: "a4", unit: "mm", compress: true });
  const box = document.createElement("div");
  box.className = "staging";
  document.body.append(box);
  let page,
    num = 0;
  function fresh() {
    page = document.createElement("section");
    page.className = "paper printPaper";
    box.append(page);
  }
  try {
    await document.fonts.ready;
    for (const src of document.querySelectorAll(student ? "#studentPage" : "#documentPages .paper")) {
      fresh();
      if (src.id === "studentPage") page.classList.add("exam");
      for (const el of src.children) {
        const prev = page.lastElementChild;
        const node = el.cloneNode(true);
        page.append(node);
        await Promise.all([...node.querySelectorAll("img")].map((i) => i.decode()));
        if (page.offsetHeight > 1010 && prev) {
          const hold = prev.matches(".keep,.heading");
          if (hold && prev === page.firstElementChild) continue;
          fresh();
          if (src.id === "studentPage") page.classList.add("exam");
          const head = src.querySelector("h2").textContent;
          const running = document.createElement("div");
          running.className = "running";
          running.textContent = head + "　·　" + s.meta.grade + " " + s.meta.subject + "　(계속)";
          page.append(running);
          if (hold) page.append(prev);
          page.append(node);
        }
      }
    }
    const studentPages = box.querySelectorAll(".exam").length;
    for (const el of box.children) {
      const canvas = await html2canvas(el, {
        scale: 2,
        backgroundColor: "#ffffff",
        logging: false,
        windowWidth: 1120,
        scrollX: 0,
        scrollY: 0,
      });
      if (num++) pdf.addPage();
      const factor = Math.min(184 / canvas.width, 266 / canvas.height);
      const w = canvas.width * factor;
      pdf.addImage(
        canvas.toDataURL("image/jpeg", 0.96),
        "JPEG",
        (210 - w) / 2,
        13,
        w,
        canvas.height * factor,
      );
      pdf.setTextColor(100);
      pdf.setFontSize(9);
      pdf.text(String(num), 105, 289, { align: "center" });
      canvas.width = canvas.height = 0;
    }
    pdf.save(filename(s) + (student ? "_학생용" : "_전체") + ".pdf");
    if (studentPages > 2) throw Error("저장 완료 · 학생용이 2쪽을 넘습니다. 자료 분량을 확인하세요.");
  } finally {
    box.remove();
  }
}
export function editFields(panel, s, apply, cancel) {
  panel.innerHTML =
    '<h3>평가안 수정</h3><p class="footnote">아래에서 수정한 뒤 적용하면 미리보기와 저장 파일에 함께 반영됩니다. 번호와 배점은 유지하세요.</p>';
  const form = document.createElement("form");
  panel.append(form);
  let area = form;
  const group = (t) => {
    area = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = t;
    area.append(summary);
    form.append(area);
  };
  const field = (o, k, t, optional = false) => {
    const label = document.createElement("label"),
      el = document.createElement("textarea");
    label.textContent = t;
    el.value = o[k] || "";
    el.rows = Math.min(8, Math.max(2, Math.ceil(el.value.length / 62)));
    el.maxLength = 2200;
    el.required = !optional;
    el.oninput = () => {
      o[k] = el.value.trim();
      el.setCustomValidity(!optional && !o[k] ? "빈칸을 채워 주세요." : "");
    };
    el.oninvalid = () => {
      label.parentElement.open = true;
    };
    label.append(el);
    area.append(label);
  };
  group("문항 정보와 공통 발문");
  area.open = true;
  field(s.meta, "unitName", "단원명");
  field(s.meta, "author", "출제자 (선택)", true);
  field(s.info.content, "knowledge", "지식·이해");
  field(s.info.content, "skills", "과정·기능");
  field(s.info.content, "values", "가치·태도");
  field(s.info.intent, "overall", "출제 의도");
  field(s, "commonStem", "공통 발문");
  s.materials.forEach((m) => {
    group(m.id + " · " + m.title);
    field(m, "title", "자료 제목");
    field(m, "body", "내용 (표의 열은 | 로, 행은 줄바꿈으로 구분)");
    field(m, "source", "출처");
    field(m, "imageNote", "그림 생성 프롬프트 (선택)", true);
    if (m.needsCheck?.length) {
      const l = document.createElement("label"),
        cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = !!m.numbersChecked;
      cb.onchange = () => (m.numbersChecked = cb.checked);
      l.append(cb, " 수치와 출처를 확인했습니다. " + m.needsCheck.join(" / "));
      area.append(l);
    }
    const file = document.createElement("input"),
      note = document.createElement("span"),
      remove = document.createElement("button");
    file.type = "file";
    file.accept = "image/png,image/jpeg";
    file.setAttribute("aria-label", m.id + " 본문을 대체할 그림");
    remove.type = "button";
    remove.className = "btn secondary";
    remove.textContent = "그림 삭제";
    remove.hidden = !m.image;
    remove.onclick = () => {
      delete m.image;
      file.value = "";
      remove.hidden = true;
      note.textContent = "본문을 사용합니다.";
    };
    file.onchange = async () => {
      const f = file.files[0];
      if (!f) return;
      const submit = form.querySelector("[type=submit]");
      submit.disabled = true;
      try {
        if (f.size > 5000000 || !["image/png", "image/jpeg"].includes(f.type)) throw Error();
        const img = await createImageBitmap(f);
        const canvas = document.createElement("canvas"),
          r = Math.min(1, 1600 / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * r));
        canvas.height = Math.max(1, Math.round(img.height * r));
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        img.close();
        m.image = { dataUrl: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height };
        remove.hidden = false;
        note.textContent = "그림을 적용합니다.";
      } catch {
        note.textContent = "5MB 이하 PNG 또는 JPG 파일을 확인하세요.";
        file.value = "";
      } finally {
        submit.disabled = false;
      }
    };
    area.append(
      "그림을 첨부하면 자료 본문 대신 표시합니다. AI 검토에는 본문만 전송됩니다.",
      file,
      note,
      remove,
    );
  });
  s.items.forEach((it, i) => {
    group(it.no + "번 · 발문과 조건");
    const d = s.design.items[i];
    field(d, "element", "평가요소");
    field(d, "verb", "반응 지시어");
    field(d, "link", "문항 연결");
    field(it, "stem", "발문");
    it.conditions.forEach((c, j) => field(c, "text", "조건 " + (j + 1)));
    group(it.no + "번 · 채점 기준과 예시 답안");
    it.rubric.criteria.forEach((c, j) => {
      field(c, "name", "채점요소 " + (j + 1));
      c.levels.forEach((l, k) => {
        field(l, "desc", l.score + "점 수행 특성");
        const ex = it.answers[j].levels[k].examples;
        ex.forEach((_, a) => field(ex, a, l.score + "점 예시 " + (a + 1)));
      });
    });
    field(it.accept, 0, "인정 범위");
    field(it, "feedback", "피드백 질문");
  });
  const end = document.createElement("div");
  end.className = "tools";
  end.innerHTML =
    '<button type="submit" class="btn primary">수정 적용 및 재점검</button><button type="button" class="btn secondary">취소</button>';
  end.lastChild.onclick = cancel;
  form.append(end);
  form.onsubmit = (e) => {
    e.preventDefault();
    apply();
  };
}
