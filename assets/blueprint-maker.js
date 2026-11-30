(() => {
  const output = document.querySelector('#blueprint-output');
  if (!output) return;
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
  const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value) || 0);
  const imageCatalog = [
    'assets/images/family-functions.jpg','assets/images/cultural.jpg','assets/images/receptions.jpg',
    'assets/images/catering.jpg'
  ];
  let state = null;
  let selectedIds = new Set();
  let generated = null;
  let selectedId = null;
  let customization = null;
  let source = 'demo';
  let originalBlueprints = null;

  function allocations(total) {
    const ratios = [[ 'Venue & logistics', .30 ], [ 'Catering & beverages', .28 ], [ 'Décor & florals', .18 ], [ 'Photography & entertainment', .12 ], [ 'Staff & equipment', .07 ], [ 'Contingency', .05 ]];
    let spent = 0;
    return ratios.map(([label, ratio], index) => {
      const amount = index === ratios.length - 1 ? total - spent : Math.round(total * ratio);
      spent += amount;
      return { label, amount, percent: ratio * 100 };
    });
  }

  function getConceptImage(index) {
    const eventType = state?.eventType || '';
    const images = /birthday/i.test(eventType)
      ? ['assets/images/birthdays.jpg', 'assets/images/family-functions.jpg', 'assets/images/receptions.jpg', 'assets/images/catering.jpg', 'assets/images/dj-entertainment.jpg']
      : /corporate|conference|summit|seminar|workshop|business|product launch|exhibition|trade fair|award/i.test(eventType)
        ? ['assets/images/corporate.jpg', 'assets/images/venues.jpg', 'assets/images/photography.jpg', 'assets/images/event-production-artwork.svg', 'assets/images/catering.jpg']
        : /housewarming|griha pravesh/i.test(eventType)
          ? ['assets/images/housewarming-ceremony-artwork.svg', 'assets/images/family-functions.jpg', 'assets/images/puja-ceremony-artwork.svg', 'assets/images/receptions.jpg', 'assets/images/housewarming-ceremony-artwork.svg']
          : /puja|havan|religious|diwali|holi|navratri|durga|ganesh|eid|iftar|christmas|gurpurab|onam|pongal|baisakhi|janmashtami|ram navami|sankranti|chhath/i.test(eventType)
            ? ['assets/images/puja-ceremony-artwork.svg', 'assets/images/family-functions.jpg', 'assets/images/cultural.jpg', 'assets/images/housewarming-ceremony-artwork.svg', 'assets/images/puja-ceremony-artwork.svg']
            : /wedding|roka|engagement|haldi|mehndi|sangeet|reception/i.test(eventType)
              ? ['assets/images/luxury-weddings.jpg', 'assets/images/indian-weddings.jpg', 'assets/images/receptions.jpg', 'assets/images/haldi-mehndi.jpg', 'assets/images/floral.jpg']
              : /anniversary/i.test(eventType)
                ? ['assets/images/haldi-mehndi.jpg', 'assets/images/family-functions.jpg', 'assets/images/receptions.jpg', 'assets/images/luxury-weddings.jpg', 'assets/images/indian-weddings.jpg']
                : imageCatalog;
    return images[index % images.length];
  }

  function buildLocalBlueprints(input) {
    const eventType = input.eventType || 'Your event';
    const budget = Number(input.budget) || 0;
    const guests = Number(input.guests) || 1;
    const location = input.location || 'your selected location';
    const concepts = [
      ['Royal Traditional', 'Royal', 'Ornamental symmetry, jewel tones and a ceremonial focal stage.', 'A formal, immersive celebration rooted in traditional details.', 'residential hotel or heritage venue', 'Mandap or ceremonial stage', 'Traditional plated service'],
      ['Modern Luxury', 'Luxury', 'Clean architecture, layered lighting and premium material contrasts.', 'A polished, contemporary guest experience with strong visual rhythm.', 'premium banquet or convention venue', 'Minimal LED and floral stage', 'Curated buffet and signature beverages'],
      ['Elegant Garden', 'Garden', 'Open-air greenery, soft florals and warm evening lighting.', 'A relaxed yet refined gathering shaped around the surroundings.', 'garden, courtyard or terrace', 'Floral arch and intimate stage', 'Farm-to-table seasonal menu'],
      ['Cultural Celebration', 'Traditional Indian', 'Regional motifs, familiar rituals and warm family-focused hospitality.', 'A meaningful celebration that prioritises community and cultural comfort.', 'community hall or cultural venue', 'Traditional backdrop and activity zone', 'Regional multi-course menu'],
      ['Smart Budget', 'Budget Friendly', 'Reusable décor, focused focal points and practical space planning.', 'A welcoming concept that protects the budget without losing atmosphere.', 'well-connected community or hotel venue', 'Compact reusable focal backdrop', 'Simple live counters and meal packages']
    ];
    return concepts.map((concept, index) => {
      const id = `concept-${index + 1}`;
      const costPerGuest = guests ? Math.round(budget / guests) : 0;
      return {
        id,
        name: `${concept[0]} ${eventType}`,
        theme: concept[1],
        style: concept[2],
        concept: concept[3],
        guestExperience: `${guests} guests · approximately ${money(costPerGuest)} per guest · ${location}`,
        venue: { type: concept[4], arrangement: input.venuePreference || 'Venue layout to confirm', seating: 'Plan clear circulation, accessible routes and guest zones.', entrance: 'One memorable welcome point.', spaceRequirement: `Allow roughly ${Math.ceil(guests * 0.7)} square metres as an initial planning estimate; verify venue capacity.` },
        decoration: { stage: concept[5], entrance: 'Coordinated welcome element and signposting.', tables: 'Reusable linens, warm table light and uncluttered centrepieces.', florals: index === 2 ? 'Seasonal greens and locally suitable flowers.' : 'Use a limited flower palette to control cost.', lighting: 'Warm ambient lighting with a focused stage wash.', palette: ['Burgundy & gold','Ivory & charcoal','Sage & champagne','Marigold & indigo','Sand & forest green'][index], backdrop: 'One main visual focal point, not multiple competing installations.' },
        catering: { foodStyle: concept[6], menu: 'Menu to be selected after dietary preferences are confirmed.', beverages: 'Water and suitable non-alcoholic options with planned service points.', allocationPercent: [28,30,26,32,24][index] },
        entertainment: { activities: 'Audience-appropriate activities and event host cues.', music: 'Curated music by programme phase.', dj: index === 1 || index === 0 ? 'DJ or live act subject to venue rules.' : 'Optional compact audio setup.', engagement: 'Plan a welcome, key moment and comfortable guest break.' },
        management: { setup: 'Staggered vendor arrival and a named setup lead.', staffing: 'Confirm venue, catering, décor and guest-service staffing.', schedule: 'Setup, guest arrival, main programme, meal, closing and vendor pack-down.', arrangements: 'Power, access, accessibility, weather backup and emergency contacts.', coordination: 'Use one written run sheet and a final vendor confirmation.' },
        highlights: ['Concept fitted to stated requirements','Clear cost-conscious priorities','Coordinated guest experience'],
        compromises: [index === 4 ? 'Fewer bespoke décor elements.' : 'Premium finishes may require written scope trade-offs.','Venue, taxes and provider availability must be confirmed locally.'],
        timeline: [{leadTime:'8–12 weeks before',task:'Confirm budget, venue and lead services.'},{leadTime:'4–6 weeks before',task:'Confirm décor, menu and guest flow.'},{leadTime:'1–2 weeks before',task:'Reconfirm guest count and vendor arrival times.'},{leadTime:'Event day',task:'Use the final run sheet and named decision lead.'}]
      };
    });
  }

  function normalizeBlueprints(plan, input, generationSource) {
    if (Array.isArray(input?.customBlueprints) && input.customBlueprints.length === 5) return input.customBlueprints;
    if (Array.isArray(plan?.blueprints) && plan.blueprints.length === 5) return plan.blueprints;
    return generationSource === 'demo' ? buildLocalBlueprints(input) : [];
  }

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function budgetLines(concept) {
    const budget = Number(state?.budget) || 0;
    if (Array.isArray(concept?.budgetSplit) && concept.budgetSplit.length) {
      const weights = concept.budgetSplit.map(line => Number(line.percent) || 0);
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      const lines = concept.budgetSplit.map((line, index) => {
        const share = total ? (budget * weights[index]) / total : 0;
        return { label: line.category, percent: weights[index], amount: Math.floor(share), remainder: share - Math.floor(share) };
      });
      let remaining = budget - lines.reduce((sum, line) => sum + line.amount, 0);
      [...lines]
        .sort((left, right) => right.remainder - left.remainder)
        .slice(0, remaining)
        .forEach(line => { line.amount += 1; });
      return lines;
    }
    const lines = allocations(budget);
    const catering = lines.find(line => line.label.startsWith('Catering'));
    if (catering) catering.amount = Math.round(budget * (Number(concept?.catering?.allocationPercent) || catering.percent) / 100);
    const total = lines.reduce((sum, line) => sum + line.amount, 0);
    if (total !== budget && lines.length) lines[lines.length - 1].amount += budget - total;
    return lines;
  }

  function cardHtml(concept, index) {
    const image = getConceptImage(index);
    const budget = Number(state?.budget) || 0;
    const guests = Number(state?.guests) || 1;
    const selected = selectedId === concept.id;
    return `<article class="blueprint-card${selected ? ' is-selected' : ''}" data-blueprint-card="${escapeHtml(concept.id)}">
      <div class="blueprint-board" style="background-image:url('${escapeHtml(image)}')"><span class="board-index">Concept 0${index + 1}</span><h4>${escapeHtml(concept.name)}</h4><p>${escapeHtml(concept.theme)} · ${escapeHtml(concept.style)}</p></div>
      <div class="blueprint-card-copy"><div class="blueprint-meta"><span>${escapeHtml(state?.eventType || 'Event')}</span><strong>${money(budget)} · ~${money(Math.round(budget / guests))}/guest</strong></div><h5>${escapeHtml(concept.name)}</h5><p>${escapeHtml(concept.concept)}</p>
      <div class="blueprint-highlights">${(concept.highlights || []).slice(0,3).map(item => `<span>${escapeHtml(item)}</span>`).join('')}</div>
      <div class="blueprint-card-actions"><button type="button" class="button button-outline" data-bp-details="${escapeHtml(concept.id)}">View Details</button><button type="button" class="button button-gold" data-bp-select="${escapeHtml(concept.id)}">${selected ? 'Selected' : 'Select Blueprint'}</button><button type="button" class="button button-outline" data-bp-customize="${escapeHtml(concept.id)}">Customize</button><label class="bp-format">Format<select data-bp-format="${escapeHtml(concept.id)}" aria-label="Download format"><option value="png">PNG</option><option value="jpg">JPG</option><option value="pdf">PDF</option></select></label><button type="button" class="button button-dark" data-bp-download="${escapeHtml(concept.id)}">Download</button></div></div></article>`;
  }

  function renderGallery() {
    if (!generated) return;
    if (!generated.length) {
      output.innerHTML = '<div class="blueprint-maker-empty">No validated live blueprint is available. Try again or preview local demo templates.</div>';
      return;
    }
    const heading = state.eventName || state.eventType;
    const sourceLabel = source === 'demo'
      ? 'Local demo templates · not AI-generated · estimates only'
      : `Live ${escapeHtml(source)}-generated concepts · estimates only · no live vendor or availability data`;
    output.innerHTML = `<div class="blueprint-maker"><div class="blueprint-maker-toolbar"><div><strong>${escapeHtml(heading)} concept studio</strong><small>${sourceLabel}</small></div><div class="blueprint-maker-actions"><button type="button" class="button button-outline" data-bp-compare>Compare selected</button><button type="button" class="button button-gold" data-bp-enquiry>Prepare enquiry</button></div></div><div class="blueprint-maker-grid">${generated.map(cardHtml).join('')}</div>${workflowMarkup()}${teamConfirmationMarkup(source)}<p class="blueprint-export-status" data-bp-export-status aria-live="polite"></p></div>`;
  }

  function getConcept(id) { return generated?.find(item => item.id === id); }

  function workflowTemplates() {
    const eventType = state?.eventType || '';
    if (/puja|havan|religious|diwali|holi|navratri|durga|ganesh|eid|iftar|christmas|gurpurab|onam|pongal|baisakhi|janmashtami|ram navami|sankranti|chhath/i.test(eventType)) {
      return [
        'Confirm ceremony sequence, family traditions and the event lead.',
        'Confirm venue access, guest seating and safe ceremonial setup.',
        'Prepare the required puja samagri and ritual items with the family.',
        'Plan rangoli, flowers, marigolds and a respectful welcome area.',
        'Confirm prasad or bhoj, dietary needs and serving arrangements.',
        'Send invitations and confirm guest count and arrival guidance.',
        'Check sound, seating, supplies, access and the final run sheet.',
        'Welcome guests, hold the ceremony, distribute prasad and close the event.'
      ];
    }
    if (/wedding|roka|engagement|haldi|mehndi|sangeet|reception/i.test(eventType)) {
      return [
        'Confirm ceremony sequence, family priorities and planning lead.',
        'Shortlist venue capacity, access, date and weather contingency.',
        'Confirm ceremony layout, stage, guest seating and key décor.',
        'Agree menu, dietary notes, service schedule and guest count.',
        'Coordinate photography, music and any event-specific rituals.',
        'Send invitations and track responses and accessibility needs.',
        'Reconfirm suppliers, arrival times, power and the day-of schedule.',
        'Welcome guests, run the celebration and complete the close-out.'
      ];
    }
    if (/birthday|baby shower|godh bharai|naming ceremony|naamkaran/i.test(eventType)) {
      return [
        'Confirm the guest of honour, age or occasion and host priorities.',
        'Choose a venue and time that work for the guest list and budget.',
        'Plan age-appropriate activities, seating and a celebration focal point.',
        'Confirm cake or menu, dietary needs and serving time.',
        'Arrange photography, music and any family moments.',
        'Send invitations and confirm guest responses.',
        'Check setup, accessibility, supplies and the event-day contact.',
        'Welcome guests, celebrate together and complete the venue check.'
      ];
    }
    if (/housewarming|griha pravesh/i.test(eventType)) {
      return [
        'Confirm housewarming customs, family priorities and ceremony lead.',
        'Prepare the home, guest route, parking and accessible entry.',
        'Plan the puja or welcome sequence and required household items.',
        'Arrange simple décor, seating and a comfortable gathering area.',
        'Confirm refreshments or meal, dietary needs and serving flow.',
        'Share the exact address, arrival details and invitation with guests.',
        'Check utilities, safety, seating, supplies and the run sheet.',
        'Welcome guests, hold the ceremony and close with a home check.'
      ];
    }
    if (/corporate|conference|summit|seminar|workshop|business|product launch|exhibition|trade fair|award|team-building/i.test(eventType)) {
      return [
        'Confirm event objective, audience, programme owner and success criteria.',
        'Select a venue for capacity, access, production and connectivity.',
        'Lock agenda, speakers, stage, registration and attendee flow.',
        'Confirm catering, dietary needs, breaks and service timing.',
        'Coordinate AV, presentations, signage and technical rehearsal.',
        'Issue attendee information and confirm registrations.',
        'Run a final safety, access, equipment and supplier check.',
        'Host the programme, manage close-out and capture follow-up actions.'
      ];
    }
    return [
      'Confirm the occasion, priorities, date and planning owner.',
      'Choose a suitable venue, capacity and practical backup.',
      'Plan the layout, welcome, décor and guest movement.',
      'Confirm menu, dietary requirements and serving needs.',
      'Arrange entertainment, photography and essential equipment.',
      'Invite guests and review responses and access needs.',
      'Reconfirm timing, contacts, supplies and contingency plan.',
      'Welcome guests, follow the run sheet and close the event.'
    ];
  }

  function getWorkflowSteps() {
    if (Array.isArray(state.workflowSteps) && state.workflowSteps.length) return state.workflowSteps;
    const selected = getConcept(selectedId);
    const templates = workflowTemplates();
    const venue = selected?.venue?.type;
    if (venue) templates[1] = `${templates[1]} Planning concept venue: ${venue}.`;
    state.workflowSteps = templates.map((title, index) => ({
      id: `step-${index + 1}`,
      title,
      done: false,
      optional: index === 4 && /birthday|corporate|community|family/i.test(state.eventType || '')
    }));
    return state.workflowSteps;
  }

  function workflowDate(index, count) {
    if (!state?.date) return ['8–12 weeks before', '6–8 weeks before', '4–6 weeks before', '3–4 weeks before', '2–3 weeks before', '1–2 weeks before', '1–3 days before', 'Event day'][Math.min(index, 7)];
    const offsets = [84, 56, 35, 21, 14, 7, 2, 0];
    const date = new Date(`${state.date}T00:00:00`);
    date.setDate(date.getDate() - offsets[Math.min(index, offsets.length - 1)]);
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function workflowMarkup() {
    const steps = getWorkflowSteps();
    return `<section class="blueprint-workflow" aria-labelledby="blueprint-workflow-title">
      <div class="blueprint-workflow-heading"><div><p class="eyebrow">A sequence built for ${escapeHtml(state.eventType || 'your event')}</p><h4 id="blueprint-workflow-title">Your event, step by step</h4><p>Suggested dates are planning prompts. Adjust each task and mark progress as you go.</p></div>
        <div class="blueprint-workflow-downloads"><button type="button" class="button button-outline" data-bp-flow-export="png">Download PNG</button><button type="button" class="button button-outline" data-bp-flow-export="pdf">Download PDF</button></div>
      </div>
      <ol class="blueprint-workflow-list">${steps.map((step, index) => `<li class="blueprint-flow-step${step.done ? ' is-done' : ''}" data-flow-step="${escapeHtml(step.id)}">
        <span class="blueprint-flow-number" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
        <label class="blueprint-flow-task"><input type="checkbox" data-flow-done="${escapeHtml(step.id)}" ${step.done ? 'checked' : ''}><input class="blueprint-flow-title" type="text" data-flow-title="${escapeHtml(step.id)}" value="${escapeHtml(step.title)}" aria-label="Edit event task ${index + 1}"></label>
        <span class="blueprint-flow-date">${escapeHtml(workflowDate(index, steps.length))}</span>
        <button type="button" class="blueprint-flow-remove" data-flow-remove="${escapeHtml(step.id)}" aria-label="Remove event step ${index + 1}: ${escapeHtml(step.title)}"${steps.length <= 1 ? ' disabled title="At least one step is required"' : ''}>Remove</button>
        ${step.optional ? '<span class="blueprint-flow-optional">Optional</span>' : ''}
      </li>`).join('')}</ol>
      <form class="blueprint-workflow-add" data-flow-add><label for="blueprint-new-task">Add a custom step</label><input id="blueprint-new-task" name="task" maxlength="160" required placeholder="Add a task that matters to your event"><button type="submit" class="button button-dark">Add step</button></form>
      <p class="blueprint-workflow-status" aria-live="polite"></p>
      <p class="blueprint-workflow-note">Estimates and workflow suggestions are informational. Confirm cultural requirements, budgets and suppliers directly.</p>
    </section>`;
  }

  function teamConfirmationMarkup(generationSource) {
    const opening = generationSource === 'demo'
      ? 'This local demo blueprint is a preliminary planning proposal based on the details you provide.'
      : 'Your AI-generated event blueprint is a preliminary planning proposal based on the details you provide.';
    return `<aside class="decision-card blueprint-decision-card">
      <p class="eyebrow">Final decisions can be confirmed after discussion with our team.</p>
      <h4>Your Event. Your Vision. Finalised Together.</h4>
      <p>${opening} The final event plan, budget, pricing, services, vendor availability and arrangements will be confirmed after a personal discussion with the AS Event Works team.</p>
      <p>Every celebration is unique. Our team will understand your requirements, discuss possible arrangements and help finalise a plan that works for your vision and budget.</p>
      <button type="button" class="button button-gold" data-bp-enquiry>Discuss My Event With The Team</button>
    </aside>`;
  }

  function persistWorkflow() {
    window.dispatchEvent(new CustomEvent('asew-blueprint-workflow-updated', {
      detail: { steps: state.workflowSteps.map(clone) }
    }));
  }

  function workflowCanvas() {
    const steps = getWorkflowSteps();
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 260 + steps.length * 150;
    const context = canvas.getContext('2d');
    context.fillStyle = '#171611';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#efdaa5';
    context.font = '600 23px Arial';
    context.fillText('AS EVENT WORKS · EVENT WORKFLOW', 72, 72);
    context.fillStyle = '#ffffff';
    context.font = '600 42px Georgia';
    context.fillText(`${state.eventName || state.eventType} · Step by step`, 72, 132, 1050);

    steps.forEach((step, index) => {
      const top = 184 + index * 150;
      context.strokeStyle = step.done ? '#8bb18c' : '#9d8755';
      context.lineWidth = 2;
      context.strokeRect(90, top, 1020, 112);
      context.fillStyle = step.done ? '#8bb18c' : '#efdaa5';
      context.font = '600 22px Arial';
      context.fillText(`${String(index + 1).padStart(2, '0')}  ${workflowDate(index, steps.length)}`, 118, top + 36);
      context.fillStyle = '#ffffff';
      context.font = '500 25px Arial';
      const words = String(step.title).split(/\s+/);
      const lines = [];
      let line = '';
      words.forEach(word => {
        const candidate = line ? `${line} ${word}` : word;
        if (line && context.measureText(candidate).width > 940) {
          lines.push(line);
          line = word;
        } else line = candidate;
      });
      if (line) lines.push(line);
      lines.slice(0, 2).forEach((text, lineIndex) => context.fillText(text, 118, top + 73 + lineIndex * 30, 940));
      if (index < steps.length - 1) {
        context.beginPath();
        context.moveTo(600, top + 112);
        context.lineTo(600, top + 146);
        context.strokeStyle = '#c9a86a';
        context.stroke();
        context.beginPath();
        context.moveTo(592, top + 138);
        context.lineTo(600, top + 148);
        context.lineTo(608, top + 138);
        context.stroke();
      }
    });
    return canvas;
  }

  async function exportWorkflow(format) {
    const canvas = workflowCanvas();
    const filename = `AS_Event_Works_${String(state.eventType).replace(/[^a-z0-9]+/gi, '_')}_Workflow`;
    if (format === 'pdf') {
      const pdf = makeSimplePdf(canvas.toDataURL('image/jpeg', 0.94), canvas.width, canvas.height);
      downloadBlob(pdf, `${filename}.pdf`);
      return;
    }
    const blob = await new Promise((resolve, reject) => canvas.toBlob(result => {
      if (result) resolve(result);
      else reject(new Error('The workflow image could not be created.'));
    }, 'image/png'));
    downloadBlob(blob, `${filename}.png`);
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function showDetails(id) {
    const concept = getConcept(id);
    if (!concept) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'blueprint-maker-dialog';
    const budget = budgetLines(concept);
    dialog.innerHTML = `<div class="blueprint-details-grid"><article><h5>Venue planning</h5><p>${escapeHtml(Object.values(concept.venue).join(' '))}</p></article><article><h5>Decoration</h5><p>${escapeHtml(Object.values(concept.decoration).join(' '))}</p></article><article><h5>Catering</h5><p>${escapeHtml(Object.values(concept.catering).filter(value => typeof value === 'string').join(' '))}</p></article><article><h5>Entertainment</h5><p>${escapeHtml(Object.values(concept.entertainment).join(' '))}</p></article><article><h5>Event management</h5><p>${escapeHtml(Object.values(concept.management).join(' '))}</p></article><article><h5>Requested services</h5><ul>${(concept.services || state.services || []).map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></article><article><h5>Vendor requirements</h5><ul>${(concept.vendorRequirements || []).map(item => `<li><strong>${escapeHtml(item.category)}:</strong> ${escapeHtml(item.requirements)}</li>`).join('')}</ul></article><article><h5>Budget estimate · ~${money(Math.round((Number(state.budget) || 0) / (Number(state.guests) || 1)))} per guest</h5><ul>${budget.map(item => `<li>${escapeHtml(item.label)}: ${money(item.amount)}</li>`).join('')}</ul></article><article><h5>Planning timeline</h5><ul>${(concept.timeline || []).map(item => `<li>${escapeHtml(item.leadTime)}: ${escapeHtml(item.task)}</li>`).join('')}</ul></article><article><h5>Compromises</h5><ul>${(concept.compromises || []).map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></article></div><div class="blueprint-editor-footer"><button type="button" class="button button-outline" data-bp-close>Close</button></div>`;
    document.body.appendChild(dialog);
    dialog.querySelector('[data-bp-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove());
    dialog.showModal();
  }

  function openCustomizer(id) {
    const concept = getConcept(id);
    if (!concept) return;
    customization = clone(concept);
    const budget = Number(state.budget) || 0;
    const dialog = document.createElement('dialog');
    dialog.className = 'blueprint-maker-dialog';
    dialog.innerHTML = `<div class="blueprint-editor"><div class="blueprint-editor-grid"><form class="blueprint-editor-fields"><label>Blueprint name<input name="name" value="${escapeHtml(concept.name)}"></label><label>Theme<select name="theme"><option>Royal</option><option>Traditional Indian</option><option>Luxury</option><option>Modern</option><option>Minimal</option><option>Floral</option><option>Garden</option><option>Rustic</option><option>Bollywood</option><option>Contemporary</option><option>Budget Friendly</option></select></label><label>Venue type<input name="venue" value="${escapeHtml(concept.venue.type)}"></label><label>Stage design<input name="stage" value="${escapeHtml(concept.decoration.stage)}"></label><label>Catering preference<input name="foodStyle" value="${escapeHtml(concept.catering.foodStyle)}"></label><label>Guest count<input name="guests" type="number" min="1" value="${escapeHtml(state.guests)}"></label><label>Budget (₹)<input name="budget" type="number" min="1" value="${escapeHtml(budget)}"></label><label>Concept description<textarea name="concept" rows="4">${escapeHtml(concept.concept)}</textarea></label></form><aside><div class="blueprint-editor-preview blueprint-board" data-bp-editor-preview style="background-image:url('${escapeHtml(getConceptImage(generated.indexOf(concept)))}')"><span class="board-index">Live preview</span><h4 data-bp-preview-name>${escapeHtml(concept.name)}</h4><p data-bp-preview-copy>${escapeHtml(concept.theme)} · ${escapeHtml(concept.concept)}</p></div><div class="blueprint-budget-grid" data-bp-editor-budget></div></aside></div><div class="blueprint-editor-footer"><button type="button" class="button button-outline" data-bp-reset>Reset to original</button><button type="button" class="button button-outline" data-bp-close>Cancel</button><button type="button" class="button button-gold" data-bp-save>Save Changes</button></div></div>`;
    document.body.appendChild(dialog);
    const form = dialog.querySelector('form');
    form.elements.theme.value = concept.theme;
    const original = clone(originalBlueprints?.find(item => item.id === id) || concept);
    function update() {
      customization.name = form.elements.name.value;
      customization.theme = form.elements.theme.value;
      customization.venue.type = form.elements.venue.value;
      customization.decoration.stage = form.elements.stage.value;
      customization.catering.foodStyle = form.elements.foodStyle.value;
      customization.concept = form.elements.concept.value;
      dialog.querySelector('[data-bp-preview-name]').textContent = customization.name;
      dialog.querySelector('[data-bp-preview-copy]').textContent = `${customization.theme} · ${customization.concept}`;
      const customBudget = Math.max(0, Number(form.elements.budget.value) || 0);
      dialog.querySelector('[data-bp-editor-budget]').innerHTML = allocations(customBudget).map(item => `<span>${escapeHtml(item.label)}<strong>${money(item.amount)}</strong></span>`).join('');
    }
    form.addEventListener('input', update);
    dialog.querySelector('[data-bp-reset]').addEventListener('click', () => {
      customization = clone(original);
      form.elements.name.value = original.name; form.elements.theme.value = original.theme; form.elements.venue.value = original.venue.type; form.elements.stage.value = original.decoration.stage; form.elements.foodStyle.value = original.catering.foodStyle; form.elements.guests.value = state.guests; form.elements.budget.value = state.budget; form.elements.concept.value = original.concept; update();
    });
    dialog.querySelector('[data-bp-save]').addEventListener('click', () => {
      update();
      const index = generated.findIndex(item => item.id === id);
      generated[index] = clone(customization);
      state.budget = Math.max(0, Number(form.elements.budget.value) || state.budget);
      state.guests = Math.max(1, Number(form.elements.guests.value) || state.guests);
      selectedId = id;
      renderGallery();
      window.dispatchEvent(new CustomEvent('asew-blueprint-customized', { detail: {
        generated: generated.map(clone),
        originalBlueprints: originalBlueprints.map(clone),
        budget: state.budget,
        guests: state.guests
      } }));
      dialog.close();
      window.dispatchEvent(new CustomEvent('asew-blueprint-updated', { detail: { concept: generated[index] } }));
    });
    dialog.querySelector('[data-bp-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove());
    dialog.showModal();
    update();
  }

  function compare() {
    const ids = selectedIds.size ? [...selectedIds].slice(0, 5) : (selectedId ? [selectedId] : generated.slice(0,2).map(item => item.id));
    const concepts = ids.map(getConcept).filter(Boolean);
    if (!concepts.length) return;
    let html = `<div class="blueprint-compare"><table><thead><tr><th>Area</th>${concepts.map(item => `<th>${escapeHtml(item.name)}</th>`).join('')}</tr></thead><tbody>`;
    [['Theme','theme'],['Venue','venue.type'],['Decoration','decoration.stage'],['Catering','catering.foodStyle'],['Guest experience','guestExperience']].forEach(([label,key]) => {
      html += `<tr><th>${label}</th>${concepts.map(item => { const value = key.split('.').reduce((value,path) => value?.[path], item); return `<td>${escapeHtml(value)}</td>`; }).join('')}</tr>`;
    });
    html += `<tr><th>Estimated budget</th>${concepts.map(() => `<td>${money(state.budget)}</td>`).join('')}</tr><tr><th>Cost per guest</th>${concepts.map(() => `<td>${money((Number(state.budget)||0)/(Number(state.guests)||1))}</td>`).join('')}</tr></tbody></table></div>`;
    const dialog = document.createElement('dialog'); dialog.className = 'blueprint-maker-dialog'; dialog.innerHTML = `${html}<div class="blueprint-editor-footer"><button type="button" class="button button-outline" data-bp-close>Close</button></div>`; document.body.appendChild(dialog); dialog.querySelector('[data-bp-close]').addEventListener('click', () => dialog.close()); dialog.addEventListener('close', () => dialog.remove()); dialog.showModal();
  }

  function makeSimplePdf(jpeg, width, height) {
    const binary = atob(jpeg.split(',')[1]);
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    const pageWidth = 600;
    const pageHeight = Math.round(pageWidth * height / width);
    const content = `q ${pageWidth} 0 0 ${pageHeight} 0 0 cm /Im0 Do Q`;
    const ascii = value => Uint8Array.from(value, character => character.charCodeAt(0));
    const concat = chunks => {
      const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
      const result = new Uint8Array(length);
      let offset = 0;
      chunks.forEach(chunk => { result.set(chunk, offset); offset += chunk.length; });
      return result;
    };
    const objects = [
      ascii('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'),
      ascii('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n'),
      ascii(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`),
      concat([ascii(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`), bytes, ascii('\nendstream\nendobj\n')]),
      ascii(`5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`)
    ];
    const header = ascii('%PDF-1.4\n');
    const offsets = [0];
    let length = header.length;
    const parts = [header];
    objects.forEach(object => { offsets.push(length); parts.push(object); length += object.length; });
    const xrefOffset = length;
    const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    return new Blob([concat([header, ...objects, ascii(xref)])], { type: 'application/pdf' });
  }

  function downloadProposal(id, format) {
    const concept = getConcept(id);
    if (!concept) return;
    const estimatedBudget = money(state.budget);
    const checklist = Array.isArray(state.blueprintChecklist) ? state.blueprintChecklist : [];
    const budget = budgetLines(concept).map(item => `${item.label}: ${money(item.amount)} (${item.percent}%)`).join('\n');
    const fields = [
      ['EVENT OVERVIEW', `${state.eventType} · ${state.location}${state.date ? ` · ${state.date}` : ''} · ${state.guests} guests · ${estimatedBudget} estimated budget`],
      ...(state.blueprintSummary ? [['PLAN SUMMARY', state.blueprintSummary]] : []),
      ['CONCEPT & THEME', `${concept.name} · ${concept.theme}. ${concept.concept} ${concept.guestExperience || ''}`],
      ['VENUE & SETUP', Object.values(concept.venue || {}).join(' ')],
      ['DECORATION', Object.values(concept.decoration || {}).join(' ')],
      ['CATERING', Object.values(concept.catering || {}).filter(value => typeof value === 'string').join(' ')],
      ['ENTERTAINMENT', Object.values(concept.entertainment || {}).join(' ')],
      ['EVENT MANAGEMENT', Object.values(concept.management || {}).join(' ')],
      ['ESTIMATED BUDGET ALLOCATION', `${budget}\nEstimated cost per guest: ${money((Number(state.budget) || 0) / (Number(state.guests) || 1))}`],
      ['HIGHLIGHTS & TRADE-OFFS', `Highlights: ${(concept.highlights || []).join('; ')}\nConsiderations: ${(concept.compromises || []).join('; ')}`],
      ['PREPARATION TIMELINE', (concept.timeline || []).map(item => `${item.leadTime}: ${item.task}`).join('\n')],
      ['FINAL PREPARATION CHECKLIST', (checklist.length ? checklist : [
        `Confirm venue capacity, access and weather backup in ${state.location}.`,
        `Confirm the guest count, catering preferences and accessibility needs for ${state.guests} guests.`,
        'Reconfirm written supplier scopes, event-day contacts and arrival times.'
      ]).map(item => `• ${item}`).join('\n')],
      ['YOUR EVENT. YOUR VISION. FINALISED TOGETHER.', `${source === 'demo' ? 'This local demo blueprint' : 'Your AI-generated event blueprint'} is a preliminary planning proposal based on the details you provide. The final event plan, budget, pricing, services, vendor availability and arrangements will be confirmed after a personal discussion with the AS Event Works team.\n\nFinal decisions can be confirmed after discussion with our team.\n\nEvery celebration is unique. Our team will understand your requirements, discuss possible arrangements and help finalise a plan that works for your vision and budget.`]
    ];
    const wrapText = (context, text, maxWidth) => String(text || '').split('\n').flatMap(paragraph => {
      if (!paragraph) return [''];
      const words = paragraph.split(/\s+/);
      const lines = [];
      let line = '';
      words.forEach(word => {
        const candidate = line ? `${line} ${word}` : word;
        if (line && context.measureText(candidate).width > maxWidth) {
          lines.push(line);
          line = word;
        } else {
          line = candidate;
        }
      });
      if (line) lines.push(line);
      return lines;
    });
    const paintProposal = context => {
      context.fillStyle = '#171611';
      context.fillRect(0, 0, context.canvas.width, context.canvas.height);
      context.fillStyle = '#efdaa5';
      context.font = '600 25px Georgia';
      context.fillText('AS EVENT WORKS · EVENT BLUEPRINT', 72, 76);
      context.fillStyle = '#fff';
      context.font = '600 48px Georgia';
      let y = 145;
      wrapText(context, concept.name, 1050).forEach(line => {
        context.fillText(line, 72, y, 1050);
        y += 58;
      });
      context.fillStyle = '#d6c38d';
      context.font = '22px Arial';
      context.fillText(`${state.eventType} · ${state.location}`, 72, y + 8, 1050);
      y += 70;
      fields.forEach(([label, text]) => {
        context.fillStyle = '#efdaa5';
        context.font = '700 18px Arial';
        context.fillText(label, 72, y, 1050);
        y += 30;
        context.fillStyle = '#fff';
        context.font = '20px Arial';
        wrapText(context, text, 1050).forEach(line => {
          context.fillText(line, 72, y, 1050);
          y += 29;
        });
        y += 22;
      });
      context.fillStyle = '#b8ad97';
      context.font = '16px Arial';
      context.fillText('All amounts and suggestions are estimates. Confirm final scope and availability with the team.', 72, y + 12, 1050);
      return y + 90;
    };
    const measureCanvas = document.createElement('canvas');
    measureCanvas.width = 1200;
    measureCanvas.height = 1;
    const height = paintProposal(measureCanvas.getContext('2d'));
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = height;
    paintProposal(canvas.getContext('2d'));
    const status = output.querySelector('[data-bp-export-status]');
    const slug = `AS_Event_Works_${String(state.eventType).replace(/[^a-z0-9]+/gi, '_')}_Blueprint`;
    const extension = format === 'jpg' ? 'jpg' : format === 'pdf' ? 'pdf' : 'png';
    const completeExport = blob => {
      if (!blob) throw new Error('The blueprint file could not be created.');
      downloadBlob(blob, `${slug}.${extension}`);
      if (status) status.textContent = `Blueprint downloaded as ${extension.toUpperCase()}.`;
    };
    if (format === 'pdf') {
      try {
        const pdf = makeSimplePdf(canvas.toDataURL('image/jpeg', 0.95), canvas.width, canvas.height);
        completeExport(pdf);
      } catch (error) {
        if (status) status.textContent = error.message || 'The blueprint could not be exported.';
        console.error('Blueprint export failed.', { name: error?.name || 'Error' });
      }
      return;
    }
    canvas.toBlob(blob => {
      try {
        completeExport(blob);
      } catch (error) {
        if (status) status.textContent = error.message || 'The blueprint could not be exported.';
        console.error('Blueprint export failed.', { name: error?.name || 'Error' });
      }
    }, format === 'jpg' ? 'image/jpeg' : 'image/png', 0.95);
  }

  function prepareEnquiry() {
    const selected = selectedId ? getConcept(selectedId) : generated[0];
    const form = document.querySelector('#enquiry-form');
    const nameInput = document.querySelector('#enquiry-form [name="name"]');
    const eventInput = document.querySelector('#enquiry-form [name="eventType"]');
    if (eventInput) eventInput.value = state.eventType;
    const dateInput = form?.elements.date;
    if (dateInput && state.date) dateInput.value = state.date;
    const guestsInput = form?.elements.guests;
    if (guestsInput && Number(state.guests) > 0) guestsInput.value = String(state.guests);
    const budgetInput = form?.elements.budget;
    if (budgetInput && Number(state.budget) > 0) budgetInput.value = String(state.budget);
    const locationForm = form?.querySelector('[data-india-location-form]');
    if (locationForm) {
      const stateInput = locationForm.querySelector('[name="state"]');
      const districtInput = locationForm.querySelector('[name="district"]');
      const manualDistrict = locationForm.querySelector('[name="districtManual"]');
      const destinationInput = locationForm.querySelector('[name="destination"]');
      const hasStructuredLocation = Boolean(state.state && state.district);
      if (hasStructuredLocation && [...stateInput.options].some(option => option.value === state.state)) {
        stateInput.value = state.state;
        stateInput.dispatchEvent(new Event('change', { bubbles: true }));
        if ([...districtInput.options].some(option => option.value === state.district)) {
          districtInput.value = state.district;
          districtInput.dispatchEvent(new Event('change', { bubbles: true }));
        } else {
          districtInput.value = '__other__';
          districtInput.dispatchEvent(new Event('change', { bubbles: true }));
          manualDistrict.value = state.district;
        }
        destinationInput.value = state.destination || '';
      } else {
        destinationInput.value = state.location || '';
      }
      destinationInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const preferences = document.querySelector('#enquiry-form [name="preferences"]');
    if (preferences) {
      const current = preferences.value.trim();
      const selectedSummary = `Selected blueprint: ${selected.name} (${selected.theme}). ${selected.concept} This is a preliminary planning concept; final scope, pricing and availability require discussion with the AS Event Works team.`;
      preferences.value = [current, selectedSummary].filter(Boolean).join('\n\n').slice(0, 1200);
    }
    const section = document.querySelector('#contact');
    section?.scrollIntoView({ behavior:'smooth', block:'start' });
    nameInput?.focus();
  }

  window.ASEWBlueprintMaker = {
    render(input, plan, generationSource = 'demo') {
      state = {
        ...input,
        blueprintSummary: typeof plan?.summary === 'string' ? plan.summary : '',
        blueprintChecklist: Array.isArray(plan?.checklist) ? plan.checklist : []
      };
      source = generationSource;
      generated = normalizeBlueprints(plan, input, generationSource);
      originalBlueprints = Array.isArray(input.originalBlueprints) && input.originalBlueprints.length === 5
        ? input.originalBlueprints.map(clone)
        : generated.map(clone);
      selectedId = generated[0]?.id || null;
      renderGallery();
    },
    reset() { state=null; generated=null; originalBlueprints=null; selectedId=null; selectedIds.clear(); output.replaceChildren(); }
  };

  output.addEventListener('click', event => {
    const removeStep = event.target.closest('[data-flow-remove]');
    if (removeStep) {
      const steps = getWorkflowSteps();
      if (steps.length <= 1) return;
      state.workflowSteps = steps.filter(step => step.id !== removeStep.dataset.flowRemove);
      persistWorkflow();
      renderGallery();
      return;
    }
    const details = event.target.closest('[data-bp-details]');
    if (details) { showDetails(details.dataset.bpDetails); return; }
    const select = event.target.closest('[data-bp-select]');
    if (select) { selectedId = select.dataset.bpSelect; selectedIds.add(selectedId); renderGallery(); return; }
    const customize = event.target.closest('[data-bp-customize]');
    if (customize) { openCustomizer(customize.dataset.bpCustomize); return; }
    const download = event.target.closest('[data-bp-download]');
    if (download) {
      const card = download.closest('[data-bluepoint-card],[data-blueprint-card]');
      const format = card?.querySelector('[data-bp-format]')?.value || 'png';
      downloadProposal(download.dataset.bpDownload, format);
      return;
    }
    const workflowExport = event.target.closest('[data-bp-flow-export]');
    if (workflowExport) {
      const status = output.querySelector('.blueprint-workflow-status');
      workflowExport.disabled = true;
      exportWorkflow(workflowExport.dataset.bpFlowExport)
        .then(() => { if (status) status.textContent = `Workflow downloaded as ${workflowExport.dataset.bpFlowExport.toUpperCase()}.`; })
        .catch(error => {
          if (status) status.textContent = error.message || 'The workflow could not be exported.';
          console.error('Event workflow export failed.', { name: error?.name || 'Error' });
        })
        .finally(() => { workflowExport.disabled = false; });
      return;
    }
    if (event.target.closest('[data-bp-compare]')) { compare(); return; }
    if (event.target.closest('[data-bp-enquiry]')) prepareEnquiry();
  });

  output.addEventListener('change', event => {
    const checkbox = event.target.closest('[data-flow-done]');
    const title = event.target.closest('[data-flow-title]');
    if (!checkbox && !title) return;
    const stepId = checkbox?.dataset.flowDone || title.dataset.flowTitle;
    const step = getWorkflowSteps().find(item => item.id === stepId);
    if (!step) return;
    if (checkbox) step.done = checkbox.checked;
    if (title) step.title = title.value.trim() || step.title;
    persistWorkflow();
    renderGallery();
  });

  output.addEventListener('submit', event => {
    const form = event.target.closest('[data-flow-add]');
    if (!form) return;
    event.preventDefault();
    const title = new FormData(form).get('task')?.toString().trim();
    if (!title) return;
    const steps = getWorkflowSteps();
    if (steps.length >= 30) {
      const status = output.querySelector('.blueprint-workflow-status');
      if (status) status.textContent = 'A workflow can contain up to 30 steps.';
      return;
    }
    steps.push({ id: `step-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, title, done: false, optional: false });
    state.workflowSteps = steps;
    persistWorkflow();
    renderGallery();
    output.querySelector('#blueprint-new-task')?.focus();
  });
})();
