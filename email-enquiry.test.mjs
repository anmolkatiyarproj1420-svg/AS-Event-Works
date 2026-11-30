import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { errorHandler } from './src/middleware/error-handler.js';
import { createEmailSender, createSmtpVerifier } from './src/services/email.service.js';
import { createEnquiryService } from './src/services/enquiry.service.js';
import { createEnquiriesRouter } from './src/routes/enquiries.routes.js';
import { createSmtpDiagnosticRouter } from './src/routes/smtp-diagnostic.routes.js';

const sampleEnquiry = {
  name: 'Maya <&> Rao',
  email: 'maya@example.com',
  phone: '+91 98765 43210',
  eventType: 'Wedding',
  date: '2026-12-10',
  city: 'Pune',
  state: 'Maharashtra',
  destination: 'Koregaon Park',
  guestCount: 120,
  budget: 500000,
  services: ['Venue', 'Catering'],
  package: 'Complete event management',
  specialRequirements: 'Step-free access'
};

async function createTemporaryOutbox(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'asew-enquiry-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return path.join(directory, 'outbox.enc');
}

function createRouteApp(service) {
  const app = express();
  app.use(express.json());
  app.use('/api/enquiries', createEnquiriesRouter(service));
  app.use(errorHandler);
  return app;
}

test('Gmail sender uses the configured account, fixed recipient, Reply-To and escaped HTML', async () => {
  let transportOptions;
  let sentMessage;
  const sender = createEmailSender({
    getConfig: () => ({
      configured: true,
      username: 'owner@gmail.com',
      appPassword: 'local-test-password'
    }),
    createTransport: options => {
      transportOptions = options;
      return {
        sendMail: async message => {
          sentMessage = message;
          return { accepted: ['aseventworks@gmail.com'], messageId: 'provider-message-1' };
        }
      };
    }
  });

  const result = await sender({ ...sampleEnquiry, id: 'enquiry-1', submittedAt: '2026-01-02T03:04:05.000Z' });
  assert.equal(result.providerAccepted, true);
  assert.equal(result.messageId, 'provider-message-1');
  assert.equal(transportOptions.host, 'smtp.gmail.com');
  assert.equal(transportOptions.secure, true);
  assert.equal(sentMessage.from.address, 'owner@gmail.com');
  assert.equal(sentMessage.to, 'aseventworks@gmail.com');
  assert.equal(sentMessage.replyTo, 'maya@example.com');
  assert.match(sentMessage.subject, /enquiry-1/);
  assert.match(sentMessage.html, /&lt;&amp;&gt;/);
  assert.doesNotMatch(sentMessage.html, /Maya <&> Rao/);
  assert.match(sentMessage.text, /Step-free access/);
});

test('SMTP diagnostic verifies the configured transport without sending email', async () => {
  const expectedKey = 'test-only-app-password';
  let transportOptions;
  let verifyCalls = 0;
  let sendMailCalls = 0;
  const verifySmtpConnection = createSmtpVerifier({
    getConfig: () => ({
      configured: true,
      username: 'smtp-test@example.test',
      appPassword: expectedKey
    }),
    createTransport: options => {
      transportOptions = options;
      return {
        verify: async () => {
          verifyCalls += 1;
          return true;
        },
        sendMail: async () => {
          sendMailCalls += 1;
        }
      };
    }
  });

  const status = await verifySmtpConnection();
  assert.deepEqual(status, { configured: true, smtpReachable: true, verified: true });
  assert.equal(transportOptions.host, 'smtp.gmail.com');
  assert.equal(transportOptions.port, 465);
  assert.equal(transportOptions.secure, true);
  assert.equal(verifyCalls, 1);
  assert.equal(sendMailCalls, 0);
});

test('SMTP diagnostic sanitizes verification failures and never returns credentials', async () => {
  const password = 'test-only-secret-password';
  const verifySmtpConnection = createSmtpVerifier({
    getConfig: () => ({
      configured: true,
      username: 'smtp-test@example.test',
      appPassword: password
    }),
    createTransport: () => ({
      verify: async () => {
        throw Object.assign(new Error(`authentication failed: ${password}`), { code: 'EAUTH' });
      }
    })
  });

  const status = await verifySmtpConnection();
  assert.deepEqual(status, {
    configured: true,
    smtpReachable: true,
    errorCode: 'SMTP_AUTH_FAILED',
    verified: false
  });
  assert.equal(JSON.stringify(status).includes(password), false);
  assert.equal(JSON.stringify(status).includes('smtp-test@example.test'), false);
});

test('SMTP diagnostic reports missing configuration without creating a transport', async () => {
  const verifySmtpConnection = createSmtpVerifier({
    getConfig: () => ({ configured: false }),
    createTransport: () => {
      throw new Error('transport must not be created');
    }
  });

  assert.deepEqual(await verifySmtpConnection(), {
    configured: false,
    smtpReachable: false,
    verified: false,
    errorCode: 'SMTP_NOT_CONFIGURED'
  });
});

test('SMTP diagnostic is loopback-only and unavailable when disabled', async () => {
  let verifyCalls = 0;
  const verify = async () => {
    verifyCalls += 1;
    return { configured: true, smtpReachable: true, verified: true };
  };
  const localApp = express();
  localApp.set('trust proxy', 'loopback');
  localApp.use('/api/diagnostics/smtp', createSmtpDiagnosticRouter({ verify, enabled: true }));

  const localStatus = await request(localApp)
    .get('/api/diagnostics/smtp')
    .expect(200);
  assert.deepEqual(localStatus.body, { configured: true, smtpReachable: true, verified: true });
  await request(localApp)
    .get('/api/diagnostics/smtp')
    .set('X-Forwarded-For', '203.0.113.10')
    .expect(404);

  const disabledApp = express();
  disabledApp.use('/api/diagnostics/smtp', createSmtpDiagnosticRouter({ verify, enabled: false }));
  await request(disabledApp).get('/api/diagnostics/smtp').expect(404);
  assert.equal(verifyCalls, 1);
});

test('encrypted enquiry outbox prevents duplicate notifications and hides customer data at rest', async t => {
  const outboxPath = await createTemporaryOutbox(t);
  const key = randomBytes(32);
  let sendCount = 0;
  const service = createEnquiryService({
    outboxPath,
    getKey: () => key,
    isEmailConfigured: () => true,
    sendNotification: async () => {
      sendCount += 1;
      return { providerAccepted: true, messageId: 'accepted-1' };
    }
  });

  const first = await service.submit(sampleEnquiry, 'enquiry-submit-0001');
  const duplicate = await service.submit(sampleEnquiry, 'enquiry-submit-0001');
  const encryptedContents = await readFile(outboxPath, 'utf8');

  assert.equal(first.notificationStatus, 'accepted');
  assert.equal(first.created, true);
  assert.equal(duplicate.notificationStatus, 'accepted');
  assert.equal(duplicate.created, false);
  assert.equal(duplicate.id, first.id);
  assert.equal(sendCount, 1);
  assert.doesNotMatch(encryptedContents, /maya@example\.com|Maya/);
});

test('enquiries remain encrypted and pending until Gmail is configured', async t => {
  const outboxPath = await createTemporaryOutbox(t);
  const key = randomBytes(32);
  let emailConfigured = false;
  let sendCount = 0;
  const service = createEnquiryService({
    outboxPath,
    getKey: () => key,
    isEmailConfigured: () => emailConfigured,
    sendNotification: async () => {
      sendCount += 1;
      return { providerAccepted: true, messageId: 'accepted-after-setup' };
    }
  });

  const pending = await service.submit(sampleEnquiry, 'enquiry-submit-0009');
  assert.equal(pending.notificationStatus, 'pending');
  assert.equal(sendCount, 0);

  emailConfigured = true;
  await service.retryPending();
  const delivered = await service.submit(sampleEnquiry, 'enquiry-submit-0009');
  assert.equal(delivered.notificationStatus, 'accepted');
  assert.equal(sendCount, 1);
});

test('enquiry submission fails explicitly when encrypted storage is not configured', async t => {
  const outboxPath = await createTemporaryOutbox(t);
  const service = createEnquiryService({
    outboxPath,
    getKey: () => null,
    isEmailConfigured: () => true
  });

  await assert.rejects(
    service.submit(sampleEnquiry, 'enquiry-submit-0010'),
    error => error.code === 'ENQUIRY_STORAGE_NOT_CONFIGURED' && error.statusCode === 503
  );
  await assert.rejects(readFile(outboxPath), error => error.code === 'ENOENT');
});

test('temporary SMTP rejection is retried only after the backoff interval', async t => {
  const outboxPath = await createTemporaryOutbox(t);
  const key = randomBytes(32);
  let currentTime = Date.UTC(2026, 0, 1);
  let sendCount = 0;
  const service = createEnquiryService({
    outboxPath,
    getKey: () => key,
    isEmailConfigured: () => true,
    now: () => currentTime,
    sendNotification: async () => {
      sendCount += 1;
      if (sendCount === 1) throw Object.assign(new Error('temporary rejection'), { responseCode: 421 });
      return { providerAccepted: true, messageId: 'accepted-after-retry' };
    }
  });

  const first = await service.submit(sampleEnquiry, 'enquiry-submit-0002');
  await service.submit(sampleEnquiry, 'enquiry-submit-0002');
  assert.equal(first.notificationStatus, 'pending');
  assert.equal(sendCount, 1);

  currentTime += 60_000;
  await service.retryPending();
  const final = await service.submit(sampleEnquiry, 'enquiry-submit-0002');
  assert.equal(final.notificationStatus, 'accepted');
  assert.equal(sendCount, 2);
});

test('uncertain SMTP outcome is retained without an automatic duplicate attempt', async t => {
  const outboxPath = await createTemporaryOutbox(t);
  const key = randomBytes(32);
  let sendCount = 0;
  const service = createEnquiryService({
    outboxPath,
    getKey: () => key,
    isEmailConfigured: () => true,
    sendNotification: async () => {
      sendCount += 1;
      return { providerAccepted: false, messageId: 'unaccepted' };
    }
  });

  const result = await service.submit(sampleEnquiry, 'enquiry-submit-0003');
  const duplicate = await service.submit(sampleEnquiry, 'enquiry-submit-0003');
  assert.equal(result.notificationStatus, 'unknown');
  assert.equal(duplicate.notificationStatus, 'unknown');
  assert.equal(sendCount, 1);
});

test('reusing an idempotency key with changed details is rejected', async t => {
  const outboxPath = await createTemporaryOutbox(t);
  const key = randomBytes(32);
  const service = createEnquiryService({
    outboxPath,
    getKey: () => key,
    isEmailConfigured: () => false
  });

  await service.submit(sampleEnquiry, 'enquiry-submit-0004');
  await assert.rejects(
    service.submit({ ...sampleEnquiry, city: 'Mumbai' }, 'enquiry-submit-0004'),
    error => error.code === 'IDEMPOTENCY_KEY_REUSED' && error.statusCode === 409
  );
});

test('enquiry endpoint distinguishes provider acceptance from pending notification', async () => {
  const acceptedApp = createRouteApp({
    submit: async () => ({
      id: 'enquiry-1',
      created: true,
      notificationStatus: 'accepted',
      messageId: 'provider-message-1',
      submittedAt: '2026-01-02T03:04:05.000Z'
    })
  });
  const accepted = await request(acceptedApp)
    .post('/api/enquiries')
    .set('Idempotency-Key', 'enquiry-submit-0005')
    .send(sampleEnquiry)
    .expect(201);
  assert.equal(accepted.body.success, true);
  assert.equal(accepted.body.notification.provider, 'gmail_smtp');
  assert.match(accepted.body.message, /Inbox receipt has not been independently confirmed/);

  const pendingApp = createRouteApp({
    submit: async () => ({
      id: 'enquiry-2',
      created: true,
      notificationStatus: 'pending',
      messageId: null,
      submittedAt: '2026-01-02T03:04:05.000Z'
    })
  });
  const pending = await request(pendingApp)
    .post('/api/enquiries')
    .set('Idempotency-Key', 'enquiry-submit-0006')
    .send(sampleEnquiry)
    .expect(202);
  assert.equal(pending.body.success, false);
  assert.equal(pending.body.enquiry.saved, true);
  assert.equal(pending.body.notification.status, 'pending');
});

test('enquiry endpoint rejects invalid fields and missing idempotency keys', async () => {
  let calls = 0;
  const app = createRouteApp({
    submit: async () => {
      calls += 1;
      return {};
    }
  });

  await request(app)
    .post('/api/enquiries')
    .send(sampleEnquiry)
    .expect(400);
  await request(app)
    .post('/api/enquiries')
    .set('Idempotency-Key', 'enquiry-submit-0007')
    .send({ ...sampleEnquiry, guestCount: '120' })
    .expect(400);
  await request(app)
    .post('/api/enquiries')
    .set('Idempotency-Key', 'enquiry-submit-0008')
    .send({ ...sampleEnquiry, email: 'bad\r\naddress@example.com' })
    .expect(400);
  assert.equal(calls, 0);
});
