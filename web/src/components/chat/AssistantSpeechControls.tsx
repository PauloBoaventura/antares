import { useEffect, useRef, useState } from 'react'
import { Pause, Play, SpeakerHigh, Stop } from '@phosphor-icons/react'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'

let activeStop: (() => void) | null = null

function splitText(text: string, maxLength = 700): string[] {
  const chunks: string[] = []
  let remaining = text.trim()
  while (remaining.length > maxLength) {
    let cut = remaining.lastIndexOf('.', maxLength)
    if (cut < maxLength / 2) cut = remaining.lastIndexOf(' ', maxLength)
    if (cut < 1) cut = maxLength
    chunks.push(remaining.slice(0, cut + (remaining[cut] === '.' ? 1 : 0)).trim())
    remaining = remaining.slice(cut + (remaining[cut] === '.' ? 1 : 0)).trim()
  }
  if (remaining) chunks.push(remaining)
  return chunks
}

export function AssistantSpeechControls({ text, conversationId }: { text: string; conversationId?: string }) {
  const { t } = useI18n()
  const [state, setState] = useState<'idle' | 'playing' | 'paused'>('idle')
  const [error, setError] = useState<string>()
  const stopRef = useRef<(() => void) | null>(null)

  useEffect(() => () => {
    if (stopRef.current) stopRef.current()
  }, [conversationId])

  const stop = () => {
    if (stopRef.current) stopRef.current()
    stopRef.current = null
    setState('idle')
  }

  const toggle = () => {
    if (!('speechSynthesis' in window)) {
      setError(t('chat.ttsUnsupported'))
      return
    }
    const synthesis = window.speechSynthesis
    if (state === 'paused') {
      synthesis.resume()
      setState('playing')
      setError(undefined)
      return
    }
    if (state === 'playing') {
      synthesis.pause()
      setState('paused')
      setError(undefined)
      return
    }

    if (activeStop && activeStop !== stopRef.current) activeStop()
    if (!text.trim()) return

    synthesis.cancel()
    setError(undefined)
    const chunks = splitText(text)
    let index = 0
    let cancelled = false

    const stopCurrent = () => {
      if (cancelled) return
      cancelled = true
      synthesis.cancel()
      setState('idle')
    }
    stopRef.current = stopCurrent
    activeStop = stopCurrent

    const voices = synthesis.getVoices()
    const voice = voices.find((item) => /^pt-BR/i.test(item.lang))
      ?? voices.find((item) => /^pt/i.test(item.lang))

    const speakNext = () => {
      if (cancelled || index >= chunks.length) {
        if (!cancelled) {
          stopRef.current = null
          if (activeStop === stopCurrent) activeStop = null
          setState('idle')
        }
        return
      }
      const utterance = new SpeechSynthesisUtterance(chunks[index++])
      utterance.lang = 'pt-BR'
      if (voice) utterance.voice = voice
      utterance.rate = 1
      utterance.pitch = 1
      utterance.onend = speakNext
      utterance.onerror = (event) => {
        if (event.error === 'canceled' || event.error === 'interrupted') return
        cancelled = true
        stopRef.current = null
        if (activeStop === stopCurrent) activeStop = null
        setState('idle')
        setError(t('chat.ttsError'))
      }
      synthesis.speak(utterance)
    }

    setState('playing')
    speakNext()
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={toggle}
        aria-label={state === 'playing' ? t('chat.ttsPause') : state === 'paused' ? t('chat.ttsResume') : t('chat.ttsPlay')}
        title={error ?? (state === 'playing' ? t('chat.ttsPause') : state === 'paused' ? t('chat.ttsResume') : t('chat.ttsPlay'))}
      >
        {state === 'playing' ? <Pause className="size-3.5" weight="fill" /> : state === 'paused' ? <Play className="size-3.5" weight="fill" /> : <SpeakerHigh className="size-3.5" />}
      </Button>
      {state !== 'idle' ? (
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={stop}
          aria-label={t('chat.ttsStop')}
          title={t('chat.ttsStop')}
        >
          <Stop className="size-3.5" weight="fill" />
        </Button>
      ) : null}
    </>
  )
}
