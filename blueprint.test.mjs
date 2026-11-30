import assert from 'node:assert/strict';
import test from 'node:test';
import { generateEventBlueprint } from './src/services/blueprint.service.js';

const eventInput = {
  eventType: 'Wedding',
  eventName: 'Meera and Arjun',
  location: 'Pune, Maharashtra',
  date: '2027-02-14',
  guests: 80,
  budget: 100_001,
  preferences: 'Accessible garden reception with regional vegetarian dishes.',
  duration: 'Full day',
  venuePreference: 'Outdoor',
  themePreference: 'Garden',
  services: ['Venue', 'Catering', 'Photography']
};

function split() {
  return [
    { category: 'Venue', percent: 24, reason: 'Reserve a suitable accessible venue.' },
    { category: 'Catering', percent: 30, reason: 'Plan the requested meal service.' },
    { category: 'Decoration', percent: 18, reason: 'Focus spend on the main visual areas.' },
    { category: 'Services', percent: 20, reason: 'Cover the requested event services.' },
    { category: 'Contingency', percent: 8, reason: 'Allow for reasonable changes.' }
  ];
}

function responseData() {
  const concepts = [
    ['Royal', 'Ceremonial', 'Heritage hall', 'Marigold mandap', 'Regional thali', 'Classical ensemble'],
    ['Modern', 'Architectural', 'Modern gallery', 'Geometric light stage', 'Contemporary buffet', 'Acoustic duo'],
    ['Garden', 'Botanical', 'Riverside lawn', 'Living floral canopy', 'Seasonal garden menu', 'Folk trio'],
    ['Cultural', 'Community-led', 'Cultural centre', 'Handcrafted regional stage', 'Community feast', 'Interactive folk dance'],
    ['Minimal', 'Intimate', 'Private courtyard', 'Reusable fabric backdrop', 'Compact regional menu', 'Curated playlist']
  ];
  return {
    summary: 'Five distinct plans for the supplied Pune wedding and budget.',
    blueprints: concepts.map(([theme, style, venueType, stage, foodStyle, activities], index) => ({
      name: `${theme} wedding plan`,
      theme,
      style,
      concept: `${style} guest journey with a distinct ${theme.toLowerCase()} focal point.`,
      guestExperience: 'An accessible arrival, clear event flow and comfortable meal service.',
      venue: {
        type: venueType,
        arrangement: 'Keep guest, service and accessible routes separate.',
        seating: 'Provide clear aisles and nearby accessible seating.',
        entrance: 'Use a staffed welcome point with concise signs.',
        spaceRequirement: 'Confirm seated capacity and circulation with the venue.'
      },
      decoration: {
        stage,
        entrance: 'Repeat the concept in one welcome detail.',
        tables: 'Use practical reusable table settings.',
        florals: 'Prioritise seasonal flowers and greens.',
        lighting: 'Use safe warm lighting and a clear stage wash.',
        palette: `${theme} palette`,
        backdrop: 'Keep one focal backdrop and clear access.'
      },
      catering: {
        foodStyle,
        menu: 'Confirm regional vegetarian choices and dietary needs.',
        beverages: 'Provide accessible water and non-alcoholic service points.',
        allocationPercent: 30
      },
      entertainment: {
        activities,
        music: 'Use sound levels appropriate for the venue and guests.',
        dj: 'Confirm sound limits and setup with the venue.',
        engagement: 'Schedule a welcome, key moment and meal break.'
      },
      management: {
        setup: 'Use staggered setup and a named event lead.',
        staffing: 'Confirm guest-service, catering and accessibility support.',
        schedule: 'Coordinate arrivals, ceremony, meal and close.',
        arrangements: 'Confirm weather, power and access contingencies.',
        coordination: 'Share one run sheet with the event team.'
      },
      highlights: ['Pune-specific planning context', 'Guest access included', 'Requested services reflected'],
      compromises: ['Confirm final scope with providers.'],
      timeline: [
        { leadTime: '8–12 weeks before', task: 'Confirm venue and core service scope.' },
        { leadTime: '4–6 weeks before', task: 'Review menu, décor and access requirements.' },
        { leadTime: '1–2 weeks before', task: 'Confirm guest count and run sheet.' },
        { leadTime: 'Event day', task: 'Coordinate setup and the guest programme.' }
      ],
      services: ['Venue', 'Catering', 'Photography'],
      vendorRequirements: ['Venue', 'Catering', 'Photography'].map(category => ({
        category,
        requirements: `Confirm scope, access and event-day timing for ${category.toLowerCase()}.`
      })),
      budgetSplit: split()
    }))
  };
}

test('Gemini blueprint generation uses customer inputs and calculates exact budgets', async () => {
  let prompt = '';
  let tokenOptions;
  const result = await generateEventBlueprint(eventInput, {
    gemini: async (value, options) => {
      prompt = value;
      tokenOptions = options;
      return JSON.stringify(responseData());
    },
    groq: async () => assert.fail('Groq must not run when Gemini succeeds.'),
    groqConfigured: true
  });

  assert.equal(result.provider, 'gemini');
  assert.match(prompt, /Pune, Maharashtra/);
  assert.match(prompt, /Meera and Arjun/);
  assert.match(prompt, /Accessible garden reception with regional vegetarian dishes/);
  assert.match(prompt, /timeline.*leadTime.*task/);
  assert.equal(tokenOptions.maxOutputTokens, 4096);
  assert.equal(tokenOptions.responseMimeType, 'application/json');
  assert.equal(tokenOptions.responseSchema.properties.blueprints.items.properties.timeline.items.required.length, 2);
  assert.equal(tokenOptions.responseSchema.additionalProperties, false);
  assert.equal(result.blueprint.blueprints.length, 5);
  assert.equal(result.blueprint.decorIdeas.length, 5);
  assert.match(result.blueprint.materials[0], /80-guest/);
  assert.equal(result.blueprint.timeline.length, 4);
  for (const blueprint of result.blueprint.blueprints) {
    assert.equal(blueprint.budgetSplit.reduce((sum, item) => sum + item.amount, 0), eventInput.budget);
    assert.equal(blueprint.budgetSplit.reduce((sum, item) => sum + item.percent, 0), 100);
    assert.equal(blueprint.estimatedCostPerGuest, Math.round(eventInput.budget / eventInput.guests));
  }
  assert.equal(result.blueprint.budgetSplit.reduce((sum, item) => sum + item.amount, 0), eventInput.budget);
});

test('blueprint concepts allow two concise highlights', async () => {
  const data = responseData();
  data.blueprints.forEach(blueprint => {
    blueprint.highlights = blueprint.highlights.slice(0, 2);
  });
  const result = await generateEventBlueprint(eventInput, {
    gemini: async () => JSON.stringify(data),
    groqConfigured: false
  });
  assert.equal(result.blueprint.blueprints[0].highlights.length, 2);
});

test('Groq is used when Gemini fails', async () => {
  let groqOptions;
  const result = await generateEventBlueprint(eventInput, {
    gemini: async () => { throw new Error('Gemini unavailable'); },
    groq: async (_prompt, options) => {
      groqOptions = options;
      return JSON.stringify(responseData());
    },
    groqConfigured: true
  });
  assert.equal(result.provider, 'groq');
  assert.equal(groqOptions.responseSchema.properties.blueprints.items.properties.timeline.items.required.length, 2);
  assert.equal(groqOptions.responseSchemaStrict, false);
  assert.deepEqual(result.providerDiagnostics[1], {
    provider: 'groq',
    httpStatus: 200,
    validation: 'passed'
  });
});

test('invalid AI JSON is rejected rather than returned as a blueprint', async () => {
  await assert.rejects(
    generateEventBlueprint(eventInput, {
      gemini: async () => '{"blueprints":[]}',
      groqConfigured: false
    }),
    error => error.code === 'BLUEPRINT_INVALID_RESPONSE'
  );
});

test('invalid Gemini JSON falls back to a validated Groq response', async () => {
  const result = await generateEventBlueprint(eventInput, {
    gemini: async () => 'not JSON',
    groq: async () => JSON.stringify(responseData()),
    groqConfigured: true
  });
  assert.equal(result.provider, 'groq');
});

test('invalid Groq output is rejected without another provider request', async () => {
  let groqCalls = 0;
  await assert.rejects(generateEventBlueprint(eventInput, {
    gemini: async () => { throw new Error('Gemini unavailable'); },
    groq: async () => {
      groqCalls += 1;
      const incomplete = responseData();
      incomplete.blueprints[0].timeline[0] = 'Confirm venue and core service scope.';
      return JSON.stringify(incomplete);
    },
    groqConfigured: true
  }), error => error.code === 'BLUEPRINT_INVALID_RESPONSE' && error.provider === 'groq');
  assert.equal(groqCalls, 1);
});

test('near-duplicate concepts are rejected as invalid model output', async () => {
  const invalid = responseData();
  invalid.blueprints[1] = {
    ...invalid.blueprints[0],
    name: 'Renamed duplicate'
  };
  await assert.rejects(
    generateEventBlueprint(eventInput, {
      gemini: async () => JSON.stringify(invalid),
      groqConfigured: false
    }),
    error => error.code === 'BLUEPRINT_INVALID_RESPONSE'
  );
});

test('every concept must include each requested service', async () => {
  const invalid = responseData();
  invalid.blueprints[2].services = ['Venue', 'Catering'];
  await assert.rejects(
    generateEventBlueprint(eventInput, {
      gemini: async () => JSON.stringify(invalid),
      groqConfigured: false
    }),
    error => error.code === 'BLUEPRINT_INVALID_RESPONSE'
  );
});

test('every concept must include vendor requirements for requested services', async () => {
  const invalid = responseData();
  invalid.blueprints[2].vendorRequirements = invalid.blueprints[2].vendorRequirements
    .filter(item => item.category !== 'Photography');
  await assert.rejects(
    generateEventBlueprint(eventInput, {
      gemini: async () => JSON.stringify(invalid),
      groqConfigured: false
    }),
    error => error.code === 'BLUEPRINT_INVALID_RESPONSE'
  );
});

test('provider failures return a clear generation error after fallback fails', async () => {
  await assert.rejects(
    generateEventBlueprint(eventInput, {
      gemini: async () => { throw new Error('Gemini unavailable'); },
      groq: async () => { throw new Error('Groq unavailable'); },
      groqConfigured: true
    }),
    error => error.code === 'BLUEPRINT_GENERATION_FAILED' && error.statusCode === 503
  );
});
