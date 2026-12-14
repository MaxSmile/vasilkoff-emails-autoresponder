import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { FollowUpPage } from '../pages/FollowUpPage';

const { resolveFollowUp } = vi.hoisted(() => ({
  resolveFollowUp: vi.fn().mockResolvedValue({
    id: 'f1',
    recipient: 'a@example.com',
    attempt: 1,
    maxAttempts: 3,
    scheduledAt: '2026-01-01',
    status: 'sent',
  }),
}));
vi.mock('../lib/api', () => ({
  adminApi: {
    followUp: vi.fn().mockResolvedValue({
      enabled: true,
      delayHours: 24,
      maxAttempts: 3,
      onlyBusinessHours: true,
      timezone: 'UTC',
      template: 'Hello',
      weekdays: [1, 2, 3, 4, 5],
    }),
    followUpTasks: vi.fn().mockResolvedValue({
      items: [
        {
          id: 'f1',
          recipient: 'a@example.com',
          subject: 'Checking in',
          attempt: 1,
          maxAttempts: 3,
          scheduledAt: '2026-01-01',
          status: 'failed',
        },
      ],
    }),
    saveFollowUp: vi.fn(),
    resolveFollowUp,
  },
}));

describe('FollowUpPage', () => {
  it('confirms before resolving a failed follow-up', async () => {
    const user = userEvent.setup();
    render(<FollowUpPage />);
    expect(await screen.findByText('a@example.com')).toBeInTheDocument();
    await user.click(screen.getByTitle('Mark resolved'));
    expect(
      screen.getByRole('dialog', { name: 'Mark this follow-up resolved?' }),
    ).toBeInTheDocument();
    expect(resolveFollowUp).not.toHaveBeenCalled();
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark resolved' }),
    );
    expect(resolveFollowUp).toHaveBeenCalledWith('f1', 'resolved');
  });
});
