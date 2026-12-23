// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LanguageBreakdown } from './LanguageBreakdown'

const names = ['Python', 'HTML', 'CSS', 'Shell', 'C', 'Rust', 'Go']
const percentages = [50, 20, 10, 8, 6, 4, 2]
const languages = names.map((name, index) => ({
  name,
  bytes: percentages[index] * 100,
  percentage: percentages[index],
}))

beforeEach(() => {
  // jsdom has no ResizeObserver, which Recharts uses to follow its container.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const chart = () => screen.getByRole('application', { name: /language percentages/ })
const announced = () => screen.getByRole('status').textContent
const press = (key: string) => fireEvent.keyDown(chart(), { key })

it('can be reached with the Tab key', () => {
  render(<LanguageBreakdown languages={languages} />)

  expect(chart().tabIndex).toBe(0)
  expect(announced()).toBe('')
})

it('reads each value with the arrow keys and stops at both ends', () => {
  render(<LanguageBreakdown languages={languages} />)

  press('ArrowRight')
  expect(announced()).toBe('Python: 50.0%, 5,000 bytes')
  press('ArrowRight')
  expect(announced()).toBe('HTML: 20.0%, 2,000 bytes')
  press('ArrowLeft')
  press('ArrowLeft')
  expect(announced()).toBe('Python: 50.0%, 5,000 bytes')

  // The chart combines the smallest languages.
  press('End')
  expect(announced()).toBe('Other (2): 6.0%, 600 bytes')
  press('ArrowRight')
  expect(announced()).toBe('Other (2): 6.0%, 600 bytes')
  press('Home')
  expect(announced()).toBe('Python: 50.0%, 5,000 bytes')
})

it('starts from the end with the left arrow key', () => {
  render(<LanguageBreakdown languages={languages.slice(0, 2)} />)

  press('ArrowLeft')
  expect(announced()).toBe('HTML: 20.0%, 2,000 bytes')
})

it('clears the selection on Escape and when focus leaves', () => {
  render(<LanguageBreakdown languages={languages} />)

  press('ArrowRight')
  press('Escape')
  expect(announced()).toBe('')

  press('ArrowRight')
  fireEvent.blur(chart())
  expect(announced()).toBe('')
})

it('leaves other keys and shortcuts to the browser', () => {
  render(<LanguageBreakdown languages={languages} />)

  // fireEvent returns false when the default action was prevented.
  expect(press('ArrowRight')).toBe(false)
  expect(press('Tab')).toBe(true)
  expect(fireEvent.keyDown(chart(), { key: 'ArrowLeft', altKey: true })).toBe(true)
  expect(announced()).toBe('Python: 50.0%, 5,000 bytes')
})

it('lists every language as text beside the chart', () => {
  render(<LanguageBreakdown languages={languages} />)

  const list = within(screen.getByRole('list'))
  expect(list.getAllByRole('listitem').map((item) => item.textContent)).toEqual(
    names.map((name, index) => `${name}${(percentages[index] * 100).toLocaleString('en')} bytes${percentages[index]}.0%`),
  )
})
