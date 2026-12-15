import { useRef, useEffect, useState } from 'react'
import { Send, RotateCcw, Paperclip, X, Square, FileText } from 'lucide-react'
import { readDocument } from '@/lib/read-document'

export interface AttachedDocument {
  name: string
  text: string
}

interface ChatInputProps {
  input: string
  setInput: (value: string) => void
  attachment?: string | null
  setAttachment?: (value: string | null) => void
  attachedDoc?: AttachedDocument | null
  setAttachedDoc?: (doc: AttachedDocument | null) => void
  onSend: () => void
  onStop?: () => void
  onClear: () => void
  loading: boolean
  hasMessages: boolean
}

export function ChatInput({
  input,
  setInput,
  attachment,
  setAttachment,
  attachedDoc,
  setAttachedDoc,
  onSend,
  onStop,
  onClear,
  loading,
  hasMessages,
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const wasLoadingRef = useRef(false)
  const [fileBusy, setFileBusy] = useState(false)

  useEffect(() => {
    if (wasLoadingRef.current && !loading) {
      textareaRef.current?.focus()
    }
    wasLoadingRef.current = loading
  }, [loading])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (!loading) onSend()
    }
  }

  const handleInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 150) + 'px'
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      if (file.type.startsWith('image/')) {
        if (file.size > 4 * 1024 * 1024) {
          alert('Image is too large. Please select an image under 4MB.')
          return
        }
        const reader = new FileReader()
        reader.onload = (event) => {
          if (typeof event.target?.result === 'string' && setAttachment) {
            setAttachment(event.target.result)
          }
        }
        reader.readAsDataURL(file)
      } else if (setAttachedDoc) {
        setFileBusy(true)
        const extracted = await readDocument(file)
        setAttachedDoc({ name: file.name, text: extracted })
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not read attachment.')
    } finally {
      setFileBusy(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const docTokens = attachedDoc ? Math.ceil(attachedDoc.text.length / 4) : 0
  const estTokens = (input.trim() ? Math.ceil(input.trim().length / 4) : 0) + docTokens
  const canSend = Boolean(input.trim() || attachment || attachedDoc)

  return (
    <div className="composer bg-slate-50/75 p-2.5 sm:p-3.5 flex flex-col gap-1.5 shrink-0">
      {(attachment || attachedDoc) && (
        <div className="flex flex-wrap items-center gap-2 mb-1">
          {attachment && (
            <div className="relative self-start group">
              <img
                src={attachment}
                alt="Attachment Preview"
                className="h-16 sm:h-20 w-auto rounded-xl border border-slate-200 shadow-sm object-cover"
              />
              <button
                onClick={() => setAttachment && setAttachment(null)}
                className="absolute -top-2 -right-2 bg-slate-800 text-white rounded-full p-1 opacity-90 hover:opacity-100 transition-opacity shadow-sm cursor-pointer"
                title="Remove attachment"
                aria-label="Remove attachment"
              >
                <X className="size-3" />
              </button>
            </div>
          )}

          {attachedDoc && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-indigo-500/20 bg-indigo-50/80 text-indigo-800 text-xs font-medium shadow-xs">
              <FileText className="size-3.5 shrink-0 text-indigo-600" />
              <span className="max-w-[200px] truncate font-semibold">{attachedDoc.name}</span>
              <span className="text-[10px] font-mono text-indigo-600">~{docTokens} tok</span>
              <button
                type="button"
                onClick={() => setAttachedDoc?.(null)}
                className="p-0.5 rounded-full hover:bg-indigo-200/60 text-indigo-700 cursor-pointer"
                title="Remove document"
                aria-label="Remove document"
              >
                <X className="size-3" />
              </button>
            </div>
          )}
        </div>
      )}

      <div className="flex gap-1.5 sm:gap-2 items-end">
        {hasMessages && (
          <button
            onClick={onClear}
            title="Clear Conversation"
            aria-label="Clear Conversation"
            disabled={loading}
            className="p-2.5 sm:p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 hover:border-slate-300 active:scale-95 transition-all self-end shrink-0 cursor-pointer shadow-xs disabled:opacity-40"
          >
            <RotateCcw className="size-4" />
          </button>
        )}

        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,.pdf,.docx,.xlsx,.txt,.md,.json,.csv,.ts,.tsx,.js,.py"
          className="hidden"
          ref={fileInputRef}
          onChange={handleFileChange}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          title="Attach image or document"
          aria-label="Attach image or document"
          className="p-2.5 sm:p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 hover:border-slate-300 active:scale-95 transition-all self-end shrink-0 cursor-pointer shadow-xs disabled:opacity-50"
          disabled={loading || fileBusy}
        >
          <Paperclip className="size-4" />
        </button>

        <div className="flex-1 min-w-0 relative flex flex-col">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onInput={handleInput}
            aria-label="Message"
            placeholder={fileBusy ? 'Reading document…' : 'Message Cosmox Multi LLM…'}
            rows={1}
            className="w-full resize-none bg-white border border-slate-200 px-3.5 sm:px-4 py-2.5 rounded-2xl text-base focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none min-h-[42px] max-h-[150px] shadow-xs transition-all leading-relaxed placeholder:text-slate-400"
            disabled={loading}
          />
        </div>

        {loading && onStop ? (
          <button
            type="button"
            onClick={onStop}
            className="p-2.5 sm:p-3 bg-rose-600 hover:bg-rose-500 text-white rounded-2xl shadow-sm active:scale-95 transition-all shrink-0 cursor-pointer"
            aria-label="Stop generating"
            title="Stop generating"
          >
            <Square className="size-4.5 fill-current" />
          </button>
        ) : (
          <button
            onClick={onSend}
            disabled={loading || fileBusy || !canSend}
            className="p-2.5 sm:p-3 bg-gradient-to-r from-indigo-600 via-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-2xl shadow-sm hover:shadow-indigo-500/20 active:scale-95 transition-all disabled:opacity-40 disabled:pointer-events-none shrink-0 cursor-pointer"
            aria-label="Send Message"
          >
            <Send className="size-4.5" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between px-1 text-[10px] text-slate-400 font-medium select-none">
        <span className="hidden sm:inline">Press ⏎ to send · ⇧⏎ for newline · Attach image, PDF, DOCX, XLSX or code</span>
        <span className="sm:hidden">⏎ send · ⇧⏎ newline</span>
        {estTokens > 0 && (
          <span className="font-mono text-indigo-600 font-semibold">~{estTokens} tokens</span>
        )}
      </div>
    </div>
  )
}
