import { Component, Suspense, lazy, useMemo, useState } from 'react'
import LoginApp from '../apps/LoginApp'
import MailApp from '../apps/MailApp'
import NotFoundApp from '../apps/NotFoundApp'
import WelcomeApp from '../apps/WelcomeApp'

const appLoadingStyle = {
  flex: '1 1 auto',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '16px',
  background: 'var(--w98-face, #c0c0c0)',
  color: '#000000',
  fontFamily:
    "var(--w98-font, Tahoma, 'MS Sans Serif', 'Microsoft Sans Serif', 'Segoe UI', sans-serif)",
  fontSize: '12px',
  lineHeight: 1.25,
  boxShadow: 'inset 1px 1px 0 #ffffff, inset -1px -1px 0 #808080',
  textAlign: 'center',
}

const appErrorStyle = {
  ...appLoadingStyle,
  flexDirection: 'column',
  gap: '8px',
}

class LazyErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  handleRetry = () => {
    this.setState({ failed: false })
    this.props.onRetry?.()
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          className="app-loading app-loading--error"
          role="alert"
          style={appErrorStyle}
        >
          <p style={{ margin: 0 }}>This program could not start.</p>
          <button type="button" className="btn98" onClick={this.handleRetry}>
            Retry
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

/** Per-window Suspense boundary for lazily loaded app chunks. */
function LazyWindow({ loader, ...props }) {
  const [attempt, setAttempt] = useState(0)
  const App = useMemo(() => lazy(loader), [loader, attempt])
  return (
    <LazyErrorBoundary onRetry={() => setAttempt((current) => current + 1)}>
      <Suspense
        fallback={
          <div
            className="app-loading"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            style={appLoadingStyle}
          >
            Starting …
          </div>
        }
      >
        <App {...props} />
      </Suspense>
    </LazyErrorBoundary>
  )
}

const lazyApp = (loader) => {
  return function LazyAppWindow(props) {
    return <LazyWindow loader={loader} {...props} />
  }
}

const AboutApp = lazyApp(() => import('../apps/AboutApp'))
const AchievementsApp = lazyApp(() => import('../apps/AchievementsApp'))
const AdminApp = lazyApp(() => import('../apps/AdminApp'))
const ArchiveApp = lazyApp(() => import('../apps/ArchiveApp'))
const EventDetailApp = lazyApp(() => import('../apps/EventDetailApp'))
const EventsApp = lazyApp(() => import('../apps/EventsApp'))
const FindApp = lazyApp(() => import('../apps/FindApp'))
const MyComputerApp = lazyApp(() => import('../apps/MyComputerApp'))
const PhotoViewerApp = lazyApp(() => import('../apps/PhotoViewerApp'))
const ProjectDetailApp = lazyApp(() => import('../apps/ProjectDetailApp'))
const ProjectsApp = lazyApp(() => import('../apps/ProjectsApp'))
const RecruitApp = lazyApp(() => import('../apps/RecruitApp'))
const ResetPasswordApp = lazyApp(() => import('../apps/ResetPasswordApp'))
const SignupApp = lazyApp(() => import('../apps/SignupApp'))
const TeamApp = lazyApp(() => import('../apps/TeamApp'))
const VerifyEmailApp = lazyApp(() => import('../apps/VerifyEmailApp'))
const VerifyPendingApp = lazyApp(() => import('../apps/VerifyPendingApp'))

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
  find: {
    title: 'Find: All Files',
    icon: 'search',
    route: null,
    width: 560,
    height: 480,
    minWidth: 320,
    minHeight: 280,
    Component: FindApp,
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
