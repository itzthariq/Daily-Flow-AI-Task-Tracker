// Vercel Serverless Function: Secure Gemini API Proxy for DailyFlow AI Planner
// Reads GEMINI_API_KEY strictly from process.env on the server. Never exposed to clients.

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 12;
const MAX_BODY_BYTES = 65_536;
const MAX_TASKS = 60;

// Simple in-memory per-instance rate limiter
const rateBuckets = new Map();

function checkRateLimit(clientKey) {
  const now = Date.now();
  const entry = rateBuckets.get(clientKey);
  if (!entry || now - entry.windowStart > RATE_WINDOW_MS) {
    rateBuckets.set(clientKey, { windowStart: now, count: 1 });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= RATE_MAX_REQUESTS) {
    const retryAfterSec = Math.ceil(
      (RATE_WINDOW_MS - (now - entry.windowStart)) / 1000
    );
    return { allowed: false, retryAfterSec: Math.max(1, retryAfterSec) };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function isValidTime(str) {
  if (typeof str !== 'string' || !/^\d{2}:\d{2}$/.test(str)) return false;
  const [h, m] = str.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

function timeToMinutes(str) {
  const [h, m] = str.split(':').map(Number);
  return h * 60 + m;
}

function buildGeminiResponseSchema() {
  return {
    type: 'OBJECT',
    required: [
      'date',
      'summary',
      'total_productive_minutes',
      'total_break_minutes',
      'schedule',
      'unscheduled_tasks',
      'recommendations',
    ],
    properties: {
      date: { type: 'STRING' },
      summary: { type: 'STRING' },
      total_productive_minutes: { type: 'INTEGER' },
      total_break_minutes: { type: 'INTEGER' },
      schedule: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          required: [
            'task_id',
            'title',
            'start_time',
            'end_time',
            'duration_minutes',
            'priority',
            'type',
            'reason',
          ],
          properties: {
            task_id: { type: 'STRING', nullable: true },
            title: { type: 'STRING' },
            start_time: { type: 'STRING' },
            end_time: { type: 'STRING' },
            duration_minutes: { type: 'INTEGER' },
            priority: {
              type: 'STRING',
              enum: ['Low', 'Medium', 'High', 'Urgent'],
            },
            type: {
              type: 'STRING',
              enum: ['task', 'break', 'meal', 'free', 'routine', 'prayer'],
            },
            reason: { type: 'STRING' },
          },
        },
      },
      unscheduled_tasks: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          required: ['task_id', 'title', 'reason'],
          properties: {
            task_id: { type: 'STRING' },
            title: { type: 'STRING' },
            reason: { type: 'STRING' },
          },
        },
      },
      recommendations: {
        type: 'ARRAY',
        items: { type: 'STRING' },
      },
    },
  };
}

function validateGeminiOutput(parsed, targetDate, validTaskIds, constraints = {}) {
  if (!parsed || typeof parsed !== 'object') {
    return 'AI returned an invalid JSON object.';
  }
  if (!Array.isArray(parsed.schedule)) {
    return 'AI response is missing a schedule array.';
  }
  if (typeof parsed.summary !== 'string' || !parsed.summary.trim()) {
    return 'AI response is missing a daily summary.';
  }

  const seenSlots = [];
  let shortBreakCount = 0;
  let lunchCount = 0;
  const scheduledTaskIds = new Set();
  const scheduledPrayerNames = new Set();
  for (const item of parsed.schedule) {
    if (!item || typeof item !== 'object') {
      return 'Schedule contains an invalid entry.';
    }
    if (!isValidTime(item.start_time) || !isValidTime(item.end_time)) {
      return `Invalid time format in schedule (${item.start_time} - ${item.end_time}).`;
    }
    const startMin = timeToMinutes(item.start_time);
    const endMin = timeToMinutes(item.end_time);
    if (endMin <= startMin) {
      return `Schedule block end_time must be after start_time (${item.title}).`;
    }
    const duration = Number(item.duration_minutes);
    if (!Number.isFinite(duration) || duration <= 0 || duration !== endMin - startMin) {
      return `Invalid duration for ${item.title}.`;
    }
    if (
      item.type === 'task' &&
      (!item.task_id || !validTaskIds.has(String(item.task_id)))
    ) {
      return `Schedule referenced an unknown task_id (${item.task_id}).`;
    }
    if (item.type === 'task') {
      if (scheduledTaskIds.has(String(item.task_id))) return 'Task ' + item.task_id + ' was scheduled more than once.';
      scheduledTaskIds.add(String(item.task_id));
      if (startMin < constraints.wake || endMin > constraints.bed) return 'Task "' + item.title + '" is outside waking hours.';
      if (startMin < constraints.freeEnd && endMin > constraints.freeStart) return 'Task "' + item.title + '" overlaps protected free time.';
    }
    if (item.type === 'break') {
      shortBreakCount += 1;
      if (shortBreakCount > constraints.breakCount || endMin - startMin !== constraints.breakDuration) return 'Short breaks do not match saved preferences.';
      if (!constraints.hasWorkSchedule || startMin < constraints.workStart || endMin > constraints.workEnd) return 'Short breaks must occur during the configured work/study hours.';
    }
    if (item.type === 'meal') {
      lunchCount += 1;
      if (lunchCount > 1 || constraints.lunchDuration === 0 || endMin - startMin !== constraints.lunchDuration) return 'Lunch block does not match saved preferences.';
    }
    if (item.type === 'prayer') {
      const match = (constraints.prayerTimes || []).find((p) => p.name === item.title);
      if (!match || scheduledPrayerNames.has(match.name) || item.start_time !== match.time || endMin - startMin !== constraints.prayerDuration) return 'Prayer block "' + item.title + '" does not match verified timing and duration.';
      scheduledPrayerNames.add(match.name);
    }
    seenSlots.push({ startMin, endMin, title: item.title, type: item.type });
  }

  if ((constraints.prayerTimes || []).length && (seenSlots.filter((slot) => slot.type === 'prayer').length !== 5 || scheduledPrayerNames.size !== 5)) return 'The schedule must include all five verified prayer blocks.';
  seenSlots.sort((a, b) => a.startMin - b.startMin);
  for (let i = 1; i < seenSlots.length; i++) {
    if (seenSlots[i].startMin < seenSlots[i - 1].endMin) {
      return `Overlapping time slots detected between "${seenSlots[i - 1].title}" and "${seenSlots[i].title}".`;
    }
  }

  if (!Array.isArray(parsed.unscheduled_tasks)) {
    parsed.unscheduled_tasks = [];
  }
  const representedTaskIds = new Set(scheduledTaskIds);
  for (const item of parsed.unscheduled_tasks) {
    if (item && typeof item.task_id === 'string' && validTaskIds.has(item.task_id)) representedTaskIds.add(item.task_id);
  }
  for (const taskId of validTaskIds) {
    if (!representedTaskIds.has(taskId)) return 'Task ' + taskId + ' is missing from schedule and unscheduled_tasks.';
  }

  if (!Array.isArray(parsed.recommendations)) {
    parsed.recommendations = [];
  }
  if (typeof parsed.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(parsed.date)) {
    parsed.date = targetDate;
  }

  return null;
}

async function getVerifiedPrayerTimes(date, city, country) {
  const parts = date.split('-'); const datePath = [parts[2], parts[1], parts[0]].join('-');
  const url = new URL('https://api.aladhan.com/v1/timingsByCity/' + datePath);
  url.searchParams.set('city', city); url.searchParams.set('country', country);
  const response = await fetch(url.toString()); if (!response.ok) throw new Error('Prayer service unavailable');
  const payload = await response.json(); const timings = payload && payload.data && payload.data.timings;
  if (!payload || payload.code !== 200 || !timings) throw new Error('Prayer data unavailable');
  return ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map((name) => {
    const time = String(timings[name] || '').split(' ')[0]; if (!isValidTime(time)) throw new Error('Incomplete prayer timings');
    return { name, time };
  });
}
module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    res.status(503).json({
      error:
        'AI Planner is not configured on the server (GEMINI_API_KEY missing).',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const forwarded = req.headers['x-forwarded-for'];
  const clientIp = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
    ? forwarded.split(',')[0].trim()
    : req.socket?.remoteAddress || 'unknown';

  const rate = checkRateLimit(clientIp);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    res.status(429).json({
      error: `Too many planning requests. Please wait ${rate.retryAfterSec}s and try again.`,
      code: 'RATE_LIMITED',
    });
    return;
  }

  const body = req.body;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }

  const serializedSize = Buffer.byteLength(JSON.stringify(body), 'utf8');
  if (serializedSize > MAX_BODY_BYTES) {
    res.status(413).json({
      error: 'Request payload exceeds maximum allowed size.',
      code: 'PAYLOAD_TOO_LARGE',
    });
    return;
  }

  const date = typeof body.date === 'string' ? body.date.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: 'Valid target date (YYYY-MM-DD) is required.' });
    return;
  }

  const rawTasks = Array.isArray(body.tasks) ? body.tasks : null;
  if (!rawTasks) {
    res.status(400).json({ error: 'Tasks array is required.' });
    return;
  }
  if (rawTasks.length > MAX_TASKS) {
    res.status(400).json({
      error: `Too many tasks sent at once (max ${MAX_TASKS}).`,
    });
    return;
  }

  // Minimize data sent to Gemini: only scheduling-relevant fields, zero personal PII
  const sanitizedTasks = rawTasks
    .filter((t) => t && typeof t === 'object' && typeof t.id === 'string' && typeof t.title === 'string')
    .map((t) => ({
      id: String(t.id).slice(0, 80),
      title: String(t.title).slice(0, 200),
      description:
        typeof t.description === 'string' ? t.description.slice(0, 300) : '',
      category: typeof t.category === 'string' ? t.category.slice(0, 60) : 'None',
      priority: ['Low', 'Medium', 'High', 'Urgent'].includes(t.priority)
        ? t.priority
        : 'Medium',
      status: ['Pending', 'In Progress', 'Completed'].includes(t.status)
        ? t.status
        : 'Pending',
      due_date: typeof t.due_date === 'string' ? t.due_date.slice(0, 10) : '',
      due_time: typeof t.due_time === 'string' ? t.due_time.slice(0, 5) : '',
      estimated_minutes:
        typeof t.estimated_minutes === 'number' && t.estimated_minutes > 0
          ? Math.min(480, Math.round(t.estimated_minutes))
          : null,
    }));

  const validTaskIds = new Set(sanitizedTasks.filter((t) => t.status !== 'Completed').map((t) => t.id));
  const prefs =
    body.preferences && typeof body.preferences === 'object'
      ? body.preferences
      : {};
  const wakeUpTime = isValidTime(prefs.wakeUpTime) ? prefs.wakeUpTime : '07:00';
  const bedTime = isValidTime(prefs.bedTime) ? prefs.bedTime : '23:00';
  const workStartTime = isValidTime(prefs.workStartTime)
    ? prefs.workStartTime
    : '09:00';
  const workEndTime = isValidTime(prefs.workEndTime)
    ? prefs.workEndTime
    : '18:00';
  const breakMinutes =
    typeof prefs.breakMinutes === 'number' &&
    prefs.breakMinutes >= 5 &&
    prefs.breakMinutes <= 60
      ? Math.round(prefs.breakMinutes)
      : 15;
  const focusBlockMinutes =
    typeof prefs.focusBlockMinutes === 'number' &&
    prefs.focusBlockMinutes >= 15 &&
    prefs.focusBlockMinutes <= 180
      ? Math.round(prefs.focusBlockMinutes)
      : 60;

  const dayRoutine = body.day_routine && typeof body.day_routine === 'object' ? body.day_routine : {};
  const wake = isValidTime(dayRoutine.wake_up_time) ? dayRoutine.wake_up_time : (isValidTime(prefs.wakeUpTime) ? prefs.wakeUpTime : '07:00');
  const bed = isValidTime(dayRoutine.bed_time) ? dayRoutine.bed_time : (isValidTime(prefs.bedTime) ? prefs.bedTime : '23:00');
  const hasWorkSchedule = dayRoutine.has_work_schedule !== false;
  const workStart = isValidTime(dayRoutine.work_start_time) ? dayRoutine.work_start_time : '09:00';
  const workEnd = isValidTime(dayRoutine.work_end_time) ? dayRoutine.work_end_time : '18:00';
  const freeWindowEnabled = dayRoutine.free_time_window_enabled === true;
  const freeStart = isValidTime(dayRoutine.free_time_start) ? dayRoutine.free_time_start : '19:00';
  const freeEnd = isValidTime(dayRoutine.free_time_end) ? dayRoutine.free_time_end : '21:00';
  const personalTimePreference = ['before_work', 'after_work', 'flexible'].includes(dayRoutine.personal_time_preference) ? dayRoutine.personal_time_preference : 'flexible';
  const weekendRoutineType = ['rest', 'light_work', 'custom_work'].includes(dayRoutine.weekend_routine_type) ? dayRoutine.weekend_routine_type : null;
  const breakCount = hasWorkSchedule && Number.isInteger(dayRoutine.break_count) ? Math.max(0, Math.min(10, dayRoutine.break_count)) : 0;
  const breakDuration = Number.isInteger(dayRoutine.break_duration_minutes) ? Math.max(5, Math.min(60, dayRoutine.break_duration_minutes)) : 15;
  const lunchDuration = Number.isInteger(dayRoutine.lunch_duration_minutes) ? Math.max(0, Math.min(180, dayRoutine.lunch_duration_minutes)) : 45;
  const freeMinutes = Number.isInteger(dayRoutine.free_time_minutes) ? Math.max(0, Math.min(600, dayRoutine.free_time_minutes)) : 120;
  const dayStyle = ['focused', 'balanced', 'relaxed', 'productive'].includes(prefs.dayStyle) ? prefs.dayStyle : 'balanced';
  const routineType = ['office', 'freelancer', 'student', 'flexible'].includes(prefs.routineType) ? prefs.routineType : 'flexible';
  if (
    timeToMinutes(wake) >= timeToMinutes(bed) ||
    (hasWorkSchedule && (timeToMinutes(workStart) >= timeToMinutes(workEnd) || timeToMinutes(workStart) < timeToMinutes(wake) || timeToMinutes(workEnd) > timeToMinutes(bed))) ||
    (freeWindowEnabled && (timeToMinutes(freeStart) >= timeToMinutes(freeEnd) || timeToMinutes(freeStart) < timeToMinutes(wake) || timeToMinutes(freeEnd) > timeToMinutes(bed) || (hasWorkSchedule && timeToMinutes(workStart) < timeToMinutes(freeEnd) && timeToMinutes(freeStart) < timeToMinutes(workEnd))))
  ) { res.status(400).json({ error: 'Routine contains invalid or overnight time ranges. Please review your routine settings.' }); return; }
  const prayerOptions = body.prayer_preferences && typeof body.prayer_preferences === 'object' ? body.prayer_preferences : {};
  let prayerTimes = [];
  const prayerDuration = Number.isInteger(prayerOptions.block_duration_minutes) ? Math.max(5, Math.min(60, prayerOptions.block_duration_minutes)) : 15;
  if (prayerOptions.enabled === true) {
    const city = typeof prayerOptions.city === 'string' ? prayerOptions.city.trim().slice(0, 80) : '';
    const country = typeof prayerOptions.country === 'string' ? prayerOptions.country.trim().slice(0, 80) : '';
    if (!city || !country) { res.status(400).json({ error: 'Enter your city and country to include verified prayer timings.' }); return; }
    try { prayerTimes = await getVerifiedPrayerTimes(date, city, country); }
    catch { res.status(503).json({ error: 'Verified prayer timings could not be retrieved for this city and date. Try again or generate without prayer scheduling.', code: 'PRAYER_TIMINGS_UNAVAILABLE' }); return; }
  }
  const timezone =
    typeof body.timezone === 'string' && body.timezone.length <= 80
      ? body.timezone
      : 'Local';
  const instructions =
    typeof body.instructions === 'string'
      ? body.instructions.trim().slice(0, 600)
      : '';

  const systemInstruction = [
    'You are DailyFlow AI Planner, an expert personal productivity scheduler.',
    'Create a realistic daily timetable using the supplied day_routine, tasks, and optional verified prayer timings.',
    'Rules:',
    '1. Strictly output valid JSON matching the schema. Use local 24-hour HH:mm times.',
    '2. No schedule blocks may overlap. duration_minutes must equal end_time minus start_time.',
    '3. Task task_id values must exactly match supplied active task IDs. Never schedule completed tasks or invent tasks or IDs.',
    '4. Task blocks must stay between wake_up_time and bed_time. Never overlap the protected free-time window when free_time_window_enabled is true.',
    '5. When has_work_schedule is false, do not create assumed work sessions or work breaks; schedule only user tasks and personal activities. When true, work start/end are preferred focus hours.',
    '6. Respect workdays, routine type, day style and user instructions. Non-workdays should be lighter unless requested otherwise.',
    '7. Prioritize overdue, Urgent, High priority and nearest due dates/times. Due times are deadlines, not start times.',
    '8. Respect estimated durations; if missing, estimate conservatively and explain the estimate.',
    '9. Short breaks are work/study breaks only: place them inside the supplied work session, never in personal time, lunch, or outside work hours. Do not add short breaks when has_work_schedule is false. Lunch is a separate meal block and never counts as a short break. Add no more than break_count short breaks, each break_duration_minutes.',
    '10. Protect the requested total free_time_minutes. Respect personal_time_preference: before_work means prioritize personal time before work, after_work means prioritize it after work, and flexible means distribute it naturally around tasks and commitments. Only treat free_time_start/free_time_end as a hard protected window when free_time_window_enabled is true. Leave realistic buffer time; do not fill every minute.',
    '11. If tasks do not fit, list them in unscheduled_tasks with a clear reason. Never move deadlines.',
    '12. If verified_prayer_times are present, add exactly five type=prayer blocks titled exactly Fajr, Dhuhr, Asr, Maghrib, and Isha. Use each exact supplied time and exact prayer_block_duration_minutes. Never infer or modify prayer times. These are calculated prayer start times, not mosque congregation times.',
    '13. If prayer timings are absent, do not add prayer blocks.',
    '14. Follow extra instructions and keep all non-prayer blocks inside waking hours. Prayer blocks must remain at verified times even when they require waking earlier or extending beyond the usual bedtime.',
  ].join('\n');

  const userPrompt = JSON.stringify({
    target_date: date,
    timezone,
    routine_type: routineType,
    day_style: dayStyle,
    is_workday: body.is_workday === true,
    day_routine: { wake_up_time: wake, bed_time: bed, work_start_time: hasWorkSchedule ? workStart : null, work_end_time: hasWorkSchedule ? workEnd : null, has_work_schedule: hasWorkSchedule, free_time_window_enabled: freeWindowEnabled, free_time_start: freeWindowEnabled ? freeStart : null, free_time_end: freeWindowEnabled ? freeEnd : null, free_time_minutes: freeMinutes, personal_time_preference: personalTimePreference, weekend_routine_type: weekendRoutineType, break_count: breakCount, break_duration_minutes: breakDuration, lunch_duration_minutes: lunchDuration },
    verified_prayer_times: prayerTimes,
    prayer_block_duration_minutes: prayerDuration,
    additional_instructions: instructions || 'None',
    tasks: sanitizedTasks,
  });

  const configuredModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const modelCandidates = Array.from(
    new Set([
    configuredModel,
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash'
  ])
);

  let lastError = 'Failed to generate plan with Gemini.';
  let lastStatus = 502;

  for (const model of modelCandidates) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent`;

      const geminiResp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey.trim(),
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
            responseSchema: buildGeminiResponseSchema(),
          },
        }),
      });

      if (!geminiResp.ok) {
        const errPayload = await geminiResp.json().catch(() => ({}));
        const msg =
          errPayload?.error?.message ||
          `Gemini API error (${geminiResp.status})`;
        lastError = msg;
        lastStatus = geminiResp.status === 429 ? 429 : 502;
        if (geminiResp.status === 404 || geminiResp.status === 503) {
          continue; // Try fallback model
        }
        break;
      }

      const data = await geminiResp.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof rawText !== 'string' || !rawText.trim()) {
        lastError = 'Gemini returned an empty response.';
        lastStatus = 502;
        continue;
      }

      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        lastError = 'Gemini response was not valid JSON.';
        lastStatus = 502;
        continue;
      }

      const validationErr = validateGeminiOutput(parsed, date, validTaskIds, { wake: timeToMinutes(wake), bed: timeToMinutes(bed), freeStart: freeWindowEnabled ? timeToMinutes(freeStart) : timeToMinutes(bed), freeEnd: freeWindowEnabled ? timeToMinutes(freeEnd) : timeToMinutes(bed), prayerTimes, prayerDuration, breakCount, breakDuration, lunchDuration, hasWorkSchedule, workStart: timeToMinutes(workStart), workEnd: timeToMinutes(workEnd) });
      if (validationErr) {
        lastError = `AI output failed schedule validation: ${validationErr}`;
        lastStatus = 502;
        continue;
      }

      res.status(200).json({ plan: parsed, model, prayer_times: prayerTimes });
      return;
    } catch (err) {
      lastError =
        err instanceof Error ? err.message : 'Network error calling Gemini.';
      lastStatus = 502;
    }
  }

  res.status(lastStatus).json({
    error: lastError,
    code: lastStatus === 429 ? 'GEMINI_QUOTA' : 'GEMINI_ERROR',
  });
};
