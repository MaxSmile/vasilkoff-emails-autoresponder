import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { KnowledgePage } from '../pages/KnowledgePage';

vi.mock('../lib/api', () => ({
  adminApi: {
    knowledge: vi.fn().mockResolvedValue({ items: [] }),
    publishKnowledge: vi.fn().mockResolvedValue({
      id: 'article-1',
      title: 'Published article',
      slug: 'article',
      content: '# Safe',
      tags: [],
      version: 1,
    }),
  },
}));

describe('KnowledgePage', () => {
  it('sanitizes raw HTML in Markdown preview', async () => {
    const user = userEvent.setup();
    render(<KnowledgePage />);
    await screen.findByText(/No knowledge articles/i);
    await user.click(screen.getByRole('button', { name: /New article/i }));
    fireEvent.change(screen.getByLabelText('Markdown'), {
      target: {
        value: '**Safe text**\n\n<img src=x onerror="alert(1)">\n<script>alert(1)</script>',
      },
    });
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(screen.getByText('Safe text')).toBeInTheDocument();
    expect(document.querySelector('script')).not.toBeInTheDocument();
    expect(document.querySelector('[onerror]')).not.toBeInTheDocument();
  });

  it('requires explicit confirmation before publishing an immutable version', async () => {
    const user = userEvent.setup();
    const { adminApi } = await import('../lib/api');
    render(<KnowledgePage />);
    await screen.findByText(/No knowledge articles/i);
    await user.click(screen.getByRole('button', { name: /New article/i }));
    await user.type(screen.getByLabelText('Title'), 'Sales policy');
    fireEvent.change(screen.getByLabelText('Markdown'), {
      target: { value: 'Our current sales policy.' },
    });
    await user.click(screen.getByRole('button', { name: /Publish version/i }));
    expect(screen.getByRole('dialog', { name: /Publish a new version/i })).toBeInTheDocument();
    expect(adminApi.publishKnowledge).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(adminApi.publishKnowledge).toHaveBeenCalledTimes(1));
  });
});
