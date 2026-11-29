import type { SVGProps } from 'react';

// "क" glyph from Noto Serif Devanagari Bold (SIL Open Font License), stored as
// a path so the mark looks identical on every device, with or without
// Devanagari fonts installed. Replaces the hot-linked pngtree stock logo.
const KA_PATH =
  'M254 118Q209 118 171.5 134.0Q134 150 104 175Q71 202 51.0 237.0Q31 272 31 313Q31 355 52.5 386.5Q74 418 109.0 435.5Q144 453 186 453Q232 453 268.0 438.5Q304 424 331 404V524H-5L-60 611V625H743L798 537V524H456V385Q473 396 493.0 402.5Q513 409 537 409Q575 409 606.0 393.5Q637 378 660 353Q707 303 707 233Q707 185 688.0 141.5Q669 98 639 62L538 137Q574 174 599.5 209.5Q625 245 625 277Q625 296 614.5 307.5Q604 319 585 319Q555 319 522.5 296.5Q490 274 456 242V-8H443L331 65V143Q315 132 295.0 125.0Q275 118 254 118ZM126 266Q126 242 143.0 226.0Q160 210 192 210Q228 210 263.0 228.5Q298 247 331 280V337Q294 355 247 355Q191 355 158.5 327.5Q126 300 126 266Z';

/** KalaConnect brand mark: ivory "क" on a sindoor → turmeric tile. */
export function KalaConnectIcon({ width = 32, height = 32, className, ...rest }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 32 32"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="KalaConnect"
      className={className}
      {...rest}
    >
      <defs>
        <linearGradient id="kc-mark" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#B4411A" />
          <stop offset="100%" stopColor="#A16207" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="7" fill="url(#kc-mark)" />
      <path fill="#FBF7F0" transform="translate(6.406 24.021) scale(0.026 -0.026)" d={KA_PATH} />
    </svg>
  );
}
