// Vercel Serverless Function: Secure Gemini API Proxy for DailyFlow AI Productivity Assistant
// Reads GEMINI_API_KEY strictly from process.env on the server. Never exposed to clients.

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 15;
const MAX_BODY_BYTES = 65_536;
const MAX_HISTORY = 14;
const MAX_TASKS = 60;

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

const ALLOWED_ACTION_TYPES = new Set([
  'update_priority',
  'update_task_title',
  'reschedule_due_date',
  'update_status',
  'update_duration',
  'add_subtasks',
  'create_task',
  'delete_task',
]);

function buildAssistantResponseSchema() {
  return {
    type: 'OBJECT',
    required: ['reply', 'proposed_actions'],
    properties: {
      reply: { type: 'STRING' },
      proposed_actions: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          required: [
            'action_type',
            'task_id',
            'task_title',
            'summary',
            'field_label',
            'current_value',
            'proposed_value',
          ],
          properties: {
            action_type: {
              type: 'STRING',
              enum: [
                'update_priority',
                'update_task_title',
                'reschedule_due_date',
                'update_status',
                'update_duration',
                'add_subtasks',
                'create_task',
                'delete_task',
              ],
            },
            task_id: { type: 'STRING', nullable: true },
            task_title: { type: 'STRING' },
            new_title: { type: 'STRING', nullable: true },
            summary: { type: 'STRING' },
            field_label: { type: 'STRING' },
            current_value: { type: 'STRING' },
            proposed_value: { type: 'STRING' },
            priority: {
              type: 'STRING',
              enum: ['Low', 'Medium', 'High', 'Urgent'],
              nullable: true,
            },
            due_date: { type: 'STRING', nullable: true },
            due_time: { type: 'STRING', nullable: true },
            status: {
              type: 'STRING',
              enum: ['Pending', 'In Progress', 'Completed'],
              nullable: true,
            },
            estimated_minutes: { type: 'INTEGER', nullable: true },
            subtasks: {
              type: 'ARRAY',
              items: { type: 'STRING' },
              nullable: true,
            },
            description: { type: 'STRING', nullable: true },
            category_id: { type: 'STRING', nullable: true },
          },
        },
      },
    },
  };
}

function isValidISODate(value) {
  if (typeof value !== 'string' || value.length !== 10 || value[4] !== '-' || value[7] !== '-') return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateAndCleanOutput(parsed, validTaskIds, validCategoryIds) {
  if (!parsed || typeof parsed !== 'object') {
    return { error: 'AI returned an invalid JSON object.' };
  }
  if (typeof parsed.reply !== 'string' || !parsed.reply.trim()) {
    return { error: 'AI returned an empty reply.' };
  }

  const cleanActions = [];
  const rawActions = Array.isArray(parsed.proposed_actions)
    ? parsed.proposed_actions
    : [];

  for (const act of rawActions.slice(0, 8)) {
    if (!act || typeof act !== 'object') continue;
    if (!ALLOWED_ACTION_TYPES.has(act.action_type)) continue;

    const taskId =
      typeof act.task_id === 'string' && act.task_id.trim()
        ? act.task_id.trim()
        : null;

    if (act.action_type !== 'create_task') {
      if (!taskId || !validTaskIds.has(taskId)) {
        continue; // Ignore hallucinated task IDs safely
      }
    }

    if (
      act.action_type === 'update_priority' &&
      !['Low', 'Medium', 'High', 'Urgent'].includes(act.priority)
    ) {
      continue;
    }
    if (
      act.action_type === 'update_task_title' &&
      (typeof act.new_title !== 'string' || !act.new_title.trim() || act.new_title.trim().length > 160)
    ) {
      continue;
    }
    if (act.action_type === 'update_task_title' && act.due_date != null && !isValidISODate(act.due_date)) continue;
    if (
      act.action_type === 'update_task_title' &&
      act.due_time != null &&
        typeof act.due_time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(act.due_time) ||
    ) continue;
    if (
      act.action_type === 'update_task_title' &&
      act.priority != null &&
      !['Low', 'Medium', 'High', 'Urgent'].includes(act.priority)
    ) continue;
    if (
      act.action_type === 'update_status' &&
      !['Pending', 'In Progress', 'Completed'].includes(act.status)
    ) {
      continue;
    }
    if (
      act.action_type === 'reschedule_due_date' &&
      (typeof act.due_date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(act.due_date))
    ) {
      continue;
    }
    if (
      act.action_type === 'reschedule_due_date' &&
      act.due_time != null &&
        typeof act.due_time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(act.due_time) ||
    ) {
      continue;
    }
    if (act.action_type === 'create_task') {
      if (
        typeof act.task_title !== 'string' || !act.task_title.trim() || act.task_title.trim().length > 160 ||
        typeof act.category_id !== 'string' || !validCategoryIds.has(act.category_id) ||
        !['Low', 'Medium', 'High', 'Urgent'].includes(act.priority) ||
        !isValidISODate(act.due_date) ||
        typeof act.due_time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(act.due_time) ||
        (act.estimated_minutes != null && (!Number.isInteger(act.estimated_minutes) || act.estimated_minutes < 1 || act.estimated_minutes > 480)) ||
        (act.description != null && typeof act.description !== 'string')
      ) {
        continue;
      }
    }
    if (
      act.action_type === 'update_duration' &&
      (typeof act.estimated_minutes !== 'number' ||
        act.estimated_minutes <= 0 ||
        act.estimated_minutes > 480)
    ) {
      continue;
    }
    if (
      act.action_type === 'add_subtasks' &&
      (!Array.isArray(act.subtasks) || act.subtasks.length === 0)
    ) {
      continue;
    }

    cleanActions.push({
      action_type: act.action_type,
      task_id: act.action_type === 'create_task' ? null : taskId,
      task_title:
        typeof act.task_title === 'string' && act.task_title.trim()
          ? act.task_title.trim().slice(0, 160)
          : 'Task',
      summary:
        typeof act.summary === 'string'
          ? act.summary.trim().slice(0, 220)
          : '',
      field_label:
        typeof act.field_label === 'string'
          ? act.field_label.trim().slice(0, 60)
          : 'Change',
      current_value:
        typeof act.current_value === 'string'
          ? act.current_value.trim().slice(0, 120)
          : '—',
      proposed_value:
        typeof act.proposed_value === 'string'
          ? act.proposed_value.trim().slice(0, 140)
          : '',
      new_title: typeof act.new_title === 'string' ? act.new_title.trim().slice(0, 160) : null,
      priority: act.priority || null,
      due_date: act.due_date || null,
      due_time: act.due_time || null,
      status: act.status || null,
      estimated_minutes:
        typeof act.estimated_minutes === 'number'
          ? Math.round(act.estimated_minutes)
          : null,
      subtasks: Array.isArray(act.subtasks)
        ? act.subtasks
            .filter((s) => typeof s === 'string' && s.trim())
            .map((s) => s.trim().slice(0, 140))
            .slice(0, 8)
        : null,
      description:
        typeof act.description === 'string'
          ? act.description.trim().slice(0, 300)
          : null,
      category_id: typeof act.category_id === 'string' ? act.category_id : null,
    });
  }

  return {
    data: {
      reply: parsed.reply.trim(),
      proposed_actions: cleanActions,
    },
  };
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
        'AI Assistant is not configured on the server (GEMINI_API_KEY missing).',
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
      error: `Too many requests. Please wait ${rate.retryAfterSec}s and try again.`,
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

  const message =
    typeof body.message === 'string' ? body.message.trim().slice(0, 1000) : '';
  if (!message) {
    res.status(400).json({ error: 'Message is required.' });
    return;
  }

  const ctx =
    body.context && typeof body.context === 'object' ? body.context : {};
  const rawTasks = Array.isArray(ctx.tasks) ? ctx.tasks.slice(0, MAX_TASKS) : [];
  const sanitizedTasks = rawTasks
    .filter(
      (t) =>
        t &&
        typeof t === 'object' &&
        typeof t.id === 'string' &&
        typeof t.title === 'string'
    )
    .map((t) => ({
      id: String(t.id).slice(0, 80),
      title: String(t.title).slice(0, 180),
      category: typeof t.category === 'string' ? t.category.slice(0, 50) : 'None',
      priority: ['Low', 'Medium', 'High', 'Urgent'].includes(t.priority)
        ? t.priority
        : 'Medium',
      status: ['Pending', 'In Progress', 'Completed'].includes(t.status)
        ? t.status
        : 'Pending',
      category_id: typeof t.category_id === 'string' ? t.category_id.slice(0, 80) : null,
      due_date: typeof t.due_date === 'string' ? t.due_date.slice(0, 10) : '',
      due_time: typeof t.due_time === 'string' ? t.due_time.slice(0, 5) : '',
      estimated_minutes:
        typeof t.estimated_minutes === 'number' && t.estimated_minutes > 0
          ? Math.round(t.estimated_minutes)
          : null,
    }));

  const validTaskIds = new Set(sanitizedTasks.map((t) => t.id));
  const sanitizedCategories = (Array.isArray(ctx.categories) ? ctx.categories : []).slice(0, 40).filter((category) => category && typeof category.id === 'string' && typeof category.name === 'string').map((category) => ({ id: category.id.slice(0, 80), name: category.name.slice(0, 60), description: typeof category.description === 'string' ? category.description.slice(0, 160) : '' }));
  const validCategoryIds = new Set(sanitizedCategories.map((category) => category.id));

  const rawHistory = Array.isArray(body.history) ? body.history.slice(-MAX_HISTORY) : [];
  const conversationText = [
    ...rawHistory.map((entry) => typeof entry?.text === 'string' ? entry.text : ''),
    message,
  ].join(' ');
  const prayerIntent = /\b(prayer|prayers|salah|salat|namaz|fajr|dhuhr|zuhr|asr|asar|maghrib|isha)\b/i.test(conversationText);
  // Resolve common city/country formats from the latest explicit user-provided location.
  // Examples: "Namakkal, India", "India and Namakkal", "Namakkal & India",
  // "Namakkal - Tamil Nadu - India", "city: Namakkal; country: India".
  const countryAliases = [
    ['united arab emirates', 'United Arab Emirates'], ['united states', 'United States'],
    ['united kingdom', 'United Kingdom'], ['south africa', 'South Africa'],
    ['saudi arabia', 'Saudi Arabia'], ['sri lanka', 'Sri Lanka'],
    ['bangladesh', 'Bangladesh'], ['pakistan', 'Pakistan'], ['india', 'India'],
    ['canada', 'Canada'], ['australia', 'Australia'], ['singapore', 'Singapore'],
    ['malaysia', 'Malaysia'], ['indonesia', 'Indonesia'], ['turkey', 'Turkey'],
    ['qatar', 'Qatar'], ['kuwait', 'Kuwait'], ['uae', 'United Arab Emirates'],
    ['usa', 'United States'], ['uk', 'United Kingdom'],
  ];
  const userMessages = [
    ...rawHistory.filter((entry) => entry?.role === 'user' && typeof entry.text === 'string').map((entry) => entry.text),
    message,
  ];
  let locationMatch = null;
  for (const userText of userMessages) {
    const labelledCity = userText.match(/\bcity\s*(?:is|:|=)\s*([^,;\n]+)/i);
    const labelledCountry = userText.match(/\bcountry\s*(?:is|:|=)\s*([^,;\n]+)/i);
    if (labelledCity && labelledCountry) {
      const city = labelledCity[1].trim().replace(/[.]+$/, '');
      const countryRaw = labelledCountry[1].trim().replace(/[.]+$/, '');
      const country = countryAliases.find(([alias]) => alias === countryRaw.toLowerCase())?.[1] || countryRaw;
      locationMatch = [userText, city, country];
      continue;
    }
    for (const [alias, canonical] of countryAliases) {
      const countryPattern = new RegExp('\\b' + alias.replace(/ /g, '\\s+') + '\\b', 'i');
      const countryFound = countryPattern.exec(userText);
      if (!countryFound) continue;
      const before = userText.slice(0, countryFound.index);
      const after = userText.slice(countryFound.index + countryFound[0].length);
      const rawCity = (
        before.replace(/[ ,;&-]+$/, '').replace(/\s+(?:and|in|at)$/i, '').match(/([A-Za-z][A-Za-z .'-]{1,70})$/)?.[1]
        || after.match(/^\s*(?:[,;&-]|\band\b)?\s*([A-Za-z][A-Za-z .'-]{1,70})/i)?.[1]
        || ''
      ).trim().replace(/^(?:i am in|i'm in|i am from|i'm from|my city is|city is|location is)\s+/i, '').replace(/\s+(?:and|in|at)$/i, '').replace(/[,.;&-]+$/, '').trim();
      if (rawCity && !/^(?:prayer|prayers|salah|salat|namaz|times?)$/i.test(rawCity)) {
        locationMatch = [userText, rawCity, canonical];
      }
    }
  }
  let prayerTimes = null;
  let prayerTimesError = null;

  if (prayerIntent && locationMatch) {
    const prayerDate = new Date(
      typeof ctx.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ctx.today)
        ? ctx.today + 'T12:00:00Z'
        : new Date().toISOString()
    );
    if (/\b(tomorrow|next day)\b/i.test(conversationText)) {
      prayerDate.setUTCDate(prayerDate.getUTCDate() + 1);
    }
    const datePath = [
      String(prayerDate.getUTCDate()).padStart(2, '0'),
      String(prayerDate.getUTCMonth() + 1).padStart(2, '0'),
      prayerDate.getUTCFullYear(),
    ].join('-');
    const city = locationMatch[1].trim();
    const country = locationMatch[2].trim();

    const requestJson = async (url) => {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(4500),
        headers: { Accept: 'application/json' },
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.code !== 200 || !payload?.data?.timings) {
        throw new Error(payload?.status || payload?.message || 'Prayer service request failed');
      }
      return payload.data;
    };
    const toPrayerTimes = (data) => {
      const t = data.timings || {};
      const required = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
      if (required.some((key) => typeof t[key] !== 'string' || !/^\d{2}:\d{2}/.test(t[key]))) {
        throw new Error('Prayer service returned incomplete timing data');
      }
      return {
        city,
        country,
        date: datePath,
        dayOfWeek: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][prayerDate.getUTCDay()],
        isFriday: prayerDate.getUTCDay() === 5,
        method: data?.meta?.method?.name || 'API location default',
        timezone: data?.meta?.timezone || '',
        Fajr: String(t.Fajr).slice(0, 5),
        Dhuhr: String(t.Dhuhr).slice(0, 5),
        Asr: String(t.Asr).slice(0, 5),
        Maghrib: String(t.Maghrib).slice(0, 5),
        Isha: String(t.Isha).slice(0, 5),
      };
    };

    try {
      // AlAdhan's city lookup can fail for places its geocoder cannot resolve.
      // Fall back to coordinates from Open-Meteo, then use AlAdhan's coordinate endpoint.
      const cityUrl = new URL('https://api.aladhan.com/v1/timingsByCity/' + datePath);
      cityUrl.searchParams.set('city', city);
      cityUrl.searchParams.set('country', country);
      try {
        prayerTimes = toPrayerTimes(await requestJson(cityUrl.toString()));
      } catch (cityError) {
        const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
        geoUrl.searchParams.set('name', city);
        geoUrl.searchParams.set('count', '10');
        geoUrl.searchParams.set('language', 'en');
        geoUrl.searchParams.set('format', 'json');
        const geoResponse = await fetch(geoUrl.toString(), {
          signal: AbortSignal.timeout(4500),
          headers: { Accept: 'application/json' },
        });
        const geoPayload = await geoResponse.json().catch(() => null);
        const expectedCountry = ({
          India: 'IN', 'United States': 'US', 'United Kingdom': 'GB',
          Canada: 'CA', Australia: 'AU', 'United Arab Emirates': 'AE',
          'Saudi Arabia': 'SA', Pakistan: 'PK', Bangladesh: 'BD',
          'Sri Lanka': 'LK', Singapore: 'SG', Malaysia: 'MY',
          Indonesia: 'ID', Turkey: 'TR', Qatar: 'QA', Kuwait: 'KW',
          'South Africa': 'ZA',
        })[country];
        const match = Array.isArray(geoPayload?.results)
          ? geoPayload.results.find((place) => !expectedCountry || place.country_code === expectedCountry)
          : null;
        if (!geoResponse.ok || !match || !Number.isFinite(match.latitude) || !Number.isFinite(match.longitude)) {
          throw cityError;
        }
        const coordinateUrl = new URL('https://api.aladhan.com/v1/timings/' + datePath);
        coordinateUrl.searchParams.set('latitude', String(match.latitude));
        coordinateUrl.searchParams.set('longitude', String(match.longitude));
        prayerTimes = toPrayerTimes(await requestJson(coordinateUrl.toString()));
        prayerTimes.city = match.name || city;
        prayerTimes.country = match.country || country;
        prayerTimes.timezone = prayerTimes.timezone || match.timezone || '';
      }
    } catch {
      prayerTimesError = 'Verified prayer timings could not be retrieved for this location and date. Please try again later.';
    }
  }

  const historyContents = rawHistory
    .filter(
      (h) =>
        h &&
        typeof h === 'object' &&
        (h.role === 'user' || h.role === 'assistant') &&
        typeof h.text === 'string' &&
        h.text.trim()
    )
    .map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: h.text.trim().slice(0, 1000) }],
    }));

  const systemInstruction = [
    'You are DailyFlow AI Assistant, a calm, concise personal productivity coach embedded inside DailyFlow.',
    'Use only the supplied task and category data. Never invent tasks, category IDs, availability, or statistics.',
    'Date grounding is mandatory: context.today is the authoritative local calendar date for this user, and context.tomorrow is the next local calendar date. Interpret today, tomorrow, yesterday, and relative dates only from these supplied values, never from the model runtime clock.',
    'When answering questions about scheduled tasks, select and describe tasks using their exact due_date field. Never infer a task due date from words in its title, description, or notes. A task titled with the word tomorrow is not necessarily due tomorrow. If its due_date is today, report today; if it equals context.tomorrow, report tomorrow. If no task has the requested due_date, say so clearly.',
    'Every task mutation must be returned only as a proposed_action. Never create, update, reschedule, or delete anything directly. The user must explicitly approve each action in the UI.',
    'For a new-task request, gather all details before proposing create_task:',
    '- Understand the task title and description from the user request.',
    '- Category: automatically choose the best matching existing category using its name and description when the match is clear. If no category is a reasonable fit, ask the user which existing category to use and do not propose an action yet.',
    '- Priority: if the user has not explicitly specified a priority, ask them to choose Low, Medium, High, or Urgent. Do not silently assume Medium.',
    '- Date and time: if the user did not specify them, estimate a suitable date and time by checking existing non-completed tasks, their due dates/times and estimated durations. Avoid overlaps. Prefer a realistic daytime slot; if availability cannot be established, ask the user rather than inventing a free slot.',
    '- Estimate a reasonable duration when possible and include it in the proposal.',
    '- If any required detail is missing or ambiguous, ask a concise follow-up question in reply and return an empty proposed_actions array.',
    '- When all required details are known, return exactly one create_task action with task_title, category_id (must be one of context.categories[].id), priority, due_date (YYYY-MM-DD), due_time (24-hour HH:mm), estimated_minutes, description, summary, field_label, current_value, and proposed_value.',
    '- Include category name, priority, date, time, and estimated duration in the reply so the user can review the full proposal before approving.',
    'For Islamic prayer-time questions, never guess prayer times or use generic clock times. Use only the verified prayer_times data supplied in context. If the user asks about prayer times or asks to schedule the five daily prayers and no city and country are known, ask for their city and country first and return no task actions. If prayer_times_error is present, explain that verified timings could not be retrieved and do not invent times.',
    'When verified prayer_times are supplied, distinguish Fajr, Dhuhr, Asr, Maghrib, and Isha individually. If the user asks to create prayer tasks or reminders, propose five separate create_task actions, one for each prayer, each with the exact corresponding time and requested date. Never claim these are local mosque jamaat/iqamah times; they are calculated prayer start times and may differ from a local mosque timetable.',
    'Friday Jumu\'ah rule: when prayer_times.isFriday is true, replace the Dhuhr prayer task with a single task titled Jumu\'ah Prayer and automatically set its priority to High. Do not create a separate Dhuhr task for that same Friday. The calculated Dhuhr time is only a provisional time; if the user has not supplied their mosque\'s actual Jumu\'ah congregation time, clearly ask them to confirm it before proposing the final task. All changes still require explicit approval.',
    'For a single approved task change that includes a rename plus due date/time or priority, return one update_task_title action containing new_title and every changed field (due_date, due_time, priority). Do not split a multi-field Friday Jumu\'ah conversion into a title-only action. Include the actual current and proposed values in the card.',
    'When renaming an existing task, return update_task_title with exact task_id and new_title. Do not represent a title change using another action type.',
    'For changes to existing tasks, use the exact task_id from context.tasks and accurate current/proposed values.',
    'When the user explicitly asks to delete a specific task, return a delete_task proposed_action for its exact task_id. Never delete directly.',
    'For rescheduling, include both due_date and due_time when the user specifies a time.',
    'Keep replies concise, friendly, and mobile-friendly.',
  ].join('\n');

  const referenceToday = isValidISODate(ctx.today) ? ctx.today : '';
  const referenceTomorrow = referenceToday
    ? (() => {
        const date = new Date(`${referenceToday}T12:00:00.000Z`);
        date.setUTCDate(date.getUTCDate() + 1);
        return date.toISOString().slice(0, 10);
      })()
    : '';

  const contextEnvelope = JSON.stringify({
    screen: typeof ctx.screen === 'string' ? ctx.screen : 'Home',
    today: referenceToday,
    tomorrow: referenceTomorrow,
    selected_date: typeof ctx.selected_date === 'string' ? ctx.selected_date : '',
    summary_metrics: ctx.summary_metrics || {},
    ai_plan: ctx.ai_plan || null,
    categories: sanitizedCategories,
    tasks: sanitizedTasks,
    prayer_times: prayerTimes,
    prayer_times_error: prayerTimesError,
  });

  const contents = [
    ...historyContents,
    {
      role: 'user',
      parts: [
        {
          text: `Current DailyFlow Context:\n${contextEnvelope}\n\nUser question:\n${message}`,
        },
      ],
    },
  ];

  const configuredModel =
  process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

const modelCandidates = Array.from(
  new Set([
    configuredModel,
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash'
  ])
);
  let lastError = 'Failed to reach AI Assistant.';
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
          contents,
          generationConfig: {
            temperature: 0.3,
            responseMimeType: 'application/json',
            responseSchema: buildAssistantResponseSchema(),
          },
        }),
      });

      if (!geminiResp.ok) {
        const errPayload = await geminiResp.json().catch(() => ({}));
        lastError =
          errPayload?.error?.message ||
          `Gemini API error (${geminiResp.status})`;
        lastStatus = geminiResp.status === 429 ? 429 : 502;
        if (geminiResp.status === 404 || geminiResp.status === 503) {
          continue;
        }
        break;
      }

      const data = await geminiResp.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof rawText !== 'string' || !rawText.trim()) {
        lastError = 'AI returned an empty response.';
        lastStatus = 502;
        continue;
      }

      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        lastError = 'AI response was not valid JSON.';
        lastStatus = 502;
        continue;
      }

      const validated = validateAndCleanOutput(parsed, validTaskIds, validCategoryIds);
      if (validated.error) {
        lastError = validated.error;
        lastStatus = 502;
        continue;
      }

      res.status(200).json(validated.data);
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

module.exports.validateAndCleanOutput = validateAndCleanOutput;
module.exports.isValidISODate = isValidISODate;
