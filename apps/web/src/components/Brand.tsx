import { useId } from 'react';
import { usePrefs } from '../app/prefs';

/** Símbolo e nome "elo." do protótipo. */
export function Brand() {
  return (
    <>
      <svg className="brand-symbol" viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <path d="M20 20c-6-13-19-10-16 1s14 11 18-3 18-9 15 1-15 11-17 1Z" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
      <span>
        <span className="brand-name">elo<span style={{ color: 'var(--purple)' }}>.</span></span>
        <span className="brand-tag">FINANÇAS A DOIS</span>
      </span>
    </>
  );
}

/**
 * Carteira roxa em 3D do protótipo (SVG original). Os IDs dos gradientes são
 * únicos por instância para não colidir quando mais de uma carteira está montada.
 * O movimento (walletFloat) respeita prefers-reduced-motion e a preferência do casal.
 */
export function AnimatedWallet({ className = '' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const { animations } = usePrefs();
  const id = (n: string) => `${n}-${uid}`;
  const u = (n: string) => `url(#${id(n)})`;
  return (
    <div className={`wallet-art ${animations ? '' : 'paused'} ${className}`} aria-hidden="true">
      <svg viewBox="0 0 230 210" fill="none">
        <defs>
          <linearGradient id={id('walletBody')} x1="48" y1="75" x2="190" y2="187" gradientUnits="userSpaceOnUse">
            <stop stopColor="#D9CCFF" /><stop offset=".45" stopColor="#AE94EC" /><stop offset="1" stopColor="#8D70CD" />
          </linearGradient>
          <linearGradient id={id('walletSide')} x1="168" y1="94" x2="204" y2="177">
            <stop stopColor="#9476D6" /><stop offset="1" stopColor="#6848AF" />
          </linearGradient>
          <linearGradient id={id('walletCard')} x1="58" y1="34" x2="142" y2="103">
            <stop stopColor="#F2ECFF" /><stop offset="1" stopColor="#C4B1F2" />
          </linearGradient>
          <linearGradient id={id('coinGold')} x1="166" y1="29" x2="210" y2="72">
            <stop stopColor="#FFF0CE" /><stop offset=".5" stopColor="#EED5A4" /><stop offset="1" stopColor="#C4A4BF" />
          </linearGradient>
          <linearGradient id={id('coinEdge')} x1="180" y1="25" x2="212" y2="72">
            <stop stopColor="#EBCFA2" /><stop offset="1" stopColor="#AE83B2" />
          </linearGradient>
        </defs>
        <ellipse cx="126" cy="183" rx="78" ry="10" fill="#553C90" fillOpacity=".13" />
        <path d="M49 76 157 53c9-2 14 3 17 9l25 92c2 8-2 14-10 16L79 194c-9 2-15-3-18-11L37 95c-2-9 3-17 12-19Z" fill={u('walletSide')} />
        <path d="m68 31 76 3c5 0 8 4 8 8l-2 69-92-2 2-70c0-5 3-8 8-8Z" fill="#7E5BC0" transform="rotate(-16 106 71)" />
        <path d="m68 31 76 3c5 0 8 4 8 8l-2 69-92-2 2-70c0-5 3-8 8-8Z" fill={u('walletCard')} transform="rotate(-8 106 71)" />
        <path d="m78 49 42 4M77 57l23 2" stroke="#B19BD9" strokeWidth="3" strokeLinecap="round" transform="rotate(-8 106 71)" />
        <rect x="127" y="53" width="12" height="9" rx="2" fill="#E9DAAA" transform="rotate(-8 133 58)" />
        <path d="m46 79 109-23c6-1 10 1 12 7l29 94c2 7-1 12-8 14L77 195c-8 2-13-3-15-10L37 96c-2-7 1-15 9-17Z" fill={u('walletBody')} />
        <path d="m46 81 109-23c4-1 7 1 9 5" stroke="#E6DCFF" strokeWidth="1.5" strokeOpacity=".8" />
        <path d="m62 116 119-26 12 39-40 9c-11 2-21-4-24-14-2-8 2-15 10-18l43-10" fill="#B99DEB" />
        <path d="m148 111 41-9 8 28-40 9c-8 2-15-3-17-10-2-8 2-15 8-18Z" fill="#CBB3F2" stroke="#DDC9FA" />
        <circle cx="154" cy="124" r="5" fill="#8C6BC3" />
        <circle cx="154" cy="122" r="4" fill="#F2E6FA" />
        <path d="M67 176c3 9 8 10 14 9l41-9" stroke="#D7C4FA" strokeOpacity=".7" strokeWidth="1.5" strokeLinecap="round" />
        <ellipse cx="193" cy="47" rx="24" ry="23" transform="rotate(-30 193 47)" fill={u('coinEdge')} />
        <ellipse cx="189" cy="44" rx="22" ry="23" transform="rotate(-30 189 44)" fill={u('coinGold')} />
        <ellipse cx="189" cy="44" rx="17" ry="18" transform="rotate(-30 189 44)" stroke="#FFF0CF" strokeOpacity=".7" strokeWidth="1.4" />
        <path d="m190 32-4 24m9-20-7-2c-7-1-10 7-3 10l5 2c7 3 2 11-4 8l-6-2" stroke="#C1A0A2" strokeWidth="2" strokeLinecap="round" />
        <circle cx="43" cy="48" r="4" fill="#D5C8F4" fillOpacity=".6" />
        <path d="m210 111 3 6 6 1-5 4 1 6-5-3-5 3 1-6-5-4 6-1 3-6Z" fill="#E3D5F7" fillOpacity=".65" />
      </svg>
    </div>
  );
}
