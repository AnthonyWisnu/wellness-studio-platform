const ICON_PATHS: Record<string, { d: string; evenodd?: boolean }> = {
  sessions: {
    d: 'M2 2h7v9H2V2Zm9 0h7v5h-7V2Zm0 7h7v9h-7V9ZM2 13h7v5H2v-5Z',
  },
  overview: {
    d: 'M2 2h7v9H2V2Zm9 0h7v5h-7V2Zm0 7h7v9h-7V9ZM2 13h7v5H2v-5Z',
  },
  manage: {
    d: 'M5 1h2.5v2h5V1H15v2h3v15H2V3h3V1Zm-1 6.5V16h12V7.5H4Zm2 2h3v3H6v-3Z',
    evenodd: true,
  },
  classes: {
    d: 'M2 2h7v7H2V2Zm9 0h7v7h-7V2ZM2 11h7v7H2v-7Zm9 0h7v7h-7v-7Z',
  },
  rules: {
    d: 'M4 5.5A3.5 3.5 0 0 1 7.5 2H14V0l4 3.25L14 6.5v-2H7.5A1.5 1.5 0 0 0 6 6v3H4V5.5Zm12 9A3.5 3.5 0 0 1 12.5 18H6v2l-4-3.25L6 13.5v2h6.5a1.5 1.5 0 0 0 1.5-1.5v-3h2v3.5Z',
  },
  attendance: {
    d: 'M7 1h6v2h4v16H3V3h4V1Zm1.5 2v1h3V3h-3Zm5.2 6.8-1.4-1.4L9 11.7 7.7 10.4l-1.4 1.4 2.7 2.7 4.7-4.7Z',
    evenodd: true,
  },
  accounts: {
    d: 'M7.5 9.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM1.5 17.5a5.5 5.5 0 0 1 11 0v.5h-11v-.5ZM14.5 10.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm0 1.5c2.2 0 4 1.8 4 4v2h-4.5v-1a6.9 6.9 0 0 0-1.6-4.4c.6-.4 1.3-.6 2.1-.6Z',
  },
  packages: {
    d: 'M2 4h16v4a2 2 0 0 0 0 4v4H2v-4a2 2 0 0 0 0-4V4Zm5.5 3.5h5v1.5h-5V7.5Zm0 3.5h7v1.5h-7V11Z',
    evenodd: true,
  },
  lockers: {
    d: 'M10 1a4 4 0 0 0-4 4v3H3v11h14V8h-3V5a4 4 0 0 0-4-4ZM8 8V5a2 2 0 1 1 4 0v3H8Zm1 4v4h2v-4H9Z',
    evenodd: true,
  },
  finance: {
    d: 'M2 3h15v3H4.5v1.5H18V17H2V3Zm11 8h3.5v2.5H13V11Z',
    evenodd: true,
  },
  events: {
    d: 'M3 2h2v16H3V2Zm3 0h11l-2.4 4.5L17 11H6V2Z',
  },
  policy: {
    d: 'M10 1.5 3 4.5v5c0 4.5 3 8.1 7 9.3 4-1.2 7-4.8 7-9.3v-5l-7-3Zm3.7 6.8-4.2 4.2-2.7-2.7 1.3-1.3 1.4 1.4 2.9-2.9 1.3 1.3Z',
    evenodd: true,
  },
  legal: {
    d: 'M4 2h8l4 4v12H4V2Zm2 2v12h8V7h-3V4H6Zm1.5 5.5h5V11h-5V9.5Zm0 3h5V14h-5v-1.5Z',
    evenodd: true,
  },
  content: {
    d: 'M2 3h16v4H2V3Zm0 6h10v8H2V9Zm12 0h4v8h-4V9Z',
  },
  payment: {
    d: 'M1.5 4h17v12h-17V4Zm1.5 3v2h14V7H3Zm0 5h5v2H3v-2Z',
    evenodd: true,
  },
  bookings: {
    d: 'M5 1h2.5v2h5V1H15v2h3v15H2V3h3V1Zm-1 6.5V16h12V7.5H4Zm2 2h3v3H6v-3Z',
    evenodd: true,
  },
  membership: {
    d: 'M2 4h16v4a2 2 0 0 0 0 4v4H2v-4a2 2 0 0 0 0-4V4Zm5.5 3.5h5v1.5h-5V7.5Zm0 3.5h7v1.5h-7V11Z',
    evenodd: true,
  },
  wallet: {
    d: 'M2 3h15v3H4.5v1.5H18V17H2V3Zm11 8h3.5v2.5H13V11Z',
    evenodd: true,
  },
  profile: {
    d: 'M10 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-4.4 0-7.5 2.4-7.5 5.5V19h15v-1.5c0-3.1-3.1-5.5-7.5-5.5Z',
  },
}

export function SidebarIcon({ id, size = 17 }: { id: string; size?: number }) {
  const spec = ICON_PATHS[id] ?? ICON_PATHS.classes
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="currentColor"
      fillRule={spec.evenodd ? 'evenodd' : undefined}
      clipRule={spec.evenodd ? 'evenodd' : undefined}
      aria-hidden="true"
    >
      <path d={spec.d} />
    </svg>
  )
}
