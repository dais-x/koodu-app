import { cleanup, fireEvent, render } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Button from '$lib/components/ui/Button.svelte';
import Input from '$lib/components/ui/Input.svelte';
import Modal from '$lib/components/ui/Modal.svelte';
import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
import Switch from '$lib/components/ui/Switch.svelte';
import ProfileHarness from './ProfileHarness.svelte';

vi.mock('$lib/utils/motion.js', () => ({
  controlMotion: () => () => {},
  dialogMotion: () => () => {},
  enterMotion: () => () => {},
  selectionMotion: () => () => {},
  workspaceMotion: () => () => {}
}));

afterEach(cleanup);

describe('shared UI components', () => {
  it('wires input labels, errors and help text for assistive technology', () => {
    const { getByLabelText, getByText } = render(Input, {
      label: 'Employee name',
      error: 'Enter a name.',
      required: true
    });
    const input = getByLabelText(/Employee name/);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(`${input.id}-help`);
    expect(getByText('Enter a name.')).toBeTruthy();
  });

  it('reports button loading state and blocks clicks while busy', async () => {
    const onclick = vi.fn();
    const { getByRole, rerender } = render(Button, { loading: true, onclick, children: undefined });
    const button = getByRole('button');
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.disabled).toBe(true);
    await fireEvent.click(button);
    expect(onclick).not.toHaveBeenCalled();
    await rerender({ loading: false, onclick });
    expect(button.disabled).toBe(false);
    await fireEvent.click(button);
    expect(onclick).toHaveBeenCalledTimes(1);
  });

  it('toggles the switch callback with the next state', async () => {
    const onchange = vi.fn();
    const { getByRole } = render(Switch, { label: 'Dark mode', checked: false, onchange });
    const control = getByRole('switch', { name: 'Dark mode' });
    expect(control.getAttribute('aria-checked')).toBe('false');
    await fireEvent.click(control);
    expect(onchange).toHaveBeenCalledWith(true);
  });

  it('opens an accessible modal dialog and notifies on close', async () => {
    const onclose = vi.fn();
    const { getByRole, getByLabelText } = render(Modal, {
      open: true,
      title: 'Remove record?',
      description: 'This cannot be undone.',
      onclose
    });
    const dialog = getByRole('dialog', { name: 'Remove record?' });
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy();
    await fireEvent.click(getByLabelText('Close dialog'));
    expect(onclose).toHaveBeenCalledTimes(1);
  });

  it('renders responsive table rows in desktop and mobile layouts plus an empty state', () => {
    const columns = [
      { key: 'name', label: 'Name' },
      { key: 'amount', label: 'Amount', align: 'right' }
    ];
    const rows = [{ id: 'one', name: 'Feed', amount: '₹500' }];
    const { getByRole, getAllByText, unmount } = render(ResponsiveTable, {
      rows,
      columns,
      caption: 'Purchases'
    });
    expect(getByRole('table', { name: 'Purchases' })).toBeTruthy();
    expect(getAllByText('Feed')).toHaveLength(2);
    unmount();
    const empty = render(ResponsiveTable, {
      rows: [],
      columns,
      caption: 'Purchases',
      emptyTitle: 'No purchases',
      emptyDescription: 'Add the first entry.'
    });
    expect(empty.getByText('No purchases')).toBeTruthy();
  });
});

describe('employee profile', () => {
  it('shows trips with role, vehicle and crew, and filters by role', async () => {
    const { getByRole, getByText, getAllByText } = render(ProfileHarness, { props: { employeeId: 'driver-arun' } });
    expect(getByRole('heading', { name: /Arun Kumar/ })).toBeTruthy();
    expect(getByText('2 driver · 0 co-driver · 0 loader')).toBeTruthy();
    expect(getAllByText('Perumbavoor market').length).toBe(2);
    expect(getByText(/With: Co-driver: E\.Meera Das · Loader: E\.Nithin Raj/)).toBeTruthy();
    await fireEvent.click(getByRole('button', { name: /Loader/ }));
    expect(getByText('No trips in this role')).toBeTruthy();
    await fireEvent.click(getByRole('button', { name: /All trips/ }));
    expect(getAllByText('Perumbavoor market').length).toBe(2);
  });

  it('shows co-driver participation and opens attendance and pay tabs', async () => {
    const { getByRole, getByText, getAllByText, queryByRole, unmount } = render(ProfileHarness, { props: { employeeId: 'employee-02' } });
    expect(getByRole('heading', { name: /Meera Das/ })).toBeTruthy();
    expect(getByText('0 driver · 1 co-driver · 0 loader')).toBeTruthy();
    expect(getAllByText('Co-driver').length).toBeGreaterThan(0);
    expect(queryByRole('button', { name: /Driver pay/ })).toBeNull();
    await fireEvent.click(getByRole('button', { name: /Attendance/ }));
    expect(getByRole('heading', { name: 'Attendance this month' })).toBeTruthy();
    expect(getByText('No attendance this month')).toBeTruthy();
    unmount();
    const { getByRole: getRoleForDriver } = render(ProfileHarness, { props: { employeeId: 'driver-arun' } });
    await fireEvent.click(getRoleForDriver('button', { name: /Driver pay/ }));
    expect(getRoleForDriver('heading', { name: 'Driver pay' })).toBeTruthy();
    expect(getRoleForDriver('heading', { name: /Salary payments/ })).toBeTruthy();
  });

  it('calls back from the profile header', async () => {
    const onback = vi.fn();
    const { getByRole } = render(ProfileHarness, { props: { employeeId: 'driver-arun', onback } });
    await fireEvent.click(getByRole('button', { name: /Back to people/ }));
    expect(onback).toHaveBeenCalledTimes(1);
  });
});
