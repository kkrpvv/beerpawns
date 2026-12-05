import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { useClub } from '@/app/data'
import { db } from '@/db/database'
import { exportBackup, restoreBackup, validateBackup, type Backup } from '@/db/backup'
import { localDate } from '@/lib/utils'
import { useAction } from '@/hooks/useAction'
import { Button } from '@/components/ui/button'
import { Confirm, ErrorText, Header, Panel } from '@/components/shared/common'

export function Settings() {
  const { settings } = useClub()
  const theme = settings.find((s) => s.key === 'theme')?.value ?? 'system'
  const [copy, setCopy] = useState<Backup | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const action = useAction()
  async function download() {
    const data = await exportBackup()
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'beer-pawns-' + localDate() + '.json'
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
  return (
    <>
      <Header title="Настройки" />
      <div className="stack form-width">
        <Panel title="Оформление">
          <fieldset className="outcomes">
            <legend>Тема приложения</legend>
            {(
              [
                ['system', 'Как в системе'],
                ['light', 'Светлая'],
                ['dark', 'Тёмная'],
              ] as const
            ).map(([value, label]) => (
              <label className="check-row" key={value}>
                <input
                  type="radio"
                  name="theme"
                  checked={theme === value}
                  onChange={() =>
                    void action.run(
                      () => db.settings.put({ key: 'theme', value }),
                      'Тема сохранена',
                    )
                  }
                />
                {label}
              </label>
            ))}
          </fieldset>
        </Panel>
        <Panel title="Резервная копия">
          <p>
            Данные хранятся на этом устройстве. Сохраните JSON-файл перед переустановкой приложения
            или переходом на другой телефон.
          </p>
          <div className="actions">
            <Button
              variant="outline"
              disabled={action.busy}
              onClick={() => void action.run(download, 'Файл подготовлен')}
            >
              <Download />
              Экспорт JSON
            </Button>
            <Button variant="outline" disabled={action.busy} onClick={() => file.current?.click()}>
              <Upload />
              Импорт JSON
            </Button>
          </div>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            aria-label="Файл резервной копии"
            onChange={(e) => {
              const selected = e.target.files?.[0]
              e.target.value = ''
              if (selected)
                void action.run(async () => {
                  let input: unknown
                  const content = await selected.text()
                  try {
                    input = JSON.parse(content)
                  } catch {
                    throw new Error('Файл не содержит корректный JSON.')
                  }
                  setCopy(validateBackup(input))
                })
            }}
          />
        </Panel>
        <ErrorText text={action.error} />
        <Panel title="О приложении">
          <p>Beer Pawns · Версия {__APP_VERSION__}</p>
        </Panel>
      </div>
      {copy && (
        <Confirm
          title="Заменить данные клуба?"
          description={
            'Текущая база будет заменена копией от ' +
            new Date(copy.exportedAt).toLocaleString('ru') +
            '. Игроков: ' +
            copy.players.length +
            ', турниров: ' +
            copy.tournaments.length +
            ', партий: ' +
            copy.games.length +
            '.'
          }
          label="Заменить и восстановить"
          close={() => setCopy(null)}
          task={() => restoreBackup(copy)}
        />
      )}
    </>
  )
}
