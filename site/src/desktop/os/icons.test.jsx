import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Icon, iconNames } from './icons'

describe('Icon', () => {
  it('renders every named icon as a hidden svg', () => {
    for (const name of iconNames) {
      const { container, unmount } = render(<Icon name={name} />)
      const svg = container.querySelector('svg')
      expect(svg).not.toBeNull()
      expect(svg).toHaveAttribute('aria-hidden', 'true')
      unmount()
    }
  })
})
