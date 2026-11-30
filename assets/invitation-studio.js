(() => {
  const imageCatalog = [
    { id: 'luxury-weddings', label: 'Floral wedding ceremony arch', src: 'assets/images/luxury-weddings.jpg' },
    { id: 'indian-weddings', label: 'Outdoor wedding ceremony', src: 'assets/images/indian-weddings.jpg' },
    { id: 'birthdays', label: 'Colourful birthday balloons', src: 'assets/images/birthdays.jpg' },
    { id: 'anniversaries', label: 'Outdoor wedding ceremony', src: 'assets/images/anniversaries.jpg' },
    { id: 'family-functions', label: 'Family gathering at sunset', src: 'assets/images/family-functions.jpg' },
    { id: 'puja-ceremony', label: 'Puja ceremony artwork', src: 'assets/images/puja-ceremony-artwork.svg' },
    { id: 'housewarming-ceremony', label: 'Housewarming ceremony artwork', src: 'assets/images/housewarming-ceremony-artwork.svg' },
    { id: 'religious', label: 'Indian heritage architecture', src: 'assets/images/religious.jpg' },
    { id: 'haldi-mehndi', label: 'Wedding rings detail', src: 'assets/images/haldi-mehndi.jpg' },
    { id: 'receptions', label: 'Banquet room and table setting', src: 'assets/images/receptions.jpg' },
    { id: 'stage', label: 'Original stage production artwork', src: 'assets/images/event-production-artwork.svg' },
    { id: 'catering', label: 'Banquet dining room', src: 'assets/images/catering.jpg' },
    { id: 'photography', label: 'Camera equipment', src: 'assets/images/photography.jpg' },
    { id: 'dj-entertainment', label: 'Concert crowd and confetti', src: 'assets/images/dj-entertainment.jpg' },
    { id: 'floral', label: 'Bridal makeup preparation', src: 'assets/images/floral.jpg' },
    { id: 'venues', label: 'Modern office interior', src: 'assets/images/venues.jpg' },
    { id: 'cultural', label: 'Friends gathered at the seaside', src: 'assets/images/cultural.jpg' },
    { id: 'corporate', label: 'Modern office event space', src: 'assets/images/corporate.jpg' }
  ];
  const imageById = new Map(imageCatalog.map(image => [image.id, image]));
  const palettes = {
    champagne: { accent: '#e6c77e', paper: '#f7eedc', ink: '#372b20', text: '#fff8eb' },
    burgundy: { accent: '#e5c27b', paper: '#f4e8d9', ink: '#401b25', text: '#fff6ec' },
    rose: { accent: '#f1c1c5', paper: '#fff0ed', ink: '#542f3a', text: '#fff8f5' },
    sage: { accent: '#d8d2a4', paper: '#eff0df', ink: '#293d34', text: '#fffaf0' },
    midnight: { accent: '#e7c56e', paper: '#f3eddf', ink: '#191a20', text: '#fff8e6' }
  };
  const fonts = {
    'Cormorant Garamond': '"Cormorant Garamond", "Noto Sans Devanagari", Georgia, serif',
    Cinzel: 'Cinzel, "Noto Sans Devanagari", Georgia, serif',
    'Playfair Display': '"Playfair Display", "Noto Sans Devanagari", Georgia, serif',
    'Great Vibes': '"Great Vibes", "Noto Sans Devanagari", "Brush Script MT", cursive',
    Montserrat: 'Montserrat, "Noto Sans Devanagari", Arial, sans-serif',
    Poppins: 'Poppins, "Noto Sans Devanagari", Arial, sans-serif'
  };
  const designs = [
    { id: 'royal', name: 'The Royal Mandap', description: 'Regal symmetry, ornamental framing and a jewel-toned finish.', font: 'Cinzel', palette: 'burgundy', decoration: 'mandala', alignment: 'center', overlay: 58 },
    { id: 'editorial', name: 'The Editorial', description: 'A cinematic, left-led composition with refined modern type.', font: 'Playfair Display', palette: 'midnight', decoration: 'geometric', alignment: 'left', overlay: 62 },
    { id: 'botanical', name: 'The Botanical', description: 'A soft, layered invitation framed by botanical detail.', font: 'Cormorant Garamond', palette: 'sage', decoration: 'floral', alignment: 'center', overlay: 34 },
    { id: 'modern', name: 'The Modern Heirloom', description: 'A crisp image-and-paper layout with contemporary spacing.', font: 'Montserrat', palette: 'champagne', decoration: 'minimal', alignment: 'left', overlay: 42 }
  ];
  const eventImages = [
    [/wedding|roka|engagement|haldi|mehndi|sangeet|reception|pre-wedding|post-wedding|destination wedding/i, ['luxury-weddings', 'indian-weddings', 'haldi-mehndi', 'receptions']],
    [/birthday/i, ['birthdays', 'family-functions', 'receptions', 'catering']],
    [/housewarming|griha pravesh/i, ['housewarming-ceremony', 'puja-ceremony', 'family-functions', 'receptions']],
    [/baby shower|godh bharai|naming ceremony|naamkaran/i, ['family-functions', 'birthdays', 'receptions', 'cultural']],
    [/anniversary/i, ['haldi-mehndi', 'family-functions', 'luxury-weddings', 'receptions']],
    [/puja|havan|religious|diwali|holi|navratri|durga|ganesh|eid|iftar|christmas|gurpurab|onam|pongal|baisakhi|janmashtami|ram navami|sankranti|chhath/i, ['puja-ceremony', 'housewarming-ceremony', 'cultural', 'family-functions']],
    [/corporate|conference|summit|seminar|workshop|business|product launch|exhibition|trade fair|award|team-building/i, ['corporate', 'venues', 'photography', 'receptions']],
    [/school|college|graduation|convocation|sports/i, ['cultural', 'family-functions', 'photography', 'receptions']],
    [/family|community|social gathering|charity|fundraiser|concert|entertainment|fashion|art show|public programme|political|civic/i, ['family-functions', 'cultural', 'receptions', 'birthdays']]
  ];
  const designsElement = document.querySelector('#invitation-designs');
  const invitationForm = document.querySelector('#invitation-form');
  const editorDialog = document.querySelector('#invitation-editor-dialog');
  const fullsizeDialog = document.querySelector('#invitation-fullsize-dialog');
  const detailsForm = document.querySelector('#invitation-details-form');
  const shareLink = document.querySelector('#share-invitation');
  const aiButton = document.querySelector('#invitation-ai-copy');
  const aiAdvice = document.querySelector('#invitation-ai-advice');
  const invitationSteps = [...invitationForm.querySelectorAll('[data-invitation-step]')];
  const invitationProgress = [...invitationForm.querySelectorAll('[data-invitation-progress]')];
  const invitationNext = invitationForm.querySelector('[data-invitation-next]');
  const invitationBack = invitationForm.querySelector('[data-invitation-back]');
  const imageSelect = detailsForm.elements.background;
  const liveEditorPreview = document.querySelector('[data-editor-preview]');
  const fullsizePreview = document.querySelector('[data-fullsize-preview]');
  let api;
  let invitation = null;
  let editingOriginal = null;
  let editingDesignId = null;

  function showInvitationStep(stepName) {
    invitationSteps.forEach(step => {
      const active = step.dataset.invitationStep === stepName;
      step.hidden = !active;
      step.classList.toggle('is-current', active);
    });
    invitationProgress.forEach(progress => {
      const active = progress.dataset.invitationProgress === stepName;
      progress.classList.toggle('is-current', active);
      if (active) progress.setAttribute('aria-current', 'step');
      else progress.removeAttribute('aria-current');
    });
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function eventImageIds(eventType) {
    const match = eventImages.find(([pattern]) => pattern.test(eventType || ''));
    return match?.[1] || ['family-functions'];
  }

  function designPresentation(design, eventType) {
    const type = eventType || '';
    const presentationSets = [
      [/birthday|baby shower|godh bharai|naming ceremony|naamkaran/i, [
        ['The Birthday Keepsake', 'A joyful focal design with a warm, celebratory finish.'],
        ['The Celebration Editorial', 'A contemporary, left-led layout with clear event details.'],
        ['The Botanical Celebration', 'Soft botanical framing for a welcoming family gathering.'],
        ['The Modern Party', 'A crisp image-and-paper layout with playful, modern spacing.']
      ]],
      [/anniversary/i, [
        ['The Golden Milestone', 'An elegant keepsake for a shared journey and meaningful milestone.'],
        ['The Anniversary Editorial', 'A cinematic layout for a personal celebration of togetherness.'],
        ['The Botanical Years', 'Soft botanical details for a warm anniversary gathering.'],
        ['The Modern Keepsake', 'A refined image-and-paper layout for a contemporary celebration.']
      ]],
      [/puja|havan|religious|diwali|holi|navratri|durga|ganesh|eid|iftar|christmas|gurpurab|onam|pongal|baisakhi|janmashtami|ram navami|sankranti|chhath/i, [
        ['The Diya & Mandala', 'Ceremonial symmetry and warm detail for a family tradition.'],
        ['The Sacred Editorial', 'A clear, modern layout for ceremony information and guest guidance.'],
        ['The Marigold Gathering', 'A soft botanical composition for a meaningful cultural occasion.'],
        ['The Contemporary Ceremony', 'A clean, considered layout with room for essential details.']
      ]],
      [/housewarming|griha pravesh/i, [
        ['The Griha Pravesh', 'A warm, ceremonial design for welcoming family into a new home.'],
        ['The New Home Editorial', 'A clear, modern invitation for a thoughtful housewarming gathering.'],
        ['The Home & Garden', 'A soft, welcoming composition for a new beginning.'],
        ['The Modern Homecoming', 'A crisp layout for sharing the details of your new-home celebration.']
      ]],
      [/corporate|conference|summit|seminar|workshop|business|product launch|exhibition|trade fair|award|team-building/i, [
        ['The Signature Gala', 'A polished, formal design for a professional gathering.'],
        ['The Executive Editorial', 'A structured, high-clarity layout for programme details.'],
        ['The Brand Botanical', 'A restrained, welcoming composition for a people-focused event.'],
        ['The Modern Launch', 'A crisp contemporary layout for a business occasion.']
      ]],
      [/wedding|roka|engagement|haldi|mehndi|sangeet|reception|pre-wedding|post-wedding/i, [
        ['The Royal Mandap', 'Regal symmetry, ornamental framing and a jewel-toned finish.'],
        ['The Editorial Vows', 'A cinematic, left-led composition for the wedding celebration.'],
        ['The Botanical Vows', 'A soft, layered invitation framed by botanical detail.'],
        ['The Modern Heirloom', 'A crisp image-and-paper layout with contemporary spacing.']
      ]]
    ];
    const match = presentationSets.find(([pattern]) => pattern.test(type));
    const presentation = match?.[1][designs.indexOf(design)];
    if (presentation) return { name: presentation[0], description: presentation[1] };
    return {
      name: design.name,
      description: type ? `${design.description} Adapted for ${type}.` : design.description
    };
  }

  function defaultStyle(design, eventType) {
    const imageIds = eventImageIds(eventType);
    const textColor = ['botanical', 'modern'].includes(design.id)
      ? palettes[design.palette].ink
      : palettes[design.palette].text;
    return {
      background: imageIds[designs.findIndex(item => item.id === design.id)] || imageIds[0],
      palette: design.palette,
      font: design.font,
      headingSize: 38,
      textColor,
      alignment: design.alignment,
      positionY: 50,
      overlay: design.overlay,
      decoration: design.decoration,
      backgroundCustomized: false
    };
  }

  function normalizeStyle(style, design, eventType) {
    const defaults = defaultStyle(design, eventType);
    const result = { ...defaults, ...(style || {}) };
    if (!imageById.has(result.background)) result.background = defaults.background;
    if (!palettes[result.palette]) result.palette = defaults.palette;
    if (!fonts[result.font]) result.font = defaults.font;
    if (!['center', 'left', 'right'].includes(result.alignment)) result.alignment = defaults.alignment;
    if (!['floral', 'mandala', 'geometric', 'minimal', 'none'].includes(result.decoration)) result.decoration = defaults.decoration;
    result.headingSize = Math.max(24, Math.min(58, Number(result.headingSize) || defaults.headingSize));
    result.positionY = Math.max(25, Math.min(75, Number(result.positionY) || defaults.positionY));
    result.overlay = Math.max(15, Math.min(85, Number(result.overlay) || defaults.overlay));
    result.textColor = /^#[0-9a-f]{6}$/i.test(result.textColor) ? result.textColor : defaults.textColor;
    result.backgroundCustomized = result.backgroundCustomized === true;
    return result;
  }

  function makeInvitation(eventType, language, existing) {
    const planner = api.getPlannerData();
    const matchingEnquiry = [...(planner.enquiries || [])].reverse()
      .find(item => !eventType || item.eventType === eventType);
    const blueprint = planner.blueprint?.eventType === eventType ? planner.blueprint : null;
    const oldEventType = existing?.eventType;
    const previousTitle = existing?.title || existing?.eventTitle;
    const title = previousTitle && previousTitle !== oldEventType
      ? previousTitle
      : eventType;
    const lang = language || existing?.language || 'en';
    const priorMessage = existing?.message || existing?.aiCopy || '';
    const message = priorMessage && priorMessage !== api.makeWording({
      eventType: oldEventType || eventType,
      language: existing?.language || lang
    }) ? priorMessage : api.makeWording({ eventType, language: lang });
    const next = {
      ...(existing || {}),
      eventType,
      title,
      hosts: existing?.hosts || '',
      recipient: existing?.recipient || planner.guests?.[0]?.name || '',
      date: existing?.date || blueprint?.date || matchingEnquiry?.date || '',
      time: existing?.time || '',
      venue: existing?.venue || blueprint?.destination || matchingEnquiry?.destination || '',
      address: existing?.address || blueprint?.location || matchingEnquiry?.location || '',
      message,
      rsvp: existing?.rsvp || '',
      customText: existing?.customText || '',
      language: lang,
      aiCopy: existing?.aiCopy || '',
      orientation: ['portrait', 'landscape'].includes(existing?.orientation) ? existing.orientation : 'portrait',
      designStyle: designs.some(item => item.id === existing?.designStyle)
        ? existing.designStyle
        : 'royal',
      designPalette: palettes[existing?.designPalette] ? existing.designPalette : 'champagne',
      selectedDesign: designs.some(item => item.id === existing?.selectedDesign)
        ? existing.selectedDesign
        : designs.some(item => item.id === existing?.designStyle)
          ? existing.designStyle
          : 'royal',
      designs: { ...(existing?.designs || {}) }
    };
    designs.forEach(design => {
      const style = normalizeStyle(next.designs[design.id], design, eventType);
      if (!style.backgroundCustomized) {
        style.background = defaultStyle(design, eventType).background;
      }
      if (design.id === next.selectedDesign && next.designPalette) {
        style.palette = next.designPalette;
        style.textColor = ['botanical', 'modern'].includes(design.id)
          ? palettes[next.designPalette].ink
          : palettes[next.designPalette].text;
      }
      next.designs[design.id] = style;
    });
    return next;
  }

  function currentStyle(designId) {
    const design = designs.find(item => item.id === designId) || designs[0];
    return normalizeStyle(invitation?.designs?.[design.id], design, invitation?.eventType);
  }

  function setInvitation(next, persist = false) {
    invitation = next;
    api.setInvitation(next);
    syncForm();
    renderDesigns();
    if (persist) api.saveState();
  }

  function formatDate(date) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const parsed = new Date(`${date}T00:00:00`);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
      }
    }
    return date || '';
  }

  function displayValue(value, placeholder) {
    return value
      ? `<span>${escapeHtml(value)}</span>`
      : `<span class="invitation-placeholder">${escapeHtml(placeholder)}</span>`;
  }

  function visualStyle(style) {
    const palette = palettes[style.palette];
    const fontFamily = fonts[style.font].replace(/"/g, "'");
    return [
      `--invite-accent:${palette.accent}`,
      `--invite-paper:${palette.paper}`,
      `--invite-ink:${palette.ink}`,
      `--invite-text:${style.textColor}`,
      `--invite-font:${fontFamily}`,
      `--invite-heading-size:${style.headingSize}px`,
      `--invite-align:${style.alignment}`,
      `--invite-position:${style.positionY}%`,
      `--invite-shift:${(style.positionY - 50) * 0.18}%`,
      `--invite-overlay:${style.overlay / 100}`
    ].join(';');
  }

  function renderVisual(invitationData, designId, extraClass = '') {
    const design = designs.find(item => item.id === designId) || designs[0];
    const style = normalizeStyle(invitationData.designs?.[design.id], design, invitationData.eventType);
    const background = imageById.get(style.background);
    const details = [formatDate(invitationData.date), invitationData.time]
      .filter(Boolean).join(' · ');
    const address = invitationData.address
      ? `<p class="invite-address">${escapeHtml(invitationData.address)}</p>`
      : '';
    const recipient = invitationData.recipient
      ? `<p class="invite-recipient">${escapeHtml(invitationData.language === 'hi' ? `प्रिय ${invitationData.recipient}` : `For ${invitationData.recipient}`)}</p>`
      : '';
    const mainContent = `
      ${recipient}
      <p class="invite-kicker">${escapeHtml(invitationData.language === 'hi' ? 'सादर आमंत्रण' : 'AS EVENT WORKS · INVITATION')}</p>
      <p class="invite-overline">${escapeHtml(invitationData.eventType || 'Your celebration')}</p>
      <h4>${displayValue(invitationData.title, 'Add an event title')}</h4>
      <p class="invite-hosts">${displayValue(invitationData.hosts, 'Add host name(s)')}</p>
      <span class="invite-rule" aria-hidden="true"></span>
      <p class="invite-message">${displayValue(invitationData.message, 'Add your invitation message')}</p>
      <div class="invite-event-details">
        ${details ? `<p>${escapeHtml(details)}</p>` : '<p class="invitation-placeholder">Add date and time</p>'}
        ${invitationData.venue ? `<p>${escapeHtml(invitationData.venue)}</p>` : '<p class="invitation-placeholder">Add a venue</p>'}
        ${address}
      </div>
      ${invitationData.customText ? `<p class="invite-custom">${escapeHtml(invitationData.customText)}</p>` : ''}
      ${invitationData.rsvp ? `<p class="invite-rsvp">RSVP · ${escapeHtml(invitationData.rsvp)}</p>` : ''}
      <span class="invite-brand">AS EVENT WORKS</span>`;
    const isModern = design.id === 'modern';
    const imageAlt = `${invitationData.eventType || 'Event'} invitation artwork: ${background.label}`;
    return `<div lang="${invitationData.language === 'hi' ? 'hi' : 'en'}" class="invitation-card-visual invitation-card--${design.id}${invitationData.orientation === 'landscape' ? ' invitation-card--landscape' : ''} ${extraClass}" style="${visualStyle(style)}" data-design-id="${design.id}">
      <img class="invitation-card-image" src="${background.src}" alt="${escapeHtml(imageAlt)}" loading="lazy">
      <div class="invitation-image-overlay" aria-hidden="true"></div>
      <span class="invitation-decoration invitation-decoration--${style.decoration}" aria-hidden="true"></span>
      ${isModern
        ? `<div class="invitation-modern-copy">${mainContent}</div>`
        : `<div class="invitation-card-copy">${mainContent}</div>`}
    </div>`;
  }

  function renderDesigns() {
    if (!invitation?.eventType) {
      designsElement.innerHTML = '<div class="invitation-empty-state"><span>✦</span><strong>Your invitation begins here</strong><p>Choose an event type to explore four original designs.</p></div>';
      shareLink.removeAttribute('href');
      shareLink.setAttribute('aria-disabled', 'true');
      return;
    }
    designsElement.innerHTML = designs.map(design => {
      const selected = invitation.selectedDesign === design.id;
      const presentation = designPresentation(design, invitation.eventType);
      return `<article class="invitation-design-card${selected ? ' is-selected' : ''}" data-design-card="${design.id}">
        <div class="invitation-card-stage" data-select-design="${design.id}" tabindex="0" role="button" aria-label="Select ${escapeHtml(presentation.name)}">
          ${renderVisual(invitation, design.id)}
          ${selected ? '<span class="invitation-selected-badge">Selected design</span>' : ''}
        </div>
        <div class="invitation-design-info"><div><span class="invitation-design-index">0${designs.indexOf(design) + 1} · SIGNATURE COLLECTION</span><h4>${escapeHtml(presentation.name)}</h4><p>${escapeHtml(presentation.description)}</p></div>
          <div class="invitation-design-actions">
            <button type="button" class="button button-outline invitation-select-button" data-select-design="${design.id}">${selected ? 'Selected' : 'Select design'}</button>
            <button type="button" class="button button-gold" data-customize-design="${design.id}">Customize</button>
            <label class="invitation-format-label"><span>Format</span><select data-download-format="${design.id}" aria-label="Download format for ${escapeHtml(presentation.name)}"><option value="png">PNG</option><option value="jpg">JPG</option><option value="pdf">PDF</option></select></label>
            <button type="button" class="button button-dark" data-download-design="${design.id}">Download</button>
          </div>
        </div>
      </article>`;
    }).join('');
    updateShareLink();
    fitInvitationPreviews();
  }

  function fitInvitationPreviews() {
    designsElement.querySelectorAll('.invitation-card-visual').forEach(visual => {
      const copy = visual.querySelector('.invitation-card-copy, .invitation-modern-copy');
      if (!copy?.clientHeight) return;
      copy.classList.remove('invitation-copy-compact');
      if (copy.scrollHeight > copy.clientHeight) copy.classList.add('invitation-copy-compact');
    });
  }

  document.querySelector('[data-studio-tab="invitation"]')
    ?.addEventListener('click', () => window.requestAnimationFrame(fitInvitationPreviews));
  window.addEventListener('resize', fitInvitationPreviews);

  function updateShareLink() {
    if (!invitation?.eventType) {
      shareLink.removeAttribute('href');
      shareLink.setAttribute('aria-disabled', 'true');
      return;
    }
    const title = invitation.language === 'hi' ? 'सादर आमंत्रण' : 'You are warmly invited';
    const content = [
      title,
      invitation.hosts ? `${invitation.hosts} invite you to celebrate ${invitation.title || invitation.eventType}.` : invitation.title || invitation.eventType,
      invitation.message,
      formatDate(invitation.date),
      invitation.time,
      invitation.venue,
      invitation.address,
      invitation.rsvp ? `RSVP: ${invitation.rsvp}` : ''
    ].filter(Boolean).join('\n');
    shareLink.href = `https://wa.me/?text=${encodeURIComponent(content)}`;
    shareLink.setAttribute('aria-disabled', 'false');
  }

  function syncForm() {
    if (!invitation) return;
    const eventTypeSelect = invitationForm.elements.eventType;
    if (invitation.eventType && ![...eventTypeSelect.options].some(option => option.value === invitation.eventType)) {
      eventTypeSelect.add(new Option(invitation.eventType, invitation.eventType));
    }
    eventTypeSelect.value = invitation.eventType || '';
    invitationForm.elements.language.value = invitation.language || 'en';
    ['title', 'hosts', 'recipient', 'date', 'time', 'venue', 'address', 'message', 'rsvp']
      .forEach(name => { invitationForm.elements[name].value = invitation[name] || ''; });
    invitationForm.elements.designStyle.value = invitation.designStyle || invitation.selectedDesign || 'royal';
    invitationForm.elements.designPalette.value = invitation.designPalette || 'champagne';
    invitationForm.elements.orientation.value = invitation.orientation || 'portrait';
    syncEventTypeFields(invitation.eventType);
  }

  function syncEventTypeFields(eventType = invitationForm.elements.eventType.value) {
    let labels = {
      title: 'Event name or occasion',
      hosts: 'Host, family or organisation',
      recipient: "Person's name, if applicable"
    };
    if (/wedding|roka|engagement|haldi|mehndi|sangeet|reception/i.test(eventType)) {
      labels = { title: 'Couple names or event title', hosts: 'Family names / hosts', recipient: 'Guest of honour, if applicable' };
    } else if (/birthday|baby shower|godh bharai|naming ceremony|naamkaran/i.test(eventType)) {
      labels = { title: "Birthday person's name or occasion", hosts: 'Host / family name', recipient: 'Person being celebrated' };
    } else if (/puja|havan|religious|diwali|holi|navratri|durga|ganesh|eid|iftar|christmas|gurpurab|onam|pongal|baisakhi|janmashtami|ram navami|sankranti|chhath/i.test(eventType)) {
      labels = { title: 'Puja type or occasion', hosts: 'Host / family name', recipient: 'Guest of honour, if applicable' };
    } else if (/housewarming|griha pravesh/i.test(eventType)) {
      labels = { title: 'Home or Griha Pravesh title', hosts: 'Family name', recipient: 'Guest of honour, if applicable' };
    } else if (/corporate|conference|summit|seminar|workshop|business|product launch|exhibition|trade fair|award|team-building/i.test(eventType)) {
      labels = { title: 'Organisation / event title', hosts: 'Organisation or host', recipient: 'Participant name, if applicable' };
    }
    Object.entries(labels).forEach(([name, label]) => {
      const target = invitationForm.querySelector(`[data-invitation-label="${name}"]`);
      if (target) target.textContent = label;
    });
  }

  function updateRangeOutputs(root = detailsForm) {
    root.querySelectorAll('[data-range-output]').forEach(output => {
      const input = root.elements[output.dataset.rangeOutput];
      output.value = `${input.value}${input.name === 'overlay' || input.name === 'positionY' ? '%' : ' px'}`;
      output.textContent = output.value;
    });
  }

  function fillImageOptions() {
    imageSelect.replaceChildren(...imageCatalog.map(image => new Option(image.label, image.id)));
  }

  function populateEditor() {
    const style = currentStyle(editingDesignId);
    [...detailsForm.elements].forEach(field => {
      if (!field.name) return;
      if (field.name in invitation) field.value = invitation[field.name] ?? '';
      else if (field.name in style) field.value = style[field.name];
    });
    imageSelect.value = style.background;
    const design = designs.find(item => item.id === editingDesignId);
    document.querySelector('[data-editor-design-description]').textContent =
      design ? designPresentation(design, invitation.eventType).description : '';
    updateRangeOutputs();
  }

  function renderEditorPreview() {
    if (!editingDesignId || !invitation) return;
    liveEditorPreview.innerHTML = renderVisual(invitation, editingDesignId);
  }

  function openEditor(designId) {
    if (!invitation) return;
    editingDesignId = designId;
    editingOriginal = clone(invitation);
    invitation.selectedDesign = designId;
    invitation.designStyle = designId;
    api.setInvitation(invitation);
    renderDesigns();
    populateEditor();
    renderEditorPreview();
    editorDialog.showModal();
  }

  function cancelEditor() {
    if (editingOriginal) {
      invitation = editingOriginal;
      api.setInvitation(invitation);
      syncForm();
      renderDesigns();
    }
    editingOriginal = null;
    editingDesignId = null;
    if (editorDialog.open) editorDialog.close();
  }

  function saveEditor() {
    if (!invitation) return;
    invitation.selectedDesign = editingDesignId;
    api.setInvitation(invitation);
    if (!api.saveState()) return;
    editingOriginal = null;
    editingDesignId = null;
    editorDialog.close();
    api.announce('Invitation changes saved in this browser.');
  }

  function resetEditorDesign() {
    const design = designs.find(item => item.id === editingDesignId);
    if (!design || !invitation) return;
    invitation.designs[design.id] = defaultStyle(design, invitation.eventType);
    populateEditor();
    renderDesigns();
    renderEditorPreview();
  }

  function selectDesign(designId) {
    if (!invitation || !designs.some(item => item.id === designId)) return;
    invitation.selectedDesign = designId;
    invitation.designStyle = designId;
    invitation.designPalette = currentStyle(designId).palette;
    api.setInvitation(invitation);
    api.saveState();
    renderDesigns();
  }

  function updateEditorField(field) {
    if (!invitation || !editingDesignId || !field.name) return;
    const style = currentStyle(editingDesignId);
    if (field.name in invitation) {
      invitation[field.name] = field.value;
      if (field.name === 'message') invitation.aiCopy = '';
    } else if (field.name in style) {
      if (field.name === 'palette') {
        style.palette = field.value;
        const palette = palettes[field.value];
        style.textColor = ['botanical', 'modern'].includes(editingDesignId)
          ? palette?.ink || style.textColor
          : palette?.text || style.textColor;
        detailsForm.elements.textColor.value = style.textColor;
      } else {
        style[field.name] = field.type === 'range' ? Number(field.value) : field.value;
        if (field.name === 'background') style.backgroundCustomized = true;
      }
      invitation.designs[editingDesignId] = normalizeStyle(style, designs.find(item => item.id === editingDesignId), invitation.eventType);
    }
    updateRangeOutputs();
    renderDesigns();
    renderEditorPreview();
    updateShareLink();
  }

  function showFullSize(designId = editingDesignId) {
    if (!invitation || !designId) return;
    fullsizePreview.innerHTML = renderVisual(invitation, designId, 'invitation-card-visual--full');
    fullsizeDialog.showModal();
  }

  function drawCover(context, image, x, y, width, height) {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const sourceWidth = width / scale;
    const sourceHeight = height / scale;
    const sourceX = (image.naturalWidth - sourceWidth) / 2;
    const sourceY = (image.naturalHeight - sourceHeight) / 2;
    context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, x, y, width, height);
  }

  function wrapCanvasText(context, text, maxWidth) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    words.forEach(word => {
      if (context.measureText(word).width > maxWidth) {
        if (line) lines.push(line);
        line = '';
        for (const character of word) {
          if (line && context.measureText(`${line}${character}`).width > maxWidth) {
            lines.push(line);
            line = character;
          } else {
            line += character;
          }
        }
        return;
      }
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
  }

  function measureWrappedHeight(context, text, font, maxWidth, lineHeight) {
    context.font = font;
    return wrapCanvasText(context, text, maxWidth).length * lineHeight;
  }

  function drawWrapped(context, text, x, y, maxWidth, lineHeight, align = 'center') {
    if (!text) return y;
    context.textAlign = align;
    const lines = wrapCanvasText(context, text, maxWidth);
    lines.forEach(line => {
      context.fillText(line, x, y, maxWidth);
      y += lineHeight;
    });
    return y;
  }

  async function loadArtwork(style) {
    const artwork = imageById.get(style.background);
    if (!artwork) throw new Error('The selected invitation artwork is unavailable.');
    const image = new Image();
    image.src = artwork.src;
    if (image.decode) await image.decode();
    else await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('Invitation artwork could not be loaded.'));
    });
    return image;
  }

  async function makeInvitationCanvas(invitationData, designId) {
    await document.fonts.ready;
    const design = designs.find(item => item.id === designId) || designs[0];
    const style = normalizeStyle(invitationData.designs?.[design.id], design, invitationData.eventType);
    const image = await loadArtwork(style);
    const palette = palettes[style.palette];
    if (invitationData.orientation === 'landscape') {
      return makeLandscapeCanvas(invitationData, design, style, image, palette);
    }
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 1680;
    const context = canvas.getContext('2d');
    const modern = design.id === 'modern';
    const photoHeight = modern ? 870 : canvas.height;
    drawCover(context, image, 0, 0, canvas.width, photoHeight);

    if (modern) {
      context.fillStyle = palette.paper;
      context.fillRect(0, photoHeight, canvas.width, canvas.height - photoHeight);
    }

    const overlay = style.overlay / 100;
    context.fillStyle = modern
      ? `rgba(15, 13, 11, ${overlay})`
      : `rgba(18, 14, 12, ${overlay * (design.id === 'botanical' ? 0.75 : 1)})`;
    context.fillRect(0, 0, canvas.width, photoHeight);

    const accent = palette.accent;
    const inset = design.id === 'royal' ? 48 : 34;
    context.strokeStyle = accent;
    context.lineWidth = design.id === 'editorial' ? 3 : 2;
    if (style.decoration !== 'none') {
      context.strokeRect(inset, inset, canvas.width - inset * 2, canvas.height - inset * 2);
      if (style.decoration === 'mandala') {
        context.globalAlpha = 0.78;
        context.beginPath();
        context.arc(canvas.width / 2, 170, 48, 0, Math.PI * 2);
        context.stroke();
        context.beginPath();
        context.arc(canvas.width / 2, 170, 35, 0, Math.PI * 2);
        context.stroke();
        context.globalAlpha = 1;
      } else if (style.decoration === 'geometric') {
        context.beginPath();
        context.moveTo(58, 60);
        context.lineTo(58, canvas.height - 60);
        context.stroke();
      } else if (style.decoration === 'floral') {
        context.font = '58px Georgia, serif';
        context.fillStyle = accent;
        context.textAlign = 'left';
        context.fillText('✦', 65, 110);
        context.textAlign = 'right';
        context.fillText('✦', canvas.width - 65, canvas.height - 75);
      }
    }

    if (design.id === 'botanical') {
      context.fillStyle = `rgba(${palette.paper === '#eff0df' ? '239,240,223' : '247,238,220'}, .88)`;
      context.fillRect(110, 125, canvas.width - 220, canvas.height - 250);
    }

    const textColor = style.textColor;
    const align = style.alignment;
    const x = align === 'left' ? 110 : align === 'right' ? canvas.width - 110 : canvas.width / 2;
    const maxWidth = design.id === 'editorial' ? 760 : 900;
    let y;
    if (modern) y = photoHeight + 115 + (style.positionY - 50) * 2;
    else y = 200 + (style.positionY - 50) * 7;

    const titleFont = `600 ${Math.round(style.headingSize * 1.65)}px ${fonts[style.font]}`;
    const hostsFont = `500 ${Math.round(style.headingSize * 1.2)}px ${fonts[style.font]}`;
    const messageFont = `500 27px ${fonts[style.font]}`;
    const detailFont = `500 23px ${fonts.Montserrat}`;
    const estimatedTextHeight = [
      [invitationData.recipient ? `For ${invitationData.recipient}` : '', `600 23px ${fonts[style.font]}`, 32, 28],
      [invitationData.language === 'hi' ? 'सादर आमंत्रण' : 'AS EVENT WORKS · INVITATION', `600 22px ${fonts[style.font]}`, 30, 38],
      [invitationData.title || invitationData.eventType, titleFont, Math.round(style.headingSize * 1.9), 26],
      [invitationData.hosts, hostsFont, Math.round(style.headingSize * 1.45), 24],
      [invitationData.message, messageFont, 38, 34],
      ...[
        [formatDate(invitationData.date), invitationData.time].filter(Boolean).join(' · '),
        invitationData.venue,
        invitationData.address,
        invitationData.customText,
        invitationData.rsvp ? `RSVP · ${invitationData.rsvp}` : ''
      ].filter(Boolean).map(text => [text, detailFont, 32, 12])
    ].reduce((total, [text, font, lineHeight, gap]) => (
      total + measureWrappedHeight(context, text, font, maxWidth, lineHeight) + gap
    ), 38);
    const verticalScale = Math.min(1, Math.max(.55, (canvas.height - 210 - y) / estimatedTextHeight));
    context.save();
    context.translate(0, y);
    context.scale(1, verticalScale);
    context.translate(0, -y);

    context.fillStyle = accent;
    context.font = `600 23px ${fonts[style.font]}`;
    y = drawWrapped(context, invitationData.recipient ? `For ${invitationData.recipient}` : '', x, y, maxWidth, 32, align) + 28;
    context.fillStyle = design.id === 'botanical' || modern ? palette.ink : accent;
    context.font = `600 22px ${fonts[style.font]}`;
    y = drawWrapped(context, invitationData.language === 'hi' ? 'सादर आमंत्रण' : 'AS EVENT WORKS · INVITATION', x, y, maxWidth, 30, align) + 38;

    context.fillStyle = textColor;
    context.font = titleFont;
    y = drawWrapped(context, invitationData.title || invitationData.eventType, x, y, maxWidth, Math.round(style.headingSize * 1.9), align) + 26;

    context.fillStyle = textColor;
    context.font = hostsFont;
    y = drawWrapped(context, invitationData.hosts, x, y, maxWidth, Math.round(style.headingSize * 1.45), align) + 24;
    context.strokeStyle = accent;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x - 100, y);
    context.lineTo(x + 100, y);
    context.stroke();
    y += 38;

    context.fillStyle = textColor;
    context.font = messageFont;
    y = drawWrapped(context, invitationData.message, x, y, maxWidth, 38, align) + 34;

    const details = [
      [formatDate(invitationData.date), invitationData.time].filter(Boolean).join(' · '),
      invitationData.venue,
      invitationData.address,
      invitationData.customText,
      invitationData.rsvp ? `RSVP · ${invitationData.rsvp}` : ''
    ].filter(Boolean);
    context.font = `500 23px ${fonts.Montserrat}`;
    context.fillStyle = textColor;
    details.forEach((detail, index) => {
      y = drawWrapped(context, detail, x, y, maxWidth, 32, align) + 12;
    });
    context.restore();
    context.fillStyle = design.id === 'botanical' || modern ? palette.ink : accent;
    context.font = `600 20px ${fonts.Montserrat}`;
    context.textAlign = 'center';
    context.fillText('AS EVENT WORKS', canvas.width / 2, canvas.height - 78);
    return canvas;
  }

  function makeLandscapeCanvas(invitationData, design, style, image, palette) {
    const canvas = document.createElement('canvas');
    canvas.width = 1680;
    canvas.height = 1200;
    const context = canvas.getContext('2d');
    const artworkWidth = 650;
    drawCover(context, image, 0, 0, artworkWidth, canvas.height);
    context.fillStyle = palette.paper;
    context.fillRect(artworkWidth, 0, canvas.width - artworkWidth, canvas.height);
    context.fillStyle = `rgba(15, 13, 11, ${style.overlay / 100})`;
    context.fillRect(0, 0, artworkWidth, canvas.height);

    const margin = 72;
    context.strokeStyle = palette.accent;
    context.lineWidth = 2;
    context.strokeRect(margin / 2, margin / 2, canvas.width - margin, canvas.height - margin);
    context.textAlign = style.alignment === 'left' ? 'left' : style.alignment === 'right' ? 'right' : 'center';
    const copyWidth = canvas.width - artworkWidth - margin * 2;
    const x = style.alignment === 'left' ? artworkWidth + margin : style.alignment === 'right' ? canvas.width - margin : artworkWidth + (canvas.width - artworkWidth) / 2;
    let y = 112 + (style.positionY - 50) * 2;
    const landscapeDetails = [
      [formatDate(invitationData.date), invitationData.time].filter(Boolean).join(' · '),
      invitationData.venue,
      invitationData.address,
      invitationData.customText,
      invitationData.rsvp ? `RSVP · ${invitationData.rsvp}` : ''
    ].filter(Boolean);
    const landscapeText = [
      [invitationData.recipient ? `For ${invitationData.recipient}` : '', `italic 25px ${fonts['Cormorant Garamond']}`, 32],
      [invitationData.language === 'hi' ? 'सादर आमंत्रण' : 'AS EVENT WORKS · INVITATION', `600 18px ${fonts.Montserrat}`, 28],
      [invitationData.eventType || '', `600 18px ${fonts.Montserrat}`, 28],
      [invitationData.title || invitationData.eventType, `600 ${Math.round(style.headingSize * 1.35)}px ${fonts[style.font]}`, Math.round(style.headingSize * 1.55)],
      [invitationData.hosts, `500 27px ${fonts[style.font]}`, 34],
      [invitationData.message, `500 20px ${fonts[style.font]}`, 27],
      ...landscapeDetails.map(text => [text, `500 16px ${fonts.Montserrat}`, 23])
    ];
    const estimatedHeight = landscapeText.reduce((total, [text, font, lineHeight]) => (
      total + measureWrappedHeight(context, text, font, copyWidth, lineHeight)
    ), 40) + 44;
    const verticalScale = Math.min(1, Math.max(.58, (canvas.height - 150 - y) / estimatedHeight));
    context.save();
    context.translate(0, y);
    context.scale(1, verticalScale);
    context.translate(0, -y);
    const drawText = (text, font, color, lineHeight) => {
      if (!text) return;
      context.font = font;
      context.fillStyle = color;
      const lines = wrapCanvasText(context, text, copyWidth);
      lines.forEach(line => {
        context.fillText(line, x, y, copyWidth);
        y += lineHeight;
      });
    };

    drawText(invitationData.recipient ? `For ${invitationData.recipient}` : '', `italic 25px ${fonts['Cormorant Garamond']}`, palette.ink, 32);
    drawText(invitationData.language === 'hi' ? 'सादर आमंत्रण' : 'AS EVENT WORKS · INVITATION', `600 18px ${fonts.Montserrat}`, palette.ink, 28);
    drawText(invitationData.eventType || '', `600 18px ${fonts.Montserrat}`, palette.ink, 28, 1);
    drawText(invitationData.title || invitationData.eventType, `600 ${Math.round(style.headingSize * 1.35)}px ${fonts[style.font]}`, palette.ink, Math.round(style.headingSize * 1.55));
    drawText(invitationData.hosts, `500 27px ${fonts[style.font]}`, palette.ink, 34);
    y += 12;
    context.strokeStyle = palette.accent;
    context.beginPath();
    context.moveTo(x - 70, y);
    context.lineTo(x + 70, y);
    context.stroke();
    y += 28;
    drawText(invitationData.message, `500 20px ${fonts[style.font]}`, palette.ink, 27);
    landscapeDetails.forEach(detail => drawText(detail, `500 16px ${fonts.Montserrat}`, palette.ink, 23));
    context.restore();
    context.font = `600 16px ${fonts.Montserrat}`;
    context.fillStyle = palette.ink;
    context.textAlign = 'center';
    context.fillText('AS EVENT WORKS', canvas.width - (canvas.width - artworkWidth) / 2, canvas.height - 58);
    return canvas;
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

  function concatBytes(parts) {
    const size = parts.reduce((total, part) => total + part.length, 0);
    const result = new Uint8Array(size);
    let offset = 0;
    parts.forEach(part => {
      result.set(part, offset);
      offset += part.length;
    });
    return result;
  }

  function ascii(value) {
    return new TextEncoder().encode(value);
  }

  function makePdf(jpegDataUrl, width, height) {
    const binary = atob(jpegDataUrl.slice(jpegDataUrl.indexOf(',') + 1));
    const jpeg = Uint8Array.from(binary, character => character.charCodeAt(0));
    const pageWidth = 500;
    const pageHeight = Math.round(pageWidth * height / width);
    const content = `q ${pageWidth} 0 0 ${pageHeight} 0 0 cm /Im0 Do Q`;
    const objects = [
      ascii('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'),
      ascii('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n'),
      ascii(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`),
      concatBytes([
        ascii(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`),
        jpeg,
        ascii('\nendstream\nendobj\n')
      ]),
      ascii(`5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`)
    ];
    const header = ascii('%PDF-1.4\n%âãÏÓ\n');
    const parts = [header];
    const offsets = [0];
    let length = header.length;
    objects.forEach((object, index) => {
      offsets.push(length);
      parts.push(object);
      length += object.length;
    });
    const xrefOffset = length;
    const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    parts.push(ascii(xref));
    return new Blob([concatBytes(parts)], { type: 'application/pdf' });
  }

  async function downloadDesign(designId, format, button) {
    if (!invitation) return;
    const previousText = button.textContent;
    button.disabled = true;
    button.textContent = 'Preparing…';
    try {
      const canvas = await makeInvitationCanvas(invitation, designId);
      const slug = invitation.eventType.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'event';
      const design = designs.find(item => item.id === designId);
      const presentation = designPresentation(design, invitation.eventType);
      const designSlug = presentation.name
        .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      const filename = `AS_Event_Works_${slug}_Invitation_${designSlug}`;
      if (format === 'pdf') {
        downloadBlob(makePdf(canvas.toDataURL('image/jpeg', 0.95), canvas.width, canvas.height), `${filename}.pdf`);
      } else {
        const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
        const blob = await new Promise((resolve, reject) => canvas.toBlob(result => {
          if (result) resolve(result);
          else reject(new Error('The invitation image could not be created.'));
        }, mime, 0.95));
        downloadBlob(blob, `${filename}.${format}`);
      }
      api.announce(`${presentation.name} downloaded as ${format.toUpperCase()}.`);
    } catch (error) {
      console.error('Invitation export failed.', error);
      api.announce(error.message || 'The invitation could not be exported. Please try again.');
    } finally {
      button.disabled = false;
      button.textContent = previousText;
    }
  }

  function setEventType(eventType, language = invitation?.language || 'en') {
    if (!eventType) {
      invitation = null;
      api.setInvitation(null);
      renderDesigns();
      return;
    }
    const previous = invitation || api.getInvitation();
    const next = makeInvitation(eventType, language, previous);
    setInvitation(next, true);
  }

  function reset() {
    invitation = null;
    editingOriginal = null;
    editingDesignId = null;
    invitationForm.reset();
    showInvitationStep('details');
    detailsForm.reset();
    api.setInvitation(null);
    if (editorDialog.open) editorDialog.close();
    if (fullsizeDialog.open) fullsizeDialog.close();
    renderDesigns();
  }

  function init(handlers) {
    api = handlers;
    fillImageOptions();
    const saved = api.getInvitation();
    const planner = api.getPlannerData();
    const inferredEventType = saved?.eventType || planner.blueprint?.eventType || planner.enquiries?.at(-1)?.eventType || '';
    if (saved || inferredEventType) {
      invitation = makeInvitation(inferredEventType, saved?.language || 'en', saved);
      api.setInvitation(invitation);
      syncForm();
    }
    syncEventTypeFields();
    showInvitationStep('details');
    renderDesigns();

    invitationForm.addEventListener('change', event => {
      if (event.target.name === 'eventType') syncEventTypeFields(event.target.value);
      if (event.target.name === 'language' && invitation) {
        const oldWording = api.makeWording(invitation);
        const autoMessage = !invitation.message || invitation.message === oldWording;
        invitation.language = event.target.value;
        if (autoMessage) invitation.message = api.makeWording(invitation);
        setInvitation(invitation, true);
      }
    });
    invitationNext.addEventListener('click', () => {
      const eventDetails = invitationForm.querySelector('[data-invitation-step="details"]');
      const invalidField = eventDetails.querySelector(':invalid');
      if (invalidField) {
        invalidField.reportValidity();
        return;
      }
      showInvitationStep('design');
    });
    invitationBack.addEventListener('click', () => showInvitationStep('details'));
    invitationForm.addEventListener('submit', event => {
      event.preventDefault();
      if (!invitationForm.querySelector('[data-invitation-step="design"]').hidden) {
        if (!invitationForm.checkValidity()) {
          invitationForm.reportValidity();
          return;
        }
      } else {
        showInvitationStep('design');
        return;
      }
      const data = new FormData(invitationForm);
      const eventType = String(data.get('eventType') || '').trim();
      const language = String(data.get('language') || 'en');
      setEventType(eventType, language);
      if (!invitation) return;
      ['title', 'hosts', 'recipient', 'date', 'time', 'venue', 'address', 'message', 'rsvp']
        .forEach(name => { invitation[name] = String(data.get(name) || '').trim(); });
      if (!invitation.message) invitation.message = api.makeWording({ eventType, language });
      invitation.designStyle = String(data.get('designStyle') || 'royal');
      invitation.selectedDesign = invitation.designStyle;
      invitation.designPalette = String(data.get('designPalette') || 'champagne');
      invitation.orientation = String(data.get('orientation') || 'portrait');
      const selectedStyle = currentStyle(invitation.selectedDesign);
      selectedStyle.palette = invitation.designPalette;
      selectedStyle.textColor = ['botanical', 'modern'].includes(invitation.selectedDesign)
        ? palettes[invitation.designPalette].ink
        : palettes[invitation.designPalette].text;
      invitation.designs[invitation.selectedDesign] = selectedStyle;
      setInvitation(invitation, true);
      api.announce('Four event-aware invitation designs are ready to review.');
    });

    designsElement.addEventListener('click', event => {
      const customize = event.target.closest('[data-customize-design]');
      if (customize) {
        openEditor(customize.dataset.customizeDesign);
        return;
      }
      const download = event.target.closest('[data-download-design]');
      if (download) {
        const format = designsElement.querySelector(`[data-download-format="${download.dataset.downloadDesign}"]`).value;
        downloadDesign(download.dataset.downloadDesign, format, download);
        return;
      }
      const select = event.target.closest('[data-select-design]');
      if (select) selectDesign(select.dataset.selectDesign);
    });
    designsElement.addEventListener('keydown', event => {
      const select = event.target.closest('[data-select-design][role="button"]');
      if (select && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        selectDesign(select.dataset.selectDesign);
      }
    });
    detailsForm.addEventListener('input', event => updateEditorField(event.target));
    detailsForm.addEventListener('change', event => updateEditorField(event.target));
    document.querySelectorAll('[data-editor-cancel]').forEach(button => button.addEventListener('click', cancelEditor));
    document.querySelector('[data-editor-save]').addEventListener('click', saveEditor);
    document.querySelector('[data-reset-design]').addEventListener('click', resetEditorDesign);
    document.querySelector('[data-preview-fullsize]').addEventListener('click', () => showFullSize());
    document.querySelector('[data-fullsize-close]').addEventListener('click', () => fullsizeDialog.close());
    editorDialog.addEventListener('cancel', event => {
      event.preventDefault();
      cancelEditor();
    });
    aiButton.addEventListener('click', async () => {
      if (!invitation) {
        api.announce('Choose an event type first so the wording has event context.');
        return;
      }
      const suggested = await api.requestAiWording(invitation, aiAdvice);
      if (!suggested) return;
      invitation.message = String(suggested).slice(0, 500);
      invitation.aiCopy = invitation.message;
      api.setInvitation(invitation);
      api.saveState();
      renderDesigns();
      if (editorDialog.open) renderEditorPreview();
    });
  }

  window.ASEWInvitationStudio = { init, reset };
})();
