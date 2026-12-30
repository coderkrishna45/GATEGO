import { openDB } from 'idb';

let database;
function library() {
  if (!globalThis.indexedDB) throw Error('Allow site storage in this browser to use your library.');
  return (database ??= openDB('gatego-materials', 1, {
    upgrade(db) {
      db.createObjectStore('books').createIndex('owner', 'owner');
      db.createObjectStore('files');
    },
    terminated() {
      database = null;
    },
  }).catch((error) => {
    database = null;
    throw error;
  }));
}

export async function listMaterials(owner) {
  const db = await library();
  const books = await db.getAllFromIndex('books', 'owner', owner);
  return books.sort((a, b) => b.updated - a.updated);
}

export async function storeMaterial(book, file) {
  const db = await library();
  const tx = db.transaction(['books', 'files'], 'readwrite');
  const key = [book.owner, book.id];
  try {
    await Promise.all([
      tx.objectStore('books').add(book, key),
      tx.objectStore('files').add(file, key),
      tx.done,
    ]);
  } catch (error) {
    if (error.name === 'ConstraintError') throw Error('Already in your library.');
    throw error;
  }
  return book;
}

export async function getBook(owner, id) {
  const book = await (await library()).get('books', [owner, id]);
  if (!book) throw Error('This item is unavailable in your local library.');
  return book;
}

export async function getFile(owner, id) {
  const file = await (await library()).get('files', [owner, id]);
  if (!file) throw Error('This file is unavailable in this browser. Import it again.');
  return file;
}

export async function updateMaterial(owner, id, changes) {
  const tx = (await library()).transaction('books', 'readwrite');
  const key = [owner, id];
  const book = await tx.store.get(key);
  // A reader left open in another tab must not resurrect a removed book.
  if (!book) throw Error('This item has been removed.');
  await Promise.all([tx.store.put({ ...book, ...changes, updated: Date.now() }, key), tx.done]);
}

export async function removeMaterial(owner, id) {
  const tx = (await library()).transaction(['books', 'files'], 'readwrite');
  const key = [owner, id];
  await Promise.all([tx.objectStore('books').delete(key), tx.objectStore('files').delete(key), tx.done]);
}

export async function clearMaterials(owner, deleteFiles) {
  const tx = (await library()).transaction(['books', 'files'], 'readwrite');
  const books = tx.objectStore('books');
  const items = await books.index('owner').getAll(owner);
  const writes = items.flatMap((item) => {
    const key = [owner, item.id];
    return deleteFiles
      ? [books.delete(key), tx.objectStore('files').delete(key)]
      : [books.put({ ...item, done: [], last: 0 }, key)];
  });
  await Promise.all([...writes, tx.done]);
}
