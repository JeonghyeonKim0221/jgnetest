// UI와 Netlify 함수가 하나의 설계표를 사용한다.
const KD = (() => {
  const names = ["", "재인·단순 확인", "이해·해석", "해석·분석", "평가·판단", "창안"];
  const verbs = [
    "",
    "찾아 쓰세요",
    "정리하세요",
    "까닭을 분석하세요",
    "근거를 들어 판단하세요",
    "새로운 방안을 제안하세요",
  ];
  const difficulty = { easy: "쉬움", normal: "보통", hard: "어려움", "very-hard": "매우 어려움" };
  const sets = {
    "2-eval": {
      title: "2문항 평가형",
      levels: [2, 4],
      points: [
        [2, 4],
        [2, 5],
        [3, 5],
        [3, 6],
      ],
      minutes: [7, 14],
    },
    "3-analysis": {
      title: "3문항 분석·창안형",
      levels: [1, 3, 5],
      points: [
        [2, 2, 4],
        [2, 3, 4],
        [2, 3, 5],
        [3, 3, 6],
      ],
      minutes: [5, 6, 12],
    },
    "3-eval": {
      title: "3문항 평가·창안형",
      levels: [2, 4, 5],
      points: [
        [2, 4, 4],
        [2, 4, 5],
        [3, 4, 5],
        [3, 5, 6],
      ],
      minutes: [5, 10, 12],
    },
  };
  function plan(type, level, count) {
    const s = sets[type],
      idx = Object.keys(difficulty).indexOf(level);
    if (!Object.hasOwn(sets, type) || idx < 0 || ![2, 3, 4].includes(count))
      throw Error("설계 조건을 확인해 주세요.");
    const n = s.levels.length;
    const mapping =
      n === 2
        ? [[0], Array.from({ length: count - 1 }, (_, i) => i + 1)]
        : count === 2
          ? [[0], [0, 1], [1]]
          : count === 3
            ? [[0], [1], [2]]
            : [[0], [1], [2, 3]];
    return s.levels.map((kdot, i) => {
      const score = s.points[idx][i],
        essay = kdot >= 4;
      const weights = essay ? { 4: [2, 2], 5: [3, 2], 6: [2, 2, 2] }[score] : [score];
      return {
        no: i + 1,
        kdot,
        kind: essay ? "논술형" : "서술형",
        func: names[kdot],
        verb: verbs[kdot],
        score,
        minutes: s.minutes[i],
        weights,
        indices: mapping[i],
      };
    });
  }
  const sum = (a, k) => a.reduce((s, x) => s + x[k], 0);
  return { names, verbs, difficulty, sets, plan, sum };
})();
if (typeof module !== "undefined") module.exports = KD;
