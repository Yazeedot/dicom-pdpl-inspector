# DICOM De-Identification

Inspect metadata, remove patient identifiers locally, and preserve clinical imaging parameters.

A lightweight, zero-dependency browser-based prototype for auditing and sanitizing DICOM (`.dcm`) headers on the client side, aligned with Saudi Personal Data Protection Law (**PDPL**) privacy principles and biomedical engineering workflows.

> **Live Demo:** https://yazeedalot.github.io/dicom-pdpl-inspector/

---

## Key Features

- **100% Client-Side Execution:** Files are parsed and sanitized locally in the browser via `FileReader` and `ArrayBuffer`—no DICOM files are uploaded to external servers.
- **PDPL & Identifier Audit:** Inspects tracked direct and indirect patient/study identifiers in the DICOM header before exporting a cleaned copy.
- **Technical Metadata Preservation:** Retains core imaging and acquisition parameters required for clinical/engineering review.
- **UID Remapping:** Generates new OIDs under root `2.25` for Study, Series, and SOP Instance UIDs to reduce cross-study linkage while preserving internal series consistency.
- **Burned-in PHI & Modality Warnings:** Flags `Burned In Annotation (0028,0301)` (`YES`/`Y`) and highlights higher-risk modalities (`US`, `ES`, `XC`, `OT`, `SC`) where text/identifiers may be embedded in pixel data.
- **Defensive Browser Controls:** Enforces a **100 MB** file size limit, a strict **Content Security Policy (CSP)**, and safe offset/length handling during in-place buffer sanitization.

---

## Tracked Tags

### PHI / PDPL & Identifier Tags Audited / Sanitized

| Tag | Name | Handling in Prototype |
| :--- | :--- | :--- |
| `0010,0010` | Patient's Name | Replaced (`ANONYMIZED^PATIENT`) |
| `0010,0020` | Patient ID (MRN / National ID / Iqama) | Pseudonymized (`ANON-ID`) |
| `0010,0030` | Patient's Birth Date | Generalized (`19000101`) |
| `0010,1000` | Other Patient IDs | Pseudonymized (`ANON-OTHER-ID`) |
| `0010,2154` | Patient's Telephone Numbers | Masked (`0000000000`) |
| `0010,1040` | Patient's Address | Replaced (`REMOVED`) |
| `0008,0080` | Institution Name | Replaced (`DEIDENTIFIED_SITE`) |
| `0008,0090` | Referring Physician's Name | Replaced (`REMOVED`) |
| `0008,1070` | Operators' Name | Replaced (`REMOVED`) |
| `0010,21B0` | Additional Patient History | Replaced (`REMOVED`) |
| `0010,4000` | Patient Comments | Replaced (`REMOVED`) |
| `0010,0040` | Patient Sex | Masked (`O`) |
| `0010,1010` | Patient Age | Masked (`000Y`) |
| `0008,0020` | Study Date | Generalized (`19000101`) |
| `0008,0050` | Accession Number | Pseudonymized (`ANON-ACC`) |
| `0018,1000` | Device Serial Number | Pseudonymized (`ANON-SERIAL`) |
| `0020,000D` | Study Instance UID | Remapped (`2.25.*`) |
| `0020,000E` | Series Instance UID | Remapped (`2.25.*`) |
| `0008,0018` | SOP Instance UID | Remapped (`2.25.*`) |

### Technical & Modality Metadata Preserved in Audit View

- **Modality** (`0008,0060`)
- **Manufacturer** (`0008,0070`) & **Manufacturer Model Name** (`0008,1090`)
- **Slice Thickness** (`0018,0050`) & **KVP** (`0018,0060`)
- **Rows** (`0028,0010`), **Columns** (`0028,0011`), & **Pixel Spacing** (`0028,0030`)
- **Window Center** (`0028,1050`) & **Window Width** (`0028,1051`)
- **Number of Frames** (`0028,0008`) & **Burned In Annotation** (`0028,0301`)

---

## Sample Files for Testing

Sample files are hosted alongside the live app for quick testing:

- `https://yazeedalot.github.io/dicom-pdpl-inspector/sample_pdpl_full.dcm` — Test PHI/PDPL header inspection and de-identification workflow.
- `https://yazeedalot.github.io/dicom-pdpl-inspector/sample_burned_in.dcm` — Test burned-in PHI / modality review warnings.

---

## Project Structure

- `index.html` — Main UI layout, CSP meta tag, and disclaimer/audit sections.
- `css/styles.css` — Dark theme styling and responsive layout.
- `js/dicom-parser.js` — DICOM header parsing (Explicit/Implicit VR Little Endian), tag dictionaries, and burned-in risk checks.
- `js/pdpl-cleaner.js` — In-place buffer cloning, padded value replacement, and UID remapping.
- `js/app.js` — File validation, drag-and-drop/upload handling, UI rendering, and download trigger.

---

## Limitations & Disclaimer

- **No Pixel Modification:** Header sanitization does not alter `Pixel Data (7FE0,0010)`. Burned-in text or overlays require separate visual inspection and pixel masking/cropping.
- **Scope of Parsing:** Focuses on top-level elements (skipping sequences `SQ` and very large values `> 4096` bytes during header inspection) and may not cover all private tags or complex DICOM transfer syntaxes.
- **Educational / Prototype Use:** Built for prototyping, portfolio demonstration, and PDPL awareness; not a substitute for formal clinical, legal, or cybersecurity validation prior to research or production deployment.
