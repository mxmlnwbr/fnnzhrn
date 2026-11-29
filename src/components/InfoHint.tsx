"use client";

import { type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { buttonClass } from "./ui";

/** Space kept between the tooltip and the edge of the window. */
const EDGE = 8;
const GAP = 6;

/** Whether the device has a mouse; touch screens get a dialog instead of a tooltip. */
const hasHover = () => typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

/**
 * A small «?» next to a figure that explains it: a tooltip while the mouse is over it (or it has
 * keyboard focus), a dialog when it's tapped on a phone. The tooltip is placed in a portal so the
 * cards' and tables' overflow can't cut it off.
 */
export function InfoHint({ title, children }: { title: string; children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [tooltip, setTooltip] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const id = useId();

  // Above the «?» where there's room, otherwise below; kept inside the window horizontally.
  useLayoutEffect(() => {
    if (!tooltip || !button.current || !tip.current) return;
    const anchor = button.current.getBoundingClientRect();
    const { width, height } = tip.current.getBoundingClientRect();
    const above = anchor.top - GAP - height;
    const top = above >= EDGE ? above : anchor.bottom + GAP;
    const left = Math.min(Math.max(anchor.left + anchor.width / 2 - width / 2, EDGE), window.innerWidth - width - EDGE);
    setPosition({ top, left });
  }, [tooltip]);

  // A tooltip that stayed put while the page scrolls would point at the wrong figure.
  useEffect(() => {
    if (!tooltip) return;
    const hide = () => setTooltip(false);
    window.addEventListener("scroll", hide, true);
    return () => window.removeEventListener("scroll", hide, true);
  }, [tooltip]);

  const close = useCallback(() => setDialog(false), []);
  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog, close]);

  const show = () => {
    setPosition(null);
    setTooltip(true);
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={`Was ist «${title}»?`}
        aria-describedby={tooltip ? id : undefined}
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-zinc-300 align-middle text-[10px] leading-none font-semibold text-zinc-400 transition-colors hover:border-accent hover:text-zinc-700 focus-visible:border-accent focus-visible:outline-none dark:border-zinc-600 dark:text-zinc-500 dark:hover:text-zinc-200"
        onPointerEnter={(e) => e.pointerType === "mouse" && show()}
        onPointerLeave={(e) => e.pointerType === "mouse" && setTooltip(false)}
        onFocus={() => hasHover() && show()}
        onBlur={() => setTooltip(false)}
        onClick={(e) => {
          // Inside a sortable column header or a clickable row, the tap is only for the explanation.
          e.stopPropagation();
          if (hasHover()) return;
          setTooltip(false);
          setDialog(true);
        }}
      >
        ?
      </button>
      {tooltip &&
        createPortal(
          <div
            ref={tip}
            id={id}
            role="tooltip"
            style={{ top: position?.top ?? 0, left: position?.left ?? 0, visibility: position ? "visible" : "hidden" }}
            className="pointer-events-none fixed z-50 max-w-72 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-left text-xs leading-relaxed font-normal whitespace-normal text-zinc-700 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <div className="mb-0.5 font-semibold text-zinc-900 dark:text-zinc-100">{title}</div>
            {children}
          </div>,
          document.body,
        )}
      {dialog &&
        createPortal(
          // Clicks in a portal still bubble to the React parents (a sortable header, an expandable row).
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
            onClick={(e) => {
              e.stopPropagation();
              close();
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={`${id}-title`}
              className="animate-fade-in w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 text-left text-sm leading-relaxed font-normal whitespace-normal text-zinc-600 shadow-xl dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 id={`${id}-title`} className="mb-1 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {title}
              </h2>
              {children}
              <div className="mt-4 flex justify-end">
                <button className={buttonClass} onClick={close} autoFocus>
                  Schliessen
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
