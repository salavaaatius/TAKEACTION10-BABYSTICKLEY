"use client";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  X,
  ArrowUpRight,
  Check,
  Plus,
  LoaderCircle,
  LogOut,
  ChevronRight,
  Flag,
  Camera,
} from "lucide-react";
import { daysLabel } from "@/lib/rules.mjs";
import { directions } from "@/lib/experience.mjs";

type Fields = Record<string, unknown>;
type Result = { error?: string; message?: string; url?: string; code?: string };
async function send(path: string, body: Fields) {
  const res = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const out: Result = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (path === "actions")
      throw Error(out.error || "Не удалось выполнить действие.");
    if (out.code === "EMAIL_NOT_VERIFIED")
      throw Error("Сначала подтвердите почту. Проверьте новое письмо.");
    if (res.status === 429)
      throw Error("Слишком много попыток. Попробуйте через минуту.");
    throw Error(
      path === "auth/sign-in/email"
        ? "Не удалось войти. Проверьте почту и пароль."
        : path === "auth/reset-password"
          ? "Ссылка недействительна. Запросите новую."
          : "Не удалось выполнить запрос. Проверьте данные и повторите попытку.",
    );
  }
  return out;
}
export function Modal({
  label,
  heading,
  children,
  variant = "btn",
  title,
}: {
  label: ReactNode;
  heading: string;
  children: ReactNode;
  variant?: string;
  title?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className={variant}
        aria-label={title}
        title={title}
        onClick={() => ref.current?.showModal()}
      >
        {label}
      </button>
      <dialog
        ref={ref}
        aria-label={heading}
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
      >
        <div className="dialogBody">
          <div className="between">
            <h2>{heading}</h2>
            <button
              type="button"
              className="icon"
              aria-label="Закрыть"
              onClick={() => ref.current?.close()}
            >
              <X />
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}
async function payload(form: HTMLFormElement) {
  const values: Fields = {};
  for (const [key, value] of new FormData(form)) {
    if (typeof value === "string") values[key] = value;
    else if (value.size) {
      if (value.size > 3145728)
        throw Error("Максимальный размер файла — 3 МБ.");
      values[key] = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(Error("Не удалось прочитать файл."));
        reader.readAsDataURL(value);
      });
    }
  }
  for (const cb of form.querySelectorAll<HTMLInputElement>(
    "input[type=checkbox]",
  ))
    values[cb.name] = cb.checked;
  return values;
}
export function Action({
  data,
  children,
  submit,
  variant = "btn",
  danger = false,
  inline = false,
}: {
  data: Fields;
  children?: ReactNode;
  submit: ReactNode;
  variant?: string;
  danger?: boolean;
  inline?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function act(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || (danger && !window.confirm("Подтвердить действие?"))) return;
    const form = e.currentTarget;
    setBusy(true);
    setError("");
    try {
      const result = await send("actions", {
        ...data,
        ...(await payload(form)),
      });
      form.closest("dialog")?.close();
      if (data.action === "goal")
        try {
          localStorage.removeItem("ladder-draft");
        } catch {}
      if (result.url) {
        window.location.assign(result.url);
        return;
      }
      form.reset();
      window.dispatchEvent(
        new CustomEvent("notice", { detail: result.message }),
      );
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className={inline ? "inline" : "form"} onSubmit={act}>
      {children}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button type="submit" className={variant} disabled={busy}>
        {busy ? <LoaderCircle className="spin" /> : submit}
      </button>
    </form>
  );
}
export function Notices() {
  const [notice, set] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function show(e: Event) {
      set((e as CustomEvent).detail);
      clearTimeout(timer);
      timer = setTimeout(() => set(""), 3000);
    }
    window.addEventListener("notice", show);
    return () => {
      window.removeEventListener("notice", show);
      clearTimeout(timer);
    };
  }, []);
  return notice ? (
    <div role="status" className="toast">
      <Check size={18} />
      {notice}
    </div>
  ) : null;
}
export function Logout() {
  const [error, set] = useState("");
  return (
    <>
      <button
        className="light btn"
        onClick={async () => {
          try {
            await send("auth/sign-out", {});
            location.assign("/");
          } catch {
            set("Не удалось выйти.");
          }
        }}
      >
        <LogOut size={17} />
        Выйти
      </button>
      {error}
    </>
  );
}
export function Auth({
  mode,
  token,
  local,
  back,
}: {
  mode: string;
  token?: string;
  local: boolean;
  back: string;
}) {
  const [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const register = mode === "register",
    login = mode === "login",
    reset = mode === "reset";
  const next = "?next=" + encodeURIComponent(back);
  async function act(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const fields = await payload(e.currentTarget);
      if (reset) {
        await send("auth/reset-password", {
          token,
          newPassword: fields.password,
        });
        setMessage("Пароль изменён. Войдите с новым паролем.");
      } else if (login) {
        await send("auth/sign-in/email", { ...fields, callbackURL: back });
        location.assign(back);
        return;
      } else if (register) {
        await send("auth/sign-up/email", { ...fields, callbackURL: back });
        setMessage(
          "Проверьте почту. Для нового аккаунта нужна ссылка из письма. Если вы уже зарегистрированы, войдите.",
        );
      } else {
        await send("auth/request-password-reset", {
          ...fields,
          redirectTo: location.origin + "/reset",
        });
        setMessage(
          "Если аккаунт существует, вы получите ссылку для смены пароля.",
        );
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel narrow">
      <h1>
        {register
          ? "Регистрация"
          : login
            ? "Войти"
            : reset
              ? "Новый пароль"
              : "Восстановить доступ"}
      </h1>
      {message ? (
        <p role="status">{message}</p>
      ) : reset && !token ? (
        <p>
          Ссылка истекла. <a href="/forgot">Запросить новую</a>
        </p>
      ) : (
        <form className="form" onSubmit={act}>
          {register && (
            <label>
              Публичное имя
              <input
                name="name"
                required
                maxLength={48}
                pattern=".*\S.*"
                autoComplete="name"
              />
            </label>
          )}
          {!reset && (
            <label>
              Электронная почта
              <input type="email" name="email" required autoComplete="email" />
            </label>
          )}
          {(register || login || reset) && (
            <label>
              Пароль
              <input
                name="password"
                type="password"
                autoComplete={login ? "current-password" : "new-password"}
                placeholder="От 10 символов"
                required
                minLength={10}
                maxLength={128}
              />
            </label>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="btn" disabled={busy}>
            {register
              ? "Создать аккаунт"
              : login
                ? "Войти"
                : reset
                  ? "Сохранить пароль"
                  : "Получить ссылку"}{" "}
            <ArrowUpRight size={18} />
          </button>
          {login && <a href="/forgot">Забыли пароль?</a>}
        </form>
      )}
      {local && !reset && (
        <p className="hint">
          Локальный режим. Письма сохраняются в файле{" "}
          <code>.local/mail.txt</code> в папке проекта.
        </p>
      )}
      <a href={(login ? "/register" : "/login") + next}>
        {login ? "Создать аккаунт" : "Перейти ко входу"}
      </a>
    </section>
  );
}
type Season = {
  id: string;
  title: string;
  days: number;
  zone: string;
  today: number;
};
export function Join({
  signed,
  events,
}: {
  signed: boolean;
  events: Season[];
}) {
  const [draft, set] = useState({
    direction: "discipline" as keyof typeof directions,
    title: "",
    step: "",
    days: "30",
    event: "",
    zone: "UTC",
    images: false,
    voting: true,
  });
  const [preview, review] = useState(false);
  const active = events.find((e) => e.id === draft.event);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("ladder-draft") || "null");
      if (
        saved?.expires > Date.now() &&
        saved.value &&
        (!saved.value.event || events.some((x) => x.id === saved.value.event))
      ) {
        set({
          ...saved.value,
          direction: Object.hasOwn(directions, saved.value.direction)
            ? saved.value.direction
            : "discipline",
        });
        review(signed);
      } else {
        localStorage.removeItem("ladder-draft");
        set((prev) => ({
          ...prev,
          zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }));
      }
    } catch {}
  }, [signed]);
  const back = encodeURIComponent("/join");
  const summary = (
    <div className="preview">
      <Flag size={21} />
      <h3>{draft.title}</h3>
      <p>{draft.step}</p>
      <small>
        {active
          ? "Сейчас день " + active.today + " из " + active.days
          : draft.days +
            " " +
            daysLabel(+draft.days) +
            " с сегодняшнего дня"}{" "}
        · {active?.zone || draft.zone} · {directions[draft.direction]}
      </small>
    </div>
  );
  return (
    <section className="panel narrow">
      <h1>{preview ? "Проверьте цель" : "Новая цель"}</h1>
      {preview ? (
        <>
          {summary}
          <p className="hint">
            Имя, цель, ежедневный шаг и будущие записи будут видны всем. После
            публикации срок фиксируется.
          </p>
          {signed ? (
            <Action
              data={{
                action: "goal",
                ...draft,
                event: active?.id,
                days: active?.days ?? draft.days,
                zone: active?.zone ?? draft.zone,
              }}
              submit={
                <>
                  Опубликовать цель <ArrowUpRight size={18} />
                </>
              }
            />
          ) : (
            <div className="form">
              <a className="btn" href={"/register?next=" + back}>
                Создать аккаунт
              </a>
              <a href={"/login?next=" + back}>Уже есть аккаунт? Войти</a>
            </div>
          )}
          <button className="textBtn" onClick={() => review(false)}>
            Изменить
          </button>
        </>
      ) : (
        <>
          <p className="muted">
            Выберите результат и один шаг, который сможете повторять каждый
            день.
          </p>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!signed)
                try {
                  localStorage.setItem(
                    "ladder-draft",
                    JSON.stringify({
                      value: draft,
                      expires: Date.now() + 3600000,
                    }),
                  );
                } catch {}
              review(true);
            }}
          >
            {events.length > 0 && (
              <label>
                Событие
                <select
                  value={draft.event}
                  onChange={(e) => set({ ...draft, event: e.target.value })}
                >
                  <option value="">Свой срок</option>
                  {events.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title} · день {x.today} из {x.days}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Цель
              <input
                placeholder="Например, прочитать роман в оригинале"
                value={draft.title}
                onChange={(e) => set({ ...draft, title: e.target.value })}
                required
                maxLength={110}
                pattern=".*\S.*"
              />
            </label>
            <label>
              Ежедневный шаг
              <input
                placeholder="Читать по 15 страниц"
                value={draft.step}
                onChange={(e) => set({ ...draft, step: e.target.value })}
                required
                maxLength={160}
                pattern=".*\S.*"
              />
            </label>
            <label>
              Направление развития
              <select
                value={draft.direction}
                onChange={(e) =>
                  set({
                    ...draft,
                    direction: e.target.value as keyof typeof directions,
                  })
                }
              >
                {Object.entries(directions).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {!active && (
              <>
                <label>
                  Срок в днях
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={draft.days}
                    onChange={(e) => set({ ...draft, days: e.target.value })}
                  />
                </label>
                <div className="pills">
                  {[7, 14, 30, 90].map((x) => (
                    <button
                      type="button"
                      key={x}
                      className={+draft.days === x ? "selected" : ""}
                      onClick={() => set({ ...draft, days: String(x) })}
                    >
                      {x} {daysLabel(x)}
                    </button>
                  ))}
                </div>
                <label>
                  Часовой пояс
                  <select
                    value={draft.zone}
                    onChange={(e) => set({ ...draft, zone: e.target.value })}
                  >
                    {[
                      ...new Set([
                        draft.zone,
                        "UTC",
                        ...Intl.supportedValuesOf("timeZone"),
                      ]),
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={draft.voting}
                    onChange={(e) =>
                      set({ ...draft, voting: e.target.checked })
                    }
                  />
                  Участвовать в голосовании
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={draft.images}
                    onChange={(e) =>
                      set({ ...draft, images: e.target.checked })
                    }
                  />
                  Разрешить фото к заметкам
                </label>
              </>
            )}
            <button className="btn">
              Продолжить <ChevronRight size={17} />
            </button>
          </form>
          {!signed && (
            <>
              <p className="hint">
                После нажатия «Продолжить» черновик будет доступен в этом
                браузере в течение часа. После подтверждения почты вернитесь к
                форме, чтобы опубликовать цель.
              </p>
              <a className="textBtn" href="/register">
                Стать наблюдателем без цели
              </a>
            </>
          )}
        </>
      )}
    </section>
  );
}
export function CheckIn({
  id,
  day,
  images,
}: {
  id: string;
  day: number;
  images: boolean;
}) {
  return (
    <Modal
      heading={"Отметка за день " + day}
      label={
        <>
          <Check size={18} />
          Отметиться сегодня
        </>
      }
    >
      <Action
        submit="Подтвердить выполнение"
        data={{ action: "check", id, day }}
      >
        <label>
          Заметка <small>по желанию, видна всем</small>
          <textarea
            name="body"
            placeholder="Что получилось сегодня?"
            maxLength={1200}
          />
        </label>
        {images && (
          <label>
            <span>
              <Camera size={16} /> Фото до 3 МБ
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              name="photo"
            />
          </label>
        )}
      </Action>
    </Modal>
  );
}
export function NewTopic({
  categories,
}: {
  categories: { id: number; title: string }[];
}) {
  return (
    <Modal
      label={
        <>
          <Plus size={18} />
          Новая тема
        </>
      }
      heading="Новая тема"
    >
      <Action data={{ action: "topic" }} submit="Опубликовать">
        <label>
          Категория
          <select name="category">
            {categories.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Заголовок
          <input name="title" required maxLength={130} />
        </label>
        <label>
          Текст
          <textarea name="body" required maxLength={4000} />
        </label>
      </Action>
    </Modal>
  );
}
