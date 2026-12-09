import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makePlan } from '../helpers';
import { renderApp, renderWithPlan } from './helpers';

describe('schedule and checklist tabs', () => {
  it('groups checklist tasks into stages and shows dependency chips', async () => {
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'Checklist' }));
    expect(screen.getByRole('heading', { name: 'Initial planning' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pre-event verification' })).toBeInTheDocument();
    const caterer = screen.getByTestId('task-caterer');
    expect(within(caterer).getByText('Book venue and confirm dates')).toBeInTheDocument();
    expect(screen.getByText('On track')).toBeInTheDocument();
  });

  it('delaying the venue highlights downstream tasks with text, not just colour', async () => {
    const { user } = renderApp(makePlan({}, 'birthday'));
    await user.click(screen.getByRole('tab', { name: 'Checklist' }));
    const venue = screen.getByTestId('task-venue');
    await user.click(within(venue).getByRole('button', { name: 'Mark delayed' }));
    const days = within(venue).getByLabelText('Delayed by (days)');
    await user.clear(days);
    await user.type(days, '40');
    await user.click(within(venue).getByRole('button', { name: 'Apply delay' }));

    expect(within(venue).getByText('Delayed 40 days')).toBeInTheDocument();
    const caterer = screen.getByTestId('task-caterer');
    expect(caterer).toHaveAttribute('data-affected', 'true');
    expect(
      within(caterer).getByText(/Pushed by delay in "Book party hall or home setup"/),
    ).toBeInTheDocument();
    expect(within(caterer).getByText(/Now expected/)).toBeInTheDocument();
    expect(screen.getByTestId('task-games')).not.toHaveAttribute('data-affected');
    expect(screen.getByText(/tasks need attention/)).toBeInTheDocument();

    await user.click(within(venue).getByRole('button', { name: 'Change delay' }));
    await user.click(within(venue).getByRole('button', { name: 'Clear delay' }));
    expect(screen.getByTestId('task-caterer')).not.toHaveAttribute('data-affected');
    expect(screen.getByText('On track')).toBeInTheDocument();
  });

  it('marks tasks done, rejects bad delay input and stores assignees', async () => {
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'Checklist' }));
    const venue = screen.getByTestId('task-venue');
    await user.click(within(venue).getByRole('button', { name: 'Done' }));
    expect(within(venue).getByText('Done', { selector: 'span' })).toBeInTheDocument();
    await user.click(within(venue).getByRole('button', { name: 'Mark as to do' }));

    const decor = screen.getByTestId('task-decor');
    await user.type(within(decor).getByLabelText('Assignee'), 'Mama');
    expect(within(decor).getByLabelText('Assignee')).toHaveValue('Mama');
    await user.click(within(decor).getByRole('button', { name: 'Mark delayed' }));
    const days = within(decor).getByLabelText('Delayed by (days)');
    await user.clear(days);
    await user.type(days, '0');
    expect(within(decor).getByText('Enter 1 to 365 days.')).toBeInTheDocument();
    expect(within(decor).getByRole('button', { name: 'Apply delay' })).toBeDisabled();
  });

  it('compresses the plan for a close event instead of showing everything overdue', async () => {
    const { user } = renderWithPlan({ eventDate: '2026-01-20' });
    await user.click(screen.getByRole('tab', { name: 'Checklist' }));
    expect(screen.getByTestId('compressed-note')).toHaveTextContent(
      'Your event is 19 days away, sooner than the usual 180-day',
    );
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument();
    expect(screen.getByText('On track')).toBeInTheDocument();
  });

  it('flags tasks of a past event as overdue', async () => {
    const { user } = renderWithPlan({ eventDate: '2025-12-20' });
    await user.click(screen.getByRole('tab', { name: 'Checklist' }));
    expect(screen.getAllByText(/Overdue/).length).toBeGreaterThan(0);
    expect(screen.queryByTestId('compressed-note')).not.toBeInTheDocument();
  });

  it('shows the verified event schedule and exports markdown', async () => {
    const create = vi.fn().mockReturnValue('blob:sched');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const { user } = renderWithPlan();
    const list = screen.getByRole('list', { name: 'Event day schedule' });
    expect(within(list).getByText('Pheras and vidaai')).toBeInTheDocument();
    expect(within(list).getAllByText(/21:00/).length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText('Overlap-free, valid HH:MM intervals, and dependency order verified.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Export schedule (.md)' }));
    const blob = create.mock.calls[0]?.[0] as Blob;
    expect(await blob.text()).toContain('# Wedding — Event Schedule');
    click.mockRestore();
  });

  it('downloads checklist CSV and calendar ICS files', async () => {
    const create = vi.fn().mockReturnValue('blob:pranalika');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'Checklist' }));
    await user.click(screen.getByRole('button', { name: 'Export checklist (.csv)' }));
    const csvBlob = create.mock.calls[0]?.[0] as Blob;
    expect(csvBlob.type).toContain('text/csv');
    expect(await csvBlob.text()).toContain('"Stage","Task","Priority"');

    await user.click(screen.getByRole('button', { name: 'Add deadlines to calendar (.ics)' }));
    expect(create).toHaveBeenCalledTimes(2);
    const icsBlob = create.mock.calls[1]?.[0] as Blob;
    expect(icsBlob.type).toContain('text/calendar');
    expect(await icsBlob.text()).toContain('BEGIN:VCALENDAR');
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:pranalika');
    click.mockRestore();
  });
});
