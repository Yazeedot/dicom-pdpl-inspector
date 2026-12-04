/**
 * UI controller connecting DICOM file upload, header/PHI inspection,
 * PDPL de-identification, and browser download.
 */
(function () {
  const parser = new DicomParser();
  const cleaner = new PdplCleaner();

  const dropZone = document.getElementById("dropZone");
  const fileInput = document.getElementById("dicomFileInput");
  const fileStatus = document.getElementById("fileStatus");

  const burnedInWarning = document.getElementById("burnedInWarning");
  const burnedInMessage = document.getElementById("burnedInMessage");

  const resultsGrid = document.getElementById("resultsGrid");
  const technicalTagsBody = document.getElementById("technicalTagsBody");
  const phiTagsBody = document.getElementById("phiTagsBody");

  const cleanSection = document.getElementById("cleanSection");
  const cleanAndDownloadBtn = document.getElementById("cleanAndDownloadBtn");
  const cleanLog = document.getElementById("cleanLog");

  let currentFileName = "dicom_file.dcm";
  let currentBuffer = null;
  let currentReport = null;

  // File input change
  fileInput.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      handleFile(file);
    }
  });

  // Drag and drop support
  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("drag-over");
  });

  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("drag-over");
  });

  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("drag-over");
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) {
      handleFile(file);
    }
  });

  async function handleFile(file) {
    currentFileName = file.name || "dicom_file.dcm";
    fileStatus.textContent = `Parsing "${currentFileName}" (${(file.size / 1024).toFixed(1)} KB)...`;
    cleanLog.style.display = "none";
    cleanLog.textContent = "";

    try {
      const { buffer, parsed } = await parser.readFile(file);
      currentBuffer = buffer;
      currentReport = parsed;

      renderBurnedInWarning(parsed);
      renderTechnicalTable(parsed.technical);
      renderPhiTable(parsed.phiFindings);

      resultsGrid.classList.remove("hidden");
      cleanSection.classList.remove("hidden");
      fileStatus.textContent = `Loaded "${currentFileName}" — ${parsed.phiFindings.length} identifier field(s) audited.`;
    } catch (err) {
      resultsGrid.classList.add("hidden");
      cleanSection.classList.add("hidden");
      burnedInWarning.classList.add("hidden");
      fileStatus.textContent = `Error: ${err.message}`;
    }
  }

  function renderBurnedInWarning(parsed) {
    const messages = [];
    if (parsed.hasBurnedInFlag) {
      messages.push("Burned In Annotation (0028,0301) is flagged as YES — patient details may be rendered directly inside image pixels.");
    }
    if (parsed.isHighRiskModality) {
      messages.push(`Modality "${parsed.modality}" frequently contains burned-in text/overlays on screen captures or ultrasound/endoscopy exports.`);
    }

    if (messages.length > 0) {
      burnedInMessage.textContent = messages.join(" ");
      burnedInWarning.classList.remove("hidden");
    } else {
      burnedInWarning.classList.add("hidden");
      burnedInMessage.textContent = "";
    }
  }

  function renderTechnicalTable(technicalList) {
    technicalTagsBody.innerHTML = "";
    if (!technicalList || technicalList.length === 0) {
      technicalTagsBody.innerHTML = `<tr><td colspan="2">No standard technical tags found.</td></tr>`;
      return;
    }

    for (const item of technicalList) {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><strong>${escapeHtml(item.label)}</strong><br /><code>(${escapeHtml(item.tag)})</code></td>
        <td>${escapeHtml(item.value)}</td>
      `;
      technicalTagsBody.appendChild(tr);
    }
  }

  function renderPhiTable(phiList) {
    phiTagsBody.innerHTML = "";
    if (!phiList || phiList.length === 0) {
      phiTagsBody.innerHTML = `<tr><td colspan="3"><span class="badge-safe">Clean</span> No tracked PHI tags found in header.</td></tr>`;
      return;
    }

    for (const item of phiList) {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><strong>${escapeHtml(item.name)}</strong><br /><code>(${escapeHtml(item.tag)})</code></td>
        <td>${escapeHtml(item.value)}</td>
        <td><span class="badge-phi">${escapeHtml(item.action)}</span></td>
      `;
      phiTagsBody.appendChild(tr);
    }
  }

  cleanAndDownloadBtn.addEventListener("click", () => {
    if (!currentBuffer || !currentReport) return;

    const { cleanedBuffer, cleanedSummary } = cleaner.cleanBuffer(currentBuffer, currentReport);
    const blob = new Blob([cleanedBuffer], { type: "application/dicom" });
    const url = URL.createObjectURL(blob);

    const safeBaseName = currentFileName.replace(/\.dcm$/i, "");
    const downloadName = `${safeBaseName}_deidentified.dcm`;

    const link = document.createElement("a");
    link.href = url;
    link.download = downloadName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    cleanLog.style.display = "block";
    cleanLog.innerHTML = `
      <strong>Exported:</strong> <code>${escapeHtml(downloadName)}</code><br />
      <strong>Updated fields (${cleanedSummary.length}):</strong> ${escapeHtml(cleanedSummary.join(", ") || "None")}
    `;
  });

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
})();