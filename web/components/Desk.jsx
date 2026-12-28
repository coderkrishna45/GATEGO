import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Sun, LockKeyhole, MessagesSquare, NotebookPen, Timer } from 'lucide-react';
import { formatPercent } from '../lib/format';
import ValleyScene from './ValleyScene';
import practice from '../assets/books.webp';
import labs from '../assets/flask.webp';
import mock from '../assets/watch.webp';
import progress from '../assets/plant.webp';

const apps = [
  [practice, 'Question bank', '/practice', '3 sample questions'],
  [labs, 'Concept labs', '/lab', '5 interactive labs'],
  [mock, 'Mock tests', '/mock', 'Timed practice'],
  [progress, 'Progress', '/analytics', 'Accuracy & review'],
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
      <section className="desk-hero">
        <div className="desk-intro">
          <div className="desk-date">
            <Sun size={21} />
            {date}
          </div>
          <h1>
            {user ? (
              <>
                Welcome, <br />
                {user.name.split(' ')[0]}
              </>
            ) : (
              <>
                GATE CS <br />
                study desk
              </>
            )}
          </h1>
          <p>
            {user
              ? 'Pick up your GATE CS study plan or warm up with a few practice questions.'
              : 'Practice past questions, explore concepts in labs, and prepare for GATE at your own pace.'}
          </p>
          <div className="desk-actions">
            <Link
              className="btn btn-primary"
              to={running ? '/test/' + running._id : user ? '/study' : '/samples'}
            >
              {running ? 'Resume test' : user ? 'Open study plan' : 'Try sample questions'}
              <ArrowRight size={18} />
            </Link>
            <Link className="btn" to={user ? '/practice' : '/register'}>
              {user ? 'Practice' : 'Create account'}
            </Link>
          </div>
        </div>
        <ValleyScene />
      </section>
      <nav aria-label="Study tools" className="study-tools">
        <h2 className="desk-heading">Study tools</h2>
        <div className="tool-cards">
          {apps.map(([icon, title, path, caption], i) => {
            const locked = !user && i > 1;
            return (
              <Link
                key={path}
                to={!user && i === 0 ? '/samples' : path}
                title={locked ? 'Sign in for ' + title : title}
              >
                <img src={icon} alt="" />
                <div>
                  <h3>{title}</h3>
                  <small>{captions?.[i] || caption}</small>
                </div>
                {locked ? <LockKeyhole size={16} aria-label="Sign in required" /> : <ArrowRight size={18} />}
              </Link>
            );
          })}
        </div>
      </nav>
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
    </>
  );
}
