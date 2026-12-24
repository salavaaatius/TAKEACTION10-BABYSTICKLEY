import {
  Award,
  Dumbbell,
  BookOpen,
  Target,
  MessagesSquare,
  LockKeyhole,
} from "lucide-react";
import { rows } from "@/server/db";
import { dayXP, directions, experience, levelXP } from "@/lib/experience.mjs";

const icons = {
  body: Dumbbell,
  mind: BookOpen,
  discipline: Target,
  connection: MessagesSquare,
};

export async function Experience({ uid }: { uid: string }) {
  const counts = await rows<{ direction: keyof typeof directions; n: number }>(
    "select direction, count(*)::int as n from earned_days where uid=$1 group by direction",
    [uid],
  );
  const { skills, awards, total, level, within } = experience(
    Object.fromEntries(counts.map(({ direction, n }) => [direction, n])),
  );
  return (
    <section className="panel pad growth" aria-label="Личный прогресс">
      <div className="between">
        <h2>Уровень {level}</h2>
        <strong>{total} XP</strong>
      </div>
      <progress max={levelXP} value={within} aria-label="Опыт на уровне" />
      <small>
        До уровня {level + 1} осталось {levelXP - within} XP
      </small>
      <div className="skills">
        {skills.map(({ id, label, xp }) => {
          const Icon = icons[id as keyof typeof icons];
          return (
            <div key={id}>
              <Icon size={20} aria-hidden />
              {label}
              <b>{xp} XP</b>
            </div>
          );
        })}
      </div>
      <h3>
        Достижения · {awards.filter((a) => a.earned).length} из {awards.length}
      </h3>
      <ul className="awards">
        {awards.map(({ title, hint, earned }) => (
          <li key={title} className={earned ? "earned" : ""}>
            {earned ? (
              <Award size={20} aria-label="Получено" />
            ) : (
              <LockKeyhole size={16} aria-label="Ещё закрыто" />
            )}
            <div>
              <b>{title}</b>
              <small>{hint}</small>
            </div>
          </li>
        ))}
      </ul>
      <p className="muted">
        Первая отметка за сутки по UTC приносит {dayXP} XP. Опыт из архива
        сохраняется. <a href="/rules#xp">Правила</a>
      </p>
    </section>
  );
}
