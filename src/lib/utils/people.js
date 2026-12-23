export function personLabel(person) {
  if (!person) return '';
  const tags = typeof person.tags === 'string' ? person.tags.trim().toUpperCase() : '';
  return tags ? `${tags}.${person.name}` : person.name;
}

export function isAttendanceEmployee(employee) {
  return Boolean(employee?.active && String(employee?.tags ?? 'E').toUpperCase().includes('E'));
}

export function validateEmployee(draft, employees = []) {
  const errors = {};
  const previous = draft.id ? employees.find(employee => employee.id === draft.id) : null;
  if (draft.id && !previous) errors.record = 'This employee is no longer available.';
  const name = typeof draft.name === 'string' ? draft.name.trim().replace(/\s+/g, ' ') : '';
  if (!name) errors.name = 'Enter the employee’s name.';
  else if (name.length > 80) errors.name = 'Keep the name within 80 characters.';
  const tags = (draft.tags === undefined ? previous?.tags ?? 'E' : String(draft.tags)).trim().toUpperCase() || 'E';
  if (!/^[A-Z]{1,6}$/.test(tags)) errors.tags = 'Use 1–6 uppercase tag letters, such as E, EH or F.';
  const details = typeof draft.details === 'string' ? draft.details.trim() : previous?.details ?? '';
  if (details.length > 500) errors.details = 'Keep details within 500 characters.';
  return {
    errors,
    values: {
      name,
      tags,
      details,
      active: typeof draft.active === 'boolean' ? draft.active : previous?.active ?? true
    }
  };
}
