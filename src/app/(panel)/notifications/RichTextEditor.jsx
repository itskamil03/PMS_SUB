'use client';
import { useEffect, useImperativeHandle, useRef } from 'react';
import { Box, IconButton, Tooltip, Typography } from '@mui/material';
import { Bold, Braces, Italic, Link2, List, ListOrdered, Redo2, Underline, Undo2 } from 'lucide-react';
import { neutral } from '@/theme/tokens';

const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'UL', 'OL', 'LI', 'A', 'BR', 'P', 'DIV', 'SPAN', 'H3']);
const DROP_WITH_CONTENT = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'MATH', 'FORM']);
const SAFE_HREF = /^(https?:|mailto:|tel:)/i;

const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const looksLikeHtml = (s) => /<\/?(b|strong|i|em|u|ul|ol|li|a|br|p|div|span|h3)[\s>/]/i.test(s || '');

/** Plain text (legacy templates) becomes HTML; HTML is left as is. */
export const toHtml = (s) => (looksLikeHtml(s) ? String(s || '') : escapeHtml(s || '').replace(/\r?\n/g, '<br>'));

function cleanNode(node, doc) {
  const out = doc.createDocumentFragment();
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) { out.appendChild(doc.createTextNode(child.nodeValue)); continue; }
    if (child.nodeType !== 1) continue;
    const tag = child.tagName.toUpperCase();
    if (DROP_WITH_CONTENT.has(tag)) continue;
    if (!ALLOWED.has(tag)) { out.appendChild(cleanNode(child, doc)); continue; } // unwrap unknown tags, keep their text
    const el = doc.createElement(tag.toLowerCase());
    if (tag === 'A') {
      const href = (child.getAttribute('href') || '').trim();
      if (SAFE_HREF.test(href)) { el.setAttribute('href', href); el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
    }
    el.appendChild(cleanNode(child, doc));
    out.appendChild(el);
  }
  return out;
}

/** Strips scripts, event handlers, styles and unsafe links; keeps basic formatting only. Browser-only (DOMParser). */
export function sanitizeHtml(html) {
  if (typeof DOMParser === 'undefined') return escapeHtml(String(html || '').replace(/<[^>]*>/g, ''));
  const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html');
  const holder = doc.createElement('div');
  holder.appendChild(cleanNode(doc.body, doc));
  return holder.innerHTML;
}

/** True when the HTML contains no visible text. */
export const isEmptyHtml = (html) => !String(html || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();

/**
 * Small contentEditable rich-text editor (bold, italic, underline, bullet / numbered list, link, insert variable).
 * `value` is HTML; `onChange(html)` receives sanitised HTML. `editorRef.current.insertText(text)` inserts at the caret.
 */
export default function RichTextEditor({ value, onChange, variables = [], disabled, error, editorRef, minHeight = 220, label }) {
  const el = useRef(null);
  const last = useRef(null);
  useImperativeHandle(editorRef, () => ({ insertText: (t) => { if (disabled) return; el.current?.focus(); document.execCommand('insertText', false, t); emit(); } }));

  const emit = () => { const html = sanitizeHtml(el.current?.innerHTML || ''); last.current = html; onChange?.(html); };
  useEffect(() => {
    const html = toHtml(value);
    if (el.current && html !== last.current) { el.current.innerHTML = sanitizeHtml(html); last.current = sanitizeHtml(html); }
  }, [value]);

  const run = (cmd, arg) => { if (disabled) return; el.current?.focus(); document.execCommand(cmd, false, arg); emit(); };
  const link = () => {
    const url = window.prompt('Link address (https://…)', 'https://');
    if (url && SAFE_HREF.test(url.trim())) run('createLink', url.trim());
  };
  const keep = (e) => e.preventDefault(); // keep the text selection when a toolbar button is pressed
  const Btn = ({ title, onClick, children }) => (
    <Tooltip title={title}><span><IconButton size="small" disabled={disabled} aria-label={title} onMouseDown={keep} onClick={onClick}>{children}</IconButton></span></Tooltip>
  );

  return (
    <Box>
      {label && <Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5 }}>{label} <Box component="span" sx={{ color: 'error.main' }}>*</Box></Typography>}
      <Box sx={{ border: `1px solid ${error ? '#D92D20' : neutral[200]}`, borderRadius: '10px', overflow: 'hidden', bgcolor: '#fff', '&:focus-within': { borderColor: '#1557D6' } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.25, px: 0.75, py: 0.5, bgcolor: '#F7F9FD', borderBottom: `1px solid ${neutral[100]}` }}>
          <Btn title="Undo" onClick={() => run('undo')}><Undo2 size={16} /></Btn>
          <Btn title="Redo" onClick={() => run('redo')}><Redo2 size={16} /></Btn>
          <Box component="select" aria-label="Paragraph style" disabled={disabled} defaultValue="p" onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) => { run('formatBlock', e.target.value === 'h3' ? 'h3' : 'p'); }}
            sx={{ height: 28, border: `1px solid ${neutral[200]}`, borderRadius: '6px', bgcolor: '#fff', fontSize: 12.5, fontFamily: 'inherit', px: 0.5, mx: 0.5 }}>
            <option value="p">Paragraph</option>
            <option value="h3">Heading</option>
          </Box>
          <Btn title="Bold" onClick={() => run('bold')}><Bold size={16} /></Btn>
          <Btn title="Italic" onClick={() => run('italic')}><Italic size={16} /></Btn>
          <Btn title="Underline" onClick={() => run('underline')}><Underline size={16} /></Btn>
          <Btn title="Bullet list" onClick={() => run('insertUnorderedList')}><List size={16} /></Btn>
          <Btn title="Numbered list" onClick={() => run('insertOrderedList')}><ListOrdered size={16} /></Btn>
          <Btn title="Insert link" onClick={link}><Link2 size={16} /></Btn>
          {variables.length > 0 && (
            <Box sx={{ ml: 'auto', display: 'inline-flex', alignItems: 'center', gap: 0.5, border: `1px solid ${neutral[200]}`, borderRadius: '6px', bgcolor: '#fff', pl: 0.75 }}>
            <Braces size={14} color="#1557D6" />
            <Box component="select" aria-label="Insert placeholder" disabled={disabled} value="" onMouseDown={(e) => e.stopPropagation()}
              onChange={(e) => { const k = e.target.value; if (k) { el.current?.focus(); document.execCommand('insertText', false, `{{${k}}}`); emit(); } }}
              sx={{ height: 26, border: 0, bgcolor: 'transparent', fontSize: 12.5, fontFamily: 'inherit', px: 0.5, outline: 'none' }}>
              <option value="">Insert Placeholder</option>
              {variables.map((k) => <option key={k} value={k}>{`{{${k}}}`}</option>)}
            </Box>
            </Box>
          )}
        </Box>
        <Box ref={el} contentEditable={!disabled} suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Message template"
          onInput={emit} onBlur={emit}
          onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }}
          sx={{ minHeight, maxHeight: 420, overflowY: 'auto', p: 1.5, fontSize: 13.5, lineHeight: 1.6, outline: 'none', '& ul, & ol': { pl: 3, my: 0.5 }, '& h3': { fontSize: 15, fontWeight: 600, my: 0.5 }, '& a': { color: '#1557D6' } }} />
      </Box>
    </Box>
  );
}
