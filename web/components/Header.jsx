import { NavLink, Link } from 'react-router-dom';
import { BookOpen, LogOut } from 'lucide-react';
import { useAuth } from './Auth';

export default function Header() {
  const { user, signOut } = useAuth();
  return (
    <header className="topbar">
      <Link to="/" className="brand"><span className="brand-mark"><BookOpen size={19} aria-hidden="true" /></span>GATEGO</Link>
      <nav className="nav">
        {user ? <>
          <NavLink to="/practice">Practice Bank</NavLink>
          <NavLink to="/" end>Mock Tests</NavLink>
          <NavLink to="/analytics">Progress</NavLink>
          <NavLink to="/profile">Profile</NavLink>
          {user.role === 'ADMIN' && <NavLink to="/admin">Admin</NavLink>}
          <button className="btn gap-2" onClick={signOut}><LogOut size={15} aria-hidden="true" />Sign out</button>
        </> : <NavLink to="/login">Sign in</NavLink>}
      </nav>
    </header>
  );
}
