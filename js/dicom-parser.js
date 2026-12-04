/**
 * Lightweight browser-side DICOM parser for inspecting metadata and PHI/PDPL tags.
 * Supports Explicit VR Little Endian and fallback Implicit VR Little Endian parsing
 * for standard top-level elements without external dependencies.
 */
class DicomParser {
  constructor() {
    this.phiDictionary = {
      // Direct Patient Identifiers
      "0010,0010": { name: "Patient's Name", action: "Anonymize / Replace" },
      "0010,0020": { name: "Patient ID (MRN / National ID / Iqama)", action: "Pseudonymize / Hash" },
      "0010,0030": { name: "Patient's Birth Date", action: "Generalize / Shift" },
      "0010,1000": { name: "Other Patient IDs", action: "Remove / Pseudonymize" },
      "0010,2154": { name: "Patient's Telephone Numbers", action: "Remove" },
      "0010,1040": { name: "Patient's Address", action: "Remove" },

      // Indirect / Quasi-Identifiers & Clinical Context
      "0008,0080": { name: "Institution Name", action: "Remove / Replace" },
      "0008,0090": { name: "Referring Physician's Name", action: "Remove" },
      "0008,1070": { name: "Operators' Name", action: "Remove" },
      "0010,21B0": { name: "Additional Patient History", action: "Review / Remove" },
      "0010,4000": { name: "Patient Comments", action: "Remove" },

      // Additional identifiers & UIDs tracked in workflow
      "0010,0040": { name: "Patient Sex", action: "Review / Retain or Mask" },
      "0010,1010": { name: "Patient Age", action: "Review / Retain or Mask" },
      "0008,0020": { name: "Study Date", action: "Generalize / Remove" },
      "0008,0050": { name: "Accession Number", action: "Pseudonymize / Remove" },
      "0018,1000": { name: "Device Serial Number", action: "Review / Pseudonymize" },
      "0020,000D": { name: "Study Instance UID", action: "Remap UID" },
      "0020,000E": { name: "Series Instance UID", action: "Remap UID" },
      "0008,0018": { name: "SOP Instance UID", action: "Remap UID" }
    };

    this.technicalDictionary = {
      "0008,0060": "Modality",
      "0008,0070": "Manufacturer",
      "0008,1090": "Manufacturer Model Name",
      "0018,0050": "Slice Thickness",
      "0018,0060": "KVP",
      "0028,0010": "Rows",
      "0028,0011": "Columns",
      "0028,0030": "Pixel Spacing",
      "0028,1050": "Window Center",
      "0028,1051": "Window Width",
      "0028,0008": "Number of Frames",
      "0028,0301": "Burned In Annotation"
    };
  }

  readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const buffer = event.target.result;
          const parsed = this.parseBuffer(buffer);
          resolve({ buffer, parsed });
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error("Failed to read DICOM file from disk."));
      reader.readAsArrayBuffer(file);
    });
  }

  parseBuffer(buffer) {
    const view = new DataView(buffer);
    if (buffer.byteLength < 132) {
      throw new Error("File is too small to be a valid DICOM file.");
    }

    // Verify 'DICM' preamble magic bytes at offset 128
    const magic =
      String.fromCharCode(view.getUint8(128)) +
      String.fromCharCode(view.getUint8(129)) +
      String.fromCharCode(view.getUint8(130)) +
      String.fromCharCode(view.getUint8(131));

    const startOffset = magic === "DICM" ? 132 : 0;
    const tags = {};
    let offset = startOffset;

    const explicitVRsWith2ByteLength = new Set([
      "AE", "AS", "AT", "CS", "DA", "DS", "DT", "FL", "FD", "IS",
      "LO", "LT", "PN", "SH", "SL", "SS", "ST", "TM", "UI", "UL", "US"
    ]);
    const explicitVRsWith4ByteLength = new Set([
      "OB", "OD", "OF", "OL", "OW", "SQ", "UC", "UR", "UT", "UN"
    ]);

    while (offset + 8 <= buffer.byteLength) {
      const group = view.getUint16(offset, true);
      const element = view.getUint16(offset + 2, true);
      const tagKey = `${this.toHex4(group)},${this.toHex4(element)}`;

      // Stop before Pixel Data (7FE0,0010) to keep browser fast on large images
      if (tagKey === "7FE0,0010") {
        break;
      }

      const vrCandidate =
        String.fromCharCode(view.getUint8(offset + 4)) +
        String.fromCharCode(view.getUint8(offset + 5));

      let vr = vrCandidate;
      let valueLength = 0;
      let valueOffset = offset;

      if (explicitVRsWith2ByteLength.has(vrCandidate)) {
        if (offset + 8 > buffer.byteLength) break;
        valueLength = view.getUint16(offset + 6, true);
        valueOffset = offset + 8;
      } else if (explicitVRsWith4ByteLength.has(vrCandidate)) {
        if (offset + 12 > buffer.byteLength) break;
        valueLength = view.getUint32(offset + 8, true);
        valueOffset = offset + 12;
      } else {
        // Fallback Implicit VR Little Endian
        vr = "IMPLICIT";
        valueLength = view.getUint32(offset + 4, true);
        valueOffset = offset + 8;
      }

      if (valueLength === 0xFFFFFFFF || valueOffset + valueLength > buffer.byteLength) {
        // Undefined length or truncated element: advance safely
        offset = valueOffset;
        continue;
      }

      if (vr !== "SQ" && valueLength <= 4096) {
        const rawValue = this.decodeValue(view, valueOffset, valueLength, vr, tagKey);
        tags[tagKey] = {
          tag: tagKey,
          vr,
          value: rawValue,
          offset: valueOffset,
          length: valueLength
        };
      }

      offset = valueOffset + valueLength;
    }

    return this.buildReport(tags);
  }

  decodeValue(view, offset, length, vr, tagKey) {
    if (length === 0) return "";

    if (vr === "US" && length === 2) {
      return String(view.getUint16(offset, true));
    }
    if (vr === "SS" && length === 2) {
      return String(view.getInt16(offset, true));
    }
    if (vr === "UL" && length === 4) {
      return String(view.getUint32(offset, true));
    }
    if (vr === "SL" && length === 4) {
      return String(view.getInt32(offset, true));
    }
    if (vr === "FL" && length === 4) {
      return String(Number(view.getFloat32(offset, true).toFixed(4)));
    }
    if (vr === "FD" && length === 8) {
      return String(Number(view.getFloat64(offset, true).toFixed(4)));
    }

    const bytes = new Uint8Array(view.buffer, view.byteOffset + offset, length);
    const decoder = new TextDecoder("utf-8", { fatal: false });
    let text = decoder.decode(bytes);
    text = text.replace(/\0/g, "").trim();
    return text;
  }

  buildReport(tags) {
    const technical = [];
    for (const [tagKey, label] of Object.entries(this.technicalDictionary)) {
      if (tags[tagKey]) {
        technical.push({
          tag: tagKey,
          label,
          value: tags[tagKey].value || "(empty)"
        });
      }
    }

    const phiFindings = [];
    for (const [tagKey, meta] of Object.entries(this.phiDictionary)) {
      if (tags[tagKey]) {
        phiFindings.push({
          tag: tagKey,
          name: meta.name,
          value: tags[tagKey].value || "(empty)",
          action: meta.action
        });
      }
    }

    const burnedInTag = tags["0028,0301"] ? tags["0028,0301"].value.toUpperCase() : "";
    const modality = tags["0008,0060"] ? tags["0008,0060"].value.toUpperCase() : "";
    const hasBurnedInFlag = burnedInTag === "YES" || burnedInTag === "Y";
    const isHighRiskModality = ["US", "ES", "XC", "OT", "SC"].includes(modality);

    const burnedInWarnings = [];
    if (hasBurnedInFlag) {
      burnedInWarnings.push(
        "Burned In Annotation (0028,0301) is set to YES: patient or study text may be burned directly into the image pixels."
      );
    }
    if (isHighRiskModality) {
      burnedInWarnings.push(
        `High-risk modality (${modality}) detected: inspect image pixels visually for burned-in text/identifiers before sharing.`
      );
    }
    if (burnedInWarnings.length > 0) {
      burnedInWarnings.push(
        "Header cleaning does not modify pixel data; mask or crop burned-in regions separately if needed."
      );
    }

    return {
      tags,
      technical,
      phiFindings,
      modality,
      hasBurnedInFlag,
      isHighRiskModality,
      burnedInWarnings
    };
  }

  toHex4(num) {
    return num.toString(16).toUpperCase().padStart(4, "0");
  }
}
