// Crisp 2D anime-style vector stickers ("二次元表情包贴纸") for touch interactions:
// floating glossy hearts, manga anger vein (💢), blush lines, sparkles, sweat drop, etc.
import type { ReactNode } from "react";
import type { AnimeStickerKind } from "../core/poke";

const STICKER_SVGS: Record<AnimeStickerKind, ReactNode> = {
  heart: (
    <svg viewBox="0 0 36 36" className="poke-sticker-svg" aria-hidden="true">
      <path
        d="M18 31.2C17.2 31.2 4.5 23.1 4.5 13.4c0-4.8 3.6-8.4 8-8.4 2.6 0 4.6 1.3 5.5 3.1.9-1.8 2.9-3.1 5.5-3.1 4.4 0 8 3.6 8 8.4 0 9.7-12.7 17.8-13.5 17.8Z"
        fill="#ff6b9e"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <ellipse cx="12.2" cy="11.6" rx="2.6" ry="1.5" transform="rotate(-28 12.2 11.6)" fill="#fff" opacity="0.78" />
    </svg>
  ),
  sparkle: (
    <svg viewBox="0 0 36 36" className="poke-sticker-svg" aria-hidden="true">
      <path
        d="M18 3.5 21.4 14.6 32.5 18 21.4 21.4 18 32.5 14.6 21.4 3.5 18 14.6 14.6Z"
        fill="#ffd76a"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  ),
  blush: (
    <svg viewBox="0 0 42 28" className="poke-sticker-svg" aria-hidden="true">
      <ellipse cx="21" cy="14" rx="18" ry="10.5" fill="#ff8fb8" opacity="0.72" />
      <path
        d="M11 19 15 9M19 19 23 9M27 19 31 9"
        stroke="#ff4b84"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  ),
  anger: (
    <svg viewBox="0 0 36 36" className="poke-sticker-svg" aria-hidden="true">
      <g fill="none" stroke="#fff" strokeWidth="6.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 14c3.5 0 5-1.5 5-5" />
        <path d="M27 14c-3.5 0-5-1.5-5-5" />
        <path d="M9 22c3.5 0 5 1.5 5 5" />
        <path d="M27 22c-3.5 0-5 1.5-5 5" />
      </g>
      <g fill="none" stroke="#ff3e55" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 14c3.5 0 5-1.5 5-5" />
        <path d="M27 14c-3.5 0-5-1.5-5-5" />
        <path d="M9 22c3.5 0 5 1.5 5 5" />
        <path d="M27 22c-3.5 0-5 1.5-5 5" />
      </g>
    </svg>
  ),
  sweat: (
    <svg viewBox="0 0 32 38" className="poke-sticker-svg" aria-hidden="true">
      <path
        d="M16 4C16 4 6 16.5 6 23.8 6 29.5 10.5 34 16 34s10-4.5 10-10.2C26 16.5 16 4 16 4Z"
        fill="#6fd2ff"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <ellipse cx="12.5" cy="22.5" rx="2" ry="3.6" transform="rotate(-14 12.5 22.5)" fill="#fff" opacity="0.82" />
    </svg>
  ),
  exclaim: (
    <svg viewBox="0 0 32 38" className="poke-sticker-svg" aria-hidden="true">
      <path
        d="M12.2 6h7.6l-1.5 17.5h-4.6L12.2 6Z"
        fill="#ff7b54"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="30.5" r="3.4" fill="#ff7b54" stroke="#fff" strokeWidth="2.2" />
    </svg>
  ),
  question: (
    <svg viewBox="0 0 34 38" className="poke-sticker-svg" aria-hidden="true">
      <path
        d="M10.5 13.5c0-3.8 3-6.5 6.8-6.5 3.6 0 6.5 2.4 6.5 5.8 0 3.2-2.2 4.6-4.5 6-1.6 1-2.3 1.8-2.3 3.7"
        fill="none"
        stroke="#fff"
        strokeWidth="6.4"
        strokeLinecap="round"
      />
      <path
        d="M10.5 13.5c0-3.8 3-6.5 6.8-6.5 3.6 0 6.5 2.4 6.5 5.8 0 3.2-2.2 4.6-4.5 6-1.6 1-2.3 1.8-2.3 3.7"
        fill="none"
        stroke="#8d7bff"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <circle cx="17" cy="29.8" r="3.2" fill="#8d7bff" stroke="#fff" strokeWidth="2.1" />
    </svg>
  ),
  note: (
    <svg viewBox="0 0 36 36" className="poke-sticker-svg" aria-hidden="true">
      <path
        d="M15 24.5V9.5l12-3v15"
        fill="none"
        stroke="#fff"
        strokeWidth="5.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15 24.5V9.5l12-3v15"
        fill="none"
        stroke="#ff7db6"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="11.5" cy="25.5" rx="4.2" ry="3.2" transform="rotate(-18 11.5 25.5)" fill="#ff7db6" stroke="#fff" strokeWidth="2" />
      <ellipse cx="23.5" cy="22.5" rx="4.2" ry="3.2" transform="rotate(-18 23.5 22.5)" fill="#ff7db6" stroke="#fff" strokeWidth="2" />
    </svg>
  ),
};

export function AnimeSticker({ kind }: { kind: AnimeStickerKind }) {
  return <>{STICKER_SVGS[kind]}</>;
}
