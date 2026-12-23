import { cleanup, fireEvent, render } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Button from '$lib/components/ui/Button.svelte';
import Input from '$lib/components/ui/Input.svelte';
import Modal from '$lib/components/ui/Modal.svelte';
import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
import Switch from '$lib/components/ui/Switch.svelte';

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
