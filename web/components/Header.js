import Link from 'next/link';

export default function Header() {
  return (
    <header className="topbar">
      <Link href="/" className="brand">GATEGO</Link>
      <nav className="nav">
        <Link href="/">Practice</Link>
        <Link href="/admin">Admin</Link>
      </nav>
    </header>
  );
}
