import { NavLink, Link, useLocation } from 'react-router-dom';
import { BookOpen, CircleUserRound } from 'lucide-react';
import { useAuth } from './Auth';

export default function Header() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (/^\/test\/[^/]+\/?$/.test(pathname)) return null;
  return (
    <header className="topbar">
      <Link to="/" className="brand">
        <span className="brand-mark">
          <BookOpen size={19} />
        </span>
        GATEGO
      </Link>
      <nav className="nav">
        {user ? (
          <>
            <NavLink to="/" end>
              Today
            </NavLink>
            <NavLink to="/practice">Practice</NavLink>
            <NavLink to="/lab">Labs</NavLink>
            <NavLink to="/mock">Mocks</NavLink>
            <NavLink to="/analytics">Progress</NavLink>
          </>
        ) : (
          <>
            <NavLink to="/samples">Browse questions</NavLink>
            <NavLink to="/login">Sign in</NavLink>
          </>
        )}
      </nav>
      {user && (
        <div className="account">
          {user.role === 'ADMIN' && <NavLink to="/admin">Admin</NavLink>}
          <Link to="/profile" aria-label="Profile and history">
            <CircleUserRound size={25} />
          </Link>
        </div>
      )}
    </header>
  );
}
