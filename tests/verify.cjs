// node tests/verify.cjs — 외부 호출 없는 구조 검사
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const KD = require("../public/plan.js");
const standards = require("../public/data/standards.json").standards;
const ctx = require("../public/data/curriculum.json").standards;
const { draft, scores } = require("../public/data/example.json");
const questions = Object.fromEntries(draft.items.map((it, i) => ["q" + (i + 1), it]));
const standard = standards.find((x) => x.code === "6사08-03");
const input = {
  standard,
  type: "2-eval",
  grade: "6",
  elements: ["교사 작성 요소", ""],
  difficulty: "normal",
};
const mockKey = "MOCK-KEY";
process.env.GEMINI_API_KEY = mockKey;
process.env.GEMINI_MODEL_ECONOMY = "gemini-ignored";
process.env.GEMINI_MODEL_STANDARD = "gemini-ignored";
let calls = 0;
let content, request, options;
require("node:https").request = (opt, cb) => {
  calls++;
  options = opt;
  const req = new EventEmitter();
  req.write = (s) => (request = JSON.parse(s));
  req.end = () => {
    const res = new EventEmitter();
    res.statusCode = 200;
    res.setEncoding = () => {};
    cb(res);
    res.emit(
      "data",
      JSON.stringify({
        candidates: [
          {
            finishReason: "STOP",
            content: { parts: [{ thought: true, text: "skip" }, { text: JSON.stringify(content) }] },
          },
        ],
      }),
    );
    res.emit("end");
  };
  return req;
};
const handler = require("../netlify/functions/generate.js").handler;
async function post(action, extra = {}) {
  const r = await handler({
    httpMethod: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...input, action, ...extra }),
  });
  assert(!r.body.includes(mockKey));
  if (r.statusCode === 200) {
    assert.equal(options.path, "/v1beta/models/gemini-helium:generateContent");
    assert.equal(request.generationConfig.thinkingConfig.thinkingLevel, "low");
    assert.equal(JSON.parse(r.body).model, "gemini-helium");
  }
  return r;
}
(async () => {
  assert.equal(standards.length, 611);
  assert(standards.every((s) => ctx[s.code]));
  for (const key of Object.keys(KD.sets)) {
    for (const n of [2, 3, 4]) {
      let last = 0;
      for (const diff of Object.keys(KD.difficulty)) {
        const p = KD.plan(key, diff, n);
        const total = KD.sum(p, "score");
        assert(total > last);
        last = total;
        assert(KD.sum(p, "minutes") >= 20 && KD.sum(p, "minutes") <= 30);
        assert.deepEqual(
          [...new Set(p.flatMap((d) => d.indices))],
          Array.from({ length: n }, (_, i) => i),
        );
        p.forEach((d, i) => {
          assert(!i || d.kdot > p[i - 1].kdot);
          assert(!i || d.score >= p[i - 1].score);
          assert.equal(
            d.score,
            d.weights.reduce((a, b) => a + b, 0),
          );
          assert(d.kdot >= 4 ? d.score >= 4 && d.score <= 6 : d.score >= 2 && d.score <= 3);
        });
      }
    }
  }
  const status = await handler({ httpMethod: "GET" });
  assert.deepEqual(JSON.parse(status.body), { hasApiKey: true, model: "gemini-helium" });
  for (const quality of [undefined, "economy"]) {
    input.quality = quality;
    content = { elements: draft.elements };
    const r = await post("suggest");
    assert.equal(r.statusCode, 200);
    assert.equal(JSON.parse(r.body).result.elements[0], input.elements[0]);
    assert.equal(options.headers["x-goog-api-key"], mockKey);

    assert.equal(request.generationConfig.responseFormat.text.mimeType, "APPLICATION_JSON");
    content = { ...draft, items: questions };
    assert.equal((await post("draft")).statusCode, 200);
    for (let index = 0; index < 2; index++) {
      content = scores[index];
      assert.equal((await post("score", { draft, index })).statusCode, 200);
    }
    content = { strength: "검토 완료", notes: [] };
    assert.equal((await post("review", { set: draft })).statusCode, 200);
    content = {};
    assert.equal((await post("draft")).statusCode, 502);
  }
  const before = calls;
  for (const action of ["suggest", "draft", "score", "review"]) {
    for (const override of [{ quality: "standard" }, { quality: "bogus" }, { model: "gemini-other" }]) {
      assert.equal((await post(action, { ...override, draft, index: 0, set: draft })).statusCode, 400);
    }
  }
  assert.equal(calls, before);
  delete process.env.GEMINI_API_KEY;
  assert.equal((await post("draft")).statusCode, 503);
  console.log("PASS · 611개 교육과정 연결, 36개 설계 조합, Helium 전용 요청 및 다른 모델 차단 검증");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
