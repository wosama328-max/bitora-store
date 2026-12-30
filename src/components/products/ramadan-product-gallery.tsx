"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Swipeable product image gallery for the Ramadan landing page.
 *
 * Mobile-first: the main image is a horizontal snap scroller (swipe between
 * all product photos) with a scrollable thumbnail strip underneath. The
 * scroller uses LTR internally so scrollLeft math is consistent inside the
 * RTL page.
 */
export function RamadanProductGallery({
  images,
  name,
  badges,
}: {
  images: string[];
  name: string;
  badges?: ReactNode;
}) {
  const [active, setActive] = useState(0);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef(0);
  const many = images.length > 1;

  const handleScroll = useCallback(() => {
    if (frameRef.current) return;
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = 0;
      const scroller = scrollerRef.current;
      if (!scroller) return;
      const width = scroller.clientWidth || 1;
      const index = Math.round(scroller.scrollLeft / width);
      setActive(Math.max(0, Math.min(images.length - 1, index)));
    });
  }, [images.length]);

  useEffect(
    () => () => {
      if (frameRef.current) window.cancelAnimationFrame(frameRef.current);
    },
    []
  );

  function goTo(index: number) {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    setActive(index);
    scroller.scrollTo({
      left: index * scroller.clientWidth,
      behavior: "smooth",
    });
  }

  // Keep the selected thumbnail centred in its strip.
  useEffect(() => {
    const strip = thumbsRef.current;
    if (!strip) return;
    const thumb = strip.querySelector<HTMLElement>(`[data-thumb="${active}"]`);
    if (!thumb) return;
    const target =
      thumb.offsetLeft - (strip.clientWidth - thumb.offsetWidth) / 2;
    strip.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
  }, [active]);

  return (
    <div className="min-w-0">
      <div className="relative overflow-hidden rounded-2xl border border-line bg-gradient-to-br from-brand-soft/70 via-white to-surface sm:rounded-3xl">
        {badges ? (
          <div className="pointer-events-none absolute top-3 start-3 z-10 flex flex-wrap gap-2 sm:top-4 sm:start-4">
            {badges}
          </div>
        ) : null}

        <div
          ref={scrollerRef}
          dir="ltr"
          onScroll={handleScroll}
          className={cn(
            "flex aspect-square w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            many && "touch-pan-x"
          )}
        >
          {images.map((url, index) => (
            <div
              key={`${url}-${index}`}
              className="relative aspect-square w-full shrink-0 snap-center"
            >
              <Image
                src={url}
                alt={index === 0 ? name : `${name} — صورة ${index + 1}`}
                fill
                priority={index === 0}
                draggable={false}
                sizes="(max-width: 1024px) 92vw, 520px"
                className="object-contain p-2.5 sm:p-5"
              />
            </div>
          ))}
        </div>

        {many ? (
          <span
            dir="ltr"
            className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-ink/70 px-2.5 py-1 text-[11px] font-bold text-white tabular-nums backdrop-blur-sm"
          >
            {active + 1} / {images.length}
          </span>
        ) : null}
      </div>

      {many ? (
        <div
          ref={thumbsRef}
          dir="ltr"
          aria-label="صور المنتج"
          className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {images.map((url, index) => {
            const isActive = index === active;
            return (
              <button
                key={`${url}-thumb-${index}`}
                type="button"
                data-thumb={index}
                onClick={() => goTo(index)}
                aria-label={`عرض الصورة ${index + 1} من ${images.length}`}
                aria-current={isActive ? "true" : undefined}
                className={cn(
                  "relative size-14 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 bg-white transition-colors sm:size-16",
                  isActive
                    ? "border-brand-ink"
                    : "border-line hover:border-brand-line"
                )}
              >
                <Image
                  src={url}
                  alt=""
                  fill
                  draggable={false}
                  sizes="64px"
                  className="object-cover"
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
