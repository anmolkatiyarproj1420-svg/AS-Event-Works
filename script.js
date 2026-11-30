const navbar = document.querySelector('.navbar');
const navToggle = document.querySelector('.nav-toggle');
const navLinks = document.querySelector('.nav-links');
const storageKey = 'asew-planning-demo-v1';
const apiOrigin = window.ASEW_API_BASE_URL?.replace(/\/+$/, '')
  || (window.location.port === '5500'
    && ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? `${window.location.protocol}//${window.location.hostname}:5000`
    : '');

function apiUrl(path) {
  return `${apiOrigin}${path}`;
}

function emptyState() {
  return {
    enquiries: [],
    budget: null,
    guests: [],
    tasks: [],
    invitation: null,
    vendorRequests: [],
    comparedServices: [],
    memories: [],
    blueprint: null,
    chat: []
  };
}

const notice = document.createElement('div');
notice.className = 'app-notice';
notice.setAttribute('role', 'status');
notice.hidden = true;
document.body.appendChild(notice);
let noticeTimer;

function announce(message) {
  notice.textContent = message;
  notice.hidden = false;
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => { notice.hidden = true; }, 5000);
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    return { ...emptyState(), ...saved };
  } catch (error) {
    console.error('Could not read the local event-planning data.', error);
    announce('Saved planning data could not be read. New changes may replace the damaged local demo data.');
    return emptyState();
  }
}

let state = loadState();
let openAIAvailable = false;

window.addEventListener('asew-blueprint-customized', event => {
  if (!state.blueprint) return;
  state.blueprint.budget = Number(event.detail?.budget) || state.blueprint.budget;
  state.blueprint.guests = Number(event.detail?.guests) || state.blueprint.guests;
  if (event.detail?.generated) {
    state.blueprint.customBlueprints = event.detail.generated;
  }
  if (event.detail?.originalBlueprints) {
    state.blueprint.originalBlueprints = event.detail.originalBlueprints;
  }
  saveState();
});

window.addEventListener('asew-blueprint-workflow-updated', event => {
  if (!state.blueprint || !Array.isArray(event.detail?.steps)) return;
  state.blueprint.workflowSteps = event.detail.steps;
  saveState();
});

function setAiStatus(message, connected = false) {
  document.querySelectorAll('[data-ai-status="platform"]').forEach(element => {
    element.textContent = message;
    element.classList.toggle('connected', connected);
  });
}

async function checkAiBackend() {
  setAiStatus('Checking secure AI backend…');
  try {
    const response = await fetch(apiUrl('/api/health'), { headers: { Accept: 'application/json' } });
    if (!response.ok) {
      setAiStatus('Live AI backend unavailable');
      setScopedAiStatus('blueprint', 'Live blueprint generation unavailable');
      setScopedAiStatus('assistant', 'Local assistant demo · no live OpenAI');
      return false;
    }
    const health = await response.json();
    openAIAvailable = health.ai?.provider === 'openai' && health.ai.configured === true;
    const blueprintAvailable = health.blueprint?.configured === true
      || health.gemini?.configured === true
      || health.groq?.configured === true;
    const blueprintMessage = health.gemini?.configured
      ? `Gemini connected · Groq ${health.groq?.configured ? 'fallback ready' : 'fallback not configured'}`
      : health.groq?.configured
        ? 'Groq connected · used when Gemini is unavailable'
        : 'Live blueprint AI unavailable · local templates are demos';
    setAiStatus(
      blueprintAvailable
        ? `Blueprint AI available · ${health.gemini?.configured ? 'Gemini primary' : 'Groq only'}`
        : 'Live blueprint AI unavailable',
      blueprintAvailable
    );
    setScopedAiStatus('blueprint', blueprintMessage, blueprintAvailable);
    setScopedAiStatus(
      'assistant',
      openAIAvailable ? 'OpenAI connected · assistant prompts use OpenAI' : 'Local assistant demo · OpenAI not configured',
      openAIAvailable
    );
    return openAIAvailable;
  } catch (error) {
    console.info('Secure AI backend is not reachable; frontend demo mode remains active.', error);
    setAiStatus('Live AI backend unavailable');
    setScopedAiStatus('blueprint', 'Live blueprint generation unavailable');
    setScopedAiStatus('assistant', 'Local assistant demo · no live OpenAI');
    return false;
  }
}

function setScopedAiStatus(scope, message, connected = false) {
  document.querySelectorAll(`[data-ai-status="${scope}"]`).forEach(element => {
    element.textContent = message;
    element.classList.toggle('connected', connected);
  });
}

const aiHealthPromise = checkAiBackend();

async function postAi(path, payload) {
  const response = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload)
  });
  const body = await response.text();
  if (!body.trim()) {
    const error = new Error(`The AI backend returned an empty response (HTTP ${response.status}). Please try again.`);
    error.status = response.status;
    throw error;
  }
  let result;
  try {
    result = JSON.parse(body);
  } catch {
    const error = new Error(`The AI backend returned an unreadable response (HTTP ${response.status}). Please try again.`);
    error.status = response.status;
    throw error;
  }
  if (!response.ok) {
    const error = new Error(typeof result?.error === 'string' ? result.error : `The AI request failed (HTTP ${response.status}).`);
    error.status = response.status;
    error.code = typeof result?.code === 'string' ? result.code : 'AI_REQUEST_FAILED';
    throw error;
  }
  return result;
}

function saveState() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch (error) {
    console.error('Could not save event-planning data in this browser.', error);
    announce('This browser could not save the latest changes. Check its storage settings or available space.');
    return false;
  }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function money(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: 0
  }).format(Number(value) || 0);
}

function value(formData, name) {
  return String(formData.get(name) || '').trim();
}

const eventTypeGroups = [
  {
    label: 'Weddings & milestones',
    options: [
      'Wedding',
      'Engagement / Roka',
      'Haldi ceremony',
      'Mehndi ceremony',
      'Sangeet night',
      'Wedding ceremony',
      'Wedding reception',
      'Pre-wedding function',
      'Post-wedding function',
      'Destination wedding',
      'Birthday party',
      'Anniversary celebration',
      'Baby shower / Godh Bharai',
      'Naming ceremony / Naamkaran',
      'Housewarming / Griha Pravesh',
      'Thread ceremony / Upanayanam'
    ]
  },
  {
    label: 'Religious & cultural celebrations',
    options: [
      'Puja / Havan',
      'Religious ceremony',
      'Diwali / Deepavali',
      'Holi',
      'Navratri / Durga Puja',
      'Ganesh Chaturthi',
      'Eid / Iftar',
      'Christmas',
      'Gurpurab / Sikh celebration',
      'Onam / Pongal / Baisakhi',
      'Janmashtami / Ram Navami',
      'Makar Sankranti',
      'Chhath Puja',
      'Regional / cultural festival'
    ]
  },
  {
    label: 'Business & professional events',
    options: [
      'Corporate event',
      'Conference / summit',
      'Seminar / workshop',
      'Product launch',
      'Exhibition / trade fair',
      'Award ceremony / annual day',
      'Team-building event',
      'Business opening / inauguration'
    ]
  },
  {
    label: 'Education, community & public events',
    options: [
      'School / college function',
      'Graduation / convocation',
      'Sports tournament',
      'Family function / reunion',
      'Community / social gathering',
      'Charity / fundraiser',
      'Concert / entertainment show',
      'Fashion / art show',
      'Government / public programme',
      'Political / civic gathering',
      'Memorial / condolence gathering',
      'Other / custom event'
    ]
  }
];

function populateEventTypeSelects() {
  document.querySelectorAll('[data-event-type-select]').forEach(select => {
    const placeholder = new Option(select.dataset.placeholder || 'Select event type', '');
    select.replaceChildren(placeholder);
    eventTypeGroups.forEach(({ label, options }) => {
      const group = document.createElement('optgroup');
      group.label = label;
      options.forEach(name => group.append(new Option(name, name)));
      select.add(group);
    });
  });
}
populateEventTypeSelects();

const indianStateFallback = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam',
  'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha',
  'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
  'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'
];
const indiaLocationForms = [...document.querySelectorAll('[data-india-location-form]')];
let indiaLocationData = Array.isArray(window.ASEW_INDIA_LOCATIONS) ? window.ASEW_INDIA_LOCATIONS : null;

function setLocationHint(group) {
  const stateName = group.querySelector('[name="state"]').value;
  const districtSelect = group.querySelector('[name="district"]');
  const districtManual = group.querySelector('[name="districtManual"]');
  const destination = group.querySelector('[name="destination"]').value.trim();
  const district = districtSelect.value === '__other__'
    ? districtManual.value.trim()
    : districtSelect.value || districtManual.value.trim();
  const hint = group.querySelector('[data-location-hint]');
  if (!stateName) {
    hint.textContent = 'Choose a state and district for local venue ideas. Live venue listings are not connected in this demo.';
    return;
  }
  if (!district) {
    hint.textContent = `Select or enter a district in ${stateName} to see local venue ideas.`;
    return;
  }
  const chosenDestination = destination ? ` Preferred destination: ${destination}.` : ' Add a city area, landmark or venue in the field above.';
  hint.textContent = `Planning ideas around ${district}, ${stateName}: banquet halls, hotels, lawns or farmhouses, heritage venues and community spaces.${chosenDestination} These are general ideas, not live listings.`;
}

function renderDistrictControl(group) {
  const stateSelect = group.querySelector('[name="state"]');
  const districtSelect = group.querySelector('[name="district"]');
  const districtSelectLabel = group.querySelector('[data-district-select-label]');
  const districtManualLabel = group.querySelector('[data-district-manual-label]');
  const districtManual = group.querySelector('[name="districtManual"]');
  const stateEntry = indiaLocationData?.find(item => item.name === stateSelect.value);

  if (!stateEntry) {
    districtSelectLabel.hidden = true;
    districtSelect.required = false;
    districtSelect.disabled = true;
    districtManualLabel.hidden = false;
    districtManual.required = true;
    if (!indiaLocationData) districtManual.placeholder = 'Enter your district; the district list is unavailable';
    setLocationHint(group);
    return;
  }

  const typedDistrict = districtManual.value.trim();
  districtSelect.replaceChildren(new Option('Select district', ''));
  stateEntry.districts.forEach(item => districtSelect.add(new Option(item.name, item.name)));
  districtSelect.add(new Option('My district is not listed', '__other__'));
  districtSelectLabel.hidden = false;
  districtSelect.disabled = false;
  districtSelect.required = true;
  districtManualLabel.hidden = true;
  districtManual.required = false;
  districtManual.placeholder = 'Enter your district';

  if (typedDistrict) {
    districtSelect.value = '__other__';
    districtManualLabel.hidden = false;
    districtManual.required = true;
  }
  setLocationHint(group);
}

function initializeLocationForms() {
  indiaLocationForms.forEach(group => {
    const stateSelect = group.querySelector('[name="state"]');
    stateSelect.replaceChildren(new Option('Select state or union territory', ''));
    const stateNames = indiaLocationData
      ? indiaLocationData.map(item => item.name)
      : indianStateFallback;
    stateNames.forEach(name => stateSelect.add(new Option(name, name)));

    stateSelect.addEventListener('change', () => {
      group.querySelector('[name="districtManual"]').value = '';
      renderDistrictControl(group);
    });
    group.querySelector('[name="district"]').addEventListener('change', () => {
      const manualLabel = group.querySelector('[data-district-manual-label]');
      const manualInput = group.querySelector('[name="districtManual"]');
      const useManual = group.querySelector('[name="district"]').value === '__other__';
      manualLabel.hidden = !useManual;
      manualInput.required = useManual || !indiaLocationData;
      if (!useManual) manualInput.value = '';
      setLocationHint(group);
    });
    group.querySelector('[name="districtManual"]').addEventListener('input', () => setLocationHint(group));
    group.querySelector('[name="destination"]').addEventListener('input', () => setLocationHint(group));
    setLocationHint(group);
  });
}

function readFormLocation(data) {
  const stateName = value(data, 'state');
  const selectedDistrict = value(data, 'district');
  const district = selectedDistrict === '__other__'
    ? value(data, 'districtManual')
    : selectedDistrict || value(data, 'districtManual');
  const destination = value(data, 'destination');
  return {
    state: stateName,
    district,
    destination,
    location: [destination, district, stateName].filter(Boolean).join(', ')
  };
}

function showManualDistrictFallback(message) {
  indiaLocationForms.forEach(group => {
    group.querySelector('[data-district-select-label]').hidden = true;
    group.querySelector('[name="district"]').disabled = true;
    group.querySelector('[name="district"]').required = false;
    group.querySelector('[data-district-manual-label]').hidden = false;
    group.querySelector('[name="districtManual"]').required = true;
    group.querySelector('[data-location-hint]').textContent = message;
  });
}

function loadIndiaDistricts() {
  const locations = window.ASEW_INDIA_LOCATIONS;
  const districtCount = Array.isArray(locations)
    ? locations.reduce((total, item) => total + (Array.isArray(item.districts) ? item.districts.length : 0), 0)
    : 0;
  if (!Array.isArray(locations) || locations.length < 30 || districtCount < 500) {
    console.error('The bundled Indian state and district list is missing or incomplete.');
    showManualDistrictFallback('District options are unavailable. You can still enter any district manually; venue ideas are general, not live listings.');
    return;
  }
  indiaLocationData = locations;
  indiaLocationForms.forEach(group => {
    const stateSelect = group.querySelector('[name="state"]');
    const previousState = stateSelect.value;
    stateSelect.replaceChildren(new Option('Select state or union territory', ''));
    locations.forEach(item => stateSelect.add(new Option(item.name, item.name)));
    if (locations.some(item => item.name === previousState)) stateSelect.value = previousState;
    renderDistrictControl(group);
  });
}
initializeLocationForms();
loadIndiaDistricts();

function makeInvitationWording(invitation) {
  if (invitation.language === 'hi') {
    return 'इस विशेष अवसर पर हमारे साथ पधारें और खुशियाँ साझा करें।';
  }
  const type = invitation.eventType.toLowerCase();
  if (/wedding|roka|haldi|mehndi|sangeet|reception|engagement/.test(type)) {
    return 'Join us as we celebrate love, family and a beautiful new beginning.';
  }
  if (/birthday|baby shower|naming/.test(type)) {
    return 'Join us for a joyful day filled with laughter, warmth and happy memories.';
  }
  if (/anniversary/.test(type)) {
    return 'Celebrate a lasting journey of love and togetherness with us.';
  }
  if (/puja|havan|religious|diwali|holi|navratri|durga|ganesh|eid|iftar|christmas|gurpurab|onam|pongal|baisakhi|janmashtami|ram navami|sankranti|chhath|cultural/.test(type)) {
    return 'Join us for a meaningful celebration of tradition, gratitude and togetherness.';
  }
  if (/corporate|conference|summit|seminar|workshop|business|product launch|exhibition|trade fair|award|team-building/.test(type)) {
    return 'We look forward to an evening of connection, ideas and celebration.';
  }
  if (/school|college|graduation|convocation|sports/.test(type)) {
    return 'Celebrate achievement, community and the bright possibilities ahead with us.';
  }
  return 'Join us for a memorable gathering filled with warmth and good company.';
}

function makeReference(prefix) {
  const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${new Date().getFullYear()}-${suffix}`;
}

function setFormStatus(target, text, isError = false) {
  target.textContent = text;
  target.classList.toggle('error', isError);
  target.classList.remove('pending');
}

const revealTargets = document.querySelectorAll(
  '.intro h2, .intro > p, .ai-showcase-heading, .ai-feature, .ai-prompt-box, .section-heading, .service-card, .offering-card, .gallery-grid figure, .studio-panel, .vendor-card, .process-grid article, .about-story, .values-panel, .founder-panel, .contact, .faq-list, .support'
);
if ('IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });
  revealTargets.forEach(target => {
    target.classList.add('reveal');
    revealObserver.observe(target);
  });
} else {
  revealTargets.forEach(target => target.classList.add('visible'));
}

window.addEventListener('scroll', () => navbar.classList.toggle('scrolled', window.scrollY > 40));
navToggle.addEventListener('click', () => {
  const open = navLinks.classList.toggle('open');
  navToggle.setAttribute('aria-expanded', String(open));
});
navLinks.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
  const target = link.hash ? document.getElementById(link.hash.slice(1)) : null;
  if (target?.matches('[data-studio-panel]')) {
    document.querySelector(`[data-studio-tab="${target.dataset.studioPanel}"]`)?.click();
  }
  navLinks.classList.remove('open');
  navToggle.setAttribute('aria-expanded', 'false');
}));

document.querySelectorAll('[data-logo]').forEach(logo => {
  const mark = logo.closest('.brand-mark');
  const showLogo = () => {
    logo.classList.add('loaded');
    mark?.classList.add('loaded');
  };
  if (logo.complete && logo.naturalWidth) showLogo();
  logo.addEventListener('load', showLogo);
  logo.addEventListener('error', () => {
    logo.removeAttribute('src');
    logo.hidden = true;
    if (mark) mark.hidden = true;
  });
});

document.querySelectorAll('[data-studio-tab]').forEach(tab => {
  tab.addEventListener('click', () => {
    const selected = tab.dataset.studioTab;
    document.querySelectorAll('[data-studio-tab]').forEach(item => {
      const active = item === tab;
      item.classList.toggle('active', active);
      item.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('[data-studio-panel]').forEach(panel => {
      const active = panel.dataset.studioPanel === selected;
      panel.hidden = !active;
      panel.classList.toggle('active', active);
    });
  });
});

const blueprintForm = document.querySelector('#blueprint-form');
let blueprintGenerationBusy = false;
const blueprintSpecificFieldset = document.querySelector('#blueprint-event-specific');
const blueprintSpecificFields = blueprintSpecificFieldset.querySelector('[data-event-question-fields]');
const blueprintSpecificLabel = blueprintSpecificFieldset.querySelector('[data-specific-event-label]');
const blueprintSpecificGuidance = document.querySelector('#blueprint-event-guidance');
const blueprintSpecificValues = new Map();
let activeSpecificEventType = blueprintForm.elements.eventType.value;
const eventQuestionSets = [
  {
    pattern: /wedding/i,
    questions: [
      ['functions', 'Which functions should the plan cover?', 'e.g. Mehndi, ceremony and reception'],
      ['ceremonies', 'How many ceremonies or event days?', 'e.g. Three functions across two days'],
      ['mandap', 'What matters most for the mandap and guest flow?', 'Share seating, rituals or access needs']
    ]
  },
  {
    pattern: /puja|havan|religious|diwali|holi|navratri|durga|ganesh|eid|iftar|christmas|gurpurab|onam|pongal|baisakhi|janmashtami|ram navami|sankranti|chhath/i,
    questions: [
      ['ceremony', 'Which puja or ceremony is being planned?', 'Name the ceremony or tradition'],
      ['pandit', 'Are pandit or ceremony-lead arrangements needed?', 'Share any timing or language preference'],
      ['ritual-items', 'What should be arranged for samagri or the havan kund?', 'List any family requirements'],
      ['prasad', 'What are your prasad, bhoj or dietary needs?', 'Include service style or dietary notes']
    ]
  },
  {
    pattern: /birthday/i,
    questions: [
      ['age-group', 'What age group is the celebration for?', 'e.g. Child, teen or adult'],
      ['birthday-theme', 'Is there a theme or cake preference?', 'Share colours, interests or cake notes'],
      ['activities', 'What entertainment or activities would you like?', 'e.g. Games, music or a quiet gathering']
    ]
  },
  {
    pattern: /anniversary/i,
    questions: [
      ['milestone', 'Which anniversary milestone are you celebrating?', 'e.g. First, silver or golden anniversary'],
      ['style', 'What atmosphere would feel right for the occasion?', 'e.g. Intimate dinner, family gathering or larger celebration'],
      ['moments', 'Are there meaningful memories or moments to include?', 'Share any family traditions or special notes']
    ]
  },
  {
    pattern: /corporate|conference|summit|seminar|workshop|business|product launch|exhibition|trade fair|award|team-building/i,
    questions: [
      ['programme', 'What is the event programme or objective?', 'e.g. Conference, launch or team session'],
      ['production', 'What seating and audio/video setup is needed?', 'e.g. Theatre seating, microphones and screens'],
      ['registration', 'Do you need registration or attendee coordination?', 'Share expected check-in or guest-flow needs']
    ]
  },
  {
    pattern: /housewarming|griha pravesh/i,
    questions: [
      ['customs', 'Are there family customs or a puja sequence to follow?', 'Share the traditions you want respected'],
      ['home-setup', 'What home setup or guest-access needs matter?', 'e.g. Seating, footwear area or accessible entry'],
      ['refreshments', 'What refreshments or meal arrangements are preferred?', 'Include dietary or serving needs']
    ]
  },
  {
    pattern: /engagement|roka/i,
    questions: [
      ['engagement-style', 'What kind of Roka or engagement gathering do you prefer?', 'e.g. Intimate family event or larger celebration'],
      ['key-moments', 'Are there family rituals or key moments to include?', 'Share any important sequence or tradition']
    ]
  }
];

function renderBlueprintSpecificQuestions(eventType) {
  const selected = eventQuestionSets.find(item => item.pattern.test(eventType || ''));
  blueprintSpecificGuidance.textContent = eventType
    ? 'A few optional details help tailor the planning ideas to your occasion.'
    : 'Choose an event type to see a few helpful, relevant questions.';
  if (!selected) {
    blueprintSpecificFieldset.hidden = true;
    blueprintSpecificFields.replaceChildren();
    return;
  }
  blueprintSpecificFieldset.hidden = false;
  blueprintSpecificLabel.textContent = `for ${eventType}`;
  blueprintSpecificFields.innerHTML = selected.questions.map(([name, label, placeholder], index) => (
    `<label>${escapeHtml(label)}<input name="eventSpecific${index}" maxlength="220" placeholder="${escapeHtml(placeholder)}"></label>`
  )).join('');
  const saved = blueprintSpecificValues.get(eventType) || {};
  selected.questions.forEach(([name], index) => {
    const field = blueprintSpecificFields.querySelector(`[name="eventSpecific${index}"]`);
    field.value = saved[name] || '';
    field.dataset.questionKey = name;
  });
}

blueprintForm.elements.eventType.addEventListener('change', event => {
  const previous = blueprintSpecificValues.get(activeSpecificEventType) || {};
  [...blueprintSpecificFields.querySelectorAll('input')].forEach(field => {
    if (field.name) previous[field.dataset.questionKey] = field.value;
  });
  if (activeSpecificEventType) blueprintSpecificValues.set(activeSpecificEventType, previous);
  activeSpecificEventType = event.target.value;
  renderBlueprintSpecificQuestions(activeSpecificEventType);
});

function readBlueprintForm() {
  const data = new FormData(blueprintForm);
  const guests = Math.max(1, Number(value(data, 'guests')) || 1);
  const budget = Math.max(0, Number(value(data, 'budget')) || 0);
  const name = value(data, 'eventType');
  const eventDate = value(data, 'eventDate');
  const foodPreference = value(data, 'foodPreference');
  const userPreferences = value(data, 'preferences');
  const specificAnswers = [...blueprintSpecificFields.querySelectorAll('input')]
    .filter(field => field.name && field.value.trim())
    .map(field => `${field.labels?.[0]?.textContent.trim() || field.name}: ${field.value.trim()}`)
    .join('\n');
  const preferences = [
    foodPreference ? `Food preferences: ${foodPreference}.` : '',
    specificAnswers ? `Event-specific details:\n${specificAnswers}` : '',
    userPreferences
  ].filter(Boolean).join('\n').slice(0, 1200);
  const duration = value(data, 'duration');
  const venuePreference = value(data, 'venuePreference');
  const themePreference = value(data, 'themePreference');
  const services = data.getAll('services');
  const eventLocation = readFormLocation(data);
  const details = {
    eventType: name,
    eventName: value(data, 'eventName'),
    location: eventLocation.location,
    state: eventLocation.state,
    district: eventLocation.district,
    destination: eventLocation.destination,
    date: eventDate,
    guests,
    budget,
    foodPreference,
    preferences,
    duration,
    venuePreference,
    themePreference,
    services,
  };
  return {
    details,
    request: {
      eventType: name,
      eventName: value(data, 'eventName'),
      location: eventLocation.location,
      date: eventDate,
      guests,
      budget,
      preferences,
      duration,
      venuePreference,
      themePreference,
      services
    }
  };
}

blueprintForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (blueprintGenerationBusy) return;
  const { details, request: blueprintRequest } = readBlueprintForm();
  blueprintGenerationBusy = true;
  state.blueprint = {
    ...details,
    aiPlan: null,
    aiSource: null,
    aiError: '',
    originalBlueprints: null,
    customBlueprints: null,
    createdAt: new Date().toISOString()
  };
  saveState();
  blueprintOutput.replaceChildren();
  const loading = document.createElement('p');
  loading.className = 'tool-note';
  loading.setAttribute('role', 'status');
  loading.textContent = 'Requesting live Gemini blueprint generation…';
  blueprintOutput.appendChild(loading);
  document.querySelector('#ai-action-panel').hidden = true;
  renderCountdown();
  const submitButton = blueprintForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = 'Generating live concepts…';
  try {
    const result = await postAi('/api/ai/blueprint', blueprintRequest);
    if (
      !['gemini', 'groq'].includes(result?.provider)
      || !Array.isArray(result?.blueprint?.blueprints)
      || result.blueprint.blueprints.length !== 5
    ) {
      throw new Error('The AI backend returned an incomplete blueprint response. Please try again.');
    }
    state.blueprint.aiPlan = result.blueprint;
    state.blueprint.aiSource = result.provider;
    state.blueprint.aiError = '';
    saveState();
    renderBlueprint();
  } catch (error) {
    console.error('Live blueprint generation failed.', error);
    state.blueprint.aiError = error.message || 'Live blueprint generation failed. Please try again.';
    renderBlueprint();
    announce('Live AI generation failed. No AI success was reported; use the separate demo preview if you want templates.');
  } finally {
    blueprintGenerationBusy = false;
    submitButton.disabled = false;
    submitButton.textContent = 'Generate Live Blueprint';
  }
});

document.querySelector('#blueprint-demo-preview').addEventListener('click', () => {
  if (!blueprintForm.reportValidity()) return;
  const { details } = readBlueprintForm();
  state.blueprint = {
    ...details,
    aiPlan: null,
    aiSource: 'demo',
    aiError: '',
    originalBlueprints: null,
    customBlueprints: null,
    createdAt: new Date().toISOString()
  };
  saveState();
  renderBlueprint();
  renderCountdown();
  announce('Showing local demo templates. They are not generated by AI and are not vendor quotes.');
});

const blueprintOutput = document.querySelector('#blueprint-output');
function renderBlueprint() {
  if (!state.blueprint) {
    blueprintOutput.replaceChildren();
    document.querySelector('#ai-action-panel').hidden = true;
    window.ASEWBlueprintMaker?.reset();
    return;
  }
  const blueprint = state.blueprint;
  const plan = blueprint.aiPlan;
  const input = {
    eventType: blueprint.eventType,
    eventName: blueprint.eventName,
    location: blueprint.location,
    state: blueprint.state,
    district: blueprint.district,
    destination: blueprint.destination,
    date: blueprint.date,
    guests: blueprint.guests,
    budget: blueprint.budget,
    preferences: blueprint.preferences,
    duration: blueprint.duration,
    venuePreference: blueprint.venuePreference,
    themePreference: blueprint.themePreference,
    services: blueprint.services,
    originalBlueprints: blueprint.originalBlueprints,
    customBlueprints: blueprint.customBlueprints,
    workflowSteps: blueprint.workflowSteps
  };
  if (plan && ['gemini', 'groq'].includes(blueprint.aiSource) && window.ASEWBlueprintMaker) {
    window.ASEWBlueprintMaker.render(input, plan, blueprint.aiSource);
    document.querySelector('#ai-action-panel').hidden = false;
  } else if ((blueprint.aiSource === 'demo' || (!blueprint.aiSource && !blueprint.aiError)) && window.ASEWBlueprintMaker) {
    window.ASEWBlueprintMaker.render(input, null, 'demo');
    document.querySelector('#ai-action-panel').hidden = false;
  } else {
    window.ASEWBlueprintMaker?.reset();
    const failure = document.createElement('p');
    failure.className = 'tool-note error';
    failure.setAttribute('role', 'alert');
    failure.textContent = `Live blueprint generation failed: ${blueprint.aiError || 'no valid AI response was received.'} Local templates remain available through “Preview local demo templates.”`;
    blueprintOutput.replaceChildren(failure);
    document.querySelector('#ai-action-panel').hidden = true;
  }
  return;
  const parts = [
    ['Venue & logistics', 0.3],
    ['Food & beverages', 0.28],
    ['Décor & experience', 0.18],
    ['Photo & entertainment', 0.12],
    ['Staff & essentials', 0.07],
    ['Contingency reserve', 0.05]
  ];
  const allocations = plan
    ? plan.budgetSplit.map(item => `<li><span>${escapeHtml(item.category)}<small>${escapeHtml(item.reason)}</small></span><strong>${money(blueprint.budget * item.percent / 100)} · ${Number(item.percent).toFixed(1)}%</strong></li>`).join('')
    : parts.map(([label, percent]) => `<li><span>${label}</span><strong>${money(blueprint.budget * percent)}</strong></li>`).join('');
  const localItems = [
    `Confirm the date, venue capacity, access and weather backup in ${escapeHtml(blueprint.location)}.`,
    `Shortlist catering and collect dietary preferences for approximately ${blueprint.guests} guests.`,
    'Confirm the event flow, key contacts and vendor arrival times.',
    `Plan seating for at least ${blueprint.guests} guests; confirm final counts with the venue.`,
    `Suggested food buffer: approximately ${Math.ceil(blueprint.guests * 1.05)} portions, adjusted for children and service style.`,
    `Initial materials checklist: invitations, signage, seating plan, power/audio needs and event-day contact list.${blueprint.preferences ? ` Priorities: ${escapeHtml(blueprint.preferences)}.` : ''}`,
    'Decoration idea: choose a single palette, one focal backdrop, warm lighting and reusable table details.',
    'Entertainment idea: match music, host and activities to the audience, venue rules and event schedule.',
    'Backup check: confirm rain / power contingencies, emergency contacts, vendor arrival windows and a point person.',
    'Vendor discovery: compare written scope, inclusions, cancellation terms and location fit before selecting a provider.'
  ];
  const milestones = [
    [84, 'Set priorities, guest range and comfortable budget; shortlist venues.'],
    [56, 'Confirm the venue and compare written scopes for key services.'],
    [28, 'Review décor, menu, invitations, guest preferences and event flow.'],
    [7, 'Reconfirm final guest count, vendor contacts, arrival times and backup plan.'],
    [0, 'Use the day-of checklist, confirm setup and keep a named point person available.']
  ];
  const localTimeline = milestones.map(([daysBefore, task]) => {
    let label = `${daysBefore} days before`;
    if (blueprint.date) {
      const date = new Date(`${blueprint.date}T00:00:00`);
      date.setDate(date.getDate() - daysBefore);
      label = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } else if (daysBefore === 0) {
      label = 'Event day';
    } else if (daysBefore % 28 === 0) {
      const months = daysBefore / 28;
      label = `${months} month${months === 1 ? '' : 's'} before`;
    }
    return `<li><strong>${escapeHtml(label)}</strong><span>${escapeHtml(task)}</span></li>`;
  }).join('');
  const timeline = plan
    ? plan.timeline.map(item => `<li><strong>${escapeHtml(item.leadTime)}</strong><span>${escapeHtml(item.task)}</span></li>`).join('')
    : localTimeline;
  const planItems = plan
    ? [...plan.checklist, ...plan.materials, ...plan.decorIdeas, ...plan.entertainmentIdeas, ...plan.backupRisks, ...plan.vendorSelectionTips]
    : localItems;
  const badge = plan
    ? `${blueprint.aiSource || 'AI'}-generated plan · Review estimates before acting`
    : blueprint.aiError || 'Local demo plan · no live AI response';
  blueprintOutput.innerHTML = `
    <div class="output-heading"><span class="demo-label"><span></span> ${escapeHtml(badge)}</span><h4>${escapeHtml(blueprint.eventType)} in ${escapeHtml(blueprint.location)}</h4><p>${escapeHtml(plan?.summary || '')} ${blueprint.date ? `Planned date: ${escapeHtml(blueprint.date)} · ` : ''}${blueprint.guests} guests · ${money(blueprint.budget)} budget</p></div>
    <h5>${plan ? 'AI budget guidance · illustrative' : 'Illustrative budget split'}</h5><ul class="allocation-list">${allocations}</ul>
    <h5>Suggested planning timeline</h5><ol class="blueprint-timeline">${timeline}</ol>
    <h5>Starter checklist, materials & ideas</h5><ul class="checklist-list">${planItems.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
    ${plan ? `<h5>Catering guidance</h5><p class="tool-note">${escapeHtml(plan.cateringGuidance)}</p><h5>Seating & capacity</h5><p class="tool-note">${escapeHtml(plan.seatingGuidance)}</p>` : ''}
    <p class="tool-note">${plan ? 'AI output is informational. Confirm budgets, quantities, cultural requirements and vendor details with qualified providers.' : 'This sample uses browser-side rules. It is not a live AI result, quote, professional advice or vendor availability.'}</p>`;
  document.querySelector('#ai-action-panel').hidden = false;
}

function aiContext() {
  const event = state.blueprint ? {
    eventType: state.blueprint.eventType,
    location: state.blueprint.location,
    state: state.blueprint.state,
    district: state.blueprint.district,
    destination: state.blueprint.destination,
    date: state.blueprint.date,
    guests: state.blueprint.guests,
    budget: state.blueprint.budget,
    preferences: state.blueprint.preferences
  } : null;
  const budget = state.budget ? {
    total: state.budget.total,
    guests: state.budget.guests,
    actuals: state.budget.actuals
  } : null;
  return {
    event,
    budget,
    invitation: state.invitation,
    taskSummary: {
      total: state.tasks.length,
      completed: state.tasks.filter(task => task.done).length
    }
  };
}

function renderAiResult(target, result, mode) {
  target.replaceChildren();
  const card = document.createElement('article');
  card.className = 'ai-result-card';
  const label = document.createElement('small');
  label.textContent = mode;
  const heading = document.createElement('h4');
  heading.textContent = result.summary;
  const list = document.createElement('ul');
  result.items.forEach(item => {
    const row = document.createElement('li');
    row.textContent = item;
    list.appendChild(row);
  });
  const questionTitle = document.createElement('h5');
  questionTitle.textContent = 'Useful next questions';
  const questions = document.createElement('ul');
  result.nextQuestions.forEach(question => {
    const row = document.createElement('li');
    row.textContent = question;
    questions.appendChild(row);
  });
  card.append(label, heading, list, questionTitle, questions);
  target.appendChild(card);
}

const demoAssistResults = {
  'budget-optimizer': ['Protect the contingency reserve before adding optional upgrades.', 'Ask providers for itemised written scopes and compare like-for-like inclusions.'],
  'decor-ideas': ['Choose a limited colour palette and one focal decoration area.', 'Prioritise warm lighting and reusable details before optional add-ons.'],
  timeline: ['Set a planning owner and confirm the venue and key suppliers first.', 'Reconfirm final guest count, setup access and contact numbers one week before.'],
  'micro-checklist': ['Confirm date, location, budget and guest count.', 'Confirm services, vendor arrival times, dietary needs and a backup contact.'],
  catering: ['Use confirmed RSVPs and dietary preferences for quantity planning.', 'Ask the caterer to confirm portions, serving style, water and meal timing.'],
  seating: ['Request the venue capacity and accessible seating layout.', 'Group guests by household or preference and leave clear movement routes.'],
  'backup-plan': ['Confirm weather, power and venue contingencies in writing.', 'Keep an emergency contact sheet and a named decision-maker.'],
  'vendor-recommendations': ['Compare provider scope, references, written terms and service area.', 'Verify provider identity and availability directly; this demo cannot recommend live vendors.'],
  'invitation-copy': ['Join us to celebrate a special day filled with joy, warmth and togetherness.', 'We would be delighted to celebrate with you on the date and at the venue shown in your invitation.'],
  'expense-analysis': ['Compare actual expenses with planned category amounts.', 'Review any overspend before committing remaining budget.'],
  'event-report': ['Review the enquiry, budget, guest list and incomplete tasks.', 'Confirm that event details and contacts are stored safely in this browser.'],
  entertainment: ['Match entertainment to the audience, event flow and venue sound rules.', 'Confirm setup time, power needs and backup equipment with the provider.']
};

function makeInvitationAssistResult(invitation) {
  const eventType = invitation?.eventType || state.blueprint?.eventType || 'your event';
  const wording = makeInvitationWording({
    eventType,
    language: invitation?.language || 'en'
  });
  return {
    summary: `${eventType} invitation wording`,
    items: [
      wording,
      invitation
        ? `${invitation.hosts} warmly invite you to celebrate ${eventType}.`
        : `Add host names, date and venue in Invitation Studio to complete your ${eventType} card.`,
      invitation
        ? `Please join us on ${invitation.date} at ${invitation.venue}.`
        : 'Choose a language and colour theme to preview your invitation.'
    ],
    nextQuestions: ['Would you like a more formal, playful or traditional tone?', 'Should the invitation be bilingual?']
  };
}

async function runAiAssist(task, target, context = aiContext()) {
  target.replaceChildren();
  const status = document.createElement('p');
  status.className = 'ai-result-status';
  status.textContent = await aiHealthPromise ? 'Asking OpenAI…' : 'Creating local demo suggestions…';
  target.appendChild(status);
  if (!await aiHealthPromise) {
    const result = task === 'invitation-copy'
      ? makeInvitationAssistResult(context.invitation)
      : {
        summary: 'Sample planning guidance based on the information currently in this browser.',
        items: demoAssistResults[task] || demoAssistResults['micro-checklist'],
        nextQuestions: ['What is the event date and city?', 'Which priorities matter most within your budget?']
      };
    renderAiResult(target, result, 'Local demo · no live AI connection');
    return result;
  }
  try {
    const response = await postAi('/api/ai/assist', { task, context });
    renderAiResult(target, response.result, 'OpenAI response · verify before acting');
    return response.result;
  } catch (error) {
    console.error(`OpenAI planning task failed (${task}).`, error);
    status.textContent = error.message || 'AI request failed. Check the secure server and try again.';
    status.classList.add('error');
    announce(status.textContent);
    return null;
  }
}

document.querySelectorAll('[data-ai-task]').forEach(button => {
  button.addEventListener('click', () => {
    if (!state.blueprint) {
      announce('Generate an event blueprint first so the AI tool has event context.');
      return;
    }
    runAiAssist(button.dataset.aiTask, document.querySelector('#ai-action-output'));
  });
});

document.querySelector('#budget-ai-review').addEventListener('click', () => {
  if (!state.budget) {
    announce('Build a budget first so the AI review has amounts to analyse.');
    return;
  }
  runAiAssist('budget-optimizer', document.querySelector('#budget-ai-advice'));
});

const budgetForm = document.querySelector('#budget-form');
budgetForm.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(budgetForm);
  const budget = Math.max(0, Number(value(data, 'budget')) || 0);
  const guests = Math.max(1, Number(value(data, 'guests')) || 1);
  const previous = state.budget;
  state.budget = {
    total: budget,
    guests,
    actuals: previous && previous.total === budget ? previous.actuals : {},
    updatedAt: new Date().toISOString()
  };
  saveState();
  renderBudget();
});

const budgetRows = document.querySelector('#budget-rows');
function renderBudget() {
  const summary = document.querySelector('#budget-summary');
  if (state.budget) {
    budgetForm.elements.budget.value = state.budget.total;
    budgetForm.elements.guests.value = state.budget.guests;
  }
  if (!state.budget) {
    summary.textContent = 'Enter a total budget and guest count to start your plan.';
    budgetRows.replaceChildren();
    budgetForm.reset();
    return;
  }
  const categories = [
    ['Venue & logistics', 0.3],
    ['Catering & beverages', 0.28],
    ['Décor & florals', 0.18],
    ['Photo & entertainment', 0.12],
    ['Staff & equipment', 0.07],
    ['Contingency', 0.05]
  ];
  const spent = Object.values(state.budget.actuals).reduce((sum, amount) => sum + (Number(amount) || 0), 0);
  const remaining = state.budget.total - spent;
  summary.innerHTML = `<span>Planned budget <strong>${money(state.budget.total)}</strong></span><span>Actual expenses <strong>${money(spent)}</strong></span><span>Remaining <strong class="${remaining < 0 ? 'negative' : ''}">${money(remaining)}</strong></span><span>Remaining / guest <strong>${money(remaining / state.budget.guests)}</strong></span><span>Contingency guide (5%) <strong>${money(state.budget.total * 0.05)}</strong></span>`;
  budgetRows.innerHTML = categories.map(([label, ratio], index) => {
    const planned = Math.round(state.budget.total * ratio);
    const actual = Number(state.budget.actuals[index]) || 0;
    const variance = planned - actual;
    return `<label class="budget-row"><span>${label}<small>${Math.round(ratio * 100)}% suggested</small></span><strong>${money(planned)}</strong><span class="actual-input"><small>Actual</small><input type="number" min="0" data-budget-actual="${index}" value="${actual}" aria-label="Actual ${label} expenses"></span><span class="budget-variance"><small>${variance >= 0 ? 'Under plan' : 'Over plan'}</small>${money(Math.abs(variance))}</span></label>`;
  }).join('');
}

budgetRows.addEventListener('change', event => {
  const input = event.target.closest('[data-budget-actual]');
  if (!input || !state.budget) return;
  state.budget.actuals[input.dataset.budgetActual] = Math.max(0, Number(input.value) || 0);
  state.budget.updatedAt = new Date().toISOString();
  saveState();
  renderBudget();
});

const guestForm = document.querySelector('#guest-form');
guestForm.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(guestForm);
  state.guests.push({
    id: makeReference('GUEST'),
    name: value(data, 'name'),
    contact: value(data, 'contact'),
    rsvp: value(data, 'rsvp'),
    meal: value(data, 'meal'),
    table: value(data, 'table'),
    vip: data.has('vip')
  });
  saveState();
  guestForm.reset();
  renderGuests();
  renderReport();
});

function renderGuests() {
  document.querySelector('#guest-count').textContent = `${state.guests.length} guest${state.guests.length === 1 ? '' : 's'}`;
  const list = document.querySelector('#guest-list');
  if (!state.guests.length) {
    list.innerHTML = '<p class="empty-state">Your guest list is empty. Add a guest or import a CSV.</p>';
    return;
  }
  list.innerHTML = `<div class="data-list-header"><span>Guest</span><span>RSVP / meal</span><span>Table</span><span></span></div>` + state.guests.map(guest => `
    <div class="data-list-row">
      <span><strong>${escapeHtml(guest.name)}</strong>${guest.vip ? '<em class="vip-tag">VIP</em>' : ''}<small>${escapeHtml(guest.contact || 'No contact added')}</small></span>
      <span>${escapeHtml(guest.rsvp)}<small>${escapeHtml(guest.meal || 'Meal not specified')}</small></span>
      <span>${escapeHtml(guest.table || 'Unassigned')}</span>
      <button type="button" class="remove-guest" data-remove-guest="${escapeHtml(guest.id)}" aria-label="Remove ${escapeHtml(guest.name)}">×</button>
    </div>`).join('');
}

document.querySelector('#guest-list').addEventListener('click', event => {
  const remove = event.target.closest('[data-remove-guest]');
  if (!remove) return;
  state.guests = state.guests.filter(guest => guest.id !== remove.dataset.removeGuest);
  saveState();
  renderGuests();
  renderReport();
});

function parseCsvRow(line) {
  const values = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"' && line[index + 1] === '"' && quoted) {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      values.push(cell.trim());
      cell = '';
    } else {
      cell += char;
    }
  }
  values.push(cell.trim());
  return values;
}

document.querySelector('#guest-import').addEventListener('change', event => {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener('load', () => {
    const lines = String(reader.result || '').split(/\r?\n/).filter(line => line.trim());
    if (lines[0] && /^name\s*,/i.test(lines[0])) lines.shift();
    const imported = lines.map(parseCsvRow).filter(row => row[0]).map(row => ({
      id: makeReference('GUEST'),
      name: row[0],
      contact: row[1] || '',
      rsvp: row[2] || 'Pending',
      meal: row[3] || '',
      table: row[4] || '',
      vip: /^(yes|true|1|vip)$/i.test(row[5] || '')
    }));
    state.guests.push(...imported);
    saveState();
    renderGuests();
    renderReport();
    announce(`Imported ${imported.length} guest${imported.length === 1 ? '' : 's'} from CSV.`);
    event.target.value = '';
  });
  reader.addEventListener('error', () => announce('The selected CSV file could not be read.'));
  reader.readAsText(file);
});

function csvEscape(text) {
  return `"${String(text ?? '').replace(/"/g, '""')}"`;
}

document.querySelector('#guest-export').addEventListener('click', () => {
  const rows = [['name', 'contact', 'RSVP', 'meal', 'table', 'VIP']];
  state.guests.forEach(guest => rows.push([guest.name, guest.contact, guest.rsvp, guest.meal, guest.table, guest.vip ? 'Yes' : 'No']));
  downloadFile('as-event-works-guests.csv', rows.map(row => row.map(csvEscape).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
});

window.ASEWInvitationStudio.init({
  getInvitation: () => state.invitation,
  setInvitation: invitation => { state.invitation = invitation; },
  getPlannerData: () => ({
    blueprint: state.blueprint,
    enquiries: state.enquiries,
    guests: state.guests
  }),
  saveState,
  announce,
  makeWording: makeInvitationWording,
  async requestAiWording(invitation, target) {
    const context = aiContext();
    context.invitation = {
      ...invitation,
      venue: [invitation.venue, invitation.address].filter(Boolean).join(', ')
    };
    const result = await runAiAssist('invitation-copy', target, context);
    return result?.items?.[0] || '';
  }
});

const taskForm = document.querySelector('#task-form');
taskForm.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(taskForm);
  state.tasks.push({
    id: makeReference('TASK'),
    task: value(data, 'task'),
    deadline: value(data, 'deadline'),
    vendor: value(data, 'vendor'),
    arrival: value(data, 'arrival'),
    priority: value(data, 'priority'),
    done: false
  });
  saveState();
  taskForm.reset();
  renderTasks();
  renderReport();
});

function renderTasks() {
  const completed = state.tasks.filter(task => task.done).length;
  const progress = state.tasks.length ? Math.round((completed / state.tasks.length) * 100) : 0;
  document.querySelector('#task-progress').innerHTML = `<span>${completed} of ${state.tasks.length} tasks complete</span><div class="progress-track"><span style="width:${progress}%"></span></div>`;
  const list = document.querySelector('#task-list');
  list.innerHTML = state.tasks.length ? state.tasks.map(task => `
    <div class="task-row ${task.done ? 'is-done' : ''}">
      <label><input type="checkbox" data-task-done="${escapeHtml(task.id)}" ${task.done ? 'checked' : ''}><span>${escapeHtml(task.task)}</span></label>
      <span class="priority-tag ${task.priority.toLowerCase()}">${escapeHtml(task.priority)}</span>
      <small>${escapeHtml(task.deadline || 'No deadline')}${task.vendor ? ` · ${escapeHtml(task.vendor)}` : ''}${task.arrival ? ` · Arrival ${escapeHtml(task.arrival)}` : ''}</small>
      <button type="button" data-remove-task="${escapeHtml(task.id)}" aria-label="Remove task">×</button>
    </div>`).join('') : '<p class="empty-state">Add your first task to build an event-day checklist.</p>';
  renderCountdown();
}

function renderCountdown() {
  const targetDate = state.blueprint && state.blueprint.date;
  const element = document.querySelector('#event-countdown');
  if (!targetDate) {
    element.textContent = 'Add your event date in the AI Blueprint to see a countdown.';
    return;
  }
  const diff = new Date(`${targetDate}T00:00:00`) - new Date(new Date().toDateString());
  const days = Math.ceil(diff / 86400000);
  element.textContent = days > 0 ? `${days} day${days === 1 ? '' : 's'} until your planned event date.` : days === 0 ? 'Your planned event date is today.' : 'Your planned event date has passed.';
}

document.querySelector('#task-list').addEventListener('change', event => {
  const checkbox = event.target.closest('[data-task-done]');
  if (!checkbox) return;
  const task = state.tasks.find(item => item.id === checkbox.dataset.taskDone);
  if (!task) return;
  task.done = checkbox.checked;
  saveState();
  renderTasks();
  renderReport();
});
document.querySelector('#task-list').addEventListener('click', event => {
  const button = event.target.closest('[data-remove-task]');
  if (!button) return;
  state.tasks = state.tasks.filter(task => task.id !== button.dataset.removeTask);
  saveState();
  renderTasks();
  renderReport();
});

const vendorDirectory = [
  { category: 'Venue', title: 'Venues for your celebration', description: 'Explore venue requirements, capacity, access and location fit.', image: 'luxury-weddings.jpg', compare: 'Compare capacity, included furniture, access, parking, power and weather backup.' },
  { category: 'Decorator', title: 'Decoration & event design', description: 'Discuss themes, floral styling, stage design and lighting.', image: 'receptions.jpg', compare: 'Compare concept, materials, setup time, teardown, lighting and reuse options.' },
  { category: 'Caterer', title: 'Catering & menu planning', description: 'Plan menu preferences, service style and guest quantities.', image: 'catering.jpg', compare: 'Compare menu, dietary options, portion counts, service staff and cleanup.' },
  { category: 'Photographer', title: 'Photography & videography', description: 'Outline coverage needs, key moments and deliverables.', image: 'photography.jpg', compare: 'Compare coverage hours, crew size, deliverables, edits and delivery dates.' },
  { category: 'DJ & Entertainment', title: 'Music & entertainment', description: 'Plan sound, performances, audience and event flow.', image: 'luxury-weddings.jpg', compare: 'Compare equipment, set length, sound checks, venue rules and backup gear.' },
  { category: 'Florist', title: 'Floral design', description: 'Explore seasonal arrangements, colour palettes and décor.', image: 'anniversaries.jpg', compare: 'Compare flower selection, seasonal availability, setup, reuse and cleanup.' },
  { category: 'Makeup & Mehndi', title: 'Makeup, mehndi & rituals', description: 'Coordinate personal styling and culturally meaningful details.', image: 'haldi-mehndi.jpg', compare: 'Compare service scope, timing, trial requirements, hygiene and travel.' },
  { category: 'Transport', title: 'Transport & guest logistics', description: 'Map arrival windows, guest movement and accessibility needs.', image: 'corporate.jpg', compare: 'Compare vehicle capacity, routes, schedule, accessibility and contingency.' }
];
const vendorGrid = document.querySelector('#vendor-grid');
function renderVendors(category = 'all', location = '') {
  const results = vendorDirectory.filter(item => category === 'all' || item.category === category);
  document.querySelector('#vendor-location-note').textContent = location
    ? `Location preference saved for this search: ${location}. This demo shows service categories only; verify real providers and availability directly.`
    : 'Search by city to prepare a location preference. Verified location-based providers are not connected in this demo.';
  vendorGrid.innerHTML = results.length ? results.map((item, index) => `
    <article class="vendor-card">
      <img src="assets/images/${item.image}" alt="${escapeHtml(item.title)} sample category" loading="lazy">
      <div class="vendor-card-copy"><span class="vendor-label">Sample category · ${escapeHtml(item.category)}</span><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.description)}</p><p class="vendor-location">No live provider profile, portfolio, price or availability is connected.</p><details class="vendor-profile"><summary>View service profile</summary><p>${escapeHtml(item.compare)}</p><p>Request written scope and terms directly before selecting a provider.</p></details><div class="vendor-card-actions"><button class="button button-outline vendor-quote" type="button" data-vendor="${vendorDirectory.indexOf(item)}">Save quote interest</button><button class="button button-outline vendor-compare-toggle" type="button" data-compare-vendor="${vendorDirectory.indexOf(item)}" aria-pressed="${state.comparedServices.includes(item.category)}">${state.comparedServices.includes(item.category) ? 'Remove compare' : 'Compare'}</button></div></div>
    </article>`).join('') : '<p class="empty-state">No sample categories match those filters. Try another category or clear the location.</p>';
}
renderVendors();
document.querySelector('#vendor-filters').addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  renderVendors(value(data, 'category'), value(data, 'location'));
});
vendorGrid.addEventListener('click', event => {
  const compareButton = event.target.closest('[data-compare-vendor]');
  if (compareButton) {
    const selected = vendorDirectory[Number(compareButton.dataset.compareVendor)];
    state.comparedServices = state.comparedServices.includes(selected.category)
      ? state.comparedServices.filter(category => category !== selected.category)
      : [...state.comparedServices, selected.category];
    saveState();
    const filter = document.querySelector('#vendor-filters [name="category"]').value;
    const location = document.querySelector('#vendor-filters [name="location"]').value.trim();
    renderVendors(filter, location);
    renderVendorComparison();
    return;
  }
  const button = event.target.closest('[data-vendor]');
  if (!button) return;
  const selected = vendorDirectory[Number(button.dataset.vendor)];
  const request = { id: makeReference('QUOTE'), category: selected.category, title: selected.title, createdAt: new Date().toISOString() };
  state.vendorRequests.push(request);
  saveState();
  renderVendorRequests();
  announce(`Saved local interest in ${selected.category}. This did not contact a vendor.`);
});
function renderVendorComparison() {
  const container = document.querySelector('#vendor-compare');
  const chosen = vendorDirectory.filter(item => state.comparedServices.includes(item.category));
  container.innerHTML = chosen.length
    ? `<h3>Service comparison checklist</h3><p>Compare your event requirements across categories; this demo has no real provider listings, quotes or verified prices.</p><div class="compare-grid">${chosen.map(item => `<article><strong>${escapeHtml(item.category)}</strong><span>${escapeHtml(item.compare)}</span><small>Provider: not connected · Price: request and verify directly</small></article>`).join('')}</div>`
    : '';
}
function renderVendorRequests() {
  const requests = document.querySelector('#vendor-requests');
  requests.innerHTML = state.vendorRequests.length
    ? `<h3>Saved local quote interests</h3>${state.vendorRequests.map(request => `<p>${escapeHtml(request.category)} · ${escapeHtml(request.id)} <small>Not sent to a vendor</small></p>`).join('')}`
    : '';
}

document.querySelectorAll('[data-gallery-filter]').forEach(button => {
  button.addEventListener('click', () => {
    document.querySelectorAll('[data-gallery-filter]').forEach(item => item.classList.toggle('active', item === button));
    const filter = button.dataset.galleryFilter;
    document.querySelectorAll('.gallery-grid figure').forEach(figure => {
      figure.hidden = filter !== 'all' && !figure.dataset.category.split(' ').includes(filter);
    });
  });
});

const galleryDialog = document.querySelector('#gallery-dialog');
document.querySelector('.gallery-grid').addEventListener('click', event => {
  const figure = event.target.closest('figure');
  if (!figure) return;
  const source = figure.querySelector('img');
  let preview = galleryDialog.querySelector('img');
  if (!preview) {
    preview = document.createElement('img');
    galleryDialog.insertBefore(preview, galleryDialog.querySelector('p'));
  }
  preview.src = source.currentSrc || source.src;
  preview.alt = source.alt;
  galleryDialog.querySelector('p').textContent = figure.querySelector('figcaption').textContent;
  galleryDialog.showModal();
});
document.querySelector('.gallery-dialog-close').addEventListener('click', () => galleryDialog.close());
galleryDialog.addEventListener('click', event => {
  if (event.target === galleryDialog) galleryDialog.close();
});

document.querySelectorAll('.quote-service').forEach(button => {
  button.addEventListener('click', () => {
    const request = button.dataset.service;
    if (/complete a-to-z/i.test(request)) {
      document.querySelector('#enquiry-form [name="package"]').value = 'Complete event management';
    } else {
      const serviceOptions = [
        [/venue/i, 'Venue'],
        [/decoration/i, 'Decoration'],
        [/cater/i, 'Catering'],
        [/photography/i, 'Photo/video'],
        [/entertainment/i, 'Entertainment'],
        [/lighting/i, 'Lighting/sound'],
        [/furniture/i, 'Furniture/equipment'],
        [/transport/i, 'Transport'],
        [/makeup|mehndi/i, 'Makeup/mehndi'],
        [/staff|security/i, 'Staff/security']
      ];
      const selected = serviceOptions.find(([pattern]) => pattern.test(request));
      if (selected) {
        const checkbox = [...document.querySelectorAll('#enquiry-form [name="services"]')]
          .find(item => item.value === selected[1]);
        if (checkbox) checkbox.checked = true;
      }
    }
    document.querySelector('#contact').scrollIntoView({ behavior: 'smooth' });
    announce(`${button.dataset.service} added as an enquiry preference. Complete the form to submit your enquiry.`);
  });
});

document.querySelectorAll('[data-event-choice]').forEach(link => {
  link.addEventListener('click', () => {
    const eventType = link.dataset.eventChoice;
    const eventSelect = enquiryForm.elements.eventType;
    if ([...eventSelect.options].some(option => option.value === eventType)) {
      eventSelect.value = eventType;
      eventSelect.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
});

const enquiryForm = document.querySelector('#enquiry-form');
let pendingEnquiryAttempt = null;
enquiryForm.addEventListener('submit', async event => {
  event.preventDefault();
  const data = new FormData(enquiryForm);
  const eventLocation = readFormLocation(data);
  const enquiry = {
    name: value(data, 'name'),
    email: value(data, 'email'),
    phone: value(data, 'phone'),
    eventType: value(data, 'eventType'),
    date: value(data, 'date'),
    city: eventLocation.district,
    state: eventLocation.state,
    destination: eventLocation.destination,
    guestCount: value(data, 'guests') ? Number(value(data, 'guests')) : null,
    budget: value(data, 'budget') ? Number(value(data, 'budget')) : null,
    package: value(data, 'package'),
    services: data.getAll('services'),
    specialRequirements: value(data, 'preferences')
  };
  const confirmation = document.querySelector('#enquiry-confirmation');
  const submitButton = enquiryForm.querySelector('button[type="submit"]');
  if (!enquiryForm.elements.contactConsent.checked) {
    setFormStatus(confirmation, 'Please confirm that AS Event Works may contact you regarding this event. Your enquiry has not been submitted.', true);
    return;
  }
  if (!enquiry.email && !enquiry.phone) {
    setFormStatus(confirmation, 'Provide a valid email address or phone number. Your enquiry has not been submitted.', true);
    return;
  }
  if (!window.crypto?.randomUUID) {
    setFormStatus(confirmation, 'Secure submission is unavailable in this browser. Contact aseventworks@gmail.com or WhatsApp +91 9250233189.', true);
    return;
  }

  const payload = JSON.stringify(enquiry);
  if (pendingEnquiryAttempt?.payload !== payload) {
    pendingEnquiryAttempt = { payload, key: window.crypto.randomUUID() };
  }

  submitButton.disabled = true;
  setFormStatus(confirmation, 'Submitting your enquiry securely…');
  try {
    const response = await fetch(apiUrl('/api/enquiries'), {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'Idempotency-Key': pendingEnquiryAttempt.key
      },
      body: payload
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(typeof result.error === 'string' ? result.error : `The enquiry could not be submitted (HTTP ${response.status}).`);
    }
    if (
      typeof result?.success !== 'boolean'
      || typeof result?.enquiry?.id !== 'string'
      || typeof result?.notification?.status !== 'string'
      || typeof result?.message !== 'string'
    ) {
      throw new Error('The server response did not include a valid enquiry reference and notification status. Contact the team before retrying.');
    }

    const savedEnquiry = {
      reference: result.enquiry.id,
      eventType: enquiry.eventType,
      location: eventLocation.location,
      date: enquiry.date,
      notificationStatus: result.notification.status,
      createdAt: result.enquiry.submittedAt
    };
    state.enquiries.unshift(savedEnquiry);
    saveState();
    if (result.notification.status === 'accepted') pendingEnquiryAttempt = null;
    const needsAttention = ['failed', 'unknown'].includes(result.notification.status);
    const nextStep = 'Next: the AS Event Works team can discuss serviceability, final scope and pricing with you. Your enquiry is not a booking.';
    const confirmationText = `${result.message} Enquiry reference: ${result.enquiry.id}. ${nextStep}`;
    setFormStatus(confirmation, confirmationText, needsAttention);
    confirmation.classList.toggle('pending', !result.success && !needsAttention);
    renderReport();
    confirmation.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (error) {
    setFormStatus(
      confirmation,
      `${error.message} No successful submission is being reported. You can contact aseventworks@gmail.com or WhatsApp +91 9250233189.`,
      true
    );
    confirmation.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } finally {
    submitButton.disabled = false;
  }
});

function renderReport() {
  const report = document.querySelector('#report-content');
  const lastEnquiry = state.enquiries[0];
  const spent = state.budget ? Object.values(state.budget.actuals).reduce((sum, amount) => sum + (Number(amount) || 0), 0) : 0;
  const completeTasks = state.tasks.filter(task => task.done).length;
  report.innerHTML = `
    <div class="report-stat"><small>Enquiry records</small><strong>${state.enquiries.length}</strong></div>
    <div class="report-stat"><small>Guest list</small><strong>${state.guests.length}</strong></div>
    <div class="report-stat"><small>Tasks complete</small><strong>${completeTasks} / ${state.tasks.length}</strong></div>
    <div class="report-stat"><small>Recorded expenses</small><strong>${money(spent)}</strong></div>
    <div class="report-stat"><small>Invitation</small><strong>${state.invitation ? 'Draft ready' : 'Not created'}</strong></div>
    <div class="report-stat"><small>Saved memories</small><strong>${state.memories.length}</strong></div>
    ${lastEnquiry ? `<p class="report-latest"><strong>${lastEnquiry.notificationStatus ? 'Latest enquiry' : 'Latest local draft (not submitted)'}:</strong> ${escapeHtml(lastEnquiry.reference)} · ${escapeHtml(lastEnquiry.eventType)} in ${escapeHtml(lastEnquiry.location)}</p>` : '<p class="empty-state">No enquiry record yet. Start from the Plan My Event form.</p>'}
    <p class="privacy-note">This snapshot is stored only in this browser. Anyone with access to this device/browser profile may be able to view it.</p>
    <button type="button" id="clear-demo-data" class="button button-danger">Clear all local demo data</button>`;
}

document.querySelector('#report-content').addEventListener('click', event => {
  if (!event.target.closest('#clear-demo-data')) return;
  const confirmed = window.confirm('Clear all AS Event Works planning demo data saved in this browser? This cannot be undone.');
  if (!confirmed) return;
  try {
    localStorage.removeItem(storageKey);
  } catch (error) {
    console.error('Could not clear the local event-planning data.', error);
    announce('This browser did not allow the local planning data to be cleared.');
    return;
  }
  state = emptyState();
  blueprintForm.reset();
  window.ASEWInvitationStudio.reset();
  document.querySelector('#enquiry-confirmation').textContent = '';
  renderGuests();
  renderTasks();
  renderBudget();
  renderBlueprint();
  renderVendors(
    document.querySelector('#vendor-filters [name="category"]').value,
    document.querySelector('#vendor-filters [name="location"]').value.trim()
  );
  renderVendorRequests();
  renderVendorComparison();
  renderMemories();
  renderReport();
  announce('Local planning demo data cleared from this browser.');
});

document.querySelector('#print-report').addEventListener('click', () => window.print());

const memoryForm = document.querySelector('#memory-form');
memoryForm.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(memoryForm);
  state.memories.unshift({
    id: makeReference('MEM'),
    title: value(data, 'title'),
    date: value(data, 'date'),
    note: value(data, 'note')
  });
  saveState();
  memoryForm.reset();
  renderMemories();
  renderReport();
});
function renderMemories() {
  const list = document.querySelector('#memory-list');
  list.innerHTML = state.memories.length
    ? `<h4>Saved event memories</h4>${state.memories.map(memory => `<article><strong>${escapeHtml(memory.title)}</strong><small>${escapeHtml(memory.date || 'Date not specified')}</small><p>${escapeHtml(memory.note)}</p><button type="button" data-remove-memory="${escapeHtml(memory.id)}">Remove</button></article>`).join('')}`
    : '<p class="empty-state">Your event memories will appear here after you add one.</p>';
}
document.querySelector('#memory-list').addEventListener('click', event => {
  const button = event.target.closest('[data-remove-memory]');
  if (!button) return;
  state.memories = state.memories.filter(memory => memory.id !== button.dataset.removeMemory);
  saveState();
  renderMemories();
  renderReport();
});

function downloadFile(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const launcher = document.querySelector('.chat-launcher');
const chatPanel = document.querySelector('.chat-panel');
const messages = document.querySelector('.chat-messages');
const chatInput = document.querySelector('.chat-form input');
const chatSendButton = document.querySelector('.chat-form button[type="submit"]');
const clearChatButton = document.querySelector('.clear-chat');
let chatBusy = false;
let chatTurn = 0;
const chatSuggestions = [
  'Help me plan a wedding.',
  'Plan a birthday party.',
  'Find ideas within my budget.',
  'Suggest event decoration.',
  'Help me estimate event costs.',
  'Talk to the support team.'
];
const welcomeMessage = "Hi! 👋 Welcome to AS Event Works. I'm your AI Event Assistant. Tell me what you're planning, and I'll help you create a beautiful celebration within your budget.";

function renderChat() {
  messages.replaceChildren();
  const conversation = state.chat.length ? state.chat : [{ type: 'bot', text: welcomeMessage }];
  conversation.forEach(item => {
    const message = document.createElement('div');
    message.className = `message ${item.type}`;
    message.textContent = item.text;
    messages.appendChild(message);
  });
  if (!state.chat.length) {
    const suggestions = document.createElement('div');
    suggestions.className = 'suggestions';
    suggestions.setAttribute('aria-label', 'Suggested questions');
    chatSuggestions.forEach(text => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      button.addEventListener('click', () => sendChat(text));
      suggestions.appendChild(button);
    });
    messages.appendChild(suggestions);
  }
  messages.scrollTop = messages.scrollHeight;
}

function setChat(open) {
  chatPanel.hidden = !open;
  launcher.setAttribute('aria-expanded', String(open));
  if (open) {
    document.querySelector('.notification').hidden = true;
    chatInput.focus();
    renderChat();
  }
}

launcher.addEventListener('click', () => setChat(chatPanel.hidden));
document.querySelector('.chat-close').addEventListener('click', () => setChat(false));
document.querySelector('.ai-open-chat').addEventListener('click', () => setChat(true));

function demoResponse(text) {
  const lower = text.toLowerCase();
  if (lower.includes('wedding')) return 'Wedding starter: choose your date and city, estimate guests, then compare venue, food, ceremony, décor and photography priorities. Use the AI Blueprint tab for an illustrative checklist and budget split.';
  if (lower.includes('birthday')) return 'Birthday starter: set a guest count, age group, theme and comfortable budget. Then prioritise venue, food, activities and a simple decoration plan.';
  if (lower.includes('budget') || lower.includes('cost') || lower.includes('estimate')) return 'Start with your comfortable total and guest count in the Budget Planner. The category split is only an editable planning guide—not a vendor quote or confirmed price.';
  if (lower.includes('decoration')) return 'Try one clear colour palette, a focal stage or backdrop, layered warm lighting and a few floral moments. Share the venue type and budget to make the idea more practical.';
  if (lower.includes('support') || lower.includes('team')) return 'Email aseventworks@gmail.com or open WhatsApp Support from the Support Center. The WhatsApp message is prefilled for you to review and send.';
  if (lower.includes('catering') || lower.includes('food')) return 'Begin with the guest count, meal style and dietary needs. The blueprint gives a rough optional portion buffer; confirm all quantities with your caterer.';
  if (lower.includes('timeline') || lower.includes('checklist')) return 'Open Timeline & Tasks in the Event Studio to add deadlines, choose priorities and check off progress. Tasks are saved only in this browser.';
  return 'I can help you get started with event type, date, city, guest count and a comfortable budget. Try the Event Studio tools for a local planning draft. This assistant is a frontend demo, not connected to a live AI service.';
}

async function sendChat(text) {
  const clean = text.trim();
  if (!clean || chatBusy) return;
  chatBusy = true;
  const turn = ++chatTurn;
  chatSendButton.disabled = true;
  state.chat.push({ type: 'user', text: clean });
  state.chat = state.chat.slice(-40);
  saveState();
  renderChat();
  const connected = await aiHealthPromise;
  if (turn !== chatTurn) return;
  if (!connected) {
    state.chat.push({ type: 'bot', text: demoResponse(clean) });
  } else {
    const typing = document.createElement('div');
    typing.className = 'message bot typing';
    typing.textContent = 'Preparing an event-planning response…';
    messages.appendChild(typing);
    messages.scrollTop = messages.scrollHeight;
    try {
      const history = state.chat.slice(-16).map(message => ({
        role: message.type,
        content: message.text
      }));
      const result = await postAi('/api/ai/chat', { messages: history });
      if (turn !== chatTurn) return;
      state.chat.push({ type: 'bot', text: result.reply });
    } catch (error) {
      if (turn !== chatTurn) return;
      console.error('OpenAI chat request failed.', error);
      state.chat.push({
        type: 'bot',
        text: `I couldn't reach the live AI service: ${error.message || 'please check the secure server and try again.'}`
      });
      announce('The OpenAI request failed. The demo did not silently substitute a local answer.');
    }
  }
  if (turn !== chatTurn) return;
  chatBusy = false;
  chatSendButton.disabled = false;
  saveState();
  renderChat();
}

document.querySelector('.chat-form').addEventListener('submit', event => {
  event.preventDefault();
  sendChat(chatInput.value);
  chatInput.value = '';
});
document.querySelectorAll('[data-assistant-prompt]').forEach(button => {
  button.addEventListener('click', () => {
    setChat(true);
    sendChat(button.dataset.assistantPrompt);
  });
});
clearChatButton.addEventListener('click', () => {
  chatTurn += 1;
  chatBusy = false;
  chatSendButton.disabled = false;
  state.chat = [];
  saveState();
  renderChat();
});

document.querySelectorAll('.nav-links a').forEach(link => {
  link.addEventListener('click', () => {
    if (link.hash === '#contact') document.querySelector('#enquiry-form input[name="name"]').focus({ preventScroll: true });
  });
});

function renderAll() {
  renderBlueprint();
  renderBudget();
  renderGuests();
  renderTasks();
  renderVendorRequests();
  renderVendorComparison();
  renderMemories();
  renderReport();
}
renderAll();
