export const matches = (query: string) => window.matchMedia(query).matches;

export const isDesktop = () => matches('(min-width: 761px)');
export const prefersReducedMotion = () => matches('(prefers-reduced-motion: reduce)');
