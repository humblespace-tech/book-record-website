import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import Image from '@tiptap/extension-image'

// Visual editor (TipTap). Toolbar buttons toggle formatting on and off, and it
// reads/writes HTML.
export default function RichEditor({ initialValue, onChange }) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Link.configure({ openOnClick: false, autolink: true }),
      Image,
    ],
    content: initialValue || '',
    editorProps: { attributes: { class: 'tiptap-content' } },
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

  const addImage = () => {
    const url = window.prompt('Image URL (paste a link to an image)')
    if (url) editor.chain().focus().setImage({ src: url }).run()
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
        <button type="button" onClick={addImage} style={btn(false)}>Image</button>
        <button type="button" onClick={() => editor.chain().focus().setHorizontalRule().run()} style={btn(false)}>— HR</button>
      </div>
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
