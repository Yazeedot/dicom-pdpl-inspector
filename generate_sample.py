import datetime
import pydicom
from pydicom.dataset import FileDataset, FileMetaDataset
from pydicom.uid import ExplicitVRLittleEndian, CTImageStorage, generate_uid
import numpy as np

# 1. إعداد بيانات التعريف الأساسية للملف (File Meta)
file_meta = FileMetaDataset()
file_meta.MediaStorageSOPClassUID = CTImageStorage
file_meta.MediaStorageSOPInstanceUID = generate_uid()
file_meta.TransferSyntaxUID = ExplicitVRLittleEndian
file_meta.ImplementationClassUID = generate_uid()

# 2. إنشاء مجموعة البيانات (Dataset)
filename = "sample_with_phi.dcm"
ds = FileDataset(filename, {}, file_meta=file_meta, preamble=b"\0" * 128)

# 3. بيانات المريض الحساسة (PHI) - التي ستكشفها أداتك وتنظفها
ds.PatientName = "Alotaibi^Mohammed^Saud"
ds.PatientID = "MRN-2026-88412"
ds.PatientBirthDate = "19850412"
ds.PatientSex = "M"
ds.PatientAge = "041Y"

# 4. بيانات المؤسسة والطبيب (تندرج تحت الخصوصية)
ds.InstitutionName = "King Fahad Medical City - Riyadh"
ds.ReferringPhysicianName = "Dr^Ahmed^Alharbi"
ds.AccessionNumber = "ACC-993812"

# 5. البيانات الفنية للجهاز (التي تهم مهندس البايوميدكال)
ds.Modality = "CT"
ds.Manufacturer = "GE MEDICAL SYSTEMS"
ds.ManufacturerModelName = "Revolution EVO"
ds.DeviceSerialNumber = "SN-GE-774120"
ds.KVP = "120"
ds.SliceThickness = "1.25"
ds.StudyDate = datetime.date.today().strftime('%Y%m%d')
ds.StudyDescription = "CHEST CT WITH CONTRAST"

# 6. المعرفات الفريدة (UIDs)
ds.StudyInstanceUID = generate_uid()
ds.SeriesInstanceUID = generate_uid()
ds.SOPInstanceUID = file_meta.MediaStorageSOPInstanceUID
ds.SOPClassUID = file_meta.MediaStorageSOPClassUID

# 7. إضافة صورة رمادية بسيطة (64x64 بكسل) ليكون الملف صالحاً للفتح في أي عارض PACS
ds.Rows = 64
ds.Columns = 64
ds.SamplesPerPixel = 1
ds.PhotometricInterpretation = "MONOCHROME2"
ds.PixelRepresentation = 0
ds.BitsAllocated = 16
ds.BitsStored = 12
ds.HighBit = 11
ds.PixelData = np.random.randint(0, 4095, size=(64, 64), dtype=np.uint16).tobytes()

# حفظ الملف
ds.save_as(filename, write_like_original=False)
print(f"تم إنشاء الملف بنجاح: {filename}")
