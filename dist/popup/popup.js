'use strict';

(function () {
  const {
    AutoMailStorage: Storage,
    AutoMailResume: ResumeHelper,
    AutoMailGmail: GmailHelper,
    AJAGemini: GeminiHelper,
  } = globalThis;

  const state = {
    settings: null,
    resume: null,
    senderInfo: null,
    currentImage: null,
    isCapturing: false,
    isBusy: false,
  };

  const els = {
    gmailStatusBtn: document.getElementById('gmailStatusBtn'),
    gmailDot: document.getElementById('gmailDot'),
    gmailBtnLabel: document.getElementById('gmailBtnLabel'),
    settingsBtn: document.getElementById('settingsBtn'),

    alertBanner: document.getElementById('alertBanner'),
    alertText: document.getElementById('alertText'),
    alertClose: document.getElementById('alertClose'),

    setupSection: document.getElementById('setupSection'),
    setupForm: document.getElementById('setupForm'),
    setupOAuthClientId: document.getElementById('setupOAuthClientId'),
    setupRedirectUriCode: document.getElementById('setupRedirectUriCode'),
    copySetupUriBtn: document.getElementById('copySetupUriBtn'),
    setupApiKey: document.getElementById('setupApiKey'),
    toggleSetupKeyBtn: document.getElementById('toggleSetupKeyBtn'),
    resetSetupGeminiBtn: document.getElementById('resetSetupGeminiBtn'),
    setupModel: document.getElementById('setupModel'),

    resumeSection: document.getElementById('resumeSection'),
    resumeEmptyState: document.getElementById('resumeEmptyState'),
    resumeFileInput: document.getElementById('resumeFileInput'),
    uploadResumeBtn: document.getElementById('uploadResumeBtn'),
    resumeStoredState: document.getElementById('resumeStoredState'),
    resumeFileName: document.getElementById('resumeFileName'),
    resumeFileMeta: document.getElementById('resumeFileMeta'),
    replaceResumeBtn: document.getElementById('replaceResumeBtn'),
    removeResumeBtn: document.getElementById('removeResumeBtn'),

    captureActionsSection: document.getElementById('captureActionsSection'),
    jdImageInput: document.getElementById('jdImageInput'),
    uploadImageBtn: document.getElementById('uploadImageBtn'),
    markImageBtn: document.getElementById('markImageBtn'),
    capturingNotice: document.getElementById('capturingNotice'),

    markedPreviewSection: document.getElementById('markedPreviewSection'),
    markedPreviewImg: document.getElementById('markedPreviewImg'),
    markedPreviewMeta: document.getElementById('markedPreviewMeta'),
    runCaptureBtn: document.getElementById('runCaptureBtn'),
    remarkCaptureBtn: document.getElementById('remarkCaptureBtn'),
    cancelCaptureBtn: document.getElementById('cancelCaptureBtn'),

    loadingSection: document.getElementById('loadingSection'),
    loadingTitle: document.getElementById('loadingTitle'),
    loadingSubtitle: document.getElementById('loadingSubtitle'),

    draftSection: document.getElementById('draftSection'),
    modelUsedBadge: document.getElementById('modelUsedBadge'),
    draftThumbImg: document.getElementById('draftThumbImg'),
    jdDetectedTitle: document.getElementById('jdDetectedTitle'),
    jdDetectedSummary: document.getElementById('jdDetectedSummary'),
    emailDraftForm: document.getElementById('emailDraftForm'),
    senderEmailInput: document.getElementById('senderEmailInput'),
    inlineConnectBtn: document.getElementById('inlineConnectBtn'),
    recipientEmailInput: document.getElementById('recipientEmailInput'),
    emailMissingHint: document.getElementById('emailMissingHint'),
    subjectInput: document.getElementById('subjectInput'),
    bodyInput: document.getElementById('bodyInput'),
    draftAttachmentName: document.getElementById('draftAttachmentName'),

    optimizeInput: document.getElementById('optimizeInput'),
    optimizeBtn: document.getElementById('optimizeBtn'),
    submitMailBtn: document.getElementById('submitMailBtn'),
    cancelMailBtn: document.getElementById('cancelMailBtn'),

    successSection: document.getElementById('successSection'),
    successDetail: document.getElementById('successDetail'),
    newApplicationBtn: document.getElementById('newApplicationBtn'),

    settingsModal: document.getElementById('settingsModal'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    cancelSettingsBtn: document.getElementById('cancelSettingsBtn'),
    saveSettingsBtn: document.getElementById('saveSettingsBtn'),
    disconnectGmailBtn: document.getElementById('disconnectGmailBtn'),
    settingsApiKey: document.getElementById('settingsApiKey'),
    toggleSettingsKeyBtn: document.getElementById('toggleSettingsKeyBtn'),
    resetSettingsGeminiBtn: document.getElementById('resetSettingsGeminiBtn'),
    settingsModel: document.getElementById('settingsModel'),
    settingsOAuthClientId: document.getElementById('settingsOAuthClientId'),
    extIdCode: document.getElementById('extIdCode'),
    redirectUriCode: document.getElementById('redirectUriCode'),
    copySettingsUriBtn: document.getElementById('copySettingsUriBtn'),
  };

  function showAlert(message, type = 'info') {
    els.alertText.textContent = message;
    els.alertBanner.className = `alert ${type}`;
  }

  function clearAlert() {
    els.alertBanner.className = 'alert hidden';
    els.alertText.textContent = '';
  }

  function needsInitialSetup() {
    const hasClientId = Boolean(state.settings?.oauthClientId || GmailHelper.isManifestOAuthConfigured());
    return !hasClientId;
  }

  function renderSetupGate() {
    const mustSetup = needsInitialSetup();
    if (mustSetup) {
      els.setupSection.classList.remove('hidden');
      els.resumeSection.classList.add('hidden');
      els.setupOAuthClientId.value = state.settings?.oauthClientId || '';
      els.setupApiKey.value = state.settings?.apiKey || globalThis.AJA_CONFIG?.apiKey || '';
      els.setupModel.value = state.settings?.model || globalThis.AJA_CONFIG?.model || 'gemini-3-flash';
      els.setupRedirectUriCode.textContent = chrome.identity?.getRedirectURL
        ? chrome.identity.getRedirectURL()
        : 'N/A';
      setActiveView('none');
      return true;
    }

    els.setupSection.classList.add('hidden');
    els.resumeSection.classList.remove('hidden');
    return false;
  }

  function setActiveView(viewName) {
    els.captureActionsSection.classList.add('hidden');
    els.markedPreviewSection.classList.add('hidden');
    els.loadingSection.classList.add('hidden');
    els.draftSection.classList.add('hidden');
    els.successSection.classList.add('hidden');

    if (needsInitialSetup() || !state.resume) return;

    if (viewName === 'actions') {
      els.captureActionsSection.classList.remove('hidden');
    } else if (viewName === 'preview') {
      els.markedPreviewSection.classList.remove('hidden');
    } else if (viewName === 'loading') {
      els.loadingSection.classList.remove('hidden');
    } else if (viewName === 'draft') {
      els.draftSection.classList.remove('hidden');
    } else if (viewName === 'success') {
      els.successSection.classList.remove('hidden');
    }
  }

  function renderResume() {
    if (!state.resume) {
      els.resumeEmptyState.classList.remove('hidden');
      els.resumeStoredState.classList.add('hidden');
      setActiveView('none');
      return;
    }

    els.resumeEmptyState.classList.add('hidden');
    els.resumeStoredState.classList.remove('hidden');
    els.resumeFileName.textContent = state.resume.name;
    els.resumeFileMeta.textContent = ResumeHelper.formatBytes(state.resume.size);
    els.draftAttachmentName.textContent = `${state.resume.name} (${ResumeHelper.formatBytes(state.resume.size)})`;

    const ext = state.resume.name.split('.').pop().toUpperCase().slice(0, 4) || 'FILE';
    const iconEl = els.resumeStoredState.querySelector('.resume-file-icon');
    if (iconEl) iconEl.textContent = ext;
  }

  function renderSenderStatus() {
    const email = state.senderInfo?.email || '';
    if (email) {
      els.gmailDot.classList.add('connected');
      els.gmailBtnLabel.textContent = email;
      els.senderEmailInput.value = email;
      els.inlineConnectBtn.classList.add('hidden');
    } else {
      els.gmailDot.classList.remove('connected');
      els.gmailBtnLabel.textContent = 'Connect Gmail';
      els.senderEmailInput.value = '';
      els.inlineConnectBtn.classList.remove('hidden');
    }
  }

  async function trySilentGmailConnect() {
    try {
      const token = await GmailHelper.getAccessToken(false);
      if (token) {
        const profile = await GmailHelper.fetchSenderProfile(token);
        if (profile) {
          state.senderInfo = profile;
          renderSenderStatus();
        }
      }
    } catch (_err) {
      // Silent auth check failed; user can connect interactively.
    }
  }

  async function handleConnectGmail() {
    clearAlert();
    try {
      els.gmailStatusBtn.disabled = true;
      els.gmailBtnLabel.textContent = 'Connecting...';
      const { profile } = await GmailHelper.connectGmail();
      state.senderInfo = profile;
      renderSenderStatus();
      showAlert(`Connected Gmail: ${profile?.email || 'Ready'}`, 'success');
    } catch (error) {
      renderSenderStatus();
      showAlert(error?.message || 'Failed to connect Gmail.', 'error');
    } finally {
      els.gmailStatusBtn.disabled = false;
    }
  }

  async function handleResumeSelected(file) {
    if (!file) return;
    clearAlert();
    try {
      const parsed = await ResumeHelper.parseResumeFile(file);
      await Storage.saveResume(parsed);
      state.resume = parsed;
      renderResume();
      setActiveView('actions');
      showAlert(`Resume "${parsed.name}" stored successfully.`, 'success');
    } catch (error) {
      showAlert(error?.message || 'Could not read that resume file.', 'error');
    }
  }

  function fileToImagePayload(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const commaIdx = dataUrl.indexOf(',');
        const base64 = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : '';
        resolve({
          dataUrl,
          base64,
          mimeType: file.type || 'image/png',
        });
      };
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });
  }

  function buildAnalysisParts(imagePayload, resume, optimizationPrompt, currentDraft) {
    const parts = [];

    parts.push({
      inlineData: {
        mimeType: imagePayload.mimeType || 'image/png',
        data: imagePayload.base64,
      },
    });

    const resumeParts = ResumeHelper.buildResumeParts(resume);
    parts.push(...resumeParts);

    if (optimizationPrompt && currentDraft) {
      parts.push({
        text: [
          'You are an expert career assistant helping write concise job application emails.',
          'Refine the existing email draft below according to the user instruction while staying accurate to the job description screenshot and candidate resume.',
          '',
          `Current Subject: ${currentDraft.subject}`,
          `Current Body:\n${currentDraft.body}`,
          '',
          `User Optimization Instruction: ${optimizationPrompt}`,
          '',
          'Return ONLY valid JSON with these exact keys:',
          '{',
          '  "foundEmail": "string (recipient email found in screenshot, or keep existing)",',
          '  "company": "string (company name if visible)",',
          '  "role": "string (job title if visible)",',
          '  "subject": "string (improved email subject/title)",',
          '  "body": "string (short polite email body mentioning relevant experience, interest, and referring to the attached resume)",',
          '  "jdSummary": "string (1 concise sentence summarizing role & match)"',
          '}',
        ].join('\n'),
      });
    } else {
      parts.push({
        text: [
          'You are an expert career assistant helping a candidate apply to a job from a screenshot.',
          'Examine the attached job description screenshot and the candidate resume.',
          '1. Find the contact / recruiter / application email address shown in the screenshot (if any).',
          '2. Identify the job title/role and company name from the screenshot.',
          '3. Write a concise, natural, polite email subject and short body (around 70-120 words) stating that the candidate has relevant experience, is interested in the role, and asks the recipient to please refer to the attached resume.',
          '4. Keep the email specific to 1-2 matching skills/experiences from the candidate resume without exaggerating.',
          '',
          'Return ONLY valid JSON with these exact keys:',
          '{',
          '  "foundEmail": "string (email address from screenshot, or empty string if not visible)",',
          '  "company": "string (company name, or empty string)",',
          '  "role": "string (job role/title, or empty string)",',
          '  "subject": "string (clear email title, e.g. Application for <Role> - <Candidate Name>)",',
          '  "body": "string (the short application email body)",',
          '  "jdSummary": "string (1 short sentence summarizing the JD and resume match)"',
          '}',
        ].join('\n'),
      });
    }

    return parts;
  }

  async function runGeminiGeneration(imagePayload, optimizationPrompt = '') {
    if (!state.resume) {
      showAlert('Please upload your resume first.', 'error');
      return;
    }

    clearAlert();
    state.isBusy = true;
    state.currentImage = imagePayload;

    const isOptimize = Boolean(optimizationPrompt);
    els.loadingTitle.textContent = isOptimize ? 'Optimizing Email Draft...' : 'Analyzing JD Screenshot...';
    els.loadingSubtitle.textContent = isOptimize
      ? 'Refining your subject and email body with Gemini AI.'
      : 'Finding email, reading job details, and drafting your application.';
    setActiveView('loading');

    try {
      const settings = await Storage.getSettings();
      const currentDraft = isOptimize
        ? {
            subject: els.subjectInput.value.trim(),
            body: els.bodyInput.value.trim(),
          }
        : null;

      const parts = buildAnalysisParts(imagePayload, state.resume, optimizationPrompt, currentDraft);
      const result = await GeminiHelper.generateWithFallback({
        apiKey: settings.apiKey,
        model: settings.model,
        parts,
        temperature: isOptimize ? 0.35 : 0.2,
      });

      const data = result.data || {};
      const foundEmail = String(data.foundEmail || '').trim();
      const company = String(data.company || '').trim();
      const role = String(data.role || '').trim();
      const subject = String(data.subject || '').trim() || `Application for ${role || 'Open Role'}`;
      const body =
        String(data.body || '').trim() ||
        'Hello,\n\nI have relevant experience and I am very interested in this opportunity. Please refer to my attached resume for details.\n\nBest regards,';
      const jdSummary = String(data.jdSummary || '').trim();

      els.modelUsedBadge.textContent = result.model;
      els.draftThumbImg.src = imagePayload.dataUrl;
      els.jdDetectedTitle.textContent =
        [role, company].filter(Boolean).join(' @ ') || 'Job Application Draft';
      els.jdDetectedSummary.textContent = jdSummary || 'Generated from your JD screenshot & resume.';

      if (!isOptimize || !els.recipientEmailInput.value.trim()) {
        els.recipientEmailInput.value = foundEmail;
      }

      if (!els.recipientEmailInput.value.trim()) {
        els.emailMissingHint.classList.remove('hidden');
      } else {
        els.emailMissingHint.classList.add('hidden');
      }

      els.subjectInput.value = subject;
      els.bodyInput.value = body;
      if (isOptimize) {
        els.optimizeInput.value = '';
      }

      renderSenderStatus();
      setActiveView('draft');
    } catch (error) {
      showAlert(error?.message || 'Gemini failed to generate the email.', 'error');
      setActiveView(isOptimize ? 'draft' : 'actions');
    } finally {
      state.isBusy = false;
    }
  }

  async function startAreaCapture() {
    if (!state.resume) {
      showAlert('Please upload your resume first.', 'error');
      return;
    }
    clearAlert();
    state.isCapturing = true;
    els.capturingNotice.classList.remove('hidden');
    els.markImageBtn.disabled = true;

    try {
      const response = await chrome.runtime.sendMessage({ type: 'START_AREA_CAPTURE' });
      if (!response || !response.ok) {
        throw new Error(response?.error || 'Could not start area capture.');
      }
    } catch (error) {
      state.isCapturing = false;
      els.capturingNotice.classList.add('hidden');
      els.markImageBtn.disabled = false;
      showAlert(error?.message || 'Failed to activate area selection.', 'error');
    }
  }

  function showCapturedPreview(capture) {
    state.isCapturing = false;
    els.capturingNotice.classList.add('hidden');
    els.markImageBtn.disabled = false;

    state.currentImage = {
      dataUrl: capture.dataUrl,
      base64: capture.base64,
      mimeType: capture.mimeType || 'image/png',
      width: capture.width,
      height: capture.height,
    };

    els.markedPreviewImg.src = capture.dataUrl;
    els.markedPreviewMeta.textContent =
      capture.width && capture.height
        ? `Captured ${capture.width} × ${capture.height} px • Click Run to analyze & generate mail`
        : 'Screenshot captured • Click Run to analyze & generate mail';

    setActiveView('preview');
  }

  async function handleSubmitEmail(event) {
    event.preventDefault();
    clearAlert();

    const to = els.recipientEmailInput.value.trim();
    const subject = els.subjectInput.value.trim();
    const body = els.bodyInput.value.trim();

    if (!to) {
      els.emailMissingHint.classList.remove('hidden');
      showAlert('Please enter a recipient email address.', 'error');
      els.recipientEmailInput.focus();
      return;
    }
    if (!subject) {
      showAlert('Please enter an email title / subject.', 'error');
      els.subjectInput.focus();
      return;
    }
    if (!body) {
      showAlert('Email body cannot be empty.', 'error');
      els.bodyInput.focus();
      return;
    }

    try {
      els.submitMailBtn.disabled = true;
      els.submitMailBtn.textContent = 'Sending...';

      if (!state.senderInfo?.email) {
        const { profile } = await GmailHelper.connectGmail();
        state.senderInfo = profile;
        renderSenderStatus();
      }

      const sent = await GmailHelper.sendEmail({
        from: state.senderInfo?.email || '',
        to,
        subject,
        body,
        attachment: state.resume,
      });

      await Storage.clearPendingCapture();
      els.successDetail.textContent = `Sent to ${to} with ${state.resume.name} attached (ID: ${sent.id || 'OK'}).`;
      setActiveView('success');
    } catch (error) {
      showAlert(error?.message || 'Failed to send email via Gmail.', 'error');
    } finally {
      els.submitMailBtn.disabled = false;
      els.submitMailBtn.textContent = 'Submit & Send';
    }
  }

  async function handleCancelDraft() {
    clearAlert();
    state.currentImage = null;
    await Storage.clearPendingCapture();
    els.jdImageInput.value = '';
    els.optimizeInput.value = '';
    setActiveView('actions');
  }

  async function copyRedirectUri(buttonEl) {
    const uri = chrome.identity?.getRedirectURL ? chrome.identity.getRedirectURL() : '';
    if (!uri) return;
    try {
      await navigator.clipboard.writeText(uri);
      const original = buttonEl.textContent;
      buttonEl.textContent = 'Copied';
      setTimeout(() => {
        buttonEl.textContent = original;
      }, 1500);
    } catch (_err) {
      showAlert(`Redirect URI: ${uri}`, 'info');
    }
  }

  function toggleKeyVisibility(inputEl, buttonEl) {
    const isHidden = inputEl.type === 'password';
    inputEl.type = isHidden ? 'text' : 'password';
    buttonEl.textContent = isHidden ? 'Hide' : 'Show';
  }

  function resetGeminiInputs(keyInput, modelInput) {
    const defaults = globalThis.AJA_CONFIG || {};
    keyInput.value = defaults.apiKey || '';
    modelInput.value = defaults.model || 'gemini-3-flash';
  }

  async function openSettingsModal() {
    const settings = await Storage.getSettings();
    state.settings = settings;
    const manifestClientId = chrome.runtime.getManifest().oauth2?.client_id || '';
    els.settingsApiKey.value = settings.apiKey;
    els.settingsApiKey.type = 'password';
    els.toggleSettingsKeyBtn.textContent = 'Show';
    els.settingsModel.value = settings.model;
    els.settingsOAuthClientId.value = settings.oauthClientId;
    if (manifestClientId) {
      els.settingsOAuthClientId.placeholder = manifestClientId;
    }
    els.extIdCode.textContent = chrome.runtime.id;
    els.redirectUriCode.textContent = chrome.identity?.getRedirectURL
      ? chrome.identity.getRedirectURL()
      : 'N/A';
    els.settingsModal.classList.remove('hidden');
  }

  function closeSettingsModal() {
    els.settingsModal.classList.add('hidden');
  }

  function bindEvents() {
    els.alertClose.addEventListener('click', clearAlert);

    // Step 0: Initial API & OAuth Setup
    els.copySetupUriBtn.addEventListener('click', () => copyRedirectUri(els.copySetupUriBtn));
    els.toggleSetupKeyBtn.addEventListener('click', () =>
      toggleKeyVisibility(els.setupApiKey, els.toggleSetupKeyBtn),
    );
    els.resetSetupGeminiBtn.addEventListener('click', () =>
      resetGeminiInputs(els.setupApiKey, els.setupModel),
    );
    els.setupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();
      const oauthClientId = els.setupOAuthClientId.value.trim();
      if (!oauthClientId) {
        showAlert('Please enter your Google OAuth Client ID for Gmail API.', 'error');
        els.setupOAuthClientId.focus();
        return;
      }

      const prevClientId = state.settings?.oauthClientId || '';
      if (prevClientId && prevClientId !== oauthClientId) {
        await GmailHelper.disconnectGmail();
        state.senderInfo = null;
        renderSenderStatus();
      }

      state.settings = await Storage.saveSettings({
        oauthClientId,
        apiKey: els.setupApiKey.value,
        model: els.setupModel.value,
      });

      renderSetupGate();
      renderResume();
      if (state.resume) {
        setActiveView('actions');
      }
      showAlert('API settings saved! Now upload your resume or connect Gmail.', 'success');
    });

    els.gmailStatusBtn.addEventListener('click', handleConnectGmail);
    els.inlineConnectBtn.addEventListener('click', handleConnectGmail);

    // Resume upload & drag-drop
    els.uploadResumeBtn.addEventListener('click', () => els.resumeFileInput.click());
    els.replaceResumeBtn.addEventListener('click', () => els.resumeFileInput.click());

    els.resumeFileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) handleResumeSelected(file);
      e.target.value = '';
    });

    els.resumeEmptyState.addEventListener('dragover', (e) => {
      e.preventDefault();
      els.resumeEmptyState.classList.add('dragover');
    });
    els.resumeEmptyState.addEventListener('dragleave', () => {
      els.resumeEmptyState.classList.remove('dragover');
    });
    els.resumeEmptyState.addEventListener('drop', (e) => {
      e.preventDefault();
      els.resumeEmptyState.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) handleResumeSelected(file);
    });

    els.removeResumeBtn.addEventListener('click', async () => {
      await Storage.clearResume();
      await Storage.clearPendingCapture();
      state.resume = null;
      state.currentImage = null;
      renderResume();
      showAlert('Stored resume removed.', 'info');
    });

    // Action 1: Upload Image (click or drag-and-drop)
    els.uploadImageBtn.addEventListener('click', () => els.jdImageInput.click());

    els.uploadImageBtn.addEventListener('dragover', (e) => {
      e.preventDefault();
      els.uploadImageBtn.classList.add('dragover');
    });
    els.uploadImageBtn.addEventListener('dragleave', () => {
      els.uploadImageBtn.classList.remove('dragover');
    });
    els.uploadImageBtn.addEventListener('drop', async (e) => {
      e.preventDefault();
      els.uploadImageBtn.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (!file || !file.type.startsWith('image/')) {
        showAlert('Please drop an image file (PNG, JPG, WebP).', 'error');
        return;
      }
      await Storage.clearPendingCapture();
      const payload = await fileToImagePayload(file);
      await runGeminiGeneration(payload);
    });

    els.jdImageInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        await Storage.clearPendingCapture();
        const payload = await fileToImagePayload(file);
        await runGeminiGeneration(payload);
      } catch (error) {
        showAlert(error?.message || 'Failed to read uploaded image.', 'error');
      }
    });

    // Action 2: Mark Image
    els.markImageBtn.addEventListener('click', startAreaCapture);
    els.remarkCaptureBtn.addEventListener('click', startAreaCapture);
    els.cancelCaptureBtn.addEventListener('click', handleCancelDraft);
    els.runCaptureBtn.addEventListener('click', async () => {
      if (!state.currentImage) return;
      await Storage.clearPendingCapture();
      await runGeminiGeneration(state.currentImage);
    });

    // Draft optimization
    els.optimizeBtn.addEventListener('click', () => {
      const prompt = els.optimizeInput.value.trim();
      if (!prompt) {
        showAlert('Enter an instruction to optimize the email.', 'info');
        els.optimizeInput.focus();
        return;
      }
      if (!state.currentImage) return;
      runGeminiGeneration(state.currentImage, prompt);
    });

    document.querySelectorAll('.chip[data-prompt]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const prompt = chip.getAttribute('data-prompt');
        els.optimizeInput.value = prompt;
        if (state.currentImage) {
          runGeminiGeneration(state.currentImage, prompt);
        }
      });
    });

    els.recipientEmailInput.addEventListener('input', () => {
      if (els.recipientEmailInput.value.trim()) {
        els.emailMissingHint.classList.add('hidden');
      }
    });

    // Submit & Cancel
    els.emailDraftForm.addEventListener('submit', handleSubmitEmail);
    els.cancelMailBtn.addEventListener('click', handleCancelDraft);
    els.newApplicationBtn.addEventListener('click', handleCancelDraft);

    // Settings modal
    els.settingsBtn.addEventListener('click', openSettingsModal);
    els.closeSettingsBtn.addEventListener('click', closeSettingsModal);
    els.cancelSettingsBtn.addEventListener('click', closeSettingsModal);
    els.copySettingsUriBtn.addEventListener('click', () => copyRedirectUri(els.copySettingsUriBtn));
    els.toggleSettingsKeyBtn.addEventListener('click', () =>
      toggleKeyVisibility(els.settingsApiKey, els.toggleSettingsKeyBtn),
    );
    els.resetSettingsGeminiBtn.addEventListener('click', () =>
      resetGeminiInputs(els.settingsApiKey, els.settingsModel),
    );
    els.saveSettingsBtn.addEventListener('click', async () => {
      const prevClientId = state.settings?.oauthClientId || '';
      const nextClientId = els.settingsOAuthClientId.value.trim();
      if (prevClientId !== nextClientId) {
        await GmailHelper.disconnectGmail();
        state.senderInfo = null;
        renderSenderStatus();
      }

      state.settings = await Storage.saveSettings({
        apiKey: els.settingsApiKey.value,
        model: els.settingsModel.value,
        oauthClientId: nextClientId,
      });
      closeSettingsModal();
      const waitingSetup = renderSetupGate();
      if (!waitingSetup) {
        renderResume();
        if (state.resume && els.draftSection.classList.contains('hidden')) {
          setActiveView('actions');
        }
      }
      showAlert('Settings saved.', 'success');
    });
    els.disconnectGmailBtn.addEventListener('click', async () => {
      await GmailHelper.disconnectGmail();
      state.senderInfo = null;
      renderSenderStatus();
      closeSettingsModal();
      showAlert('Gmail disconnected.', 'info');
    });

    // Listen for area capture events from service worker
    chrome.runtime.onMessage.addListener((message) => {
      if (!message || !message.type) return;
      if (message.type === 'CAPTURE_COMPLETE' && message.capture) {
        showCapturedPreview(message.capture);
      } else if (message.type === 'CAPTURE_CANCELLED') {
        state.isCapturing = false;
        els.capturingNotice.classList.add('hidden');
        els.markImageBtn.disabled = false;
      } else if (message.type === 'CAPTURE_ERROR') {
        state.isCapturing = false;
        els.capturingNotice.classList.add('hidden');
        els.markImageBtn.disabled = false;
        showAlert(message.error || 'Failed to capture screen area.', 'error');
      }
    });
  }

  async function init() {
    bindEvents();

    const [settings, resume, senderInfo, pendingCapture] = await Promise.all([
      Storage.getSettings(),
      Storage.getResume(),
      Storage.getSenderInfo(),
      Storage.getPendingCapture(),
    ]);

    state.settings = settings;
    state.resume = resume;
    state.senderInfo = senderInfo;

    renderSenderStatus();
    const waitingForSetup = renderSetupGate();
    if (!waitingForSetup) {
      renderResume();
      if (state.resume) {
        if (pendingCapture && pendingCapture.dataUrl) {
          showCapturedPreview(pendingCapture);
        } else {
          setActiveView('actions');
        }
      }
      trySilentGmailConnect();
    }
  }

  init();
})();
