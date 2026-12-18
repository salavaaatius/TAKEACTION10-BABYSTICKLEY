"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="narrow panel">
      <h2>Страница временно недоступна</h2>
      <p>Проверьте соединение и повторите попытку.</p>
      <button className="btn" onClick={reset}>
        Повторить
      </button>
    </div>
  );
}
