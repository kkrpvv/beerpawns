import { useRef, useState, type ReactNode, type Touch, type TouchEvent } from 'react'

type Tab<Key extends string> = readonly [key: Key, label: string]

export function SwipeTabs<Key extends string>({
    label,
    tabs,
    children,
}: {
    label: string
    tabs: readonly [Tab<Key>, ...Tab<Key>[]]
    children: (tab: Key) => ReactNode
}) {
    const [active, setActive] = useState(0)
    const start = useRef<Touch | null>(null)

    function handleStart({ touches }: TouchEvent<HTMLDivElement>) {
        const touch = touches[0]
        // Keep the system's edge gestures available.
        start.current =
            touches.length === 1 && touch.clientX >= 24 && touch.clientX <= window.innerWidth - 24
                ? touch
                : null
    }

    function handleEnd(event: TouchEvent<HTMLDivElement>) {
        const origin = start.current
        start.current = null
        const touch = event.changedTouches[0]
        if (!origin || event.touches.length || touch?.identifier !== origin.identifier) return

        const dx = touch.clientX - origin.clientX
        const dy = touch.clientY - origin.clientY
        if (Math.abs(dx) < Math.max(48, Math.abs(dy) * 1.5)) return

        // Avoid opening a list row when the swipe starts on its link.
        event.preventDefault()
        const step = dx < 0 ? 1 : -1
        setActive((tab) => Math.min(tabs.length - 1, Math.max(0, tab + step)))
    }

    return (
        <>
            <div className="segments" role="group" aria-label={label}>
                {tabs.map(([key, title], index) => (
                    <button key={key} aria-pressed={active === index} onClick={() => setActive(index)}>
                        {title}
                    </button>
                ))}
            </div>
            <div
                className="swipe-tab-content"
                onTouchStart={handleStart}
                onTouchEnd={handleEnd}
                onTouchCancel={() => {
                    start.current = null
                }}
            >
                {children(tabs[active][0])}
            </div>
        </>
    )
}
