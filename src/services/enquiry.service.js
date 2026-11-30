import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getEnquiryQueueEncryptionKey } from '../config/env.js';
import { getEmailStatus, sendEnquiryNotification } from './email.service.js';

const DEFAULT_OUTBOX_PATH = fileURLToPath(new URL('../../data/enquiry-outbox.enc', import.meta.url));
const MAX_OUTBOX_RECORDS = 10_000;
const MAX_DELIVERY_ATTEMPTS = 3;
const RETRY_DELAYS_MS = [60_000, 300_000, 900_000];

export class EnquiryServiceError extends Error {
  constructor(statusCode, code, publicMessage) {
    super(publicMessage);
    this.name = 'EnquiryServiceError';
    this.provider = 'enquiry';
    this.statusCode = statusCode;
    this.code = code;
    this.publicMessage = publicMessage;
  }
}

function encryptRecords(records, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(records), 'utf8'),
    cipher.final()
  ]);
  return `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${encrypted.toString('base64')}`;
}

function decryptRecords(contents, key) {
  const [version, encodedIv, encodedTag, encodedData, extra] = contents.trim().split(':');
  if (version !== 'v1' || !encodedIv || !encodedTag || !encodedData || extra) {
    throw new Error('Invalid encrypted outbox format.');
  }
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(encodedIv, 'base64'));
  decipher.setAuthTag(Buffer.from(encodedTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encodedData, 'base64')),
    decipher.final()
  ]);
  const records = JSON.parse(decrypted.toString('utf8'));
  if (!Array.isArray(records)) throw new Error('Invalid encrypted outbox contents.');
  return records;
}

function notificationResult(record, created) {
  return {
    id: record.id,
    created,
    notificationStatus: record.notificationStatus,
    messageId: record.messageId,
    submittedAt: record.enquiry.submittedAt,
    retryAt: record.retryAt,
    errorCode: record.errorCode
  };
}

function classifyDeliveryFailure(error, attempts, now) {
  const responseCode = Number(error?.responseCode);
  if (responseCode >= 400 && responseCode < 500 && attempts < MAX_DELIVERY_ATTEMPTS) {
    return {
      notificationStatus: 'pending',
      retryAt: new Date(now + RETRY_DELAYS_MS[Math.min(attempts - 1, RETRY_DELAYS_MS.length - 1)]).toISOString(),
      errorCode: 'SMTP_TEMPORARILY_REJECTED'
    };
  }
  if (responseCode >= 400 && responseCode < 500) {
    return { notificationStatus: 'failed', retryAt: null, errorCode: 'SMTP_RETRY_LIMIT_REACHED' };
  }
  if (responseCode >= 500 && responseCode < 600) {
    return { notificationStatus: 'failed', retryAt: null, errorCode: 'SMTP_PERMANENTLY_REJECTED' };
  }
  return { notificationStatus: 'unknown', retryAt: null, errorCode: 'SMTP_DELIVERY_UNKNOWN' };
}

export function getEnquiryQueueStatus() {
  const configured = Boolean(getEnquiryQueueEncryptionKey());
  return {
    configured,
    missingConfiguration: configured ? [] : ['ENQUIRY_QUEUE_ENCRYPTION_KEY']
  };
}

export function createEnquiryService({
  outboxPath = DEFAULT_OUTBOX_PATH,
  getKey = getEnquiryQueueEncryptionKey,
  isEmailConfigured = () => getEmailStatus().configured,
  sendNotification = sendEnquiryNotification,
  now = () => Date.now()
} = {}) {
  let operationQueue = Promise.resolve();

  function serialize(operation) {
    const result = operationQueue.then(operation, operation);
    operationQueue = result.then(() => undefined, () => undefined);
    return result;
  }

  async function readOutbox(key) {
    let contents;
    try {
      contents = await readFile(outboxPath, 'utf8');
    } catch (error) {
      if (error?.code === 'ENOENT') return [];
      throw new EnquiryServiceError(
        503,
        'ENQUIRY_STORAGE_UNAVAILABLE',
        'The enquiry could not be securely saved. Please contact AS Event Works directly.'
      );
    }

    try {
      return decryptRecords(contents, key);
    } catch {
      throw new EnquiryServiceError(
        503,
        'ENQUIRY_STORAGE_UNAVAILABLE',
        'The encrypted enquiry store could not be opened. Please contact AS Event Works directly.'
      );
    }
  }

  async function writeOutbox(records, key) {
    const temporaryPath = `${outboxPath}.${randomUUID()}.tmp`;
    try {
      await mkdir(path.dirname(outboxPath), { recursive: true, mode: 0o700 });
      await writeFile(temporaryPath, encryptRecords(records, key), { flag: 'wx', mode: 0o600 });
      await rename(temporaryPath, outboxPath);
    } catch {
      try {
        await unlink(temporaryPath);
      } catch {
        // The temporary file may not have been created or may have been renamed.
      }
      throw new EnquiryServiceError(
        503,
        'ENQUIRY_STORAGE_UNAVAILABLE',
        'The enquiry could not be securely saved. Please contact AS Event Works directly.'
      );
    }
  }

  async function deliverRecord(records, record, key, created) {
    if (!isEmailConfigured()) return notificationResult(record, created);

    const attemptTime = now();
    record.notificationStatus = 'sending';
    record.attempts += 1;
    record.retryAt = null;
    await writeOutbox(records, key);

    try {
      const result = await sendNotification({
        ...record.enquiry,
        id: record.id
      });
      if (result?.providerAccepted !== true) {
        throw Object.assign(new Error('The SMTP provider did not confirm recipient acceptance.'), {
          code: 'SMTP_RECIPIENT_NOT_ACCEPTED'
        });
      }
      record.notificationStatus = 'accepted';
      record.messageId = result.messageId;
      record.errorCode = null;
      record.acceptedAt = new Date(now()).toISOString();
    } catch (error) {
      const failure = classifyDeliveryFailure(error, record.attempts, attemptTime);
      record.notificationStatus = failure.notificationStatus;
      record.retryAt = failure.retryAt;
      record.errorCode = failure.errorCode;
      console.warn('Enquiry notification was not confirmed.', {
        status: failure.notificationStatus,
        code: failure.errorCode,
        providerStatus: Number.isInteger(Number(error?.responseCode))
          ? Number(error.responseCode)
          : undefined
      });
    }

    await writeOutbox(records, key);
    return notificationResult(record, created);
  }

  async function submit(enquiry, idempotencyKey) {
    return serialize(async () => {
      const key = getKey();
      if (!key) {
        throw new EnquiryServiceError(
          503,
          'ENQUIRY_STORAGE_NOT_CONFIGURED',
          'Secure enquiry storage is not configured. Please contact AS Event Works directly.'
        );
      }

      const records = await readOutbox(key);
      const payloadHash = createHash('sha256').update(JSON.stringify(enquiry)).digest('hex');
      let record = records.find(item => item.idempotencyKey === idempotencyKey);
      let created = false;

      if (record && record.payloadHash !== payloadHash) {
        throw new EnquiryServiceError(
          409,
          'IDEMPOTENCY_KEY_REUSED',
          'This submission reference was already used for different enquiry details.'
        );
      }

      if (!record) {
        if (records.length >= MAX_OUTBOX_RECORDS) {
          throw new EnquiryServiceError(
            503,
            'ENQUIRY_STORAGE_FULL',
            'Secure enquiry storage is temporarily full. Please contact AS Event Works directly.'
          );
        }
        const submittedAt = new Date(now()).toISOString();
        record = {
          id: randomUUID(),
          idempotencyKey,
          payloadHash,
          enquiry: { ...enquiry, submittedAt },
          notificationStatus: 'pending',
          attempts: 0,
          messageId: null,
          retryAt: null,
          errorCode: null
        };
        records.push(record);
        created = true;
        await writeOutbox(records, key);
      } else if (record.notificationStatus === 'sending') {
        record.notificationStatus = 'unknown';
        record.retryAt = null;
        record.errorCode = 'SMTP_DELIVERY_UNKNOWN';
        await writeOutbox(records, key);
      }

      if (record.notificationStatus !== 'pending') {
        return notificationResult(record, created);
      }
      if (record.retryAt && Date.parse(record.retryAt) > now()) {
        return notificationResult(record, created);
      }

      return deliverRecord(records, record, key, created);
    });
  }

  async function retryPending() {
    if (!isEmailConfigured()) return;

    return serialize(async () => {
      const key = getKey();
      if (!key) return;
      const records = await readOutbox(key);
      const currentTime = now();
      let changed = false;

      for (const record of records) {
        if (record.notificationStatus === 'sending') {
          record.notificationStatus = 'unknown';
          record.retryAt = null;
          record.errorCode = 'SMTP_DELIVERY_UNKNOWN';
          changed = true;
          continue;
        }
        if (
          record.notificationStatus !== 'pending'
          || record.attempts >= MAX_DELIVERY_ATTEMPTS
          || (record.retryAt && Date.parse(record.retryAt) > currentTime)
        ) continue;

        await deliverRecord(records, record, key, false);
        return;
      }

      if (changed) await writeOutbox(records, key);
    });
  }

  return { submit, retryPending };
}

export const enquiryService = createEnquiryService();

export function startPendingNotificationRetryWorker() {
  if (!getEmailStatus().configured || !getEnquiryQueueStatus().configured) return null;

  const run = () => {
    enquiryService.retryPending().catch(error => {
      console.error('Pending enquiry notification processing failed.', {
        code: error?.code || 'ENQUIRY_RETRY_FAILED'
      });
    });
  };
  run();
  const timer = setInterval(run, 60_000);
  timer.unref();
  return timer;
}
