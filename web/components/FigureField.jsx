import { useId, useRef, useState } from 'react';
import { api } from '../lib/api';
import { FigureImages } from './FigureImages';

const accepted = 'image/png,image/jpeg,image/webp';

export default function FigureField({ label, name, initial = '', multiple = false }) {
  const id = useId();
  const picker = useRef(null);
  const uploading = useRef(false);
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function upload(file) {
    if (!file || uploading.current) return;
    setError('');
    if (file.size > 5 * 1024 * 1024) {
      setError('Choose an image up to 5 MB');
      return;
    }
    uploading.current = true;
    setBusy(true);
    try {
      const body = new FormData();
      body.append('image', file);
      const { url } = await api('/api/v1/admin/upload-image', { method: 'POST', body });
      setValue((current) => multiple ? [...new Set([...current.trim().split(/\s+/).filter(Boolean), url])].join(' ') : url);
    } catch (error) {
      setError(error.message);
    } finally {
      uploading.current = false;
      setBusy(false);
    }
  }

  function paste(event) {
    const file = [...event.clipboardData.files].find((item) => item.type.startsWith('image/'))
      ?? [...event.clipboardData.items].find((item) => item.type.startsWith('image/'))?.getAsFile();
    if (!file) return;
    event.preventDefault();
    upload(file);
  }

  return <div className="field figure-field" onPaste={paste} onDragOver={(event) => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  }} onDrop={(event) => {
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    upload(event.dataTransfer.files[0]);
  }}>
    <label htmlFor={id}>{label}</label>
    <div className="figure-input">
      <input id={id} name={name} value={value} onChange={(event) => setValue(event.target.value)} aria-describedby={id + '-hint'} />
      <button type="button" className="btn" disabled={busy} onClick={() => picker.current.click()}>{busy ? 'Uploading…' : 'Upload image'}</button>
      <input ref={picker} type="file" accept={accepted} hidden onChange={(event) => {
        upload(event.target.files[0]);
        event.target.value = '';
      }} />
    </div>
    <small id={id + '-hint'} className="meta">Paste a screenshot or drop an image here.</small>
    {busy && <input type="hidden" name="uploadPending" value="1" />}
    {error && <small className="error" role="alert">{error}</small>}
    <FigureImages content={{ image_urls: value.trim().split(/\s+/).filter((url) => /^(https?:\/\/\S+|\/uploads\/figures\/\S+\.(png|jpg|webp))$/.test(url)) }} />
  </div>;
}
