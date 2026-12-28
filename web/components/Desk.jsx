import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  LockKeyhole,
  MessagesSquare,
  NotebookPen,
  Timer,
} from 'lucide-react';
import { formatPercent } from '../lib/format';
import practice from '../assets/practice.svg';
import labs from '../assets/labs.svg';
import mock from '../assets/mock.svg';
import progress from '../assets/progress.svg';

const apps = [
  [practice, 'Question bank', '/practice', '3 sample questions', '#346dff'],
  [labs, 'Concept labs', '/lab', '5 interactive labs', '#8c54fa'],
  [mock, 'Mock tests', '/mock', 'Timed practice', '#08ac8d'],
  [progress, 'Progress', '/analytics', 'Accuracy & review', '#ff832f'],
];

export function PageHeading({ index, children, subtitle }) {
  return (
    <div className="page-heading">
      <img src={apps[index][0]} width="54" height="54" alt="" />
      <div>
        <h1>{children}</h1>
        {subtitle && <p className="meta">{subtitle}</p>}
      </div>
    </div>
  );
}

export default function Desk({ user, data }) {
  const date = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const { overall, subjects, lab, running } = data || {};
  const total = subjects?.reduce((sum, s) => sum + s.total, 0);
  const done = subjects?.reduce((sum, s) => sum + s.attempted, 0);
  const captions = data && [
    done + ' / ' + total + ' attempted',
    lab.independent
      ? lab.firstRight + ' / ' + lab.independent + ' first tries correct'
      : '5 interactive labs',
    running ? 'Test in progress' : overall.completed + ' completed',
    overall.accuracy == null ? 'View study stats' : formatPercent(overall.accuracy) + ' accuracy',
  ];
  return (
    <>
      <section className="welcome">
        <div className="date">
          <CalendarDays size={16} />
          {date}
        </div>
        <h1>{user ? 'Welcome, ' + user.name.split(' ')[0] : 'GATE CS study desk'}</h1>
        <p>
          {user
            ? 'GATE CS · Your study plan, revision and practice'
            : 'Plan your week, test ideas in labs and explain your reasoning to an AI examiner.'}
        </p>
        <Link className="glass-action" to={running ? '/test/' + running._id : user ? '/study' : '/samples'}>
          {running ? 'Resume test' : user ? 'Open study plan' : 'Try sample questions'}{' '}
          <ArrowRight size={16} />
        </Link>
      </section>
      <div className="study-shortcuts">
        <Link to={user ? '/study' : '/register'}>
          <CalendarDays size={19} /> {user ? 'This week' : 'Build my study plan'}
        </Link>
        <Link to="/study?tab=coach">
          <MessagesSquare size={19} />
          AI examiner
        </Link>
        <Link to="/study?tab=notes">
          <NotebookPen size={19} />
          Notebook
        </Link>
        <Link to="/mock?mode=SPRINT">
          <Timer size={19} />
          Generated sprint
        </Link>
      </div>
      <nav aria-label="Study tools" className="apps">
        {apps.map(([icon, title, path, caption, color], i) => {
          const locked = !user && i > 1;
          return (
            <Link
              key={path}
              style={{ '--tint': color }}
              to={!user && i === 0 ? '/samples' : path}
              title={locked ? 'Sign in for ' + title : title}
            >
              <img src={icon} alt="" />
              <div>
                <h2>{title}</h2>
                <small className={locked ? 'locked-caption' : undefined}>{captions?.[i] || caption}</small>
                {locked && <small className="sign-in-caption">Sign in to open</small>}
              </div>
              {locked ? <LockKeyhole size={15} aria-label="Sign in required" /> : <ChevronRight size={17} />}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
