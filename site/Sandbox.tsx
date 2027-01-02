// SPDX-License-Identifier: MPL-2.0
import { useState } from 'react';
import {
  ArrowCounterClockwise,
  Check,
  FileImage,
  FilePdf,
  FileText,
  MagnifyingGlass,
  PencilSimple,
  X,
} from '@phosphor-icons/react';

const sample = [
  { name: '白桦林', note: '日出前的原片，还没调色' },
  { name: 'DSC_0827.jpg', note: '日出时，山顶那间红屋子' },
  { name: '路线图.pdf', note: '北门路线，含三个观景点' },
  { name: '清单.txt', note: '' },
];

export function Sandbox() {
  const [rows, setRows] = useState(sample);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState('');
  const [draft, setDraft] = useState('');
  const [message, setMessage] = useState('');
  const key = query.trim().toLowerCase();
  const matches = rows.filter((r) => [r.name, r.note].some((t) => t.toLowerCase().includes(key)));
  const search = (value: string) => {
    setEditing('');
    setQuery(value);
    setMessage('');
  };
  function save() {
    setRows(rows.map((r) => (r.name === editing ? { ...r, note: draft.trim() } : r)));
    setMessage('已更新 ' + editing);
    setEditing('');
    setQuery('');
  }
  return (
    <section id="try" className="section wrap sandbox">
      <div>
        <h2>
          忘了文件名，
          <br />
          还记得那次日出？
        </h2>
        <p>
          试着搜「日出」，找出那天拍的照片。
          <br />
          点开任意一行，给它换一句备注。
        </p>
        <button className="more" onClick={() => search('日出')}>
          <MagnifyingGlass size={19} /> 搜索「日出」
        </button>
      </div>
      <div className="example">
        <div className="toolbar">
          <b>
            <img src="folio.webp" width="38" alt="" />
            山野手记
          </b>
          <label>
            <MagnifyingGlass size={19} />
            <input
              type="text"
              placeholder="搜索名称或备注"
              aria-label="搜索名称或备注"
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && search('')}
            />
            {query && (
              <button aria-label="清除搜索" onClick={() => search('')}>
                <X />
              </button>
            )}
          </label>
        </div>
        <div className="row headings">
          <span>名称</span>
          <span>备注</span>
        </div>
        <div className="rows">
          {matches.map(({ name, note }) => {
            const file = (
              <span className="file">
                {name.endsWith('pdf') ? (
                  <FilePdf color="#f36058" />
                ) : name.endsWith('jpg') ? (
                  <FileImage color="#439769" />
                ) : name.endsWith('txt') ? (
                  <FileText color="#6389ba" />
                ) : (
                  <img src="folio.webp" width="24" alt="" />
                )}
                <span>{name}</span>
              </span>
            );
            return editing === name ? (
              <form
                key={name}
                className="row edit"
                onSubmit={(e) => {
                  e.preventDefault();
                  save();
                }}
              >
                {file}
                <input
                  autoFocus
                  enterKeyHint="done"
                  maxLength={80}
                  aria-label={'编辑' + name + '备注'}
                  placeholder="写一句备注"
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setEditing('');
                  }}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <button aria-label="保存备注">
                  <Check weight="bold" />
                </button>
                <button type="button" aria-label="取消编辑" onClick={() => setEditing('')}>
                  <X />
                </button>
              </form>
            ) : (
              <button
                key={name}
                className="row entry"
                onClick={() => {
                  setEditing(name);
                  setDraft(note);
                  setMessage('');
                }}
              >
                {file}
                {note ? <span>{note}</span> : <span className="empty">添加备注</span>}
                <PencilSimple size={18} />
              </button>
            );
          })}
          {!matches.length && (
            <div className="empty-state">
              没找到匹配项。
              <button className="more" onClick={() => search('')}>
                查看全部
              </button>
            </div>
          )}
        </div>
        <div className="status">
          <span role="status">
            {editing
              ? '正在编辑 ' + editing
              : message || (key ? matches.length + ' 个匹配项' : '网页示例 · 刷新后重置')}
          </span>
          <button
            onClick={() => {
              setRows(sample);
              search('');
            }}
          >
            <ArrowCounterClockwise size={16} />
            重置示例
          </button>
        </div>
      </div>
    </section>
  );
}
