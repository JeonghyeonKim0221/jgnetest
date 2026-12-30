// 자동 점검(지침 12장). 토큰을 쓰지 않는 코드 점검이다.
// 결과: { id, level: 'error'|'warn', step, where, message }

// 중등 표기: ~하시오, ~(ㄹ) 것으로 끝나는 지시, ~해야 함
const hasRieulBatchim = (ch) => {
  const c = ch.charCodeAt(0) - 0xac00;
  return c >= 0 && c < 11172 && c % 28 === 8;
};
function isSecondary(text) {
  if (/하시오|해야 ?함(?!니)/.test(text)) return true;
  return text.split(/[.\n]/).some((sent) => {
    const m = sent
      .trim()
      .replace(/\s*\(.*\)\s*$/, "")
      .match(/(\S)\s?것$/);
    return !!m && hasRieulBatchim(m[1]);
  });
}
const BANNED = ["님비", "이기적"];
const VERBS = {
  5: ["제안", "방안", "새로운 방법", "만들어 쓰"],
  4: ["평가", "판단", "선택", "정당화", "타당"],
  3: ["까닭", "분석", "목적", "관련지어"],
  2: ["정리", "구분", "변화", "해석"],
  1: ["찾아 쓰", "확인하여", "찾아 쓰세요"],
};

const norm = (s) => (s || "").replace(/\s+/g, "").replace(/[()（）]/g, "");
const has = (s, words) => words.some((w) => (s || "").includes(w));

export function runChecks(set, opts = {}) {
  const out = [];
  const add = (level, step, where, message, id) =>
    out.push({ id: id || `${step}:${where}:${message}`, level, step, where, message });
  const design = set.design;
  const items = set.items || [];
  const mats = set.materials || [];

  // ---------- 세트 설계 ----------
  if (design) {
    const di = design.items || [];
    if (di.length < 2 || di.length > 3)
      add("error", "design", "세트 구성", "연결 문항은 2~3개로 구성합니다.");
    if (di.length) {
      if (di[0].kind !== "서술형") add("warn", "design", "1번", "앞 문항은 서술형으로 구성합니다.");
      if (di[di.length - 1].kind !== "논술형")
        add("warn", "design", `${di.length}번`, "마지막 문항은 논술형으로 구성합니다.");
    }
    di.forEach((it, i) => {
      if (i > 0 && !(it.kdot > di[i - 1].kdot))
        add("warn", "design", `${it.no}번`, "앞 문항보다 K-DOT 수준이 한 단계 이상 높아야 합니다.");
      if (it.kind === "서술형" && (it.score < 2 || it.score > 3))
        add("warn", "design", `${it.no}번`, "서술형 배점은 2~3점을 권장합니다.");
      if (it.kind === "논술형" && (it.score < 4 || it.score > 6))
        add("warn", "design", `${it.no}번`, "논술형 배점은 4~6점을 권장합니다.");
      if (it.kind === "서술형" && it.kdot >= 4)
        add("warn", "design", `${it.no}번`, "K-DOT4·5는 보통 논술형입니다.");
      if (!it.element?.trim()) add("error", "design", `${it.no}번`, "평가요소가 비어 있습니다.");
    });
    const minutes = di.reduce((a, x) => a + (Number(x.minutes) || 0), 0);
    if (minutes && (minutes < 20 || minutes > 30))
      add("warn", "design", "평가 시간", `세트 시간이 ${minutes}분입니다. 20~30분을 권장합니다.`);
    if ((design.materialsPlan || []).length > 4)
      add("warn", "design", "자료", "자료는 세트당 3~4개를 넘지 않게 합니다.");
  }

  // ---------- 제시 자료 ----------
  const studentTexts = [
    ["공통 발문", set.commonStem],
    ...mats.flatMap((m) => [
      [`<${m.id}> 제목`, m.title],
      [`<${m.id}> 내용`, m.body],
    ]),
  ];
  if (set.done?.materials || mats.length) {
    if (mats.length > 4) add("warn", "materials", "자료 수", "자료는 세트당 3~4개를 넘지 않게 합니다.");
    for (const m of mats) {
      if ((m.needsCheck || []).length && !m.numbersChecked)
        add("error", "materials", `<${m.id}>`, "원 자료에서 수치와 출처를 확인했는지 표시해 주세요.");
      if (/\[확인 필요/.test(m.body || ""))
        add("error", "materials", `<${m.id}>`, '"[확인 필요]" 자리에 원 자료의 값을 넣어 주세요.');
      if (!m.source?.trim()) add("warn", "materials", `<${m.id}>`, "출처를 적어 주세요.");
      if (m.kind === "그림" && !m.image?.dataUrl && !m.body?.trim())
        add("warn", "materials", `<${m.id}>`, "그림 파일을 올리거나 그림 속 글자를 적어 주세요.");
    }
    if (set.commonStem && !/^\[\d~\d\]/.test(set.commonStem.trim()))
      add("warn", "materials", "공통 발문", '공통 발문은 "[1~2]"처럼 문항 범위로 시작합니다.');
    for (const t of design?.terms || []) {
      if (t.term && set.commonStem && !set.commonStem.includes(t.term))
        add("warn", "materials", "공통 발문", `낯선 용어 "${t.term}"의 뜻을 공통 발문 첫머리에 풀어 주세요.`);
    }
  }

  // ---------- 표기·금지어 ----------
  const stemTexts = items.flatMap((it) => [
    [`${it.no}번 발문`, it.stem],
    ...(it.conditions || []).map((c) => [`${it.no}번 조건 ${c.id}`, c.text]),
  ]);
  for (const [where, text] of [...studentTexts, ...stemTexts]) {
    if (!text) continue;
    if (isSecondary(text))
      add(
        "error",
        where.includes("번") ? "items" : "materials",
        where,
        "중등 표기(~하시오, ~할 것, ~해야 함)가 있습니다. 초등 표기로 바꿔 주세요.",
      );
    for (const b of BANNED)
      if (text.includes(b))
        add(
          "error",
          where.includes("번") ? "items" : "materials",
          where,
          `평가가 담긴 말 "${b}"은 자료와 발문에 쓰지 않습니다.`,
        );
  }

  // ---------- 발문·조건·채점 기준 ----------
  const matIds = new Set(mats.map((m) => m.id));
  items.forEach((it) => {
    const d = design?.items?.find((x) => x.no === it.no);
    const where = `${it.no}번`;
    if (!it.stem?.trim()) {
      add("error", "items", where, "발문이 비어 있습니다.");
      return;
    }
    if (!/(세요|봅시다)[.]?\s*(\[\d+점\])?\s*$/.test(it.stem.trim()))
      add("warn", "items", `${where} 발문`, '지시문은 "~하세요", "~쓰세요"로 끝냅니다.');
    const m = it.stem.match(/\[(\d+)점\]\s*$/);
    if (!m) add("error", "items", `${where} 발문`, "발문 끝에 배점([n점])을 적어 주세요.");
    else if (d && Number(m[1]) !== d.score)
      add("error", "items", `${where} 발문`, `발문의 배점(${m[1]}점)과 설계 배점(${d.score}점)이 다릅니다.`);
    for (const ref of [...it.stem.matchAll(/<(자료\s?\d+|보기)>/g)].map((x) => x[1])) {
      if (!matIds.has(ref))
        add("error", "items", `${where} 발문`, `<${ref}>가 제시 자료에 없습니다. 자료 이름을 맞춰 주세요.`);
    }
    for (const c of it.conditions || []) {
      if (c.text && !/(합니다|됩니다)[.]?\s*(\(.*\))?\s*$/.test(c.text.trim()))
        add("warn", "items", `${where} 조건 ${c.id}`, '조건은 "~해야 합니다"로 끝냅니다.');
    }
    // K-DOT와 반응 지시어
    if (d) {
      if (
        d.kdot < 5 &&
        /제안하|제안해|제안하여|방안을? (제시|만들|생각)|새로운 방법을? (쓰|만들)/.test(it.stem)
      )
        add("warn", "items", `${where} 발문`, `방안 제시를 요구하면 K-DOT5입니다(지금 K-DOT${d.kdot}).`);
      if (d.kdot === 5 && !has(it.stem + (it.conditions || []).map((c) => c.text).join(" "), VERBS[5]))
        add("warn", "items", `${where} 발문`, "K-DOT5 문항인데 방안·제안을 요구하는 지시어가 없습니다.");
      if (d.kdot <= 3 && has(it.stem, ["평가하", "판단하", "선택하고"]))
        add("warn", "items", `${where} 발문`, `평가·판단을 요구하면 K-DOT4입니다(지금 K-DOT${d.kdot}).`);
    }
    // 조건-채점요소 1:1
    const r = it.rubric;
    if (!r) {
      add("error", "items", where, "채점 기준이 비어 있습니다.");
      return;
    }
    const conds = (it.conditions || []).map((c) => c.id);
    const used = (r.criteria || []).map((c) => c.conditionId);
    if (conds.length !== used.length)
      add(
        "error",
        "items",
        `${where} 채점 기준`,
        `조건(${conds.length}개)과 채점요소(${used.length}개)의 수가 다릅니다.`,
      );
    for (const id of conds)
      if (!used.includes(id))
        add("error", "items", `${where} 조건 ${id}`, "이 조건과 짝이 되는 채점요소가 없습니다.");
    for (const id of used)
      if (!conds.includes(id))
        add("error", "items", `${where} 채점 기준`, `채점요소가 가리키는 조건 ${id}가 없습니다.`);
    // 평가요소 문구
    if (d && norm(r.element) !== norm(d.element))
      add("error", "items", `${where} 채점 기준`, "채점 기준표의 평가요소 문구가 세트 설계와 다릅니다.");
    // 배점
    const sum = (r.criteria || []).reduce((a, c) => a + (Number(c.score) || 0), 0);
    if (d && sum !== d.score)
      add(
        "error",
        "items",
        `${where} 채점 기준`,
        `채점요소 배점 합(${sum}점)이 문항 배점(${d.score}점)과 다릅니다.`,
      );
    for (const c of r.criteria || []) {
      const scores = (c.levels || []).map((l) => Number(l.score));
      const expect = Array.from({ length: Number(c.score) + 1 }, (_, i) => Number(c.score) - i);
      if (scores.join(",") !== expect.join(","))
        add(
          "error",
          "items",
          `${where} ${c.name || c.conditionId}`,
          `점수 단계를 ${expect.join("-")}점으로 맞춰 주세요.`,
        );
      if ((c.levels || []).some((l) => !l.desc?.trim()))
        add("error", "items", `${where} ${c.name || c.conditionId}`, "수행 특성이 빈 점수 단계가 있습니다.");
    }
    if (
      d?.kind === "논술형" &&
      !(r.criteria || []).some((c) => /주장|근거|연결|짜임/.test(c.name + (c.levels?.[0]?.desc || "")))
    ) {
      add(
        "warn",
        "items",
        `${where} 채점 기준`,
        "논술형은 주장과 근거의 연결(논리적 구성) 채점요소를 넣습니다.",
      );
    }

    // ---------- 예시 답안 ----------
    if (set.done?.items) {
      for (const c of r.criteria || []) {
        const a = (it.answers || []).find((x) => x.conditionId === c.conditionId);
        const w = `${where} ${c.name || c.conditionId}`;
        if (!a) {
          add("error", "answers", w, "예시 답안이 없습니다.");
          continue;
        }
        const aScores = a.levels.map((l) => Number(l.score)).join(",");
        const rScores = (c.levels || []).map((l) => Number(l.score)).join(",");
        if (aScores !== rScores) add("error", "answers", w, "예시 답안의 점수 단계가 채점 기준과 다릅니다.");
        const full = a.levels.find((l) => Number(l.score) === Number(c.score));
        const realFull = (full?.examples || []).filter((e) => e.trim() && !e.trim().startsWith("※"));
        if (realFull.length < 2)
          add("warn", "answers", w, "만점 예시는 서로 다른 표현으로 두 개 이상(예시 답 A, B) 씁니다.");
        for (const l of a.levels) {
          const ex = (l.examples || []).filter((e) => e.trim());
          if (!ex.length) add("error", "answers", `${w} ${l.score}점`, "예시 답안이 비어 있습니다.");
          if (
            Number(l.score) > 0 &&
            Number(l.score) < Number(c.score) &&
            !ex.some((e) => /\(.+\)\s*$/.test(e))
          )
            add("warn", "answers", `${w} ${l.score}점`, "부분 점수 예시에는 감점 까닭을 괄호로 밝힙니다.");
        }
        // 정답 노출: 자료 문장이 만점 답안에 그대로 들어 있음
        for (const mtl of mats) {
          const sentences = (mtl.body || "")
            .split(/[.!?\n]/)
            .map((s) => s.replace(/^[^:]*:\s*/, "").trim())
            .filter((s) => s.length >= 20);
          for (const s of sentences) {
            if (realFull.some((e) => norm(e).includes(norm(s)))) {
              add(
                "warn",
                "answers",
                w,
                `<${mtl.id}>의 문장이 만점 답안에 그대로 들어 있습니다. 자료 표현을 바꾸면 정답 노출을 줄일 수 있습니다.`,
              );
              break;
            }
          }
        }
      }
    }
  });

  // ---------- 문항 정보 ----------
  if (set.done?.answers) {
    const info = set.info;
    if (!info) add("error", "finish", "문항 정보", "문항 정보를 채워 주세요.");
    else {
      for (const [k, label] of [
        ["knowledge", "지식·이해"],
        ["skills", "과정·기능"],
        ["values", "가치·태도"],
      ])
        if (!info.content?.[k]?.trim()) add("error", "finish", "교과 내용", `${label} 칸이 비어 있습니다.`);
      if (info.content?.skills && !/하기$/.test(info.content.skills.trim()))
        add("warn", "finish", "교과 내용", '과정·기능은 "~하기"로 끝냅니다.');
      if (info.content?.values && !/태도$/.test(info.content.values.trim()))
        add("warn", "finish", "교과 내용", '가치·태도는 "~태도"로 끝냅니다.');
      for (const g of ["A", "B", "C"])
        if (!info.achievement?.[g]?.trim()) add("error", "finish", "성취수준", `${g} 수준이 비어 있습니다.`);
      for (const it of items)
        if (!info.thinking?.find((t) => t.no === it.no)?.func)
          add("error", "finish", "사고 기능", `${it.no}번 사고 기능이 비어 있습니다.`);
      for (const m of mats)
        if (!info.materialTypes?.find((t) => t.id === m.id)?.type)
          add("error", "finish", "자료 유형", `<${m.id}> 자료 유형이 비어 있습니다.`);
      if (!info.intent?.overall?.trim()) add("error", "finish", "출제 의도", "출제 의도가 비어 있습니다.");
    }
    for (const [k, label] of [
      ["subject", "교과"],
      ["grade", "학년"],
      ["unitName", "단원명"],
    ])
      if (!set.meta?.[k]?.trim()) add("error", "finish", "기본 정보", `${label}이 비어 있습니다.`);
  }

  if (opts.pages && opts.pages > 2)
    add(
      "warn",
      "finish",
      "평가지",
      `평가지가 약 ${opts.pages.toFixed(1)}쪽으로 2쪽을 넘습니다. 자료나 발문을 줄여 주세요.`,
    );
  if (set.done?.items) {
    if (items.length !== design.items.length) add("error", "items", "문항 수", "설계한 문항 수와 다릅니다.");
    if (!set.commonStem?.trim()) add("error", "materials", "공통 발문", "공통 발문을 작성하세요.");
    for (const m of mats) {
      if (!m.body?.trim() && !m.image) add("error", "materials", m.id, "자료 본문이 비어 있습니다.");
      if (!items.some((it) => [it.stem, ...it.conditions.map((c) => c.text)].join(" ").includes(m.id)))
        add("warn", "items", m.id, "이 자료를 어느 문항에서 활용하는지 확인하세요.");
    }
    for (const it of items) {
      const where = it.no + "번";
      if (
        it.no > 1 &&
        !it.conditions.some((c) =>
          new RegExp("(?:문항\\s*" + (it.no - 1) + "|" + (it.no - 1) + "\\s*번|앞\\s*문항)").test(c.text),
        )
      )
        add("warn", "items", where, "앞 문항의 답을 어떻게 활용할지 조건에서 밝혀 주세요.");
      for (const c of it.conditions) {
        if (!c.text?.trim()) add("error", "items", where, "조건이 비어 있습니다.");
        for (const [, ref] of c.text.matchAll(/<(자료\s?\d+|보기)>/g))
          if (!matIds.has(ref)) add("error", "items", where, "조건의 자료 이름을 확인하세요.");
      }
      for (const c of it.rubric.criteria) {
        if (!c.name?.trim()) add("error", "items", where, "채점요소가 비어 있습니다.");
        const full = it.answers.find((a) => a.conditionId === c.conditionId)?.levels?.[0]?.examples || [];
        if (
          full.length > 1 &&
          norm(full[0].replace(/^[AB]\.\s*/, "")) === norm(full[1].replace(/^[AB]\.\s*/, ""))
        )
          add("warn", "answers", where, "만점 예시 A와 B를 다르게 작성하세요.");
      }
    }
  }
  return out;
}

export const countByLevel = (list) => ({
  error: list.filter((x) => x.level === "error").length,
  warn: list.filter((x) => x.level === "warn").length,
});
