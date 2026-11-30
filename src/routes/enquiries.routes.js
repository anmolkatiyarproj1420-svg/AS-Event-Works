import { Router } from 'express';
import { getEmailStatus } from '../services/email.service.js';
import { enquiryService } from '../services/enquiry.service.js';

const allowedFields = new Set([
  'name',
  'email',
  'phone',
  'eventType',
  'date',
  'city',
  'state',
  'destination',
  'guestCount',
  'budget',
  'services',
  'package',
  'specialRequirements'
]);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value, maxLength) {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim();
  return cleaned.length <= maxLength ? cleaned : null;
}

function validDate(value) {
  if (value === '') return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validateEnquiry(body) {
  if (!isPlainObject(body)) return { error: 'Send an enquiry details object.' };
  if (Object.keys(body).some(key => !allowedFields.has(key))) {
    return { error: 'The enquiry contains unsupported fields.' };
  }

  const name = text(body.name, 120);
  const email = body.email === undefined ? '' : text(body.email, 254);
  const phone = body.phone === undefined ? '' : text(body.phone, 40);
  const eventType = text(body.eventType, 100);
  const date = body.date === undefined ? '' : text(body.date, 10);
  const city = text(body.city, 120);
  const state = text(body.state, 100);
  const destination = body.destination === undefined ? '' : text(body.destination, 160);
  const plan = body.package === undefined ? 'Help me decide' : text(body.package, 100);
  const specialRequirements = body.specialRequirements === undefined
    ? ''
    : text(body.specialRequirements, 1200);

  if ([name, email, phone, eventType, date, city, state, destination, plan, specialRequirements].includes(null)) {
    return { error: 'One or more enquiry fields have an invalid type or exceed the allowed length.' };
  }
  if (!name || !eventType || !city || !state) {
    return { error: 'Name, event type, city and state are required.' };
  }
  if (!email && !phone) return { error: 'Provide a valid email address or phone number.' };
  if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || /[\r\n]/.test(email))) {
    return { error: 'Email address is invalid.' };
  }
  if (phone) {
    const digits = phone.replace(/\D/g, '');
    if (!/^[+0-9().\-\s]+$/.test(phone) || digits.length < 7 || digits.length > 15) {
      return { error: 'Phone number is invalid.' };
    }
  }
  if (!validDate(date)) return { error: 'Event date must use YYYY-MM-DD format.' };

  const guestCount = body.guestCount === undefined || body.guestCount === null || body.guestCount === ''
    ? null
    : body.guestCount;
  if (guestCount !== null && (!Number.isSafeInteger(guestCount) || guestCount < 1 || guestCount > 100_000)) {
    return { error: 'Guest count must be a whole number between 1 and 100000.' };
  }

  const budget = body.budget === undefined || body.budget === null || body.budget === ''
    ? null
    : body.budget;
  if (budget !== null && (!Number.isSafeInteger(budget) || budget < 0 || budget > 10_000_000_000)) {
    return { error: 'Budget must be a non-negative whole-rupee amount.' };
  }

  if (body.services !== undefined && !Array.isArray(body.services)) {
    return { error: 'Required services must be a list.' };
  }
  if ((body.services || []).length > 20) {
    return { error: 'Choose no more than 20 required services.' };
  }
  const services = (body.services || []).map(service => text(service, 100));
  if (services.some(service => service === null)) {
    return { error: 'Each required service must be a string of 100 characters or fewer.' };
  }

  return {
    value: {
      name,
      email,
      phone,
      eventType,
      date,
      city,
      state,
      destination,
      guestCount,
      budget,
      services: [...new Set(services.filter(Boolean))].slice(0, 20),
      package: plan,
      specialRequirements
    }
  };
}

function responseMessage(notificationStatus, emailConfigured) {
  if (notificationStatus === 'accepted') {
    return 'Gmail accepted the notification for delivery. Inbox receipt has not been independently confirmed.';
  }
  if (notificationStatus === 'unknown') {
    return 'Your enquiry was saved, but email acceptance could not be confirmed. Please do not submit it again; contact AS Event Works directly.';
  }
  if (notificationStatus === 'failed') {
    return 'Your enquiry was saved, but Gmail rejected the notification. Please contact AS Event Works directly with your enquiry reference.';
  }
  return emailConfigured
    ? 'Your enquiry was securely saved, but its email notification is pending. Please do not submit it again.'
    : 'Your enquiry was securely saved, but email notification is not configured on the server yet.';
}

export function createEnquiriesRouter(service = enquiryService) {
  const router = Router();

  router.post('/', async (request, response, next) => {
    const validated = validateEnquiry(request.body);
    if (validated.error) {
      response.status(400).json({ success: false, code: 'INVALID_ENQUIRY', error: validated.error });
      return;
    }

    const idempotencyKey = request.get('idempotency-key') || '';
    if (!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) {
      response.status(400).json({
        success: false,
        code: 'IDEMPOTENCY_KEY_REQUIRED',
        error: 'Send a valid Idempotency-Key so retries cannot create duplicate notifications.'
      });
      return;
    }

    try {
      const result = await service.submit(validated.value, idempotencyKey);
      const accepted = result.notificationStatus === 'accepted';
      response.status(accepted ? (result.created ? 201 : 200) : 202).json({
        success: accepted,
        enquiry: { id: result.id, saved: true, submittedAt: result.submittedAt },
        notification: {
          provider: accepted ? 'gmail_smtp' : null,
          status: result.notificationStatus,
          messageId: accepted ? result.messageId : null
        },
        message: responseMessage(result.notificationStatus, getEmailStatus().configured)
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

export { validateEnquiry };
