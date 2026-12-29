"use client";
export default function Retry({ reset }: { reset: () => void }) {
  return (
    <main className="empty min-h-screen">
      <h1>Не вдалося завантажити сторінку</h1>
      <button className="btn" onClick={reset}>
        Спробувати ще раз
      </button>
    </main>
  );
}
