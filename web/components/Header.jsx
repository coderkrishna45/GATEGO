import { useEffect, useRef, useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, Bookmark, ChevronRight, History, Moon, Search, Sun, Sunrise } from 'lucide-react';
import { useAuth } from './Auth';
import Dialog from './Dialog';
import logo from '../assets/gatego.svg';
import { api } from '../lib/api';

const pages = [
  ['Today', '/'],
  ['Study', '/study'],
  ['Practice', '/practice'],
  ['Labs', '/lab'],
  ['Mocks', '/mock'],
  ['Progress', '/analytics'],
];
const themes = { light: ['dark', Moon], dark: ['warm', Sunrise], warm: ['light', Sun] };

function QuickSearch({ close, user }) {
  const input = useRef(null);
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [active, setActive] = useState(0);
  const [examples, setExamples] = useState([]);
  const [error, setError] = useState('');
  const term = value.trim().toLowerCase();
  useEffect(() => {
    input.current.focus();
    if (!user)
      api('/api/v1/samples')
        .then(({ data }) => setExamples(data))
        .catch((e) => setError(e.message));
  }, [user]);
  const entries = [
    ...(user
      ? [
          ...pages,
          ['Syllabus & references', '/study?tab=syllabus'],
          ['Study materials · EPUB & Markdown library', '/study?tab=materials'],
          ['AI examiner', '/study?tab=coach'],
          ['Workshops', '/study?tab=workshops'],
          ['Notebook', '/study?tab=notes'],
          ['Mistakes', '/study?tab=mistakes'],
          ['Generated sprint', '/mock?mode=SPRINT'],
          ['Saved questions', '/practice?status=SAVED'],
          ['Profile & history', '/profile'],
        ]
      : [
          ['Study desk', '/'],
          ['Sample questions', '/samples'],
          ['Sign in', '/login'],
          ['Create account', '/register'],
        ]),
    ['CPU scheduling · FCFS', '/lab?mode=cpu'],
    ['DBMS · Transaction order', '/lab?mode=db'],
    ['Cache · FIFO and LRU', '/lab?mode=cache'],
    ['Algorithms · Recursion trees', '/lab?mode=algo'],
    ['Networks · Packet pipelines', '/lab?mode=network'],
    ...examples.map((q) => [q.subject + ' · ' + q.topic, '/samples/' + q.id, q.text]),
  ].filter(([label, , content]) => (label + ' ' + (content || '')).toLowerCase().includes(term));
  if (user && term)
    entries.unshift([
      'Search question bank for “' + value.trim() + '”',
      '/practice?' + new URLSearchParams({ search: value.trim() }),
    ]);
  function move(event) {
    if (!entries.length || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const index = (active + (event.key === 'ArrowDown' ? 1 : -1) + entries.length) % entries.length;
    setActive(index);
    document.getElementById('hit-' + index)?.scrollIntoView({ block: 'nearest' });
  }
  return (
    <Dialog title="Search GATEGO" close={close}>
      <form
        className="quick-search"
        onSubmit={(e) => {
          e.preventDefault();
          if (entries.length) {
            navigate(entries[active][1]);
            close();
          }
        }}
      >
        <input
          ref={input}
          type="search"
          value={value}
          maxLength={120}
          onKeyDown={move}
          onChange={(e) => {
            setValue(e.target.value);
            setActive(0);
          }}
          aria-label="Search GATEGO"
          placeholder="Questions, labs and pages"
        />
        <div>
          {entries.map(([label, path], i) => (
            <Link key={path} id={'hit-' + i} aria-current={active === i} to={path} onClick={close}>
              {label}
              <ChevronRight size={16} />
            </Link>
          ))}
          {error && <p role="alert">{error}</p>}
          {!entries.length && <p>No results. Try a subject or lab name.</p>}
        </div>
      </form>
    </Dialog>
  );
}

export default function Header() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [search, setSearch] = useState(false);
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  const [next, ThemeIcon] = themes[theme];
  const exam = /^\/test\/[^/]+\/?$/.test(pathname);
  useEffect(() => {
    setSearch(false);
    window.scrollTo(0, 0);
    if (exam) return;
    function shortcut(e) {
      if (
        document.querySelector('dialog[open]') ||
        e.target.closest('input,select,textarea,[contenteditable]')
      )
        return;
      if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'k')) {
        e.preventDefault();
        setSearch(true);
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [pathname, exam]);
  if (exam) return null;
  return (
    <>
      <header className={pathname === '/' ? 'topbar' : 'topbar interior-bar'}>
        <div className="bar-inner">
          <Link to="/" className="brand">
            <img src={logo} width="36" height="36" alt="" />
            GATEGO
          </Link>
          {user && pathname !== '/' && (
            <nav aria-label="Main" className="nav">
              {pages.map(([label, path]) => (
                <NavLink key={path} to={path} end={path === '/'}>
                  {label}
                </NavLink>
              ))}
            </nav>
          )}
          <button className="search-global" aria-label="Search everything" onClick={() => setSearch(true)}>
            <Search size={17} />
            <span>Search everything</span>
            <kbd>/</kbd>
          </button>
          <div className="account">
            {user ? (
              <>
                {pathname === '/' && (
                  <Link className="history-link" to="/profile">
                    <History size={17} />
                    History
                  </Link>
                )}
                <Link to="/practice?status=SAVED" aria-label="Saved questions">
                  <Bookmark size={17} />
                  <span>Saved</span>
                </Link>
                {user.role === 'ADMIN' && <NavLink to="/admin">Admin</NavLink>}
              </>
            ) : (
              <Link className="browse" to="/samples">
                <BookOpen size={17} />
                Browse questions
              </Link>
            )}
            <button
              className="theme"
              title={'Switch to ' + next + ' theme'}
              aria-label={'Switch to ' + next + ' theme'}
              onClick={() => {
                document.documentElement.dataset.theme = next;
                setTheme(next);
                localStorage.setItem('gatego-theme', next);
              }}
            >
              <ThemeIcon size={19} />
            </button>
            {user ? (
              <Link className="avatar" to="/profile" aria-label="Profile and history">
                {user.name.slice(0, 1).toUpperCase()}
              </Link>
            ) : (
              !/^\/(login|register|recover)\/?$/.test(pathname) && (
                <Link className="btn btn-primary" to="/login">
                  Sign in
                </Link>
              )
            )}
          </div>
        </div>
      </header>
      {search && <QuickSearch user={user} close={() => setSearch(false)} />}
    </>
  );
}
