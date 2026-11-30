const string = { type: 'string' };
const number = { type: 'number' };

function object(properties) {
  return {
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false
  };
}

function array(items) {
  return { type: 'array', items };
}

function stringArray() {
  return array(string);
}

const timelineItem = object({
  leadTime: string,
  task: string
});

const budgetItem = object({
  category: string,
  percent: number,
  reason: string
});

const vendorRequirement = object({
  category: string,
  requirements: string
});

const concept = object({
  name: string,
  theme: string,
  style: string,
  concept: string,
  guestExperience: string,
  venue: object({
    type: string,
    arrangement: string,
    seating: string,
    entrance: string,
    spaceRequirement: string
  }),
  decoration: object({
    stage: string,
    entrance: string,
    tables: string,
    florals: string,
    lighting: string,
    palette: string,
    backdrop: string
  }),
  catering: object({
    foodStyle: string,
    menu: string,
    beverages: string,
    allocationPercent: number
  }),
  entertainment: object({
    activities: string,
    music: string,
    dj: string,
    engagement: string
  }),
  management: object({
    setup: string,
    staffing: string,
    schedule: string,
    arrangements: string,
    coordination: string
  }),
  highlights: stringArray(),
  compromises: stringArray(),
  timeline: array(timelineItem),
  services: stringArray(),
  vendorRequirements: array(vendorRequirement),
  budgetSplit: array(budgetItem)
});

export const BLUEPRINT_RESPONSE_SCHEMA = object({
  summary: string,
  blueprints: array(concept)
});
