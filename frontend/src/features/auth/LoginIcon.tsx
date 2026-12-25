const ICONS = {
  user: ['M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z', 'M5 20a7 7 0 0 1 14 0'],
  lock: [
    'M6.5 10h11a2.5 2.5 0 0 1 2.5 2.5v6a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5v-6A2.5 2.5 0 0 1 6.5 10Z',
    'M8 10V7a4 4 0 0 1 8 0v3',
  ],
  show: [
    'M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z',
    'M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  ],
  hide: [
    'M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8',
    'M9.9 5.2A10.8 10.8 0 0 1 12 5c6.3 0 9.5 7 9.5 7a16 16 0 0 1-2.5 3.1M6.2 6.2C3.8 8 2.5 12 2.5 12s3.2 7 9.5 7c1.5 0 2.8-.4 3.9-1.1',
  ],
  arrow: ['M5 12h14M13 6l6 6-6 6'],
};

export function LoginIcon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'arrow' ? 2 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name].map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}
