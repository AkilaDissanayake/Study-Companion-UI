import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ChatMessage from './ChatMessage';

vi.mock('../services/api', () => ({
  downloadFileBlob: vi.fn().mockResolvedValue(new Blob(['fake pdf bytes'])),
}));

import { downloadFileBlob } from '../services/api';

beforeEach(() => {
  vi.clearAllMocks();
  window.URL.createObjectURL = vi.fn().mockReturnValue('blob:fake-url');
  window.URL.revokeObjectURL = vi.fn();
  window.open = vi.fn();
});

describe('ChatMessage citation rendering', () => {
  it('renders a file citation without the internal "(Chunk N)" detail, but keeps it in the tooltip', () => {
    render(
      <ChatMessage
        role="bot"
        text="See [Bio101.pdf (Chunk 3)](file://Bio101.pdf) for details."
      />
    );

    const chip = screen.getByRole('button', { name: /Bio101\.pdf/i });
    expect(chip).toHaveTextContent('Bio101.pdf');
    expect(chip).not.toHaveTextContent('Chunk 3');
    expect(chip.getAttribute('title')).toContain('Chunk 3');
  });

  it('clicking a file citation chip downloads the file by name alone, so the backend finds its subject folder', () => {
    render(
      <ChatMessage
        role="bot"
        text="See [Bio101.pdf (Chunk 3)](file://Bio101.pdf) for details."
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Bio101\.pdf/i }));

    expect(downloadFileBlob).toHaveBeenCalledWith('Bio101.pdf');
  });

  it('decodes URL-encoded file names in citations', () => {
    render(
      <ChatMessage
        role="bot"
        text="See [Lecture Notes.pdf (Chunk 1)](file://Lecture%20Notes.pdf)."
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Lecture Notes\.pdf/i }));

    expect(downloadFileBlob).toHaveBeenCalledWith('Lecture Notes.pdf');
  });

  it('falls back to the hostname when the model wrote the raw URL as the link text', () => {
    render(
      <ChatMessage
        role="bot"
        text="Learn more at [https://en.wikipedia.org/wiki/Photosynthesis](https://en.wikipedia.org/wiki/Photosynthesis)."
      />
    );

    const link = screen.getByRole('link');
    expect(link).toHaveTextContent('en.wikipedia.org');
    expect(link).toHaveAttribute('href', 'https://en.wikipedia.org/wiki/Photosynthesis');
  });

  it('uses the given source name for a web citation when one was provided', () => {
    render(
      <ChatMessage
        role="bot"
        text="Learn more at [Wikipedia](https://en.wikipedia.org/wiki/Photosynthesis)."
      />
    );

    const link = screen.getByRole('link', { name: /Wikipedia/i });
    expect(link).toHaveTextContent('Wikipedia');
  });
});
