import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import Image from '@tiptap/extension-image'
import { useRef, useState } from 'react'
import { uploadImageFile, saveImageFromLink } from '../lib/imageUpload'

const imageFiles = (list) => Array.from(list || []).filter((f) => f.type && f.type.startsWith('image/'))

// Visual editor (TipTap). Toolbar buttons toggle formatting on and off, and it
// reads/writes HTML. Images are stored on the site (uploaded, dropped, pasted,
// or copied from a link), so posts never depend on another site keeping them.
export default function RichEditor({ initialValue, onChange }) {
  const [imageMenu, setImageMenu] = useState(false)
  const [busy, setBusy] = useState('')
  const [imageError, setImageError] = useState('')
  const fileInput = useRef(null)
  // The editor's drop/paste handlers are created once; this ref lets them call
  // the current upload function.
  const uploadRef = useRef(null)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Link.configure({ openOnClick: false, autolink: true }),
      Image,
    ],
    content: initialValue || '',
    editorProps: {
      attributes: { class: 'tiptap-content' },
      handleDrop: (view, event, _slice, moved) => {
        const files = moved ? [] : imageFiles(event.dataTransfer && event.dataTransfer.files)
        if (!files.length) return false
        event.preventDefault()
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })
        if (uploadRef.current) uploadRef.current(files, at ? at.pos : null)
        return true
      },
      handlePaste: (_view, event) => {
        const files = imageFiles(event.clipboardData && event.clipboardData.files)
        if (!files.length) return false
        event.preventDefault()
        if (uploadRef.current) uploadRef.current(files, null)
        return true
      },
    },
    onUpdate: ({ editor }) => onChange && onChange(editor.getHTML()),
    immediatelyRender: false,
  })

  if (!editor) return <div style={{ padding: '1rem', color: '#8B7E66' }}>Loading editor…</div>

  const btn = (active) => ({
    background: active ? '#5D4E37' : 'transparent',
    color: active ? '#FFFDF7' : '#5D4E37',
    border: '1px solid #D8C3A8',
    borderRadius: '6px',
    padding: '0.3rem 0.6rem',
    fontSize: '0.85rem',
    cursor: 'pointer',
    fontFamily: "'Merriweather', Georgia, serif",
    lineHeight: 1,
  })

  // Upload files and insert each as an image, at the drop point if given,
  // otherwise at the cursor.
  const insertImages = async (files, pos) => {
    setImageMenu(false)
    setImageError('')
    let at = pos
    for (let i = 0; i < files.length; i++) {
      setBusy(files.length > 1 ? `Uploading image ${i + 1} of ${files.length}…` : 'Uploading image…')
      try {
        const node = { type: 'image', attrs: { src: await uploadImageFile(files[i]), alt: '' } }
        if (at != null) {
          editor.chain().focus().insertContentAt(at, node).run()
          at = null // the rest follow on from the cursor, which now sits after it
        } else {
          editor.chain().focus().insertContent(node).run()
        }
      } catch (e) {
        setImageError(e.message)
        break
      }
    }
    setBusy('')
  }
  uploadRef.current = insertImages

  const addImageFromLink = async () => {
    const url = (window.prompt('Paste a link to an image') || '').trim()
    if (!url) return
    setImageMenu(false)
    setImageError('')
    setBusy('Saving a copy of the image…')
    try {
      editor.chain().focus().setImage({ src: await saveImageFromLink(url), alt: '' }).run()
    } catch (e) {
      const useOriginal = window.confirm(
        `Couldn’t save a copy: ${e.message}\n\nInsert the original link instead? It may stop working if that site removes the image.`,
      )
      if (useOriginal) editor.chain().focus().setImage({ src: url, alt: '' }).run()
    } finally {
      setBusy('')
    }
  }
  const setLink = () => {
    const prev = editor.getAttributes('link').href
    const url = window.prompt('Link URL', prev || 'https://')
    if (url === null) return
    if (url === '') { editor.chain().focus().extendMarkRange('link').unsetLink().run(); return }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }

  return (
    <div>
      <div style={toolbar}>
        <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} style={btn(editor.isActive('heading', { level: 2 }))}>H2</button>
        <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} style={btn(editor.isActive('heading', { level: 3 }))}>H3</button>
        <button type="button" onClick={() => editor.chain().focus().toggleBold().run()} style={{ ...btn(editor.isActive('bold')), fontWeight: 700 }}>B</button>
        <button type="button" onClick={() => editor.chain().focus().toggleItalic().run()} style={{ ...btn(editor.isActive('italic')), fontStyle: 'italic' }}>i</button>
        <button type="button" onClick={() => editor.chain().focus().toggleStrike().run()} style={{ ...btn(editor.isActive('strike')), textDecoration: 'line-through' }}>S</button>
        <span style={divider} />
        <button type="button" onClick={() => editor.chain().focus().toggleBlockquote().run()} style={btn(editor.isActive('blockquote'))}>❝ Quote</button>
        <button type="button" onClick={() => editor.chain().focus().toggleBulletList().run()} style={btn(editor.isActive('bulletList'))}>• List</button>
        <button type="button" onClick={() => editor.chain().focus().toggleOrderedList().run()} style={btn(editor.isActive('orderedList'))}>1. List</button>
        <span style={divider} />
        <button type="button" onClick={setLink} style={btn(editor.isActive('link'))}>Link</button>
        <button type="button" onClick={() => setImageMenu((v) => !v)} style={btn(imageMenu)} aria-expanded={imageMenu} disabled={!!busy}>Image</button>
        <button type="button" onClick={() => editor.chain().focus().setHorizontalRule().run()} style={btn(false)}>— HR</button>
      </div>
      {imageMenu && (
        <div style={subRow}>
          <button type="button" onClick={() => fileInput.current && fileInput.current.click()} style={btn(false)}>Upload from computer</button>
          <button type="button" onClick={addImageFromLink} style={btn(false)}>Use a link</button>
          <span style={hint}>or drag an image into the post, or paste one</span>
        </div>
      )}
      {(busy || imageError) && (
        <div role="status" style={{ ...subRow, color: imageError ? '#A3412A' : '#8B7E66', fontStyle: 'italic' }}>
          {busy || imageError}
        </div>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp,image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = imageFiles(e.target.files)
          e.target.value = ''
          if (files.length) insertImages(files, null)
        }}
      />
      <EditorContent editor={editor} />
      <style jsx global>{`
        .tiptap-content { min-height: 420px; padding: 1.2rem 1.4rem; outline: none; font-family: 'Lora', Georgia, serif; color: #5D4E37; font-size: 1.02rem; line-height: 1.8; }
        .tiptap-content:focus { outline: none; }
        .tiptap-content h2 { font-family: 'Playfair Display', Georgia, serif; color: #3E2723; font-size: 1.5rem; margin: 1.6rem 0 0.6rem; }
        .tiptap-content h3 { font-family: 'Playfair Display', Georgia, serif; color: #3E2723; font-size: 1.25rem; margin: 1.3rem 0 0.5rem; }
        .tiptap-content p { margin: 0 0 1rem; }
        .tiptap-content a { color: #D4774E; text-decoration: underline; }
        .tiptap-content ul, .tiptap-content ol { margin: 0 0 1rem 1.4rem; }
        .tiptap-content li { margin: 0 0 0.3rem; }
        .tiptap-content blockquote { border-left: 3px solid #D4774E; margin: 1.2rem 0; padding: 0.3rem 0 0.3rem 1.1rem; color: #8B7E66; font-style: italic; }
        .tiptap-content img { max-width: 100%; height: auto; border-radius: 10px; margin: 1rem 0; }
        /* Image directly under a section header sits flush with it (no gap) — matches
           the public post page. Covers a bare <img> and a Markdown-rendered <p><img></p>. */
        .tiptap-content h2 + img, .tiptap-content h3 + img { margin-top: 0; }
        .tiptap-content h2:has(+ img), .tiptap-content h3:has(+ img) { margin-bottom: 0.4rem; }
        .tiptap-content h2 + p:has(> img:first-child), .tiptap-content h3 + p:has(> img:first-child) { margin-top: 0; }
        .tiptap-content h2 + p:has(> img:first-child) img, .tiptap-content h3 + p:has(> img:first-child) img { margin-top: 0; }
        .tiptap-content h2:has(+ p > img:first-child), .tiptap-content h3:has(+ p > img:first-child) { margin-bottom: 0.4rem; }
        .tiptap-content hr { border: none; border-top: 2px solid #F4D9C6; margin: 1.6rem 0; }
        .tiptap-content p.is-editor-empty:first-child::before { content: attr(data-placeholder); color: #b7a88f; float: left; height: 0; pointer-events: none; }
      `}</style>
    </div>
  )
}

const toolbar = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.35rem',
  alignItems: 'center',
  padding: '0.6rem 0.7rem',
  borderBottom: '2px solid #F4D9C6',
  background: 'rgba(244, 217, 198, 0.25)',
}
const divider = { width: '1px', height: '20px', background: '#E0CDB4', margin: '0 0.25rem' }
const subRow = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.5rem',
  alignItems: 'center',
  padding: '0.5rem 0.7rem',
  borderBottom: '1px solid #F4D9C6',
  fontSize: '0.85rem',
}
const hint = { color: '#8B7E66', fontStyle: 'italic', fontSize: '0.82rem' }
