export const directions = {
  body: "Форма",
  mind: "Знания",
  discipline: "Дисциплина",
  connection: "Общение",
};
export const dayXP = 10;
export const levelXP = 100;

/** @param {Partial<Record<keyof typeof directions, number>>} counts */
export function experience(counts) {
  const skills = Object.entries(directions).map(([id, label]) => ({
    id,
    label,
    xp: (counts[/** @type {keyof typeof directions} */ (id)] ?? 0) * dayXP,
  }));
  const total = skills.reduce((sum, skill) => sum + skill.xp, 0);
  const active = skills.filter((skill) => skill.xp > 0).length;
  const awards = [
    { title: "Первый шаг", hint: "1 день", earned: total >= dayXP },
    { title: "Своя высота", hint: "7 дней", earned: total >= 7 * dayXP },
    { title: "Кругозор", hint: "2 направления", earned: active >= 2 },
    { title: "Экспедиция", hint: "30 дней", earned: total >= 30 * dayXP },
  ];
  return {
    skills,
    awards,
    total,
    level: 1 + Math.floor(total / levelXP),
    within: total % levelXP,
  };
}
