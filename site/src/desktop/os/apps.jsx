import AboutApp from '../apps/AboutApp'
import AchievementsApp from '../apps/AchievementsApp'
import AdminApp from '../apps/AdminApp'
import ArchiveApp from '../apps/ArchiveApp'
import EventDetailApp from '../apps/EventDetailApp'
import EventsApp from '../apps/EventsApp'
import LoginApp from '../apps/LoginApp'
import MailApp from '../apps/MailApp'
import MyComputerApp from '../apps/MyComputerApp'
import NotFoundApp from '../apps/NotFoundApp'
import PhotoViewerApp from '../apps/PhotoViewerApp'
import ProjectDetailApp from '../apps/ProjectDetailApp'
import ProjectsApp from '../apps/ProjectsApp'
import RecruitApp from '../apps/RecruitApp'
import ResetPasswordApp from '../apps/ResetPasswordApp'
import SignupApp from '../apps/SignupApp'
import TeamApp from '../apps/TeamApp'
import VerifyEmailApp from '../apps/VerifyEmailApp'
import VerifyPendingApp from '../apps/VerifyPendingApp'
import WelcomeApp from '../apps/WelcomeApp'

const navigate = (label, route) => ({ label, action: `navigate:${route}` })

const notepadMenus = [
  {
    label: 'File',
    items: [{ label: 'Close', action: 'close' }],
  },
  {
    label: 'Help',
    items: [{ label: 'About NSDC', action: 'about' }],
  },
]

const systemMenus = [
  {
    label: 'File',
    items: [{ label: 'Close', action: 'close' }],
  },
  {
    label: 'Help',
    items: [{ label: 'About NSDC', action: 'about' }],
  },
]

const explorerMenus = [
  {
    label: 'File',
    items: [{ label: 'Close', action: 'close' }],
  },
  {
    label: 'Go',
    items: [{ label: 'Home', action: 'home' }],
  },
  {
    label: 'Favorites',
    items: [
      navigate('About', '/about'),
      navigate('Events', '/registrations'),
      navigate('Team', '/team'),
      navigate('Projects', '/projects'),
      navigate('Archive', '/archive'),
    ],
  },
  {
    label: 'Help',
    items: [{ label: 'About NSDC', action: 'about' }],
  },
]

export const apps = {
  welcome: {
    title: 'Welcome.txt - Notepad',
    icon: 'notepad',
    route: null,
    heading: 'Welcome',
    width: 500,
    height: 390,
    minWidth: 360,
    minHeight: 240,
    Component: WelcomeApp,
    menus: notepadMenus,
  },
  mail: {
    title: 'You got mail',
    icon: 'mail',
    route: null,
    heading: 'You got mail',
    width: 400,
    height: 260,
    minWidth: 320,
    minHeight: 220,
    Component: MailApp,
    menus: null,
    dialog: true,
  },
  myComputer: {
    title: 'My Computer',
    icon: 'computer',
    route: null,
    heading: 'My Computer',
    width: 480,
    height: 430,
    minWidth: 360,
    minHeight: 280,
    Component: MyComputerApp,
    menus: systemMenus,
  },
  about: {
    title: 'About.txt - Notepad',
    icon: 'notepad',
    route: '/about',
    heading: 'About',
    menuLabel: 'About.txt',
    keywords: ['club', 'mission'],
    width: 640,
    height: 520,
    minWidth: 380,
    minHeight: 280,
    Component: AboutApp,
    menus: notepadMenus,
  },
  events: {
    title: 'Events',
    icon: 'folder',
    route: '/registrations',
    heading: 'Events',
    menuLabel: 'Events',
    keywords: ['registrations', 'calendar', 'upcoming'],
    width: 860,
    height: 540,
    minWidth: 560,
    minHeight: 340,
    Component: EventsApp,
    menus: explorerMenus,
  },
  eventDetail: {
    title: 'Event',
    icon: 'text',
    route: null,
    heading: 'Event',
    width: 920,
    height: 640,
    minWidth: 560,
    minHeight: 400,
    Component: EventDetailApp,
    menus: systemMenus,
  },
  projectDetail: {
    title: 'Project',
    icon: 'chart',
    route: null,
    heading: 'Project',
    width: 920,
    height: 640,
    minWidth: 560,
    minHeight: 400,
    Component: ProjectDetailApp,
    menus: systemMenus,
  },
  achievements: {
    title: 'Achievements',
    icon: 'chart',
    route: '/achievements',
    heading: 'Achievements',
    keywords: ['awards'],
    width: 800,
    height: 500,
    minWidth: 520,
    minHeight: 320,
    Component: AchievementsApp,
    menus: explorerMenus,
  },
  team: {
    title: 'Team',
    icon: 'user',
    route: '/team',
    heading: 'Team',
    keywords: ['members', 'people'],
    width: 760,
    height: 520,
    minWidth: 520,
    minHeight: 320,
    Component: TeamApp,
    menus: systemMenus,
  },
  projects: {
    title: 'Projects',
    icon: 'chart',
    route: '/projects',
    heading: 'Projects',
    keywords: ['portfolio', 'student work'],
    width: 860,
    height: 540,
    minWidth: 560,
    minHeight: 340,
    Component: ProjectsApp,
    menus: explorerMenus,
  },
  archive: {
    title: 'Archive',
    icon: 'image',
    route: '/archive',
    heading: 'Archive',
    keywords: ['photos', 'gallery', 'media'],
    width: 860,
    height: 540,
    minWidth: 560,
    minHeight: 340,
    Component: ArchiveApp,
    menus: explorerMenus,
  },
  photoViewer: {
    title: 'Picture and Fax Viewer',
    icon: 'image',
    route: null,
    heading: 'Picture and Fax Viewer',
    width: 720,
    height: 560,
    minWidth: 360,
    minHeight: 280,
    Component: PhotoViewerApp,
    menus: null,
    dialog: true,
  },
  recruit: {
    title: 'Join NSDC',
    icon: 'mail',
    route: '/recruit',
    heading: 'Recruitment',
    menuLabel: 'Join NSDC',
    keywords: ['join', 'apply', 'membership'],
    width: 620,
    height: 620,
    minWidth: 420,
    minHeight: 380,
    Component: RecruitApp,
    menus: systemMenus,
  },
  admin: {
    title: 'Control Panel',
    icon: 'control',
    route: '/admin',
    heading: 'Admin access',
    width: 1000,
    height: 680,
    minWidth: 640,
    minHeight: 420,
    Component: AdminApp,
    menus: systemMenus,
  },
  login: {
    title: 'Enter Network Password',
    icon: 'user',
    route: '/login',
    heading: 'Log in',
    keywords: ['sign in', 'account'],
    width: 430,
    height: 450,
    minWidth: 340,
    minHeight: 320,
    Component: LoginApp,
    menus: null,
    dialog: true,
  },
  signup: {
    title: 'Add User',
    icon: 'user',
    route: '/register',
    heading: 'Sign up',
    width: 470,
    height: 600,
    minWidth: 360,
    minHeight: 420,
    Component: SignupApp,
    menus: null,
    dialog: true,
  },
  verifyPending: {
    title: 'Verify email',
    icon: 'mail',
    route: '/verify-pending',
    heading: 'Verify your email',
    width: 460,
    height: 340,
    minWidth: 340,
    minHeight: 260,
    Component: VerifyPendingApp,
    menus: null,
    dialog: true,
  },
  verifyEmail: {
    title: 'Verifying email',
    icon: 'mail',
    route: '/verify-email',
    heading: 'Email verification',
    width: 460,
    height: 300,
    minWidth: 340,
    minHeight: 240,
    Component: VerifyEmailApp,
    menus: null,
    dialog: true,
  },
  resetPassword: {
    title: 'Reset password',
    icon: 'user',
    route: '/reset-password',
    heading: 'Reset your password',
    width: 460,
    height: 430,
    minWidth: 340,
    minHeight: 320,
    Component: ResetPasswordApp,
    menus: null,
    dialog: true,
  },
  notFound: {
    title: 'Cannot find file',
    icon: 'error',
    route: null,
    heading: 'Cannot find file',
    width: 440,
    height: 220,
    minWidth: 320,
    minHeight: 180,
    Component: NotFoundApp,
    menus: null,
    dialog: true,
  },
}

const dynamicRoutes = [
  {
    appKey: 'eventDetail',
    pattern: /^\/registrations\/([^/]+)\/?$/,
    params: (match) => ({ id: decodeURIComponent(match[1]) }),
  },
  {
    appKey: 'projectDetail',
    pattern: /^\/projects\/([^/]+)\/?$/,
    params: (match) => ({ id: decodeURIComponent(match[1]) }),
  },
]

/** URL to `{ appKey, params }`; null is the desktop itself. */
export const routeForPath = (pathname) => {
  if (pathname === '/') return null
  const exact = Object.entries(apps).find(([, app]) => app.route === pathname)
  if (exact) return { appKey: exact[0], params: undefined }

  for (const route of dynamicRoutes) {
    const match = pathname.match(route.pattern)
    if (match) return { appKey: route.appKey, params: route.params(match) }
  }

  return { appKey: 'notFound', params: undefined }
}

export const appForPath = (pathname) => routeForPath(pathname)?.appKey ?? null

export const desktopIcons = [
  { id: 'my-computer', label: 'My Computer', icon: 'computer', appKey: 'myComputer' },
  { id: 'read-me', label: 'Read Me.txt', icon: 'notepad', appKey: 'welcome' },
  { id: 'events', label: 'Events', icon: 'folder', appKey: 'events' },
  { id: 'projects', label: 'Projects', icon: 'chart', appKey: 'projects' },
  { id: 'archive', label: 'Archive', icon: 'image', appKey: 'archive' },
  { id: 'join', label: 'Join NSDC', icon: 'mail', appKey: 'recruit' },
  { id: 'recycle', label: 'Recycle Bin', icon: 'bin', action: 'recycle' },
]

export const startPrograms = [
  'about',
  'events',
  'achievements',
  'team',
  'projects',
  'archive',
  'recruit',
  'login',
]

export const startDocuments = [
  { id: 'welcome-doc', label: 'Welcome.txt', icon: 'notepad', appKey: 'welcome' },
]

export const startSettings = []
