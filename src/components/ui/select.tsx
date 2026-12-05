import { useId, useRef, useState } from 'react'
import * as Select from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Выберите вариант',
}: {
  label: string
  value: T | undefined
  options: ReadonlyArray<{ value: T; label: string }>
  onChange: (value: T) => void
  placeholder?: string
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const backdrop = useRef<HTMLDivElement>(null)
  return (
    <div className="select-field">
      <label htmlFor={id}>{label}</label>
      <Select.Root
        open={open}
        onOpenChange={setOpen}
        value={value ?? ''}
        disabled={!options.length}
        onValueChange={(key) => {
          const option = options.find((option) => option.value === key)
          if (option) onChange(option.value)
        }}
      >
        <Select.Trigger id={id} className="select-trigger" aria-label={label}>
          <Select.Value placeholder={placeholder} />
          <Select.Icon asChild>
            <ChevronDown size={16} />
          </Select.Icon>
        </Select.Trigger>
        {open && (
          <Select.Portal>
            <div
              ref={backdrop}
              className="select-backdrop"
              aria-hidden="true"
              onClick={() => setOpen(false)}
            />
          </Select.Portal>
        )}
        <Select.Portal>
          <Select.Content
            className="select-popup"
            position="popper"
            sideOffset={4}
            collisionPadding={8}
            onPointerDownOutside={(event) => {
              // Keep the backdrop mounted until the tap finishes so it cannot activate the trigger.
              if (event.target === backdrop.current) event.preventDefault()
            }}
          >
            <Select.Viewport>
              {options.map((option) => (
                <Select.Item className="select-option" key={option.value} value={option.value}>
                  <Select.ItemText>{option.label}</Select.ItemText>
                  <Select.ItemIndicator>
                    <Check size={16} />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </div>
  )
}
