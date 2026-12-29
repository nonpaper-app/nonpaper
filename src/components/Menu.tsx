import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

interface Props {
  /** Content of the button that opens the menu. */
  trigger: ReactNode;
  label: string;
  align?: "left" | "right";
  /** Opens upwards, for triggers at the bottom of a panel. */
  above?: boolean;
  triggerClassName?: string;
  children: (close: () => void) => ReactNode;
}

/**
 * Our own pop-up menu (never native selects):
 * closes on Esc, on an outside click or when an item is chosen.
 */
export function Menu({ trigger, label, align = "right", above = false, triggerClassName = "", children }: Props) {
  const [open, setOpen] = useState(false);
  // The side the pop-up hangs from: flipped when the preferred one would be cut off.
  const [side, setSide] = useState(align);
  const pop = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    // Move focus to the first item, unless a field in the menu took it (a size to type, a search).
    const active = document.activeElement;
    if (!(active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) || !root.current?.contains(active)) {
      root.current?.querySelector<HTMLElement>("[role^=menuitem]")?.focus();
    }
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return setSide(align);
    const el = pop.current;
    if (!el) return;
    // The nearest ancestor that clips its content (a scrolling pane), else the window.
    let clip: HTMLElement | null = el.parentElement;
    while (clip && getComputedStyle(clip).overflowX === "visible") clip = clip.parentElement;
    const box = clip ? clip.getBoundingClientRect() : { left: 0, right: window.innerWidth };
    const r = el.getBoundingClientRect();
    const at = root.current!.getBoundingClientRect();
    if (side === "left" && r.right > box.right && r.width <= at.right - box.left) setSide("right");
    else if (side === "right" && r.left < box.left && r.width <= box.right - at.left) setSide("left");
  }, [open, side, align]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        title={label}
        onClick={() => setOpen(!open)}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {open && (
        <div
          ref={pop}
          id={id}
          role="menu"
          aria-label={label}
          onKeyDown={(e) => {
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            e.preventDefault();
            const items = [...(root.current?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? [])];
            const i = items.indexOf(document.activeElement as HTMLElement);
            const next = e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
            items[next]?.focus();
          }}
          className={`menu-pop absolute z-50 min-w-56 ${above ? "bottom-full mb-1.5" : "top-full mt-1.5"} rounded-lg bg-paper p-1.5 text-ink shadow-[0_0_0_1px_var(--color-rule),0_16px_36px_-16px_rgb(0_0_0/0.45)] ${
            side === "right" ? "right-0" : "left-0"
          }`}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}
