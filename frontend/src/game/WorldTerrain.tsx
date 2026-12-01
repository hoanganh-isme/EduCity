import { gardens, groves } from './worldLayout';
import { Sprite } from './sprites';

const roads = [
  'M208 369 C268 309 320 253 405 237 S550 198 622 205 S767 222 836 238 S951 305 1001 413',
  'M208 369 C191 468 268 578 373 624 S539 620 620 625 S760 639 824 614 S973 525 1001 413',
  'M405 237 C456 297 515 342 607 431 C672 498 736 552 824 614',
  'M836 238 C793 305 705 352 607 431 C514 513 441 560 373 624',
  'M622 205 C629 276 625 353 607 431 S606 575 620 625',
  'M208 369 C336 409 461 445 607 431 S865 399 1001 413',
];

export function WorldTerrain({ greenIndex }: { greenIndex: number }) {
  return <>
    <svg className="edu25d-terrain" viewBox="0 0 1200 735" aria-hidden="true">
      <defs>
        <linearGradient id="edu25d-sky" x2="0" y2="1">
          <stop stopColor="#48c9f3" /><stop offset="1" stopColor="#d8faff" />
        </linearGradient>
        <linearGradient id="edu25d-grass" x2=".4" y2="1">
          <stop stopColor={greenIndex < 30 ? '#a3b76a' : '#b4e979'} />
          <stop offset=".55" stopColor={greenIndex < 30 ? '#aab975' : '#a2df60'} />
          <stop offset="1" stopColor={greenIndex < 30 ? '#869a60' : '#80ca55'} />
        </linearGradient>
        <linearGradient id="edu25d-hills" x2=".55" y2="1">
          <stop stopColor="#b8ee87" /><stop offset="1" stopColor="#4dab84" />
        </linearGradient>
        <linearGradient id="edu25d-pond" x2=".6" y2="1">
          <stop stopColor="#7ee6f4" /><stop offset=".45" stopColor="#4dcbee" />
          <stop offset="1" stopColor="#259fd3" />
        </linearGradient>
        <radialGradient id="edu25d-patch">
          <stop stopColor="#dfffa4" stopOpacity=".66" /><stop offset="1" stopColor="#dfffa4" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path fill="url(#edu25d-sky)" d="M0 0h1200v340H0z" />
      <circle cx="1063" cy="57" r="47" fill="#fff8ba" opacity=".82" />
      <path fill="#a3e4bf" d="M0 182Q45 66 113 151Q192-8 288 132Q351 38 443 140Q555-42 646 129Q723 25 818 136Q920 41 1010 130Q1104-22 1200 116V265H0Z" />
      <path fill="url(#edu25d-hills)" d="M0 178Q80 73 154 172Q247 41 340 166Q409 101 466 148Q559 49 662 164Q754 102 802 165Q914 40 1004 160Q1100 65 1200 181V296H0Z" />
      <path fill="url(#edu25d-grass)" d="M0 219C195 129 370 161 586 151C811 128 1025 163 1200 231V735H0Z" />
      <ellipse cx="260" cy="320" rx="340" ry="177" fill="url(#edu25d-patch)" />
      <ellipse cx="910" cy="515" rx="380" ry="205" fill="url(#edu25d-patch)" />
      <ellipse cx="653" cy="269" rx="182" ry="69" fill="#7cca63" opacity=".22" />
      <path d="M0 502C79 489 153 518 161 561S125 591 113 632c-7 35 55 55 82 103H0Z"
        fill="#cfae75" stroke="#86bd56" strokeWidth="21" />
      <path d="M0 507C83 497 148 526 150 561S119 585 105 627c-13 39 57 68 73 108H0Z" fill="url(#edu25d-pond)" />
      <g fill="none" stroke="#d0fffb" strokeWidth="4" strokeLinecap="round">
        <path className="edu25d-waterline edu25d-ambient-motion" d="M8 552q37-8 67 4m-34 111q31-6 58 1" />
        <path className="edu25d-waterline edu25d-waterline--late edu25d-ambient-motion"
          d="M11 592q25-5 44 0m-13 112q46-5 84 8" />
      </g>
      <g fill="none" strokeLinecap="round">
        {roads.map((d) => <path key={d} d={d} transform="translate(0 4)" stroke="#79b54f" strokeWidth="22" opacity=".4" />)}
        {roads.map((d) => <path key={d} d={d} stroke="#f6e9b7" strokeWidth="20" />)}
        {roads.map((d) => <path key={d} d={d} stroke="#fff4d1" strokeWidth="13" />)}
      </g>
      <ellipse cx="607" cy="432" rx="130" ry="72" fill="#79bb4c" opacity=".55" />
      <ellipse cx="607" cy="428" rx="119" ry="65" fill="#f8edc6" />
      <ellipse cx="607" cy="426" rx="98" ry="50" fill="#a7dd63" />
      <g fill="#ddf685" opacity=".7">
        {[ [283, 396], [345, 418], [541, 563], [115, 441], [867, 477], [1023, 465], [1100, 507], [924, 655] ].map(([x,y]) =>
          <path key={x} d={`M${x} ${y}q2-10 7-12l-1 9q6-6 11-4l-9 10z`} />)}
      </g>
    </svg>
    <div className="edu25d-flock edu25d-ambient-motion" aria-hidden="true">
      <span><i className="edu25d-bird-wings edu25d-ambient-motion" /></span>
      <span><i className="edu25d-bird-wings edu25d-ambient-motion" /></span>
      <span><i className="edu25d-bird-wings edu25d-ambient-motion" /></span>
    </div>
    {([ [150, 117, 167], [466, 78, 102], [872, 92, 141], [1100, 132, 183] ] as const).map(([x, y, width], index) =>
      <div key={x} className="edu25d-ambient" style={{ left: x, top: y, width }}>
        <Sprite asset="cloud" className="edu25d-cloud edu25d-ambient-motion" style={{ animationDelay: `-${index * 4}s` }} />
      </div>)}
    {groves.map(([x, y, width], index) =>
      <div className="edu25d-ambient" key={x} style={{ left: x, top: y, width, zIndex: y }}>
        <Sprite asset="tree" className={index % 3 === 0 ? 'edu25d-sway edu25d-ambient-motion' : undefined}
          style={{ animationDelay: `-${index * .61}s` }} />
      </div>)}
    {gardens.map(([x, y, width]) =>
      <div className="edu25d-ambient" key={x} style={{ left: x, top: y, width, zIndex: y }}>
        <Sprite asset="flowers" />
      </div>)}
  </>;
}
