// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Chip } from '@/components/ui/chip';
import { ProgressBar } from '@/components/ui/progress';
import { Stars } from '@/components/ui/stars';

afterEach(cleanup);

describe('Stars', () => {
  it('announces a read-only rating', () => {
    render(<Stars value={4} />);
    expect(screen.getByRole('img', { name: '4 out of 5 stars' })).toBeTruthy();
  });

  it('reports the tapped star and marks the current one pressed', () => {
    const onChange = vi.fn();
    render(<Stars value={2} onChange={onChange} label="Rate Paneer Tikka" />);
    fireEvent.click(screen.getByRole('button', { name: '4 stars' }));
    expect(onChange).toHaveBeenCalledWith(4);
    expect(screen.getByRole('button', { name: '2 stars' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('Chip and ProgressBar', () => {
  it('reflects the active filter chip and its count', () => {
    render(<Chip active count={3}>Tried</Chip>);
    const chip = screen.getByRole('button', { name: /Tried/ });
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(chip.textContent).toContain('3');
  });

  it('clamps the progress value', () => {
    render(<ProgressBar value={140} label="Menu progress" />);
    expect(
      screen.getByRole('progressbar', { name: 'Menu progress' }).getAttribute('aria-valuenow')
    ).toBe('100');
  });
});
