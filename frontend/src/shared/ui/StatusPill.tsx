import type { StatusLabel } from '../lib/subscription';

export const StatusPill = ({ label, tone }: StatusLabel) => <span className={`pill ${tone}`}>{label}</span>;
