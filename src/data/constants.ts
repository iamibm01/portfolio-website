import { NavigationItem } from '../types'

// Personal Information
export const PERSONAL_INFO = {
  name: 'Muhammad Ibraheem',
  firstName: 'Muhammad',
  lastName: 'Ibraheem',
  email: 'hello@iamibm.me',
  phone: '+92 XXX XXXXXXX',
  location: 'Lahore, Pakistan',
  title: 'Full-Stack AI Engineer',
  tagline: 'Full-stack engineer building AI into real products.',
  statement: 'I build AI into products, end to end.',
  bio: `I'm a full-stack engineer specializing in AI integrations and automations. I work with RAG pipelines and agentic systems, backed by React and Next.js on the front and Node.js, NestJS and PostgreSQL behind them. I care about what happens after the demo: reliability, performance and interfaces that make AI feel useful. I'm drawn to startups and SaaS teams turning AI into real product features.`,
  availability: 'Open to full-time and freelance opportunities',
}

// Navigation Items
export const NAV_ITEMS: NavigationItem[] = [
  {
    label: 'About',
    href: '#about',
  },
  {
    label: 'Projects',
    href: '#projects',
  },
  {
    label: 'Experience',
    href: '#experience',
  },
  {
    label: 'Contact',
    href: '#contact',
  },
]
