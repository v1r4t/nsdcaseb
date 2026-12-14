import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'

describe('OS power', () => {
  it('shuts down and restarts', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <App boot={false} />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: 'Start' }))
    await user.click(screen.getByRole('menuitem', { name: 'Shut Down...' }))
    await user.click(screen.getByRole('button', { name: /^shut down$/i }))

    expect(screen.getByText(/safe to turn off/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /restart/i }))
    expect(screen.getByText(/Starting NSDC 96/i)).toBeInTheDocument()
  })
})
