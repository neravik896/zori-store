import Link from "next/link";
export default function NotFound() {
  return (
    <main className="empty min-h-screen">
      <b className="wordmark">
        ZORI <i>STORE</i>
      </b>
      <h1>404</h1>
      <p>Такої сторінки немає.</p>
      <Link className="btn" href="/catalog">
        Перейти до каталогу
      </Link>
    </main>
  );
}
