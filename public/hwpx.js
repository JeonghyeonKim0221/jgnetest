import { Builder, HC, find, findAll, kid, kids, ownText, textHeight } from "./xml.js";

const BODY_W = 48190; // 쪽 본문 폭(A4, 좌우 여백 20mm)
const BODY_H = 75683; // 쪽 본문 높이
const LINE_H = 2150; // 답란 한 줄 높이(약 7.6mm)
export const ANSWER_LINES = { 서술형: { normal: 4, min: 3 }, 논술형: { normal: 9, min: 7 } };

// 템플릿 속 표 id
const T = { info: "1239541687", cond: "1242844818", box: "1264164822" };
// 채점 기준표 열 폭
const RW = [5397, 7226, 2764, 2765, 28986];

function setCellLines(b, tc, lines) {
  const sl = kid(tc, "subList");
  const ps = kids(sl, "p");
  const proto = ps[0];
  const run = kid(proto, "run");
  const cp = run ? run.getAttribute("charPrIDRef") : "1";
  const pp = proto.getAttribute("paraPrIDRef");
  const style = proto.getAttribute("styleIDRef") || 0;
  ps.forEach((p) => sl.removeChild(p));
  (lines.length ? lines : [""]).forEach((line) =>
    sl.appendChild(b.para(pp, [{ cp, text: line }], { style })),
  );
}

function cellAt(tbl, r, c) {
  for (const tr of kids(tbl, "tr"))
    for (const tc of kids(tr, "tc")) {
      const a = kid(tc, "cellAddr");
      if (Number(a.getAttribute("rowAddr")) === r && Number(a.getAttribute("colAddr")) === c) return tc;
    }
  return null;
}

const check = (on) => (on ? "☑" : "□");

function fillInfo(b, tbl, set) {
  const { meta, standard: st, design, info, items, materials } = set;
  const put = (r, c, lines) => {
    const tc = cellAt(tbl, r, c);
    if (tc) setCellLines(b, tc, Array.isArray(lines) ? lines : [lines ?? ""]);
  };
  const di = design.items;
  put(0, 1, meta.setLabel || "");
  put(0, 10, meta.author || "");
  put(1, 1, meta.schoolLevel || "초등학교");
  put(1, 10, meta.grade);
  put(2, 1, meta.subject);
  put(2, 8, (meta.unitName || "").split("\n"));
  put(4, 0, `[${st.code}] ${st.text}`);
  put(4, 5, info.achievement?.A || "");
  put(5, 5, info.achievement?.B || "");
  put(6, 5, info.achievement?.C || "");
  put(7, 1, [
    `• (지식·이해) ${info.content.knowledge}`,
    `• (과정·기능) ${info.content.skills}`,
    `• (가치·태도) ${info.content.values}`,
  ]);
  put(
    8,
    1,
    di.map((d) => `• 문항 ${d.no}: ${d.element}`),
  );
  put(
    9,
    1,
    `단독 문항 ${check(di.length === 1)}    연결 문항 있음 ${check(di.length > 1)} (문항 1~${di.length})`,
  );
  const total = di.reduce((a, d) => a + d.score, 0);
  put(10, 1, `${total}점(${di.map((d) => `문항 ${d.no}: ${d.score}점`).join(", ")})`);
  put(10, 11, `${di.reduce((a, d) => a + (Number(d.minutes) || 0), 0)} 분`);
  put(
    11,
    2,
    di.map(
      (d) => `문항 ${d.no}   ${[1, 2, 3, 4, 5].map((k) => `K-DOT${k}${check(d.kdot === k)}`).join("   ")}`,
    ),
  );
  put(
    12,
    2,
    di.map((d) => `문항 ${d.no}: ${info.thinking.find((t) => t.no === d.no)?.func || ""}`),
  );
  const circled = "①②③④⑤⑥⑦⑧⑨";
  put(
    13,
    2,
    di.flatMap((d) => {
      const steps = info.thinking.find((t) => t.no === d.no)?.steps || [];
      return steps.map((s, i) =>
        i === 0 ? `문항 ${d.no}: ${circled[i]} ${s}` : `        → ${circled[i]} ${s}`,
      );
    }),
  );
  // 자료 유형·주제어(템플릿은 3행)
  const mt = materials.map((m) => ({ id: m.id, ...(info.materialTypes.find((x) => x.id === m.id) || {}) }));
  for (let i = 0; i < 3; i++) {
    const row = 14 + i;
    const m = mt[i];
    const extra = i === 2 ? mt.slice(3) : [];
    put(row, 1, m ? m.id : "");
    put(row, 2, [m?.type || "", ...extra.map((x) => `${x.id}: ${x.type || ""}`)]);
    put(row, 9, m ? m.id : "");
    put(row, 12, [m?.keyword || "", ...extra.map((x) => `${x.id}: ${x.keyword || ""}`)]);
  }
  put(
    17,
    1,
    [
      info.intent.overall,
      ...(info.intent.perItem || []).map((s) => `• ${s}`),
      info.intent.neutrality ? `• ${info.intent.neutrality}` : "",
    ].filter(Boolean),
  );
  put(
    18,
    1,
    materials.map((m) => `• <${m.id}>${m.title ? `(${m.title})` : ""}: ${m.source || ""}`),
  );
}

// '< 제목 >' 모양 상자(조건·글 자료)
function boxTable(b, proto, title, lines, fontSize) {
  const t = proto.cloneNode(true);
  t.setAttribute("id", b.idSeed++);
  t.setAttribute("zOrder", b.z++);
  setCellLines(b, cellAt(t, 0, 2), [`< ${title} >`]);
  const body = cellAt(t, 2, 1);
  setCellLines(b, body, lines);
  const w = Number(kid(body, "cellSz").getAttribute("width"));
  const h = lines.reduce((a, l) => a + textHeight(l, w - 600, fontSize, 150), 0) + 560;
  for (const c of [cellAt(t, 2, 0), body, cellAt(t, 2, 4)])
    kid(c, "cellSz").setAttribute("height", Math.round(h));
  const total = h + 963 + 680 + 580 + 300;
  kid(t, "sz").setAttribute("height", Math.round(total));
  return { node: t, height: total + 282 };
}

function answerTable(b, n) {
  const rows = [];
  for (let k = 0; k < n; k++) {
    const bf = k === 0 ? 39 : k === n - 1 ? 36 : 35;
    rows.push([
      b.cell({
        row: k,
        col: 0,
        w: 44423,
        h: LINE_H,
        bf,
        paras: [b.para(21, [{ cp: 21, text: "" }], { size: 1200 })],
      }),
    ]);
  }
  return { node: b.table(rows, { width: 44423, height: LINE_H * n, cols: 1 }), height: LINE_H * n + 282 };
}

function dataTable(b, rowsText) {
  const rows = rowsText.map((r) =>
    r
      .trim()
      .replace(/^\||\|$/g, "")
      .split("|")
      .slice(0, 12)
      .map((s) => s.trim()),
  );
  const cols = Math.max(...rows.map((r) => r.length));
  const W = 44000,
    cw = Math.floor(W / cols);
  let H = 0;
  const trs = rows.map((r, i) => {
    const h = Math.max(
      1800,
      ...Array.from({ length: cols }, (_, c) => textHeight(r[c] || "", cw - 1100, 1000, 150) + 600),
    );
    H += h;
    return Array.from({ length: cols }, (_, c) =>
      b.cell({
        row: i,
        col: c,
        w: cw,
        h,
        bf: i === 0 ? 16 : 5,
        paras: [b.para(24, [{ cp: i === 0 ? 14 : 1, text: r[c] || "" }])],
      }),
    );
  });
  return { node: b.table(trs, { width: cw * cols, height: H, cols }), height: H + 282 };
}

function picture(b, proto, image, binId) {
  const pic = proto.cloneNode(true);
  const orgW = Math.round(image.width * 75),
    orgH = Math.round(image.height * 75); // 96dpi 기준 1px = 75 HWPUNIT
  const scale = Math.min(1, (44000 * (image.scale || 100)) / 100 / orgW, 30000 / orgH);
  const w = Math.round(orgW * scale),
    h = Math.round(orgH * scale);
  pic.setAttribute("id", b.idSeed++);
  pic.setAttribute("instid", b.idSeed++);
  pic.setAttribute("zOrder", b.z++);
  const set = (local, attrs) => {
    const e = find(pic, local);
    if (e) for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  };
  set("orgSz", { width: orgW, height: orgH });
  set("curSz", { width: w, height: h });
  set("sz", { width: w, height: h });
  set("rotationInfo", { centerX: Math.round(w / 2), centerY: Math.round(h / 2) });
  set("scaMatrix", { e1: (w / orgW).toFixed(6), e5: (h / orgH).toFixed(6) });
  set("img", { binaryItemIDRef: binId });
  set("pt1", { x: orgW });
  set("pt2", { x: orgW, y: orgH });
  set("pt3", { y: orgH });
  set("imgClip", { right: orgW, bottom: orgH });
  set("imgDim", { dimwidth: orgW, dimheight: orgH });
  set("pos", { treatAsChar: 1 });
  const c = find(pic, "shapeComment");
  if (c) c.textContent = "그림입니다.";
  return { node: pic, height: h + 600 };
}

function rubricTable(b, item, design, mode) {
  const crit = item.rubric.criteria;
  const rows = [];
  const H = (lines, w, pp) =>
    lines.reduce((a, l) => a + textHeight(l, w - 1100, 1000, pp === 11 ? 150 : 150), 0) + 600;
  rows.push([
    b.cell({
      row: 0,
      col: 0,
      w: RW[0],
      h: 3078,
      bf: 9,
      paras: [b.para(52, [{ cp: 15, text: "평가 요소" }])],
    }),
    b.cell({
      row: 0,
      col: 1,
      w: RW[1],
      h: 3078,
      bf: 10,
      paras: [b.para(52, [{ cp: 15, text: "채점" }]), b.para(52, [{ cp: 15, text: "요소" }])],
    }),
    b.cell({
      row: 0,
      col: 2,
      w: RW[2] + RW[3],
      h: 3078,
      bf: 10,
      colSpan: 2,
      paras: [b.para(52, [{ cp: 15, text: "배점" }])],
    }),
    b.cell({
      row: 0,
      col: 4,
      w: RW[4],
      h: 3078,
      bf: 22,
      paras: [b.para(52, [{ cp: 15, text: mode === "rubric" ? "수행 특성" : "예시 답안" }])],
    }),
  ]);
  const totalRows = crit.reduce((a, c) => a + c.levels.length, 0);
  let r = 1,
    totalH = 3078;
  const levelLines = (c, l) => {
    if (mode === "rubric") return [l.desc, ...(l.notes || [])].filter((s) => s && s.trim());
    const a = (item.answers || []).find((x) => x.conditionId === c.conditionId);
    return ((a?.levels || []).find((x) => Number(x.score) === Number(l.score))?.examples || []).filter((s) =>
      s.trim(),
    );
  };
  const heights = crit.map((c) => c.levels.map((l) => Math.max(1800, H(levelLines(c, l), RW[4], 32))));
  const elementH = heights.flat().reduce((a, x) => a + x, 0);
  crit.forEach((c, ci) => {
    const lastCrit = ci === crit.length - 1;
    const critH = heights[ci].reduce((a, x) => a + x, 0);
    c.levels.forEach((l, li) => {
      const lastRow = lastCrit && li === c.levels.length - 1;
      const tr = [];
      if (ci === 0 && li === 0)
        tr.push(
          b.cell({
            row: r,
            col: 0,
            w: RW[0],
            h: elementH,
            bf: 41,
            rowSpan: totalRows,
            paras: [b.para(22, [{ cp: 6, text: item.rubric.element || design.element }])],
          }),
        );
      if (li === 0) {
        tr.push(
          b.cell({
            row: r,
            col: 1,
            w: RW[1],
            h: critH,
            bf: lastCrit ? 44 : 5,
            rowSpan: c.levels.length,
            paras: [b.para(22, [{ cp: 6, text: c.name }])],
          }),
        );
        tr.push(
          b.cell({
            row: r,
            col: 2,
            w: RW[2],
            h: critH,
            bf: lastCrit ? 44 : 5,
            rowSpan: c.levels.length,
            paras: [b.para(22, [{ cp: 6, text: String(c.score) }])],
          }),
        );
      }
      tr.push(
        b.cell({
          row: r,
          col: 3,
          w: RW[3],
          h: heights[ci][li],
          bf: lastRow ? 44 : 5,
          paras: [b.para(27, [{ cp: 1, text: String(l.score) }])],
        }),
      );
      const lines = levelLines(c, l);
      tr.push(
        b.cell({
          row: r,
          col: 4,
          w: RW[4],
          h: heights[ci][li],
          bf: lastRow ? 20 : 12,
          paras: (lines.length ? lines : [""]).map((t) =>
            b.para(mode === "rubric" ? 32 : 11, [{ cp: 1, text: t }]),
          ),
        }),
      );
      rows.push(tr);
      totalH += heights[ci][li];
      r++;
    });
  });
  return b.table(rows, { width: RW.reduce((a, x) => a + x, 0), height: totalH, cols: 5 });
}

/**
 * @param {ArrayBuffer|Uint8Array} templateBuf
 * @param {object} set 문항 세트
 * @param {{answerLines?: Record<number, number>}} opts
 * @returns {Promise<{data: Uint8Array, pages: number, answerLines: Record<number, number>}>}
 */
export async function buildHwpx(templateBuf, set, opts = {}) {
  const zip = await JSZip.loadAsync(templateBuf);
  const parser = new DOMParser();
  const doc = parser.parseFromString(await zip.file("Contents/section0.xml").async("string"), "text/xml");
  const root = doc.documentElement;
  const b = new Builder(doc);
  const top = kids(root, "p");

  // 템플릿에서 빌릴 것
  const tbls = findAll(root, "tbl");
  const byId = (id) => tbls.find((t) => t.getAttribute("id") === id);
  const infoTbl = byId(T.info),
    condProto = byId(T.cond).cloneNode(true),
    boxProto = byId(T.box).cloneNode(true);
  const picProto = find(root, "pic").cloneNode(true);
  // 시안의 첫 두 문단에 쪽 설정, 문항 정보 제목 및 표가 들어 있다.
  for (const p of top.slice(2)) root.removeChild(p);
  fillInfo(b, infoTbl, set);

  // ---------- 평가지 ----------
  const add = (p) => root.appendChild(p);
  const sheet = []; // [노드, 높이]
  const push = (p, h) => {
    add(p);
    sheet.push(h);
  };
  push(
    b.para(
      22,
      [
        {
          cp: 18,
          text: `${set.meta.subject.endsWith("과") ? set.meta.subject : set.meta.subject + "과"} 평가지`,
        },
      ],
      { pageBreak: 1, size: 1700 },
    ),
    1700 * 1.6,
  );
  push(
    b.para(22, [{ cp: 15, text: `${set.meta.grade}  ${(set.meta.unitName || "").replace(/\n/g, " ")}` }], {
      size: 1300,
    }),
    1300 * 1.6,
  );
  const lab = 4400,
    blank = 5200,
    nameW = 47907 - lab * 4 - blank * 3;
  const spec = [
    ["학년", lab, 16],
    ["", blank, 5],
    ["반", lab, 16],
    ["", blank, 5],
    ["번호", lab, 16],
    ["", blank, 5],
    ["이름", lab, 16],
    ["", nameW, 5],
  ];
  const infoRow = spec.map(([t, w, bf], i) =>
    b.cell({ row: 0, col: i, w, h: 2400, bf, paras: [b.para(24, [{ cp: 13, text: t }], { size: 1100 })] }),
  );
  push(
    b.para(21, [{ cp: 8, node: b.table([infoRow], { width: 47907, height: 2400, cols: 8 }) }]),
    2400 + 282 + 300,
  );
  push(b.para(21, [{ cp: 23, text: "" }], { size: 300 }), 480);

  if (set.commonStem)
    push(
      b.para(48, [{ cp: 21, text: set.commonStem }], { size: 1200 }),
      textHeight(set.commonStem, BODY_W - 1200, 1200, 150),
    );

  const images = [];
  for (const m of set.materials) {
    const label = `<${m.id}>${m.title ? ` ${m.title}` : ""}`;
    if (m.image?.dataUrl) {
      push(b.para(22, [{ cp: 20, text: label }], { size: 1100 }), 1100 * 1.6);
      const binId = `kimg${images.length + 1}`;
      const ext = (m.image.dataUrl.match(/^data:image\/(png|jpe?g|gif|bmp)/i)?.[1] || "png").replace(
        "jpeg",
        "jpg",
      );
      images.push({ binId, ext, dataUrl: m.image.dataUrl });
      const pic = picture(b, picProto, m.image, binId);
      push(b.para(50, [{ cp: 21, node: pic.node }]), pic.height);
    } else if ((m.kind === "표" || m.kind === "그래프") && (m.body || "").includes("|")) {
      push(b.para(22, [{ cp: 20, text: label }], { size: 1100 }), 1100 * 1.6);
      const t = dataTable(
        b,
        (m.body || "").split("\n").filter((l) => l.trim()),
      );
      push(b.para(50, [{ cp: 21, node: t.node }]), t.height);
    } else {
      push(b.para(22, [{ cp: 20, text: label }], { size: 1100 }), 1800);
      const box = boxTable(
        b,
        boxProto,
        "내용",
        (m.body || "").split("\n").filter((l) => l.trim()),
        1100,
      );
      push(b.para(50, [{ cp: 21, node: box.node }]), box.height);
    }
  }

  // 답란 줄 수: 기본값 → 2쪽을 넘으면 최소값으로
  const baseLines = Object.fromEntries(
    set.design.items.map((d) => [d.no, opts.answerLines?.[d.no] ?? ANSWER_LINES[d.kind]?.normal ?? 5]),
  );
  const itemBlocks = set.items.map((it) => {
    const d = set.design.items.find((x) => x.no === it.no);
    const stemH = textHeight(it.stem, BODY_W - 1200, 1200, 150) + 400;
    const cond = (it.conditions || []).length
      ? boxTable(
          b,
          condProto,
          "조건",
          it.conditions.map((c) => `• ${c.text}`),
          1100,
        )
      : null;
    return { it, d, stemH, cond };
  });
  const fixed =
    sheet.reduce((a, x) => a + x, 0) +
    itemBlocks.reduce((a, x) => a + x.stemH + (x.cond?.height || 0) + 1920 + 600 + 1920, 0);
  const linesFor = (useMin) =>
    Object.fromEntries(
      itemBlocks.map(({ d }) => [
        d.no,
        useMin && !opts.answerLines?.[d.no] ? (ANSWER_LINES[d.kind]?.min ?? 4) : baseLines[d.no],
      ]),
    );
  let answerLines = linesFor(false);
  const est = (al) => (fixed + Object.values(al).reduce((a, n) => a + n * LINE_H + 282, 0)) / BODY_H;
  if (est(answerLines) > 2) answerLines = linesFor(true);
  const pages = est(answerLines);

  for (const { it, cond, d } of itemBlocks) {
    add(b.para(48, [{ cp: 21, text: it.stem }], { size: 1200 }));
    if (cond) add(b.para(50, [{ cp: 21, node: cond.node }]));
    add(b.para(21, [{ cp: 21, text: "[답]" }], { size: 1200 }));
    add(b.para(50, [{ cp: 21, node: answerTable(b, answerLines[d.no]).node }]));
    add(b.para(21, [{ cp: 21, text: "" }], { size: 1200 }));
  }

  // ---------- 채점 기준표·예시 답안 ----------
  add(
    b.para(
      22,
      [
        { cp: 8, text: "◐ " },
        { cp: 18, text: "채점 기준표 " },
        { cp: 8, text: "◑" },
      ],
      { pageBreak: 1, size: 1700 },
    ),
  );
  for (const it of set.items) {
    const d = set.design.items.find((x) => x.no === it.no);
    add(b.para(21, [{ cp: 35, text: `◎ 문항 ${it.no} (${d.score}점)_수행특성` }], { size: 1500 }));
    add(b.para(21, [{ cp: 18, node: rubricTable(b, it, d, "rubric") }]));
    add(b.para(21, [{ cp: 1, text: "※ 인정 범위  " + it.accept.join(" · ") }]));
  }
  add(
    b.para(
      22,
      [
        { cp: 8, text: "◐ " },
        { cp: 18, text: "예시 답안" },
        { cp: 8, text: " ◑" },
      ],
      { size: 1700 },
    ),
  );
  for (const it of set.items) {
    const d = set.design.items.find((x) => x.no === it.no);
    add(b.para(21, [{ cp: 33, text: `◎ 문항 ${it.no} (${d.score}점)_예시 답안` }], { size: 1400 }));
    add(b.para(21, [{ cp: 18, node: rubricTable(b, it, d, "answers") }]));
    add(b.para(21, [{ cp: 1, text: "※ 인정 범위  " + it.accept.join(" · ") }]));
  }

  zip.file("Contents/section0.xml", new XMLSerializer().serializeToString(doc));

  // 그림: 템플릿 그림(image1)을 빼고 올린 그림을 넣음
  const hpf = parser.parseFromString(await zip.file("Contents/content.hpf").async("string"), "text/xml");
  find(hpf.documentElement, "title").textContent = set.meta.subject + " 서·논술형 평가";
  const manifest = find(hpf.documentElement, "manifest");
  for (const it of kids(manifest, "item"))
    if (/^BinData\//.test(it.getAttribute("href"))) manifest.removeChild(it);
  for (const f of Object.keys(zip.files)) if (f.startsWith("BinData/")) zip.remove(f);
  for (const img of images) {
    const href = `BinData/${img.binId}.${img.ext}`;
    zip.file(href, img.dataUrl.split(",")[1], { base64: true });
    const item = hpf.createElementNS(
      manifest.namespaceURI,
      `${manifest.prefix ? `${manifest.prefix}:` : ""}item`,
    );
    item.setAttribute("id", img.binId);
    item.setAttribute("href", href);
    item.setAttribute("media-type", `image/${img.ext === "jpg" ? "jpeg" : img.ext}`);
    item.setAttribute("isEmbeded", "1");
    manifest.appendChild(item);
  }
  zip.file("Contents/content.hpf", new XMLSerializer().serializeToString(hpf));

  // 미리보기 정리
  zip.remove("Preview/PrvImage.png");
  zip.file(
    "Preview/PrvText.txt",
    `${set.meta.subject.endsWith("과") ? set.meta.subject : set.meta.subject + "과"} 평가지 ${set.meta.grade} ${set.meta.unitName || ""}`,
  );

  // mimetype·version.xml은 압축 없이 맨 앞에
  const out = new JSZip();
  out.file("mimetype", await zip.file("mimetype").async("uint8array"), { compression: "STORE" });
  out.file("version.xml", await zip.file("version.xml").async("uint8array"), { compression: "STORE" });
  for (const [name, f] of Object.entries(zip.files)) {
    if (f.dir || name === "mimetype" || name === "version.xml") continue;
    out.file(name, await f.async("uint8array"), { compression: "DEFLATE" });
  }
  const data = await out.generateAsync({ type: "uint8array", mimeType: "application/hwp+zip" });
  return { data, pages, answerLines };
}

// 화면에서 쪽수만 미리 볼 때(그림 크기 포함)
export async function estimatePages(templateBuf, set) {
  const r = await buildHwpx(templateBuf, set);
  return { pages: r.pages, answerLines: r.answerLines };
}

export { HC };
