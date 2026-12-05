import { useRef, useState } from 'react'
import { toast } from 'sonner'

export function useAction() {
  const running = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(task: () => Promise<unknown>, message?: string) {
    if (running.current) return false
    running.current = true
    setBusy(true)
    setError('')
    try {
      await task()
      if (message) toast.success(message)
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить изменения.')
      return false
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return { busy, error, run }
}
