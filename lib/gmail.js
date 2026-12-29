'use strict';

(function () {
  const GMAIL_SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
  const GMAIL_PROFILE_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/profile';
  const USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';
  const SCOPES = [
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/userinfo.email',
  ];

  function isManifestOAuthConfigured() {
    const manifest = chrome.runtime.getManifest();
    const clientId = manifest.oauth2?.client_id || '';
    return Boolean(clientId && !clientId.startsWith('YOUR_GOOGLE_OAUTH_CLIENT_ID'));
  }

  function getChromeAuthToken(interactive) {
    return new Promise((resolve, reject) => {
      chrome.identity.getAuthToken({ interactive }, (token) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve(token || '');
      });
    });
  }

  function removeChromeAuthToken(token) {
    return new Promise((resolve) => {
      if (!token) {
        resolve();
        return;
      }
      chrome.identity.removeCachedAuthToken({ token }, () => resolve());
    });
  }

  async function launchCustomOAuthFlow(clientId, interactive) {
    const cached = await globalThis.AutoMailStorage.getWebAuthToken();
    if (cached) return cached;
    if (!interactive) return '';

    const redirectUri = chrome.identity.getRedirectURL();
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'token');
    authUrl.searchParams.set('scope', SCOPES.join(' '));
    authUrl.searchParams.set('include_granted_scopes', 'true');
    authUrl.searchParams.set('prompt', 'consent');

    const responseUrl = await new Promise((resolve, reject) => {
      chrome.identity.launchWebAuthFlow(
        { url: authUrl.toString(), interactive: true },
        (callbackUrl) => {
          if (chrome.runtime.lastError) {
            const msg = chrome.runtime.lastError.message || 'OAuth flow failed.';
            reject(
              new Error(
                `${msg} Ensure your Google OAuth Client ID is a "Web application" type with Authorized Redirect URI: ${redirectUri}`,
              ),
            );
            return;
          }
          resolve(callbackUrl || '');
        },
      );
    });

    if (!responseUrl) {
      throw new Error('Google sign-in was cancelled.');
    }

    const hashParams = new URLSearchParams(responseUrl.split('#')[1] || '');
    const error = hashParams.get('error');
    if (error) {
      throw new Error(`Google OAuth error: ${error}`);
    }
    const accessToken = hashParams.get('access_token');
    const expiresIn = hashParams.get('expires_in');
    if (!accessToken) {
      throw new Error('Google sign-in did not return an access token.');
    }

    await globalThis.AutoMailStorage.setWebAuthToken(accessToken, expiresIn);
    return accessToken;
  }

  async function getAccessToken(interactive = true) {
    const settings = await globalThis.AutoMailStorage.getSettings();
    const customClientId = settings.oauthClientId;

    if (customClientId) {
      return launchCustomOAuthFlow(customClientId, interactive);
    }

    if (!isManifestOAuthConfigured()) {
      if (!interactive) return '';
      throw new Error(
        'Google OAuth Client ID is not configured yet. Open Settings to enter your OAuth Client ID or update manifest.json.',
      );
    }

    const cachedWebToken = await globalThis.AutoMailStorage.getWebAuthToken();
    if (cachedWebToken) return cachedWebToken;

    try {
      return await getChromeAuthToken(interactive);
    } catch (error) {
      const msg = String(error?.message || '');
      const manifestClientId = chrome.runtime.getManifest().oauth2?.client_id || '';
      // If the OAuth client ID was created as a "Web application" rather than "Chrome Extension",
      // chrome.identity.getAuthToken rejects it; fall back to launchWebAuthFlow with the same client ID.
      if (
        interactive &&
        manifestClientId &&
        /bad client id|invalid.*client|custom client id|oauth2 request failed/i.test(msg)
      ) {
        return launchCustomOAuthFlow(manifestClientId, true);
      }
      throw error;
    }
  }

  async function fetchSenderProfile(token) {
    if (!token) return null;

    // Prefer userinfo for email + name, fall back to Gmail profile endpoint.
    const userRes = await fetch(USERINFO_URL, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (userRes.ok) {
      const userData = await userRes.json();
      if (userData.email) {
        const info = { email: userData.email, name: userData.name || '' };
        await globalThis.AutoMailStorage.setSenderInfo(info);
        return info;
      }
    }

    const gmailRes = await fetch(GMAIL_PROFILE_URL, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (gmailRes.ok) {
      const profile = await gmailRes.json();
      if (profile.emailAddress) {
        const info = { email: profile.emailAddress, name: '' };
        await globalThis.AutoMailStorage.setSenderInfo(info);
        return info;
      }
    }

    if (userRes.status === 401 || gmailRes.status === 401) {
      await invalidateToken(token);
      throw new Error('Google session expired. Please reconnect Gmail.');
    }

    return null;
  }

  async function invalidateToken(token) {
    await globalThis.AutoMailStorage.setWebAuthToken(null, 0);
    await removeChromeAuthToken(token);
  }

  async function connectGmail() {
    const token = await getAccessToken(true);
    if (!token) throw new Error('Could not obtain Google access token.');
    const profile = await fetchSenderProfile(token);
    return { token, profile };
  }

  async function disconnectGmail() {
    try {
      const token = await getAccessToken(false);
      if (token) await invalidateToken(token);
    } catch (_err) {
      await globalThis.AutoMailStorage.setWebAuthToken(null, 0);
    }
    await globalThis.AutoMailStorage.setSenderInfo(null);
  }

  function encodeHeaderUtf8(text) {
    const str = String(text || '');
    if (/^[\x20-\x7E]*$/.test(str)) return str;
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    return `=?UTF-8?B?${btoa(binary)}?=`;
  }

  function wrapBase64(base64Str, lineLength = 76) {
    const clean = String(base64Str || '').replace(/\s+/g, '');
    const lines = [];
    for (let i = 0; i < clean.length; i += lineLength) {
      lines.push(clean.slice(i, i + lineLength));
    }
    return lines.join('\r\n');
  }

  function utf8ToBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function sanitizeFilename(name) {
    return String(name || 'resume.pdf').replace(/["\r\n]/g, '_');
  }

  function buildRawMimeEmail({ from, to, subject, body, attachment }) {
    const boundary = `----=_AutoMail_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const safeSubject = encodeHeaderUtf8(subject);
    const headers = [];

    if (from) headers.push(`From: ${from}`);
    headers.push(`To: ${to}`);
    headers.push(`Subject: ${safeSubject}`);
    headers.push('MIME-Version: 1.0');

    if (attachment && attachment.dataBase64) {
      const safeName = sanitizeFilename(attachment.name);
      const mimeType = attachment.mimeType || 'application/octet-stream';
      headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
      const parts = [
        headers.join('\r\n'),
        '',
        `--${boundary}`,
        'Content-Type: text/plain; charset="UTF-8"',
        'Content-Transfer-Encoding: 8bit',
        '',
        body,
        '',
        `--${boundary}`,
        `Content-Type: ${mimeType}; name="${safeName}"`,
        `Content-Disposition: attachment; filename="${safeName}"`,
        'Content-Transfer-Encoding: base64',
        '',
        wrapBase64(attachment.dataBase64),
        `--${boundary}--`,
        '',
      ];
      return utf8ToBase64Url(parts.join('\r\n'));
    }

    headers.push('Content-Type: text/plain; charset="UTF-8"');
    headers.push('Content-Transfer-Encoding: 8bit');
    return utf8ToBase64Url(`${headers.join('\r\n')}\r\n\r\n${body}`);
  }

  async function sendEmail({ from, to, subject, body, attachment }) {
    let token = await getAccessToken(true);
    if (!token) {
      throw new Error('Please connect your Google account first.');
    }

    const raw = buildRawMimeEmail({ from, to, subject, body, attachment });

    const attemptSend = async (authToken) =>
      fetch(GMAIL_SEND_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw }),
      });

    let response = await attemptSend(token);
    if (response.status === 401) {
      await invalidateToken(token);
      token = await getAccessToken(true);
      response = await attemptSend(token);
    }

    const responseText = await response.text();
    if (!response.ok) {
      let detail = responseText;
      try {
        const parsed = JSON.parse(responseText);
        detail = parsed.error?.message || responseText;
      } catch (_err) {
        // Keep raw text
      }
      throw new Error(`Gmail send failed (${response.status}): ${detail}`);
    }

    return JSON.parse(responseText);
  }

  globalThis.AutoMailGmail = {
    isManifestOAuthConfigured,
    getAccessToken,
    fetchSenderProfile,
    connectGmail,
    disconnectGmail,
    sendEmail,
  };
})();
