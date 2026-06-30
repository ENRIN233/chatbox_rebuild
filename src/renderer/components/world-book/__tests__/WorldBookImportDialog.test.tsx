// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithMantine } from '../../test-utils'
import { WorldBookImportDialog } from '../WorldBookImportDialog'

// Mock the world-book store
vi.mock('@/character/world-book', () => ({
  getWorldBookStore: () => ({
    importFromJSON: vi.fn().mockResolvedValue({
      id: 'new-book-id',
      book: { entries: { e1: { id: 'e1' }, e2: { id: 'e2' } } },
    }),
    list: vi.fn().mockResolvedValue([
      { id: 'new-book-id', name: 'Imported Book', entryCount: 2 },
    ]),
  }),
}))

// Mock react-dropzone
vi.mock('react-dropzone', () => ({
  useDropzone: ({ onDrop }: any) => ({
    getRootProps: () => ({}),
    getInputProps: () => ({ 'data-testid': 'dropzone-input' }),
    isDragActive: false,
    open: vi.fn(),
  }),
}))

describe('WorldBookImportDialog', () => {
  const defaultProps = {
    opened: true,
    onClose: vi.fn(),
    onImported: vi.fn(),
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the dialog when opened', () => {
    renderWithMantine(<WorldBookImportDialog {...defaultProps} />)
    expect(screen.getByText('Import World Book')).toBeDefined()
  })

  it('shows the drop zone in idle state', () => {
    renderWithMantine(<WorldBookImportDialog {...defaultProps} />)
    expect(screen.getByText(/drop a world book json/i)).toBeDefined()
  })

  it('displays a browse files button', () => {
    renderWithMantine(<WorldBookImportDialog {...defaultProps} />)
    expect(screen.getByText(/browse files/i)).toBeDefined()
  })

  it('does not render content when closed', () => {
    renderWithMantine(<WorldBookImportDialog {...defaultProps} opened={false} />)
    expect(screen.queryByText('Import World Book')).toBeNull()
  })
})
