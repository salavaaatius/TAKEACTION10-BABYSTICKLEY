/** @param {number} done @param {number} days */
export function percent(done, days) {
  return Math.min(100, Math.floor((done * 100) / days));
}
/** @param {number} day @param {number} today @param {number} first @param {boolean} done */
export function status(day, today, first, done) {
  if (day < first) return "До вступления";
  if (done) return "Выполнено";
  if (day === today) return "Сегодня";
  return day < today ? "Пропущено" : "Впереди";
}
/** @param {string} zone */
export function hasZone(zone) {
  try {
    new Intl.DateTimeFormat("ru", { timeZone: zone });
    return !/^[+-]/.test(zone);
  } catch {
    return false;
  }
}
/** @param {number} value */
export function daysLabel(value) {
  if (value % 100 >= 11 && value % 100 <= 14) return "дней";
  return value % 10 === 1
    ? "день"
    : value % 10 >= 2 && value % 10 <= 4
      ? "дня"
      : "дней";
}
