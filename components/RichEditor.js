import { useEffect, useRef } from 'react'
import Editor from '@toast-ui/editor'

// A visual (WYSIWYG) editor that reads and writes Markdown underneath, so the
// stored content format and the display pipeline stay unchanged.
export default function RichEditor({ initialValue, onChange }) {
  const elRef = useRef(null)
  const editorRef = useRef(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => {
    const editor = new Editor({
      el: elRef.current,
      height: '520px',
      initialEditType: 'wysiwyg',
      previewStyle: 'vertical',
      initialValue: initialValue || '',
      usageStatistics: false,
      autofocus: false,
      toolbarItems: [
        ['heading', 'bold', 'italic', 'strike'],
        ['hr', 'quote'],
        ['ul', 'ol'],
        ['link', 'image'],
        ['code', 'codeblock'],
      ],
    })
    editor.on('change', () => {
      if (onChangeRef.current) onChangeRef.current(editor.getMarkdown())
    })
    editorRef.current = editor
    return () => {
      editor.destroy()
      editorRef.current = null
    }
    // Initialize once; the editor manages its own content afterward.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <div ref={elRef} />
}
