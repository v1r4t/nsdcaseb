/**
 * The club facts the desktop may state without a fetch.
 * Fetched content takes precedence wherever it exists.
 */
export const CLUB = {
  name: 'National Student Data Corps',
  shortName: 'NSDC',
  chapter: 'Amrita Vishwa Vidyapeetham, Bengaluru',
  fullName: 'NSDC — National Student Data Corps',
  heroQuestion: 'What happens when students stop waiting for the future and start building it?',
  tagline: 'Code Awaken.',
  lede: 'NSDC is the National Student Data Corps chapter at Amrita Bengaluru — a student data community running events, projects and research in the open.',
  motto: 'Learn in public. Build for real. Pass it on.',
  email: 'nsdcaseb@gmail.com',
  founded: 'August 2024',
  foundedISO: '2024-08-01',
  location: 'Bengaluru, IN',
  instagram: 'https://www.instagram.com/nsdc_avvb/',
  linkedin: 'https://www.linkedin.com/company/nsdc-avv-b',
  discord: 'https://discord.gg/XeGgzAu93Z',
} as const;

export const SOCIALS = [
  { id: 'instagram', label: 'Instagram', href: CLUB.instagram },
  { id: 'linkedin', label: 'LinkedIn', href: CLUB.linkedin },
  { id: 'discord', label: 'Discord', href: CLUB.discord },
] as const;

export const NAV = [
  { label: 'About', href: '/about' },
  { label: 'Events', href: '/registrations' },
  { label: 'Archive', href: '/archive' },
  { label: 'Projects', href: '/projects' },
  { label: 'Team', href: '/team' },
  { label: 'Achievements', href: '/achievements' },
] as const;

/** Sentence-case a role string without fighting an already-cased value. */
export function roleLabel(role: string): string {
  return role.trim();
}
