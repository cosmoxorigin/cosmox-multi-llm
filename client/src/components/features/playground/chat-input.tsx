import { useRef, useEffect } from 'react'
import { Send, RotateCcw, Paperclip, X, Loader2 } from 'lucide-react'

interface ChatInputProps {
  input: string
  setInput: (value: string) => void
  attachment?: string | null
  setAttachment?: (value: string | null) => void
  onSend: () => void
  onClear: () => void
  loading: boolean
  hasMessages: boolean
}

export function ChatInput({
  input,
  setInput,
  attachment,
  setAttachment,
  onSend,
  onClear,
  loading,
  hasMessages,
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const wasLoadingRef = useRef(false)

  // Only refocus after an active completion finishes (never on initial page mount,
  // which causes mobile browsers to scroll down and pop the keyboard unprompted).
  useEffect(() => {
    if (wasLoadingRef.current && !loading) {
      textareaRef.current?.focus()
    }
    wasLoadingRef.current = loading
  }, [loading])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      onSend()
    }
  }

  const handleInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 150) + 'px'
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.size > 1024 * 1024) {
      alert('Image is too large. Please select an image under 1MB.')
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }

    const reader = new FileReader()
    reader.onload = (event) => {
      if (typeof event.target?.result === 'string' && setAttachment) {
        setAttachment(event.target.result)
      }
    }
    reader.readAsDataURL(file)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const estTokens = input.trim() ? Math.ceil(input.trim().length / 4) : 0

  return (
    <div className="border-t border-indigo-500/[0.06] bg-slate-50/75 p-2.5 sm:p-3.5 flex flex-col gap-1.5 shrink-0">
      {attachment && (
        <div className="relative self-start mb-1 group">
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

      <div className="flex gap-1.5 sm:gap-2 items-end">
        {hasMessages && (
          <button
            onClick={onClear}
            title="Clear Conversation"
            aria-label="Clear Conversation"
            className="p-2.5 sm:p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 hover:border-slate-300 active:scale-95 transition-all self-end shrink-0 cursor-pointer shadow-xs"
          >
            <RotateCcw className="size-4" />
          </button>
        )}

        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          ref={fileInputRef}
          onChange={handleFileChange}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          title="Attach Image"
          aria-label="Attach Image"
          className="p-2.5 sm:p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 hover:border-slate-300 active:scale-95 transition-all self-end shrink-0 cursor-pointer shadow-xs disabled:opacity-50"
          disabled={loading}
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
            placeholder="Message Cosmox… (⏎ send)"
            rows={1}
            className="w-full resize-none bg-white border border-slate-200 px-3.5 sm:px-4 py-2.5 rounded-2xl text-sm focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none min-h-[42px] max-h-[150px] shadow-xs transition-all leading-relaxed placeholder:text-slate-400"
            disabled={loading}
          />
        </div>

        <button
          onClick={onSend}
          disabled={loading || (!input.trim() && !attachment)}
          className="p-2.5 sm:p-3 bg-gradient-to-r from-indigo-600 via-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-2xl shadow-sm hover:shadow-indigo-500/20 active:scale-95 transition-all disabled:opacity-40 disabled:pointer-events-none shrink-0 cursor-pointer"
          aria-label="Send Message"
        >
          {loading ? (
            <Loader2 className="size-4.5 animate-spin" />
          ) : (
            <Send className="size-4.5" />
          )}
        </button>
      </div>

      <div className="flex items-center justify-between px-1 text-[10px] text-slate-400 font-medium select-none">
        <span className="hidden sm:inline">Press ⏎ to send · ⇧⏎ for newline</span>
        <span className="sm:hidden">⏎ send · ⇧⏎ newline</span>
        {estTokens > 0 && (
          <span className="font-mono text-indigo-600 font-semibold">~{estTokens} tokens</span>
        )}
      </div>
    </div>
  )
}
