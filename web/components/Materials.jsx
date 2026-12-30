import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Download, Ellipsis, FileText, Laptop, Plus, Trash2, Upload } from 'lucide-react';
import { useAuth } from './Auth';
import Dialog from './Dialog';
import MaterialReader from './MaterialReader';
import { addMaterial, readMaterial } from '../lib/materials';
import { getBook, getFile, listMaterials, removeMaterial, updateMaterial } from '../lib/material-store';
import '../app/materials.css';

const route = '/study?tab=materials';

function message(error) {
  if (error.name === 'QuotaExceededError') return 'Browser storage is full. Free some space and retry.';
  if (error instanceof DOMException) return 'Check that this browser allows site storage and try again.';
  return error.message;
}

function Manage({ book, close, refresh }) {
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState('');
  const { owner, id } = book;

  async function save(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      if (removing) await removeMaterial(owner, id);
      else
        await updateMaterial(owner, id, {
          title: data.get('title').trim() || book.title,
          subject: data.get('subject').trim(),
        });
      await refresh();
      close();
    } catch (error) {
      setError(message(error));
    }
  }

  async function download() {
    try {
      const file = await getFile(owner, id);
      const link = document.createElement('a');
      link.download = book.name;
      link.href = URL.createObjectURL(file);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (error) {
      setError(message(error));
    }
  }

  return (
    <Dialog title={removing ? 'Remove material?' : 'Manage material'} close={close}>
      <form className="stack" onSubmit={save}>
        {removing ? (
          <>
            <p>
              Remove “{book.title}” and its reading progress from this browser? Your original file stays on
              your device.
            </p>
            <div className="actions">
              <button className="btn btn-danger">Remove from library</button>
              <button type="button" className="btn" onClick={() => setRemoving(false)}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <small>
              {book.name} · {Math.ceil(book.size / 1024).toLocaleString()} KB
            </small>
            <label className="field">
              Title
              <input name="title" required maxLength={300} defaultValue={book.title} />
            </label>
            <label className="field">
              Subject
              <input
                name="subject"
                maxLength={80}
                placeholder="e.g. Computer Networks"
                defaultValue={book.subject}
              />
            </label>
            <div className="actions">
              <button className="btn btn-primary">Save</button>
              <button type="button" className="btn" onClick={download}>
                <Download size={16} /> Download original
              </button>
              <button type="button" className="btn" onClick={() => setRemoving(true)}>
                <Trash2 size={16} /> Remove
              </button>
            </div>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
    </Dialog>
  );
}

function Shelf({ owner, books, refresh }) {
  const input = useRef();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [manage, setManage] = useState(null);
  const [drag, setDrag] = useState(false);
  const [status, setStatus] = useState('');
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const results = books.filter(
    (b) =>
      (!kind || b.kind === kind) &&
      [b.title, b.author, b.subject, b.name].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  );

  async function add(files) {
    if (busy || !files.length) return;
    setBusy(true);
    setErrors([]);
    const failures = [];
    let added = 0;
    for (const file of files) {
      setStatus('Importing ' + file.name + '…');
      try {
        await addMaterial(owner, file);
        added++;
      } catch (error) {
        failures.push(file.name + ' — ' + message(error));
      }
    }
    if (added) {
      setQuery('');
      setKind('');
      navigator.storage?.persist?.().catch(() => {});
      await refresh();
    }
    setStatus(added ? 'Added ' + added + (added === 1 ? ' item.' : ' items.') : '');
    setErrors(failures);
    setBusy(false);
  }

  return (
    <section
      className={'stack materials' + (drag ? ' is-dragging' : '')}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        add([...e.dataTransfer.files]);
      }}
    >
      <div className="split">
        <h2>My library</h2>
        <button className="btn btn-primary" disabled={busy} onClick={() => input.current.click()}>
          <Plus size={17} /> Add material
        </button>
        <input
          hidden
          ref={input}
          type="file"
          multiple
          accept=".epub,.md"
          aria-label="Study files"
          onChange={(e) => {
            add([...e.target.files]);
            e.target.value = '';
          }}
        />
      </div>
      {!books.length ? (
        <button className="material-drop" disabled={busy} onClick={() => input.current.click()}>
          <Upload size={26} />
          <strong>Drop books and notes here or choose files</strong>
          <span>DRM-free EPUB up to 90 MB · Markdown (.md) up to 8 MB</span>
        </button>
      ) : (
        <div className="material-filters">
          <input
            type="search"
            aria-label="Search library"
            placeholder="Search library"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select aria-label="Filter library" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">All formats</option>
            <option value="epub">EPUB books</option>
            <option value="md">Markdown notes</option>
          </select>
        </div>
      )}
      {status && (
        <p role="status" className="meta">
          {status}
        </p>
      )}
      {errors.length > 0 && (
        <div role="alert" className="error">
          {errors.map((error, i) => (
            <p key={i}>{error}</p>
          ))}
        </div>
      )}
      {books.length > 0 && !results.length && <p>No matching materials. Try another title or format.</p>}
      <div className="material-grid">
        {results.map((book) => (
          <div className="card material-card" key={book.id}>
            <Link to={route + '#' + book.id} aria-label={'Read ' + book.title}>
              {book.cover ? (
                <img className="material-cover" src={book.cover} alt="" />
              ) : (
                <span className={'material-cover ' + book.kind}>
                  {book.kind === 'md' ? <FileText /> : <BookOpen />}
                  {book.kind.toUpperCase()}
                </span>
              )}
              <div>
                <small>
                  {book.kind === 'md' ? 'Markdown' : 'EPUB'}
                  {book.subject && ' · ' + book.subject}
                </small>
                <h3>{book.title}</h3>
                {book.author && <small>{book.author}</small>}
                <progress max={book.count} value={book.done.length} aria-label="Sections complete" />
                <small>
                  {book.done.length} of {book.count} complete
                </small>
              </div>
            </Link>
            <button className="btn" aria-label={'Manage ' + book.title} onClick={() => setManage(book)}>
              <Ellipsis size={18} />
            </button>
          </div>
        ))}
      </div>
      <p className="meta material-local">
        <Laptop size={17} /> Stored in this browser for your account. Files don’t sync across devices. Keep
        the originals in case site data is cleared.
      </p>
      {manage && <Manage book={manage} close={() => setManage(null)} refresh={refresh} />}
    </section>
  );
}

export default function Materials({ bookId }) {
  const { user } = useAuth();
  const [books, setBooks] = useState(null);
  const [reader, setReader] = useState(null);
  const [error, setError] = useState('');

  async function refresh() {
    try {
      if (bookId) {
        const book = await getBook(user.id, bookId);
        const content = await readMaterial(await getFile(user.id, bookId));
        setReader({ book, content });
      } else setBooks(await listMaterials(user.id));
    } catch (error) {
      setError(message(error));
    }
  }
  useEffect(() => {
    refresh();
  }, [user.id, bookId]);

  if (error)
    return (
      <p role="alert">
        {error}{' '}
        <Link to={route} replace>
          {bookId ? 'Return to library' : 'Retry'}
        </Link>
      </p>
    );
  if (reader) return <MaterialReader {...reader} />;
  if (!books) return <p>Opening library…</p>;
  return <Shelf owner={user.id} books={books} refresh={refresh} />;
}
