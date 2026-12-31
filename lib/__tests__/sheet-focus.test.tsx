// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { useState } from 'react';
import { render, fireEvent, cleanup, screen } from '@testing-library/react';
import { Sheet } from '@/components/sheet';

function Harness({ onClosed }: { onClosed?: () => void }) {
  const [text, setText] = useState('');
  return (
    // Inline onClose is the real-world case (parents pass arrow functions).
    <Sheet open onClose={() => onClosed?.()} label="Test sheet">
      <input aria-label="note" value={text} onChange={(e) => setText(e.target.value)} />
    </Sheet>
  );
}

afterEach(cleanup);

describe('Sheet focus stability', () => {
  it('focuses the first field on open, not the close button', () => {
    render(<Harness />);
    expect(document.activeElement).toBe(screen.getByLabelText('note'));
  });

  it('keeps focus in the field while typing with an inline onClose', () => {
    render(<Harness />);
    const input = screen.getByLabelText('note') as HTMLInputElement;
    input.focus();

    fireEvent.change(input, { target: { value: 'a' } });
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('a');

    fireEvent.change(input, { target: { value: 'ab' } });
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('ab');
  });

  it('Escape calls the latest onClose', () => {
    let closed = 0;
    render(<Harness onClosed={() => (closed += 1)} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(closed).toBe(1);
  });

  it('does not jump to the first field while typing in a later field', () => {
    function TwoFields() {
      const [first, setFirst] = useState('');
      const [second, setSecond] = useState('');
      return (
        <Sheet open onClose={() => {}} label="Two fields">
          <input aria-label="first" value={first} onChange={(e) => setFirst(e.target.value)} />
          <input aria-label="second" value={second} onChange={(e) => setSecond(e.target.value)} />
        </Sheet>
      );
    }
    render(<TwoFields />);
    const second = screen.getByLabelText('second') as HTMLInputElement;
    second.focus();
    fireEvent.change(second, { target: { value: 'x' } });
    expect(document.activeElement).toBe(second);
    fireEvent.change(second, { target: { value: 'xy' } });
    expect(document.activeElement).toBe(second);
  });
});

