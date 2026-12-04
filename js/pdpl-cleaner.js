/**
 * Client-side DICOM de-identification utility tailored for PDPL/research workflows.
 * Overwrites PHI/identifier tags in-place within a cloned ArrayBuffer while preserving
 * exact byte lengths to keep DICOM element offsets valid.
 */
class PdplCleaner {
  constructor() {
    this.uidRoot = "2.25"; // UUID-derived OID root per DICOM standard
    this.replacements = {
      // Direct Patient Identifiers
      "0010,0010": "ANONYMIZED^PATIENT",
      "0010,0020": "ANON-ID",
      "0010,0030": "19000101",
      "0010,1000": "ANON-OTHER-ID",
      "0010,2154": "0000000000",
      "0010,1040": "REMOVED",

      // Indirect / Quasi-Identifiers & Clinical Context
      "0008,0080": "DEIDENTIFIED_SITE",
      "0008,0090": "REMOVED",
      "0008,1070": "REMOVED",
      "0010,21B0": "REMOVED",
      "0010,4000": "REMOVED",

      // Additional identifiers tracked in workflow
      "0010,0040": "O",
      "0010,1010": "000Y",
      "0008,0020": "19000101",
      "0008,0050": "ANON-ACC",
      "0018,1000": "ANON-SERIAL"
    };
    this.uidTags = new Set(["0020,000D", "0020,000E", "0008,0018"]);
  }

  cleanBuffer(sourceBuffer, parsedReport) {
    const cloned = sourceBuffer.slice(0);
    const view = new DataView(cloned);
    const cleanedSummary = [];

    for (const [tagKey, meta] of Object.entries(parsedReport.tags)) {
      if (meta.length === 0) continue;

      if (this.uidTags.has(tagKey)) {
        const newUid = this.generateRemappedUid(meta.value, tagKey, meta.length);
        this.writePaddedString(view, meta.offset, meta.length, newUid, meta.vr);
        cleanedSummary.push(`${tagKey} (UID remapped)`);
        continue;
      }

      if (Object.prototype.hasOwnProperty.call(this.replacements, tagKey)) {
        const replacementText = this.replacements[tagKey];
        this.writePaddedString(view, meta.offset, meta.length, replacementText, meta.vr);
        cleanedSummary.push(`${tagKey} -> ${replacementText.trim() || "[CLEARED]"}`);
      }
    }

    return {
      cleanedBuffer: cloned,
      cleanedSummary
    };
  }

  generateRemappedUid(originalValue, tagKey, maxLength) {
    // Deterministic-style UID using root + timestamp + random digits within DICOM UI max 64 chars
    const nowPart = Date.now().toString();
    const randPart = Math.floor(Math.random() * 1e7).toString();
    const tagNum = parseInt(tagKey.replace(",", ""), 16) || 0;
    let uid = `${this.uidRoot}.${tagNum}.${nowPart}.${randPart}`;
    uid = uid.replace(/[^0-9.]/g, "");
    if (uid.length > Math.min(64, maxLength)) {
      uid = uid.slice(0, Math.min(64, maxLength)).replace(/\.+$/, "");
    }
    return uid;
  }

  writePaddedString(view, offset, length, text, vr) {
    const encoder = new TextEncoder();
    let encoded = encoder.encode(text);

    if (encoded.length > length) {
      encoded = encoded.slice(0, length);
    }

    const padByte = vr === "UI" ? 0x00 : 0x20; // Null byte for UI, space (0x20) for text/PN/DA/LO/SH
    const target = new Uint8Array(view.buffer, view.byteOffset + offset, length);
    target.fill(padByte);
    target.set(encoded, 0);
  }
}
