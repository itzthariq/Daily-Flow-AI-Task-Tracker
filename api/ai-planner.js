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
              enum: ['task', 'break', 'meal', 'free', 'routine'],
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

function validateGeminiOutput(parsed, targetDate, validTaskIds) {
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
    if (!Number.isFinite(duration) || duration <= 0) {
      return `Invalid duration for ${item.title}.`;
    }
    if (
      item.type === 'task' &&
      (!item.task_id || !validTaskIds.has(String(item.task_id)))
    ) {
      return `Schedule referenced an unknown task_id (${item.task_id}).`;
    }
    seenSlots.push({ startMin, endMin, title: item.title });
  }

  seenSlots.sort((a, b) => a.startMin - b.startMin);
  for (let i = 1; i < seenSlots.length; i++) {
    if (seenSlots[i].startMin < seenSlots[i - 1].endMin) {
      return `Overlapping time slots detected between "${seenSlots[i - 1].title}" and "${seenSlots[i].title}".`;
    }
  }

  if (!Array.isArray(parsed.unscheduled_tasks)) {
    parsed.unscheduled_tasks = [];
  }
  if (!Array.isArray(parsed.recommendations)) {
    parsed.recommendations = [];
  }
  if (typeof parsed.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(parsed.date)) {
    parsed.date = targetDate;
  }

  return null;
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

  const validTaskIds = new Set(sanitizedTasks.map((t) => t.id));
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
    'Create a realistic, balanced, conflict-free full-day schedule covering morning, afternoon, evening, and night wind-down within the user wake-up and bedtime window.',
    'Rules:',
    '1. Strictly output valid JSON matching the provided schema.',
    '2. Every schedule entry MUST use 24-hour HH:mm start_time and end_time in local time, with zero overlapping slots and end_time > start_time.',
    '3. duration_minutes must equal (end_time - start_time) in minutes.',
    '4. For type="task", task_id MUST exactly match one of the provided task IDs. Never invent task IDs.',
    '5. Prioritize overdue, Urgent, High priority, and tasks due today or with fixed due_time deadlines.',
    '6. Respect estimated_minutes when provided; if null, estimate a realistic duration based on task title and description.',
    '7. Include short breaks (type="break") between demanding focus blocks, realistic meal blocks (type="meal"), and evening/night rest or free time (type="free" or "routine") so the day is sustainable and not overloaded.',
    '8. Put any pending/overdue tasks that cannot realistically fit into unscheduled_tasks with a clear reason.',
    '9. Follow any additional user instructions carefully (e.g., appointments, keeping evenings free, scheduling difficult tasks in the morning, adding breaks).',
  ].join('\n');

  const userPrompt = JSON.stringify({
    target_date: date,
    timezone,
    preferences: {
      wake_up_time: wakeUpTime,
      bed_time: bedTime,
      preferred_work_start: workStartTime,
      preferred_work_end: workEndTime,
      preferred_break_minutes: breakMinutes,
      focus_block_minutes: focusBlockMinutes,
    },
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

      const validationErr = validateGeminiOutput(parsed, date, validTaskIds);
      if (validationErr) {
        lastError = `AI output failed schedule validation: ${validationErr}`;
        lastStatus = 502;
        continue;
      }

      res.status(200).json({ plan: parsed, model });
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
