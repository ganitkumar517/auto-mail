'use strict';

(function () {
  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, chunk);
    }
    return btoa(binary);
  }

  function inferMimeType(file) {
    if (file.type) return file.type;
    const lower = String(file.name || '').toLowerCase();
    if (lower.endsWith('.pdf')) return 'application/pdf';
    if (lower.endsWith('.docx')) {
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    }
    if (lower.endsWith('.doc')) return 'application/msword';
    if (lower.endsWith('.txt')) return 'text/plain';
    if (lower.endsWith('.md')) return 'text/markdown';
    return 'application/octet-stream';
  }

  // Minimal zero-dependency ZIP reader using Chrome's native DecompressionStream
  // to extract plain text from word/document.xml inside .docx resumes.
  async function extractDocxText(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const bytes = new Uint8Array(arrayBuffer);
    const decoder = new TextDecoder('utf-8');

    // Locate End of Central Directory (PK\x05\x06) from the end of the file
    let eocdOffset = -1;
    const minOffset = Math.max(0, bytes.length - 65558);
    for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
      if (
        bytes[i] === 0x50 &&
        bytes[i + 1] === 0x4b &&
        bytes[i + 2] === 0x05 &&
        bytes[i + 3] === 0x06
      ) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) return '';

    const cdOffset = view.getUint32(eocdOffset + 16, true);
    const totalEntries = view.getUint16(eocdOffset + 10, true);
    let ptr = cdOffset;

    for (let idx = 0; idx < totalEntries && ptr + 46 <= bytes.length; idx += 1) {
      if (view.getUint32(ptr, true) !== 0x02014b50) break;
      const compressionMethod = view.getUint16(ptr + 10, true);
      const compressedSize = view.getUint32(ptr + 20, true);
      const fileNameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const localHeaderOffset = view.getUint32(ptr + 42, true);

      const fileName = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + fileNameLen));
      ptr += 46 + fileNameLen + extraLen + commentLen;

      if (fileName === 'word/document.xml') {
        const lfhNameLen = view.getUint16(localHeaderOffset + 26, true);
        const lfhExtraLen = view.getUint16(localHeaderOffset + 28, true);
        const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
        const compressedData = bytes.subarray(dataStart, dataStart + compressedSize);

        let xmlBytes;
        if (compressionMethod === 0) {
          xmlBytes = compressedData;
        } else if (compressionMethod === 8 && typeof DecompressionStream !== 'undefined') {
          const ds = new DecompressionStream('deflate-raw');
          const stream = new Blob([compressedData]).stream().pipeThrough(ds);
          const buf = await new Response(stream).arrayBuffer();
          xmlBytes = new Uint8Array(buf);
        } else {
          return '';
        }

        const xml = decoder.decode(xmlBytes);
        return xml
          .replace(/<\/w:p>/g, '\n')
          .replace(/<w:tab\/>/g, ' ')
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/\n{3,}/g, '\n\n')
          .trim()
          .slice(0, 12000);
      }
    }
    return '';
  }

  async function parseResumeFile(file) {
    const buffer = await file.arrayBuffer();
    const mimeType = inferMimeType(file);
    const dataBase64 = arrayBufferToBase64(buffer);
    let textSnippet = '';

    try {
      if (mimeType === 'text/plain' || mimeType === 'text/markdown') {
        textSnippet = new TextDecoder('utf-8').decode(buffer).slice(0, 12000);
      } else if (
        mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        file.name.toLowerCase().endsWith('.docx')
      ) {
        textSnippet = await extractDocxText(buffer);
      }
    } catch (err) {
      console.warn('[ResumeParser] Could not extract text snippet:', err);
    }

    return {
      name: file.name,
      mimeType,
      size: file.size,
      dataBase64,
      textSnippet,
      updatedAt: Date.now(),
    };
  }

  function buildResumeParts(resume) {
    if (!resume) return [];
    const parts = [];
    if (resume.mimeType === 'application/pdf' && resume.dataBase64) {
      parts.push({
        inlineData: {
          mimeType: 'application/pdf',
          data: resume.dataBase64,
        },
      });
    } else if (resume.textSnippet) {
      parts.push({
        text: `Candidate Resume (${resume.name}):\n${resume.textSnippet}`,
      });
    } else {
      parts.push({
        text: `Candidate has attached resume file named "${resume.name}".`,
      });
    }
    return parts;
  }

  function formatBytes(bytes) {
    const num = Number(bytes || 0);
    if (num < 1024) return `${num} B`;
    if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
    return `${(num / (1024 * 1024)).toFixed(2)} MB`;
  }

  globalThis.AutoMailResume = {
    parseResumeFile,
    buildResumeParts,
    formatBytes,
  };
})();
