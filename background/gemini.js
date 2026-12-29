'use strict';

// Browser port of the Gemini helper. Chrome extensions cannot use the Node SDK,
// so this calls the v1beta REST API and keeps the same model fallback order:
// preferred model, gemini-3.1-pro-preview, gemini-3.1-flash-lite-preview, gemini-2.5-flash.
// 503, 404, 429, overload, and unknown-model errors try the next model.
// A rejected key or a bad request stops immediately.

(function () {
  const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

  function fallbackError(message) {
    const error = new Error(message);
    error.fallback = true;
    return error;
  }

  function errorDetail(status, body) {
    const text = String(body || '').trim();
    if (!text || text.startsWith('<')) return `Gemini returned ${status}.`;
    try {
      const parsed = JSON.parse(text);
      return String(parsed.error?.message || text).slice(0, 240);
    } catch (_error) {
      return text.slice(0, 240);
    }
  }

  function friendlyStop(status, detail) {
    if (status === 401) return 'That API key was rejected. Check it in Settings.';
    if (status === 403) return 'This API key cannot call Gemini.';
    return detail || `Gemini returned ${status}.`;
  }

  async function callModel(modelName, apiKey, parts, temperature, maxOutputTokens) {
    let response;
    try {
      response = await fetch(`${ENDPOINT}/${encodeURIComponent(modelName)}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: temperature ?? 0.2,
            maxOutputTokens: maxOutputTokens || 8192,
          },
        }),
      });
    } catch (error) {
      const message = error?.message || String(error);
      if (/fetch|network|failed/i.test(message)) {
        throw new Error("Couldn't reach Gemini. Check your connection.");
      }
      throw error;
    }

    const body = await response.text();
    if (!response.ok) {
      const detail = errorDetail(response.status, body);
      if (response.status === 401 || response.status === 403) throw new Error(friendlyStop(response.status, detail));
      if (globalThis.AJA.shouldFallback(response.status, detail)) throw fallbackError(`${modelName}: ${detail}`);
      if (response.status === 400) throw new Error(detail);
      throw fallbackError(`${modelName}: ${detail}`);
    }

    let data;
    try {
      data = JSON.parse(body);
    } catch (_error) {
      throw fallbackError(`${modelName} returned a non-JSON response.`);
    }

    const raw = (data.candidates?.[0]?.content?.parts || []).map((part) => part.text || '').join('');
    if (!raw.trim()) {
      const reason = data.promptFeedback?.blockReason || data.candidates?.[0]?.finishReason || 'empty response';
      throw fallbackError(`${modelName} returned no text (${reason}).`);
    }

    try {
      return globalThis.AJA.parseModelJson(raw);
    } catch (_error) {
      throw fallbackError(`${modelName} returned invalid JSON.`);
    }
  }

  async function generateWithFallback(options) {
    const apiKey = String(options.apiKey || '').trim().replace(/^['"]|['"]$/g, '');
    if (!apiKey) throw new Error('Add a Gemini API key in Settings.');
    const models = globalThis.AJA.modelCandidates(options.model);
    if (!models.length) throw new Error('No Gemini model is configured.');

    let lastError = null;
    const tried = [];
    for (let index = 0; index < models.length; index += 1) {
      const modelName = models[index];
      console.info(`[Gemini] Attempting ${modelName} (${index + 1}/${models.length})`);
      try {
        const data = await callModel(
          modelName,
          apiKey,
          options.parts,
          options.temperature,
          options.maxOutputTokens,
        );
        console.info(`[Gemini] Success with ${modelName}`);
        return { data, model: modelName, tried };
      } catch (error) {
        if (!error.fallback) throw error;
        lastError = error;
        tried.push(modelName);
        console.warn(`[Gemini] ${modelName} unavailable. Trying the next model.`);
      }
    }

    throw new Error(`All Gemini models failed. Last error: ${lastError?.message || 'Unknown error'}`);
  }

  globalThis.AJAGemini = { generateWithFallback };
})();
