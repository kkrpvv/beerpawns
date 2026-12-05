import { useId, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { DayPicker } from 'react-day-picker'
import { ru } from 'react-day-picker/locale'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn, displayDate, localDate } from '@/lib/utils'

export function DateField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const selected = new Date(value + 'T12:00:00')
  const formatted = displayDate(value)

  return (
    <div className="select-field">
      <label id={id + '-label'} htmlFor={id}>
        {label}
      </label>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            className="date-trigger"
            aria-labelledby={id + '-label ' + id + '-value'}
          >
            <span id={id + '-value'}>{formatted}</span>
            <CalendarDays aria-hidden="true" />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className="date-popup"
            aria-label="Календарь"
            align="center"
            sideOffset={6}
            collisionPadding={4}
            onOpenAutoFocus={(event) => event.preventDefault()}
          >
            <DayPicker
              className="date-calendar"
              locale={ru}
              mode="single"
              required
              autoFocus
              navLayout="around"
              defaultMonth={selected}
              selected={selected}
              labels={{
                labelPrevious: () => 'Предыдущий месяц',
                labelNext: () => 'Следующий месяц',
                labelGrid: (month) =>
                  new Intl.DateTimeFormat('ru', {
                    month: 'long',
                    year: 'numeric',
                  }).format(month),
              }}
              components={{
                Chevron: ({ orientation }) =>
                  orientation === 'left' ? <ChevronLeft size={18} /> : <ChevronRight size={18} />,
              }}
              classNames={{
                button_previous: cn(
                  buttonVariants({ variant: 'ghost', size: 'icon' }),
                  'calendar-previous',
                ),
                button_next: cn(
                  buttonVariants({ variant: 'ghost', size: 'icon' }),
                  'calendar-next',
                ),
                day_button: buttonVariants({ variant: 'ghost', size: 'icon' }),
              }}
              onSelect={(day) => {
                onChange(localDate(day))
                setOpen(false)
              }}
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  )
}
