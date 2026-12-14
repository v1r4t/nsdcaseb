import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'

const renderDesktop = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <App boot={false} />
    </MemoryRouter>,
  )

describe('Desktop', () => {
  it('opens the welcome note, closes it, and reopens it from the desktop', async () => {
    const user = userEvent.setup()
    renderDesktop()

    expect(screen.getByRole('heading', { level: 1, name: 'Welcome' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /close welcome\.txt/i }))
    expect(screen.queryByRole('heading', { level: 1, name: 'Welcome' })).not.toBeInTheDocument()

    await user.dblClick(screen.getByRole('button', { name: 'Read Me.txt' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome' })).toBeInTheDocument()
  })

  it('opens a program from the start menu', async () => {
    const user = userEvent.setup()
    renderDesktop()

    await user.click(screen.getByRole('button', { name: 'Start' }))
    await user.click(screen.getByRole('menuitem', { name: 'Programs' }))

    const programs = screen.getByRole('menu', { name: 'Programs' })
    await user.click(within(programs).getByRole('menuitem', { name: 'Projects' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Projects' })).toBeInTheDocument()
  })
})
