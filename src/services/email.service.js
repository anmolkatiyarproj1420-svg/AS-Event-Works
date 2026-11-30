import nodemailer from 'nodemailer';
import {
  ENQUIRY_EMAIL_RECIPIENT,
  getGmailSmtpConfig
} from '../config/env.js';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function display(value) {
  return value === null || value === undefined || value === '' ? 'Not provided' : String(value);
}

function formatBudget(value) {
  if (value === null || value === undefined) return 'Not provided';
  return `₹${new Intl.NumberFormat('en-IN').format(value)}`;
}

function renderEnquiryHtml(enquiry) {
  const rows = [
    ['Enquiry ID', enquiry.id],
    ['Customer name', enquiry.name],
    ['Customer email', enquiry.email],
    ['Customer phone', enquiry.phone],
    ['Event type', enquiry.eventType],
    ['Event date', enquiry.date],
    ['City', enquiry.city],
    ['State / Union Territory', enquiry.state],
    ['Guest count', enquiry.guestCount],
    ['Budget', formatBudget(enquiry.budget)],
    ['Planning preference', enquiry.package],
    ['Required services', enquiry.services.length ? enquiry.services.join(', ') : 'Not specified'],
    ['Special requirements', enquiry.specialRequirements],
    ['Submitted at', enquiry.submittedAt]
  ];

  const details = rows.map(([label, value]) => `
    <tr>
      <th align="left" style="padding:12px 14px;border-bottom:1px solid #e8dfce;color:#55451f;font-size:13px;width:34%;">${escapeHtml(label)}</th>
      <td style="padding:12px 14px;border-bottom:1px solid #e8dfce;color:#171717;font-size:14px;white-space:pre-wrap;">${escapeHtml(display(value))}</td>
    </tr>`).join('');

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#f4f1eb;font-family:Arial,sans-serif;color:#171717;">
    <div style="max-width:680px;margin:28px auto;background:#ffffff;border:1px solid #e5dcc9;">
      <header style="padding:26px 30px;background:#111111;border-bottom:4px solid #c9a84c;">
        <p style="margin:0;color:#e3c66e;font-size:12px;letter-spacing:2px;text-transform:uppercase;">AS Event Works</p>
        <h1 style="margin:10px 0 0;color:#ffffff;font-size:24px;">New event enquiry</h1>
      </header>
      <main style="padding:24px 30px;">
        <p style="margin:0 0 18px;color:#444;font-size:14px;">A customer submitted an event enquiry through the website.</p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border:1px solid #e8dfce;">
          <tbody>${details}
          </tbody>
        </table>
        <p style="margin:20px 0 0;color:#6b6251;font-size:12px;">This notification confirms submission to the website. It does not represent a booking or confirmed vendor availability.</p>
      </main>
    </div>
  </body>
</html>`;
}

function renderEnquiryText(enquiry) {
  return [
    'AS Event Works — New event enquiry',
    `Enquiry ID: ${enquiry.id}`,
    `Customer name: ${display(enquiry.name)}`,
    `Customer email: ${display(enquiry.email)}`,
    `Customer phone: ${display(enquiry.phone)}`,
    `Event type: ${display(enquiry.eventType)}`,
    `Event date: ${display(enquiry.date)}`,
    `City: ${display(enquiry.city)}`,
    `State / Union Territory: ${display(enquiry.state)}`,
    `Guest count: ${display(enquiry.guestCount)}`,
    `Budget: ${formatBudget(enquiry.budget)}`,
    `Planning preference: ${display(enquiry.package)}`,
    `Required services: ${enquiry.services.length ? enquiry.services.join(', ') : 'Not specified'}`,
    `Special requirements: ${display(enquiry.specialRequirements)}`,
    `Submitted at: ${enquiry.submittedAt}`
  ].join('\n');
}

export function getEmailStatus() {
  const config = getGmailSmtpConfig();
  const missingConfiguration = [];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.username)) {
    missingConfiguration.push('GMAIL_SMTP_USER');
  }
  if (
    config.appPassword.length < 12
    || ['your_gmail_app_password', 'replace_me'].includes(config.appPassword.toLowerCase())
  ) {
    missingConfiguration.push('GMAIL_SMTP_APP_PASSWORD');
  }

  return {
    provider: 'gmail_smtp',
    recipient: ENQUIRY_EMAIL_RECIPIENT,
    configured: config.configured,
    missingConfiguration
  };
}

function getSmtpTransportOptions(config) {
  return {
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    auth: {
      user: config.username,
      pass: config.appPassword
    }
  };
}

function getSafeSmtpVerificationError(error) {
  if (error?.code === 'EAUTH') {
    return { smtpReachable: true, errorCode: 'SMTP_AUTH_FAILED' };
  }
  if (['ECONNECTION', 'ESOCKET', 'ETIMEDOUT', 'ENOTFOUND', 'EDNS'].includes(error?.code)) {
    return { smtpReachable: false, errorCode: 'SMTP_CONNECTION_FAILED' };
  }
  return { smtpReachable: false, errorCode: 'SMTP_VERIFY_FAILED' };
}

export function createSmtpVerifier({
  createTransport = options => nodemailer.createTransport(options),
  getConfig = getGmailSmtpConfig
} = {}) {
  return async function verifySmtpConnection() {
    const config = getConfig();
    if (!config.configured) {
      return {
        configured: false,
        smtpReachable: false,
        verified: false,
        errorCode: 'SMTP_NOT_CONFIGURED'
      };
    }

    try {
      const transport = createTransport(getSmtpTransportOptions(config));
      await transport.verify();
      return { configured: true, smtpReachable: true, verified: true };
    } catch (error) {
      return {
        configured: true,
        ...getSafeSmtpVerificationError(error),
        verified: false
      };
    }
  };
}

export const verifySmtpConnection = createSmtpVerifier();

export function createEmailSender({
  createTransport = options => nodemailer.createTransport(options),
  getConfig = getGmailSmtpConfig
} = {}) {
  let transport;

  return async function sendEnquiryEmail(enquiry) {
    const config = getConfig();
    if (!config.configured) {
      const error = new Error('Gmail SMTP is not configured.');
      error.code = 'EMAIL_NOT_CONFIGURED';
      throw error;
    }

    if (!transport) {
      transport = createTransport(getSmtpTransportOptions(config));
    }

    const message = {
      from: { name: 'AS Event Works', address: config.username },
      to: ENQUIRY_EMAIL_RECIPIENT,
      subject: `New event enquiry ${enquiry.id}`,
      text: renderEnquiryText(enquiry),
      html: renderEnquiryHtml(enquiry)
    };
    if (enquiry.email) message.replyTo = enquiry.email;

    const result = await transport.sendMail(message);
    const accepted = Array.isArray(result.accepted)
      && result.accepted.some(address => String(address).toLowerCase() === ENQUIRY_EMAIL_RECIPIENT);
    if (!accepted) {
      const error = new Error('The SMTP provider did not accept the notification recipient.');
      error.code = 'SMTP_RECIPIENT_NOT_ACCEPTED';
      error.responseCode = result.responseCode;
      throw error;
    }

    return {
      providerAccepted: true,
      messageId: typeof result.messageId === 'string' ? result.messageId : null
    };
  };
}

export const sendEnquiryNotification = createEmailSender();
