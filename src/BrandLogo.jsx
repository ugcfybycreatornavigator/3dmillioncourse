import React, { useId } from 'react';

export default function BrandLogo({ label = '3dmillionaire', width = 136 }) {
  const gold = useId();
  return (
    <svg
      className="brand-logo"
      role="img"
      aria-label={label}
      width={width}
      height={Math.round((width * 457) / 2044)}
      viewBox="88 67 2044 457"
      style={{ display: 'block', maxWidth: '100%', height: 'auto', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={gold}>
          <stop stopColor="#f8dc8b" />
          <stop offset="1" stopColor="#ba8228" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${gold})`}
        d="M88 129 197 67 327 170 456 67 566 129V286L461 348V199L327 307 192 199V348L88 286ZM88 326 192 388V436L88 374ZM461 388 566 326V374L461 436ZM88 415 192 477V524L88 462ZM461 477 566 415V462L461 524Z"
      />
      <g fill="currentColor" fillRule="evenodd">
        <path d="M672 100H951V197L833 259V267H846C919 267 962 309 962 370V378C962 455 907 501 811 501S662 453 662 378V360H735V376C735 415 764 436 812 436S889 415 889 378V369C889 338 866 320 824 320H744V240L870 173V165H672Z" />
        <path d="M1002 100H1160C1270 100 1326 150 1326 255V338C1326 444 1270 493 1160 493H1002V427H1054V166H1002ZM1129 168V425H1161C1223 425 1251 398 1251 338V255C1251 195 1223 168 1161 168Z" />
        <path d="M1379 100H1540C1617 100 1667 146 1667 220V230C1667 304 1617 350 1540 350H1454V493H1379ZM1454 168V282H1533C1571 282 1592 262 1592 229V221C1592 188 1571 168 1533 168Z" />
        <path d="M1710 493V100H1849L1916 442H1926L1993 100H2132V493H2059V155H2050L1983 493H1859L1792 155H1783V493Z" />
      </g>
    </svg>
  );
}
