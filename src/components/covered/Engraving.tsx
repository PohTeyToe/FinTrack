import { memo } from 'react';
import { Expense } from '../../types';

// Two inks, like a drawing printed on the roll before the receipt is written.
const ink = 'currentColor';
const paper = '#fffcdf';
const cab = (
  <>
    <path fill={ink} stroke="none" d="M12 95l114-6 22 4-9 3-85 5z"/>
    <path d="M19 64l8-16 22-3 17-19q5-6 19-6h21q9 0 17 10l12 16 11 4 3 23-6 8-109 7-16-9z" />
    <path fill={ink} d="M21 63l58-2 11-13 50-1 8 6 1 20-4 6-114 7-13-6z"/>
    <path d="M19 62l10-14 47-2 14 3-9 14-58 3zM56 44l14-17 27-1-10 18zM94 44l9-18 6 1 4 16zM119 43l-4-14 13 14z"/>
    <path fill={ink} d="M75 23l4-10 17-1 6 10z"/>
    <path stroke={paper} strokeWidth="2" d="M82 17h11M111 55l-6 1m15-2h4M115 48l1 18M33 71h25m-24 4h22M91 62l36-3"/>
    <path d="M14 77l66-3 1 7-61 4z"/>
    <ellipse cx="25" cy="72" rx="5" ry="6"/><ellipse cx="70" cy="70" rx="6" ry="7"/>
    <path d="M30 85q3 12 11 8l6-9M82 81q0 15 11 13l6-1V70z" fill={ink}/>
    <ellipse cx="96" cy="81" rx="9" ry="12"/><ellipse cx="96" cy="81" rx="3" ry="5" fill={ink}/>
    <ellipse cx="136" cy="76" rx="8" ry="11"/><ellipse cx="136" cy="76" rx="2" ry="4" fill={ink}/>
    <path d="M37 54l25-1M9 42h22M19 36h23M37 30h11M122 17l8-9m1 15 11-5" strokeWidth="2.5"/>
  </>
);
const cleaning = (
  <>
    <path fill={ink} stroke="none" d="M15 96q1-5 69-6l64-1-31 7-51 4z"/>
    <g transform="rotate(-9 58 55)">
      <path d="M42 27h20v22l9 16 1 28H24l3-37 13-10z"/>
      <path fill={ink} d="M40 27h23v8H40zM37 13l32-4 13 4v10l-12-1-11 7-19-4z"/>
      <path d="M65 23q1 9 8 14l-2-15M32 43l11-10M28 49l6-6"/>
      <path fill={ink} d="M28 59h42v23H26z"/>
      <path stroke={paper} strokeWidth="2" d="M35 66h24m-26 5h21m-22 5h13"/>
    </g>
    <g transform="rotate(9 97 58)">
      <path d="M82 45h44l-8 45H89z"/>
      <path fill={ink} d="M79 43h50v8H79zM83 57l5 34h25l4-34z"/>
      <path d="M86 44l3-21 6-1 2 21m8-1 1-30 9 2-5 28m5-2 9-18 7 4-11 17"/>
      <path d="M96 64l9-2m-8 9 9-2m-7 9 8-2" stroke={paper} strokeWidth="2"/>
    </g>
    <path d="M62 82l27-8 18 6-1 12-28 5-17-4zM63 83l16 5 26-7M79 88v8"/>
    <path fill={ink} d="M63 86l16 4 26-6v5l-26 4-16-4z"/>
    <path d="M74 15l9-4m-8 9 10-1m-11 5 8 3M22 67l-8-3m10 10-12 1" strokeWidth="2.5"/>
  </>
);
const groceries = (
  <>
    <path fill={ink} stroke="none" d="M22 95l94-7 29 5-63 7z"/>
    <g transform="rotate(-16 58 40)">
      <rect x="41" y="5" width="19" height="72" rx="10"/>
      <path d="M43 21l11-5m-10 16 11-6M44 43l11-5"/>
    </g>
    <path d="M63 48Q52 22 76 27q15-25 23 4 21-24 23 1 12 7-1 24z" fill={ink}/>
    <path d="M84 45l-7-12m26 15 10-17m-12 16 2-13" stroke={paper} strokeWidth="2"/>
    <path d="M31 40l9 4 8-4 8 5 8-4 10 5 11-5 9 5 9-5 12 2 11-3-9 50-23 6-56-5z"/>
    <path d="M94 47v48l23-5 9-49-12 4-10-3z" fill={ink}/>
    <path d="M108 49l-5 32 10 6m-10-6-5 6" stroke={paper} strokeWidth="2"/>
    <path d="M48 52q-1 24 17 24 15 0 15-21M43 84l29 3M26 33l-9-5m10-2-5-10m109 18 9-6"/>
  </>
);
const tap = (
  <>
    <path d="M40 67v-8q0-22 25-22h23V26h16v11h34v22h-35q-9 12-22 0H65v8z"/>
    <path d="M78 17h34m-17 0v10m-7-2h16M36 65h32v8H36zM133 30h12v35h-12z" fill={ink}/>
    <path fill={ink} d="M52 79q-18 16 0 20 16-1 0-20M92 40h10v17H92z"/>
    <path d="M40 86l-11 6m5-14-15 1m48 5 9 6M50 55q4-11 17-11" strokeWidth="2.5"/>
  </>
);
const cup = (
  <>
    <ellipse cx="79" cy="85" rx="61" ry="10" fill={ink} />
    <path d="M101 48q43-19 34 10-3 13-31 15v-8q22-8 22-14l-24 5z"/>
    <path d="M33 40q3 49 44 49 31 0 38-49z"/>
    <ellipse cx="74" cy="40" rx="41" ry="11"/><ellipse cx="74" cy="42" rx="34" ry="7" fill={ink}/>
    <path d="M85 80q14-4 20-25L94 58z" fill={ink}/>
    <path d="M60 27q-9-5-1-10 6-5 1-10m14 20q-9-5-1-10 6-5 1-10m15 21q-9-5-1-10 6-5 1-10" fill="none"/>
  </>
);
const game = (
  <>
    <path d="M75 40q-13-15-29-11-17 3-26 42-7 39 30 10l12-12h37l14 13q34 26 25-12-7-41-30-41-13 0-23 11z"/>
    <path d="M80 38q4-13 21-22l-2-8M42 49h9v-9h8v9h9v8h-9v9h-8v-9h-9z" fill={ink}/>
    <circle cx="100" cy="57" r="4" fill={ink}/><circle cx="114" cy="46" r="4" fill={ink}/>
    <path d="M70 59h8m4 0h8M45 14l5 8m-21-1 10 7m79-10 7-6" />
  </>
);
const phone = (
  <>
    <path d="M25 72q-7-30 23-42t73 2q23 11 14 37l-28-6-5-16q-18-7-45 2l-5 15z"/>
    <path d="M21 71l31-11 6 10-35 13zm85-11 32 8-3 11-32-9z" fill={ink}/>
    <path d="M45 35q38-17 70-1M33 44l-11-6m14-1-8-12m93 14 10-10m-3 18 14-6M31 83q4 13 16 8c27-15 32 12 45-2" fill="none"/>
  </>
);
const bolt = (
  <>
    <path d="M80 8l-31 53 27-2-9 42 47-64-31 6 18-35z" fill={ink}/>
    <path d="M36 35l-15-7m16 23H12m30 16-16 7m100-23 19 3m-23 10 14 10m-24 2 9 14M64 18l-2-9" />
  </>
);
const sandwich = (
  <>
    <path d="M24 70h112l-9 16q-50 10-93 0z"/>
    <path d="M32 55h96q20 2 8 14l-12 2H34q-19-1-2-16z" fill={ink}/>
    <path d="M28 52q-11 15 7 8 17-6 23 1t16-3l18 12 17-10q35 6 21-7z"/>
    <path d="M26 49q6-32 51-32 48 0 57 32z"/>
    <path d="M58 30l4-2m14 12 4-2m13-9 4 2m-51 7 4-2m60 4 4-2M34 11l6 11m80-13-5 10" />
  </>
);
const bus = (
  <>
    <path fill={ink} stroke="none" d="M22 96l44-6 69 1-12 6-70 4z" />
    <path d="M42 85l-1-60q0-14 12-14l57 2q9 1 9 12l2 56-13 6z" />
    <path d="M43 30l74 1 1 30-74-1zM50 84v8q1 6 10 4l3-11m37 0v9q3 3 11 0l1-10M61 17h35v7H61z" fill={ink} />
    <path d="M50 35h27l-9 18H50zm33 0l29 1v18l-36-1z" />
    <path d="M42 37l-10-3 1 14m88-12 9-1v13M42 67l77 2m-49 8h22M24 52l-8-7m7 16h-9m124-7 9-5" />
    <circle cx="55" cy="76" r="4" fill={ink}/><circle cx="108" cy="77" r="4" fill={ink}/>
  </>
);
const television = (
  <>
    <path fill={ink} stroke="none" d="M25 96l107-7 12 6-21 2-82 4z"/>
    <path d="M48 96l9-15 8 1-12 14zm56-15 6 13 7-1-7-14zM59 9l18 18 22-20M18 25l121-3-2 59-114 5z" />
    <path d="M28 31l87-2-1 46-82 4zM122 63h9m-9 6h8" fill={ink}/>
    <path d="M61 38l26 14-25 16z" stroke="none"/>
    <circle cx="126" cy="38" r="5"/><circle cx="126" cy="52" r="3" fill={ink}/>
    <path d="M145 28l9-6m-8 14 8 1M9 37l-5-6" strokeWidth="2.5"/>
  </>
);
const router = (
  <>
    <path fill={ink} stroke="none" d="M11 94l108-5 32 4-49 7-64-1z"/>
    <path d="M34 72l-5-46 6-1 5 46zm85 2 5-52 6 2-4 50z" fill={ink}/>
    <path d="M16 75l26-15 78 1 20 13-2 16-118 1z"/>
    <path d="M16 75l124-1-2 16-118 1z" fill={ink}/>
    <path d="M33 83h4m7 0h4m8 0h4m44-1h20" stroke={paper}/>
    <path d="M50 23q27-28 57 0M61 34q18-18 35 0M71 44q8-8 15 0" fill="none" strokeWidth="6" />
    <circle cx="79" cy="53" r="2" fill={ink} />
  </>
);
const dinner = (
  <>
    <path fill={ink} stroke="none" d="M19 91l123-6 6 5-49 10z" />
    <circle cx="80" cy="53" r="42"/><circle cx="80" cy="53" r="31"/>
    <path d="M25 17l2 20m-9-19 2 24q1 6 8 7l1 38m4-70 2 25q0 6-7 7M136 15q-13 11-12 40l8 1-2 33 5-2z" />
    <path d="M57 51q0-16 20-15 18 1 14 17-2 7-12 6-22 7-22-8z" fill={ink}/>
    <path d="M72 45q9-4 11 4" stroke={paper} fill="none"/>
    <path d="M70 68l20-3m-11 10 17-4m-6-11 12-7m-7-3 5-6"/>
  </>
);
const book = (
  <g transform="rotate(-6 80 53)">
    <path d="M14 20h132v67q-33-8-66 6-32-14-66-6z" fill={ink}/>
    <path d="M20 12q24-7 60 9 28-14 60-9v67q-35-4-60 9-26-13-60-9zM80 21v67"/>
    <path d="M31 28q21-2 36 5M31 41q20-2 36 5M31 54q20-2 28 2M93 33q15-7 36-5M93 46q14-6 36-5M93 59q13-6 26-5"/>
  </g>
);
const motifs: Record<string, JSX.Element> = {
  'Books': book, 'Ride share': cab, 'Home supplies': cleaning, 'Grocery shopping': groceries,
  'Phone bill': phone, 'Electric bill': bolt, 'Water bill': tap, 'Coffee shop': cup,
  'Video game': game, 'Monthly transit pass': bus, 'Internet bill': router,
  'Streaming subscription': television, 'Restaurant dinner': dinner,
};
const ticket = (
  <g transform="rotate(-12 80 53)">
    <path fill={ink} d="M15 28h126v18q-16 13 0 26v17H15V72q16-13 0-26z"/>
    <path d="M19 21h126v18q-16 13 0 26v17H19V65q16-13 0-26z"/>
    <path d="M109 23v57" strokeDasharray="5 6"/>
    <path d="M66 31l6 14 16 1-12 10 4 15-14-8-14 8 4-15-12-10 16-1z" fill={ink}/>
    <path d="M119 33v37m7-37v37" strokeWidth="2"/>
  </g>
);
const tag = (
  <>
    <path d="M26 60l60-42 37 7 6 38-60 40z" fill={ink}/>
    <path d="M23 52l60-42 37 7 6 38-60 41z"/>
    <path d="M44 54l37-26m-27 36 27-19m-19 28 36-26"/>
    <circle cx="105" cy="32" r="6"/>
    <path d="M105 32q29-43 43-20 12 23-24 24" fill="none"/>
  </>
);
const category = { bills: bolt, transport: cab, food: sandwich, entertainment: ticket, other: tag };

export const Engraving = memo(({ expense }: { expense: Expense }) => (
  <svg viewBox="0 0 160 106" aria-hidden="true" className="engraving" stroke={ink} strokeLinejoin="round"
    strokeLinecap="round" strokeWidth="3.5" fill={paper}>
    {Object.prototype.hasOwnProperty.call(motifs, expense.description) ? motifs[expense.description] : category[expense.category]}
  </svg>
));
