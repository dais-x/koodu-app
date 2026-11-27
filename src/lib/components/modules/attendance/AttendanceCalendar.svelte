<script>
  import { onMount, tick } from 'svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import { isDateKey, localDateKey, shiftDate } from '$lib/utils/attendance.js';
  import { monthWeeks, shiftMonth, dateInMonth, attendanceCounts } from '$lib/utils/attendance-calendar.js';
  let { selectedDate = $bindable(''), records = [] } = $props();
  const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  let month = $state(''); let today = $state('');
  let weeks = $derived(monthWeeks(month));
  let counts = $derived(attendanceCounts(records));
  let monthLabel = $derived(weeks.length ? monthFormat.format(new Date(`${month}-01T12:00:00Z`)) : 'Choose a month');
  onMount(() => { today = localDateKey(); if (!isDateKey(selectedDate)) selectedDate = today; month = selectedDate.slice(0, 7); });
  function changeMonth(value) { month = value; selectedDate = dateInMonth(value, selectedDate); }
  function selectToday() { today = localDateKey(); month = today.slice(0, 7); selectedDate = today; }
  function label(date) { const count = counts.get(date) ?? 0; return `${dayFormat.format(new Date(`${date}T12:00:00Z`))}, ${count} ${count === 1 ? 'employee' : 'employees'} present${date === today ? ', today' : ''}`; }
  async function navigate(event, date) {
    const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let next = '';
    if (offsets[event.key]) next = shiftDate(date, offsets[event.key]);
    else if (event.key === 'Home' || event.key === 'End') { const weekday = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7; next = shiftDate(date, event.key === 'Home' ? -weekday : 6 - weekday); }
    else if (event.key === 'PageUp' || event.key === 'PageDown') next = dateInMonth(shiftMonth(month, event.key === 'PageUp' ? -1 : 1), date);
    else return;
    event.preventDefault();
    if (!isDateKey(next) || next < '0001-01-01') return;
    const table = event.currentTarget.closest('table');
    month = next.slice(0, 7); selectedDate = next;
    await tick(); table?.querySelector(`[data-date="${next}"]`)?.focus();
  }
</script>

<div class="calendar">
  <div class="month-toolbar"><div class="month-field"><Input label="Calendar month" type="month" min="0001-01" max="9999-12" value={month} onchange={event => changeMonth(event.currentTarget.value)} error={month && !weeks.length ? 'Choose a valid month.' : ''} /></div><div class="month-actions"><button class="icon-button" type="button" aria-label="Previous month" disabled={!shiftMonth(month, -1)} onclick={() => changeMonth(shiftMonth(month, -1))}><Icon name="ChevronLeft" size={18} /></button><Button variant="outline" onclick={selectToday}>Today</Button><button class="icon-button" type="button" aria-label="Next month" disabled={!shiftMonth(month, 1)} onclick={() => changeMonth(shiftMonth(month, 1))}><Icon name="ChevronRight" size={18} /></button></div></div>
  <h3 class="month-title" aria-live="polite">{monthLabel}</h3>
  {#if weeks.length}<table aria-label={`Attendance calendar for ${monthLabel}`}><thead><tr>{#each weekdays as weekday (weekday)}<th scope="col"><abbr title={weekday}>{weekday.slice(0, 3)}</abbr></th>{/each}</tr></thead><tbody>{#each weeks as week, index (index)}<tr>{#each week as date, column (column)}<td>{#if date}<button type="button" class={['day', { selected: selectedDate === date, today: today === date }]} data-date={date} aria-label={label(date)} aria-pressed={selectedDate === date} aria-current={today === date ? 'date' : undefined} tabindex={selectedDate === date ? 0 : -1} onclick={() => selectedDate = date} onkeydown={event => navigate(event, date)}><span class="day-number">{Number(date.slice(-2))}</span><span class="day-count" aria-hidden="true">{#if counts.get(date)}<Icon name="UsersRound" size={11} />{counts.get(date)}{:else}<span class="no-record">—</span>{/if}</span></button>{/if}</td>{/each}</tr>{/each}</tbody></table>{:else}<p class="calendar-hint">Choose a month or select Today to see attendance.</p>{/if}
  <p class="calendar-hint"><Icon name="UsersRound" size={12} /> Employees present · Select a date to see its records. A dash means no check-in recorded.</p>
</div>

<style>
  .calendar { padding: 20px 24px; border-bottom: 1px solid var(--border); }
  .month-toolbar { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; }
  .month-field { width: 210px; min-width: 0; }
  .month-actions { display: flex; gap: 6px; }
  .month-title { font-size: 14px; margin: 22px 0 12px; text-align: center; }
  table { width: 100%; table-layout: fixed; border-collapse: collapse; }
  th { padding: 8px 0; color: var(--muted); font-size: var(--phone-caption, 11px); font-weight: 500; text-align: center; }
  abbr { text-decoration: none; }
  td { padding: 3px; vertical-align: top; }
  .day { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; width: 100%; min-height: 65px; border: 1px solid transparent; border-radius: 6px; background: var(--surface); color: var(--foreground); font-variant-numeric: tabular-nums; }
  .day:hover { background: var(--muted-surface); }
  .day-number { font-size: var(--phone-body, 13px); font-weight: 500; }
  .day-count { display: flex; justify-content: center; align-items: center; gap: 3px; min-height: 12px; color: var(--muted); font-size: var(--phone-caption, 10px); }
  .no-record { opacity: .65; }
  .day.today .day-number { text-decoration: underline; text-underline-offset: 4px; }
  .day.selected { background: var(--primary); color: var(--primary-foreground); border-color: var(--primary); }
  .day.selected .day-count { color: var(--primary-foreground); }
  .calendar-hint { display: flex; align-items: center; gap: 6px; margin-top: 14px; color: var(--muted); font-size: var(--phone-caption, 11px); line-height: 1.7; }
  .calendar-hint :global(svg) { flex-shrink: 0; }
  @media (max-width: 600px) { .calendar { padding: 18px 12px; } .month-toolbar { padding: 0 6px; } .month-field { width: auto; flex: 1; min-width: 145px; } td { padding: 2px 0; } .day { min-height: 52px; gap: 4px; } .calendar-hint { align-items: flex-start; padding: 0 6px; font-size: var(--phone-caption, 10px); } .calendar-hint :global(svg) { margin-top: 2px; } }
</style>
