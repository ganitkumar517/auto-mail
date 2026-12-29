'use strict';

(function () {
  const FALLBACK_MODELS = [
    'gemini-3.1-pro-preview',
    'gemini-3.1-flash-lite-preview',
    'gemini-2.5-flash',
  ];

  function modelCandidates(preferredModel) {
    const seen = new Set();
    const list = [];
    const candidates = [preferredModel, ...FALLBACK_MODELS];
    for (const raw of candidates) {
      const name = String(raw || '').trim();
      if (name && !seen.has(name)) {
        seen.add(name);
        list.push(name);
      }
    }
    return list;
  }

  function shouldFallback(status, detail) {
    if (status === 404 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
      return true;
    }
    const msg = String(detail || '').toLowerCase();
    return /overload|rate.?limit|quota|unavailable|not found|unknown model|not supported|capacity|resource exhausted/.test(
      msg,
    );
  }

  function parseModelJson(raw) {
    let text = String(raw || '').trim();
    if (!text) {
      throw new Error('Empty JSON response');
    }

    // Strip markdown code fences if the model wrapped the JSON.
    const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
      text = fenceMatch[1].trim();
    }

    try {
      return JSON.parse(text);
    } catch (_firstError) {
      const start = text.indexOf('{');
      const end = text.lastIndexOf('}');
      if (start !== -1 && end > start) {
        return JSON.parse(text.slice(start, end + 1));
      }
      throw _firstError;
    }
  }

  globalThis.AJA = {
    modelCandidates,
    shouldFallback,
    parseModelJson,
  };
})();
