import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { TaskTagSelect, type TaskTagOption } from './task-tag-select'

const OPTIONS: TaskTagOption[] = [
  { label: 'Low', value: 'low' },
  { label: 'High', value: 'high' },
]

function Harness({ onChange }: { onChange?: (value: string) => void }) {
  const [value, setValue] = useState('low')

  return (
    <TaskTagSelect
      ariaLabel='Priority'
      value={value}
      options={OPTIONS}
      onChange={(next) => {
        setValue(next)
        onChange?.(next)
      }}
    />
  )
}

describe('TaskTagSelect', () => {
  it('renders the selected tag and updates it from the dropdown', async () => {
    const onChange = vi.fn()
    const { getByRole } = await render(<Harness onChange={onChange} />)

    const trigger = getByRole('button', { name: /Priority: Low/i })
    await expect.element(trigger).toHaveTextContent('Low')

    await userEvent.click(trigger)
    await userEvent.click(getByRole('menuitem', { name: /High/i }))

    await expect
      .element(getByRole('button', { name: /Priority: High/i }))
      .toHaveTextContent('High')
    expect(onChange).toHaveBeenCalledOnce()
    expect(onChange).toHaveBeenCalledWith('high')
  })
})
