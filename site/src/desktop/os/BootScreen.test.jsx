import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import BootScreen from './BootScreen'

describe('BootScreen', () => {
  it('shows the boot message and skips on click', async () => {
    const user = userEvent.setup()
    const onDone = vi.fn()

    render(<BootScreen onDone={onDone} />)

    expect(screen.getByText(/Starting NSDC 96/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /skip/i }))

    expect(onDone).toHaveBeenCalledTimes(1)
  })
})
