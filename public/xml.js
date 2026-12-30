// HWPX(XML) 브라우저 DOM 도우미
export const HP = "http://www.hancom.co.kr/hwpml/2011/paragraph";
export const HC = "http://www.hancom.co.kr/hwpml/2011/core";

export const kids = (node, local) => {
  const out = [];
  for (let c = node.firstChild; c; c = c.nextSibling)
    if (c.nodeType === 1 && (!local || c.localName === local)) out.push(c);
  return out;
};
export const kid = (node, local) => kids(node, local)[0] || null;
export function* walk(node) {
  for (let c = node.firstChild; c; c = c.nextSibling) {
    if (c.nodeType !== 1) continue;
    yield c;
    yield* walk(c);
  }
}
export const find = (node, local, pred = () => true) => {
  for (const e of walk(node)) if (e.localName === local && pred(e)) return e;
  return null;
};
export const findAll = (node, local) => [...walk(node)].filter((e) => e.localName === local);

// 문단의 직속 글자(표 안 글자 제외)
export const ownText = (p) =>
  kids(p, "run")
    .flatMap((r) => kids(r, "t"))
    .map((t) => t.textContent)
    .join("");

export class Builder {
  constructor(doc) {
    this.doc = doc;
    this.z = 200;
    this.idSeed = 1_500_000_000 + Math.floor(Math.random() * 100_000_000);
  }
  el(tag, attrs = {}, children = []) {
    const e = this.doc.createElementNS(HP, `hp:${tag}`);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    for (const c of children) if (c) e.appendChild(c);
    return e;
  }
  lineseg(size = 1000) {
    return this.el("linesegarray", {}, [
      this.el("lineseg", {
        textpos: 0,
        vertpos: 0,
        vertsize: size,
        textheight: size,
        baseline: Math.round(size * 0.85),
        spacing: Math.round(size * 0.6),
        horzpos: 0,
        horzsize: 42520,
        flags: 393216,
      }),
    ]);
  }
  text(s) {
    const t = this.el("t");
    t.appendChild(this.doc.createTextNode(s ?? ""));
    return t;
  }
  // runs: [{cp, text}] 또는 [{cp, node}]
  para(pp, runs, { pageBreak = 0, size = 1000, style = 0 } = {}) {
    const p = this.el("p", {
      id: 0,
      paraPrIDRef: pp,
      styleIDRef: style,
      pageBreak,
      columnBreak: 0,
      merged: 0,
    });
    for (const r of runs) {
      const run = this.el("run", { charPrIDRef: r.cp });
      if (r.node) {
        run.appendChild(r.node);
        run.appendChild(this.el("t"));
      } else run.appendChild(this.text(r.text));
      p.appendChild(run);
    }
    p.appendChild(this.lineseg(size));
    return p;
  }
  cell({
    row,
    col,
    w,
    h,
    bf,
    paras,
    rowSpan = 1,
    colSpan = 1,
    vAlign = "CENTER",
    margin = [510, 510, 141, 141],
  }) {
    const tc = this.el("tc", {
      name: "",
      header: 0,
      hasMargin: 0,
      protect: 0,
      editable: 0,
      dirty: 0,
      borderFillIDRef: bf,
    });
    const sl = this.el("subList", {
      id: "",
      textDirection: "HORIZONTAL",
      lineWrap: "BREAK",
      vertAlign: vAlign,
      linkListIDRef: 0,
      linkListNextIDRef: 0,
      textWidth: 0,
      textHeight: 0,
      hasTextRef: 0,
      hasNumRef: 0,
    });
    paras.forEach((p) => sl.appendChild(p));
    tc.appendChild(sl);
    tc.appendChild(this.el("cellAddr", { colAddr: col, rowAddr: row }));
    tc.appendChild(this.el("cellSpan", { colSpan, rowSpan }));
    tc.appendChild(this.el("cellSz", { width: w, height: Math.round(h) }));
    tc.appendChild(
      this.el("cellMargin", { left: margin[0], right: margin[1], top: margin[2], bottom: margin[3] }),
    );
    return tc;
  }
  // rows: [[tc, …], …]
  table(rows, { width, height, cols, inMargin = [510, 510, 141, 141] }) {
    const t = this.el("tbl", {
      id: this.idSeed++,
      zOrder: this.z++,
      numberingType: "TABLE",
      textWrap: "TOP_AND_BOTTOM",
      textFlow: "BOTH_SIDES",
      lock: 0,
      dropcapstyle: "None",
      pageBreak: "CELL",
      repeatHeader: 1,
      rowCnt: rows.length,
      colCnt: cols,
      cellSpacing: 0,
      borderFillIDRef: 5,
      noAdjust: 0,
    });
    t.appendChild(
      this.el("sz", {
        width,
        widthRelTo: "ABSOLUTE",
        height: Math.round(height),
        heightRelTo: "ABSOLUTE",
        protect: 0,
      }),
    );
    t.appendChild(
      this.el("pos", {
        treatAsChar: 1,
        affectLSpacing: 0,
        flowWithText: 1,
        allowOverlap: 0,
        holdAnchorAndSO: 0,
        vertRelTo: "PARA",
        horzRelTo: "COLUMN",
        vertAlign: "TOP",
        horzAlign: "LEFT",
        vertOffset: 0,
        horzOffset: 0,
      }),
    );
    t.appendChild(this.el("outMargin", { left: 141, right: 141, top: 141, bottom: 141 }));
    t.appendChild(
      this.el("inMargin", { left: inMargin[0], right: inMargin[1], top: inMargin[2], bottom: inMargin[3] }),
    );
    for (const r of rows) t.appendChild(this.el("tr", {}, r));
    return t;
  }
}

// 글자 높이 어림(HWPUNIT). 한글 한 글자 폭 ≈ 글자 크기, 영문·숫자·기호 ≈ 0.55배
export function textHeight(text, width, size = 1000, spacing = 160) {
  const avail = Math.max(1000, width);
  let lines = 0;
  for (const raw of String(text ?? "").split("\n")) {
    let w = 0;
    for (const ch of raw) w += /[ᄀ-ᇿ㄰-㆏가-힯一-鿿○△□☑◐◑①-⑳〈〉※•→]/.test(ch) ? size : size * 0.55;
    lines += Math.max(1, Math.ceil(w / avail));
  }
  return lines * size * (spacing / 100);
}
