const test = require('node:test');
const assert = require('node:assert/strict');
const { validateAndCleanOutput, isValidISODate } = require('../api/ai-assistant');

const validTaskIds = new Set(['task-1']);
const validCategoryIds = new Set(['cat-work']);
const base = {
  task_id: 'task-1',
  task_title: 'Prepare report',
  summary: 'Apply requested change',
  field_label: 'Task update',
  current_value: 'Current',
  proposed_value: 'Updated',
};

function validate(action) {
  return validateAndCleanOutput(
    { reply: 'Reviewed proposal.', proposed_actions: [action] },
    validTaskIds,
    validCategoryIds
  ).data.proposed_actions;
}

test('accepts valid calendar dates and rejects impossible dates', () => {
  assert.equal(isValidISODate('2026-12-26'), true);
  assert.equal(isValidISODate('2026-02-29'), false);
  assert.equal(isValidISODate('2026-13-01'), false);
  assert.equal(isValidISODate('tomorrow'), false);
});

test('validates all eight supported AI task action types', () => {
  const actions = [
    { ...base, action_type: 'update_priority', priority: 'High' },
    { ...base, action_type: 'update_task_title', new_title: 'Prepare final report' },
    { ...base, action_type: 'reschedule_due_date', due_date: '2026-12-27', due_time: '14:30' },
    { ...base, action_type: 'update_status', status: 'Completed' },
    { ...base, action_type: 'update_duration', estimated_minutes: 45 },
    { ...base, action_type: 'add_subtasks', subtasks: ['Collect data', 'Review results'] },
    {
      ...base,
      action_type: 'create_task',
      task_id: null,
      task_title: 'Prepare report',
      category_id: 'cat-work',
      priority: 'High',
      due_date: '2026-12-26',
      due_time: '14:30',
      estimated_minutes: 45,
      description: 'Prepare the monthly report.',
    },
    { ...base, action_type: 'delete_task' },
  ];
  for (const action of actions) {
    const result = validate(action);
    assert.equal(result.length, 1, action.action_type);
    assert.equal(result[0].action_type, action.action_type);
  }
});

test('rejects invalid create-task dates, times, categories and priorities', () => {
  const validCreate = {
    ...base,
    action_type: 'create_task',
    task_id: null,
    task_title: 'Prepare report',
    category_id: 'cat-work',
    priority: 'High',
    due_date: '2026-12-26',
    due_time: '14:30',
  };
  for (const invalid of [
    { ...validCreate, due_date: '2026-02-30' },
    { ...validCreate, due_time: '25:00' },
    { ...validCreate, category_id: 'unknown' },
    { ...validCreate, priority: 'Critical' },
    { ...validCreate, task_title: '   ' },
  ]) {
    assert.deepEqual(validate(invalid), []);
  }
});

test('rejects unknown task IDs and malformed reschedule dates', () => {
  assert.deepEqual(validate({ ...base, action_type: 'delete_task', task_id: 'missing' }), []);
  assert.deepEqual(validate({ ...base, action_type: 'reschedule_due_date', due_date: '2026-02-30' }), []);
});
