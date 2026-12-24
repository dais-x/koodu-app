import { cleanup, fireEvent, render } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Button from '$lib/components/ui/Button.svelte';
import Input from '$lib/components/ui/Input.svelte';
import Modal from '$lib/components/ui/Modal.svelte';
import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
import Switch from '$lib/components/ui/Switch.svelte';
import ProfileHarness from './ProfileHarness.svelte';
import SaleEditor from '$lib/components/modules/sales/SaleEditor.svelte';
import { FarmDemo } from '$lib/stores/farm-demo.svelte.js';

let activeFarm;

vi.mock('$lib/stores/context.js', () => ({
  getFarmDemo: () => activeFarm,
  setFarmDemo: value => { activeFarm = value; }
}));

vi.mock('$lib/utils/motion.js', () => ({
  controlMotion: () => () => {},
  dialogMotion: () => () => {},
  drawerMotion: () => () => {},
  enterMotion: () => () => {},
  selectionMotion: () => () => {},
  tabMotion: () => () => {},
  toastMotion: () => ({ dismiss: () => {}, revert: () => {} }),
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

  it('renders responsive table rows using a single active layout plus an empty state', () => {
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
    expect(getAllByText('Feed')).toHaveLength(1);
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

  it('renders pig weight inputs dynamically from no. of pigs and applies discount kg to totals', async () => {
    activeFarm = new FarmDemo();
    activeFarm.initializeSales('2026-12-23');
    const { component, getByLabelText, getByText, getAllByText, queryByLabelText } = render(SaleEditor);
    component.show();
    await fireEvent.input(getByLabelText(/No\. of pigs/), { target: { value: '3' } });
    expect(getByLabelText('Pig 1 weight in kg')).toBeTruthy();
    expect(getByLabelText('Pig 2 weight in kg')).toBeTruthy();
    expect(getByLabelText('Pig 3 weight in kg')).toBeTruthy();
    expect(queryByLabelText('Pig 4 weight in kg')).toBeNull();
    await fireEvent.input(getByLabelText('Pig 1 weight in kg'), { target: { value: '50' } });
    await fireEvent.input(getByLabelText('Pig 2 weight in kg'), { target: { value: '52.5' } });
    await fireEvent.input(getByLabelText('Pig 3 weight in kg'), { target: { value: '47.5' } });
    expect(getAllByText('150 kg')).toHaveLength(3);
    await fireEvent.input(getByLabelText(/Discount \(kg/), { target: { value: '5' } });
    await fireEvent.input(getByLabelText(/Price per kg/), { target: { value: '240' } });
    expect(getByLabelText('Total kg after discount').value).toBe('145');
    expect(getByText('−5 kg')).toBeTruthy();
    expect(getByText('145 kg')).toBeTruthy();
    expect(getAllByText('₹34,800.00')).toHaveLength(2);
    await fireEvent.input(getByLabelText(/No\. of pigs/), { target: { value: '4' } });
    expect(getByLabelText('Pig 1 weight in kg').value).toBe('50');
    expect(getByLabelText('Pig 4 weight in kg')).toBeTruthy();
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
    await fireEvent.click(getRoleForDriver('button', { name: /Transactions/ }));
    expect(getRoleForDriver('heading', { name: 'Transaction history' })).toBeTruthy();
  });

  it('calls back from the profile header', async () => {
    const onback = vi.fn();
    const { getByRole } = render(ProfileHarness, { props: { employeeId: 'driver-arun', onback } });
    await fireEvent.click(getByRole('button', { name: /Back to people/ }));
    expect(onback).toHaveBeenCalledTimes(1);
  });

  it('shows a dedicated finance ledger without trips or attendance for F. contacts', () => {
    const { getByRole, getByText, queryByRole } = render(ProfileHarness, { props: { employeeId: 'finance-ramesh' } });
    expect(getByRole('heading', { name: /F\.Ramesh Nair/ })).toBeTruthy();
    expect(getByRole('heading', { name: 'Transaction history' })).toBeTruthy();
    expect(getByText('Net balance')).toBeTruthy();
    expect(queryByRole('button', { name: /Log trip/ })).toBeNull();
    expect(queryByRole('button', { name: /Attendance/ })).toBeNull();
    expect(getByRole('button', { name: /Record advance/ })).toBeTruthy();
    expect(getByRole('button', { name: /Record transaction/ })).toBeTruthy();
  });
});
