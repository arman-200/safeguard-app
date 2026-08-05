/**
 * SafeGuard Parent — Command-center dark theme.
 * Navy/electric-blue palette used for both light & dark since this is a
 * security monitoring app that always renders dark.
 */
const base = {
  text: '#f0f4ff',
  tint: '#3b82f6',
  background: '#060d1a',
  foreground: '#f0f4ff',
  card: '#0f172a',
  cardForeground: '#e2e8f0',
  primary: '#3b82f6',
  primaryForeground: '#ffffff',
  secondary: '#1e293b',
  secondaryForeground: '#94a3b8',
  muted: '#1a2540',
  mutedForeground: '#64748b',
  accent: '#f59e0b',
  accentForeground: '#ffffff',
  destructive: '#ef4444',
  destructiveForeground: '#ffffff',
  border: '#1e2d45',
  input: '#1a2540',
  success: '#22c55e',
  warning: '#f59e0b',
  danger: '#ef4444',
  info: '#38bdf8',
};

const colors = {
  light: base,
  dark: base,
  radius: 12,
};

export default colors;
