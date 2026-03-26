/**
 * MSG91 Email Service Utility
 * 
 * Sends transactional emails using MSG91's Email API.
 * API Documentation: https://docs.msg91.com/email/send-email
 * 
 * Required environment variables:
 * - MSG91_AUTH_KEY: Your MSG91 authkey from the dashboard
 * - MSG91_EMAIL_FROM: Verified sender email address
 * - MSG91_EMAIL_FROM_NAME: Sender display name (optional)
 */

const MSG91_API_URL = 'https://control.msg91.com/api/v5/email/send';

/**
 * Send an email using MSG91 API
 * 
 * @param {Object} options - Email options
 * @param {string} options.to - Recipient email address
 * @param {string} options.subject - Email subject
 * @param {string} options.html - HTML content of the email
 * @param {string} [options.from] - Sender email (defaults to MSG91_EMAIL_FROM)
 * @param {string} [options.fromName] - Sender name (defaults to MSG91_EMAIL_FROM_NAME)
 * @returns {Promise<Object>} - API response
 */
async function sendEmail({ to, subject, html, from, fromName }) {
    const authKey = process.env.MSG91_AUTH_KEY;
    const senderEmail = from || process.env.MSG91_EMAIL_FROM;
    const senderName = fromName || process.env.MSG91_EMAIL_FROM_NAME || 'E-commerce Store';

    if (!authKey) {
        console.error('MSG91_AUTH_KEY environment variable is not set');
        throw new Error('Email service not configured');
    }

    if (!senderEmail) {
        console.error('MSG91_EMAIL_FROM environment variable is not set');
        throw new Error('Email sender not configured');
    }

    const payload = {
        recipients: [
            {
                to: [{ email: to }]
            }
        ],
        from: {
            email: senderEmail,
            name: senderName
        },
        domain: senderEmail.split('@')[1],
        subject: subject,
        content: [
            {
                type: 'text/html',
                value: html
            }
        ]
    };

    try {
        const response = await fetch(MSG91_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'authkey': authKey
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok) {
            console.error('MSG91 API Error:', data);
            throw new Error(data.message || 'Failed to send email');
        }

        console.log('Email sent successfully via MSG91:', data);
        return data;
    } catch (error) {
        console.error('Error sending email via MSG91:', error.message);
        throw error;
    }
}

module.exports = { sendEmail };
