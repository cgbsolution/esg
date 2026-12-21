"use client";

// UI strings for the plant contributor (F1) and checker (F2) flows in English,
// Hindi, Kannada and Tamil. Every key exists in all four languages: the
// typed Record<EsgKey, string> fails the build otherwise, and the every-route
// e2e check fails on an untranslated key.
// Hindi, Kannada and Tamil strings are machine-drafted and are flagged for
// native-speaker review before go-live.
//
// The chosen language is one setting for the whole browser: every screen that
// calls useEsgI18n follows a change made on any other.

import { useCallback, useSyncExternalStore } from "react";

export type EsgLocale = "en" | "hi" | "kn" | "ta";
export const LOCALES: { code: EsgLocale; label: string }[] = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "kn", label: "ಕನ್ನಡ" },
  { code: "ta", label: "தமிழ்" },
];

const en = {
  myTasks: "My entries",
  myTasksDesc: "Your data items for each month, with due dates. Open an item to enter the value and attach the bill.",
  reviewQueue: "Review queue",
  reviewQueueDesc: "Values your site's contributors have submitted. Compare each value with its evidence, then approve or return it.",
  month: "Month",
  due: "Due",
  dueOn: "Due {date}",
  done: "done",
  ofDone: "{done} of {total} done",
  returnedCount: "{n} returned",
  overdueCount: "{n} past the due date",
  overdue: "Overdue",
  status: "Status",
  item: "Item",
  site: "Site",
  open: "Open",
  submitted: "Submitted",
  returned: "Returned",
  approved: "Approved",
  superseded: "Superseded",
  openItem: "Open",
  viewItem: "View",
  noTasks: "No tasks for this month",
  noTasksDesc: "Nothing has been assigned to you for this month.",
  nothingToReview: "Nothing to review",
  nothingToReviewDesc: "Submitted values will appear here.",
  loading: "Loading…",
  loadError: "This could not be loaded",
  noAccess: "No access",
  retry: "Try again",
  enterValue: "Enter the value",
  value: "Value",
  unit: "Unit",
  comment: "Comment (optional)",
  evidence: "Evidence",
  uploadBill: "Upload the bill",
  takePhoto: "Take a photo",
  uploadHint: "PDF or photo, up to 15 MB.",
  uploading: "Uploading…",
  uploadedOk: "File attached.",
  noEvidence: "No file attached yet.",
  extract: "Read the bill with AI",
  extracting: "Reading the bill…",
  extracted: "AI read these fields from the bill. Check each one — fields in amber need your attention.",
  aiNote: "AI only reads the bill. You decide the value, and your checker approves it.",
  field: "Field",
  readFromBill: "Read from the bill",
  confidence: "confidence",
  lowConfidence: "Low confidence — please check",
  correctField: "Correct this field",
  corrected: "Checked",
  aiRead: "AI read: {v}",
  notFound: "Not found on the bill",
  useValue: "Use this value",
  fieldConsumerNo: "Consumer number",
  fieldBillingPeriod: "Billing period",
  fieldUnitsKwh: "Units consumed (kWh)",
  fieldDemandKva: "Recorded demand (kVA)",
  fieldAmountInr: "Amount payable (INR)",
  lastMonth: "Last month",
  noLastMonth: "No value for last month",
  variance: "Change vs last month",
  varianceWarn: "This is more than 25% different from last month. Check the value or add a comment explaining why.",
  submit: "Submit for checking",
  submitting: "Submitting…",
  submittedOk: "Submitted. Your checker will review it.",
  submittedValue: "Submitted value",
  conversion: "Unit conversion",
  valueRequired: "Enter a value first.",
  evidenceMissing: "Attach the bill or invoice before submitting.",
  returnedBy: "Returned by the checker",
  checkerComment: "Checker's comment",
  readOnly: "This item can no longer be edited.",
  back: "Back to my entries",
  backToQueue: "Back to the review queue",
  nextItem: "Next open item",
  approve: "Approve",
  returnIt: "Return with comment",
  returnReason: "What needs to change?",
  commentRequired: "A comment is required.",
  cancel: "Cancel",
  approvedOk: "Approved.",
  returnedOk: "Returned to the contributor.",
  makerIsYou: "You entered this value, so someone else must check it.",
  ownSubmission: "Your submission",
  submittedBy: "Submitted by",
  submittedOn: "Submitted on",
  language: "Language",
  duplicateFile: "This exact file was uploaded before",
  duplicateFileDesc: "{name} was first uploaded on {date}. Check you are not attaching last month's bill again.",
  attached: "Attached",
  required: "Evidence required",
  periodLocked: "This month is locked. Changes need a restatement.",
  side: "Value and evidence side by side",
  viewer: "Evidence viewer",
  openFile: "Open",
  noPreview: "No preview for this file type — use Open.",
  aiFields: "Fields read by AI",
  correctedByUser: "Checked by the contributor",
  asReadByAi: "As read by AI",
  aiAssisted: "AI-assisted",
  readBill: "Read the bill",
  readerNote: "The Test reader (not for production) reads only the printed text of PDF bills. It cannot read photos or scans: type the value from those.",
  extractedBuiltIn: "The Test reader read these fields from the bill. Check each one — fields in amber need your attention.",
  readOpens: "The bill opens on its own page: check what was read there, tick anything unsure against the bill, and confirm it.",
  confirmBill: "Confirm the bill first",
  billFields: "Fields read from the bill",
  attachPhoto: "Attach a photo of the bill",
  builtInRead: "Read from the bill: {v}",
  asReadFromBill: "As read from the bill",
  waiting: "Waiting for me",
  tabReturned: "Returned",
  tabApproved: "Approved",
  maker: "Maker",
  mon1: "Jan",
  mon2: "Feb",
  mon3: "Mar",
  mon4: "Apr",
  mon5: "May",
  mon6: "Jun",
  mon7: "Jul",
  mon8: "Aug",
  mon9: "Sep",
  mon10: "Oct",
  mon11: "Nov",
  mon12: "Dec",
};

export type EsgKey = keyof typeof en;

const hi: Record<EsgKey, string> = {
  myTasks: "मेरे ईएसजी कार्य",
  myTasksDesc: "हर महीने के आपके डेटा आइटम और नियत तिथियाँ। मान दर्ज करने और बिल लगाने के लिए आइटम खोलें।",
  reviewQueue: "जाँच कतार",
  reviewQueueDesc: "आपकी साइट के योगदानकर्ताओं द्वारा जमा किए गए मान। हर मान की तुलना उसके साक्ष्य से करें, फिर स्वीकृत करें या लौटाएँ।",
  month: "महीना",
  due: "नियत तिथि",
  dueOn: "नियत तिथि {date}",
  done: "पूर्ण",
  ofDone: "{total} में से {done} पूर्ण",
  returnedCount: "{n} लौटाए गए",
  overdueCount: "{n} की नियत तिथि निकल गई",
  overdue: "देर हो गई",
  status: "स्थिति",
  item: "आइटम",
  site: "साइट",
  open: "खुला",
  submitted: "जमा किया गया",
  returned: "लौटाया गया",
  approved: "स्वीकृत",
  superseded: "प्रतिस्थापित",
  openItem: "खोलें",
  viewItem: "देखें",
  noTasks: "इस महीने कोई कार्य नहीं",
  noTasksDesc: "इस महीने आपको कुछ भी सौंपा नहीं गया है।",
  nothingToReview: "जाँचने के लिए कुछ नहीं",
  nothingToReviewDesc: "जमा किए गए मान यहाँ दिखेंगे।",
  loading: "लोड हो रहा है…",
  loadError: "यह लोड नहीं हो सका",
  noAccess: "पहुँच नहीं है",
  retry: "फिर से प्रयास करें",
  enterValue: "मान दर्ज करें",
  value: "मान",
  unit: "इकाई",
  comment: "टिप्पणी (वैकल्पिक)",
  evidence: "साक्ष्य",
  uploadBill: "बिल अपलोड करें",
  takePhoto: "फ़ोटो लें",
  uploadHint: "पीडीएफ़ या फ़ोटो, 15 एमबी तक।",
  uploading: "अपलोड हो रहा है…",
  uploadedOk: "फ़ाइल संलग्न हो गई।",
  noEvidence: "अभी कोई फ़ाइल संलग्न नहीं है।",
  extract: "एआई से बिल पढ़ें",
  extracting: "बिल पढ़ा जा रहा है…",
  extracted: "एआई ने बिल से ये फ़ील्ड पढ़े। हर फ़ील्ड जाँचें — पीले रंग वाले फ़ील्ड पर ध्यान दें।",
  aiNote: "एआई केवल बिल पढ़ता है। मान आप तय करते हैं, और आपका जाँचकर्ता उसे स्वीकृत करता है।",
  field: "फ़ील्ड",
  readFromBill: "बिल से पढ़ा गया",
  confidence: "विश्वास",
  lowConfidence: "कम विश्वास — कृपया जाँचें",
  correctField: "यह फ़ील्ड सुधारें",
  corrected: "जाँच लिया",
  aiRead: "एआई ने पढ़ा: {v}",
  notFound: "बिल पर नहीं मिला",
  useValue: "यह मान उपयोग करें",
  fieldConsumerNo: "उपभोक्ता संख्या",
  fieldBillingPeriod: "बिलिंग अवधि",
  fieldUnitsKwh: "खपत यूनिट (kWh)",
  fieldDemandKva: "दर्ज माँग (kVA)",
  fieldAmountInr: "देय राशि (INR)",
  lastMonth: "पिछला महीना",
  noLastMonth: "पिछले महीने का कोई मान नहीं",
  variance: "पिछले महीने से बदलाव",
  varianceWarn: "यह पिछले महीने से 25% से अधिक अलग है। मान जाँचें या कारण बताते हुए टिप्पणी जोड़ें।",
  submit: "जाँच के लिए जमा करें",
  submitting: "जमा किया जा रहा है…",
  submittedOk: "जमा हो गया। आपका जाँचकर्ता इसकी समीक्षा करेगा।",
  submittedValue: "जमा किया गया मान",
  conversion: "इकाई रूपांतरण",
  valueRequired: "पहले मान दर्ज करें।",
  evidenceMissing: "जमा करने से पहले बिल या चालान संलग्न करें।",
  returnedBy: "जाँचकर्ता द्वारा लौटाया गया",
  checkerComment: "जाँचकर्ता की टिप्पणी",
  readOnly: "इस आइटम को अब बदला नहीं जा सकता।",
  back: "मेरे कार्यों पर वापस",
  backToQueue: "जाँच कतार पर वापस",
  nextItem: "अगला खुला आइटम",
  approve: "स्वीकृत करें",
  returnIt: "टिप्पणी के साथ लौटाएँ",
  returnReason: "क्या बदलना है?",
  commentRequired: "टिप्पणी आवश्यक है।",
  cancel: "रद्द करें",
  approvedOk: "स्वीकृत।",
  returnedOk: "योगदानकर्ता को लौटा दिया गया।",
  makerIsYou: "यह मान आपने दर्ज किया है, इसलिए किसी और को इसे जाँचना होगा।",
  ownSubmission: "आपकी प्रविष्टि",
  submittedBy: "जमा करने वाले",
  submittedOn: "जमा करने की तिथि",
  language: "भाषा",
  duplicateFile: "यही फ़ाइल पहले भी अपलोड की गई थी",
  duplicateFileDesc: "{name} पहली बार {date} को अपलोड की गई थी। जाँचें कि आप पिछले महीने का बिल दोबारा तो नहीं लगा रहे।",
  attached: "संलग्न",
  required: "साक्ष्य आवश्यक",
  periodLocked: "यह महीना लॉक है। बदलाव के लिए पुनर्कथन आवश्यक है।",
  side: "मान और साक्ष्य साथ-साथ",
  viewer: "साक्ष्य दर्शक",
  openFile: "खोलें",
  noPreview: "इस फ़ाइल का पूर्वावलोकन नहीं है — खोलें का उपयोग करें।",
  aiFields: "एआई द्वारा पढ़े गए फ़ील्ड",
  correctedByUser: "योगदानकर्ता ने जाँच लिया",
  asReadByAi: "जैसा एआई ने पढ़ा",
  aiAssisted: "एआई-सहायता प्राप्त",
  readBill: "बिल पढ़ें",
  readerNote: "टेस्ट रीडर (उत्पादन के लिए नहीं) केवल पीडीएफ़ बिल का छपा टेक्स्ट पढ़ता है। यह फ़ोटो या स्कैन नहीं पढ़ सकता: उनसे मान स्वयं लिखें।",
  extractedBuiltIn: "टेस्ट रीडर ने बिल से ये फ़ील्ड पढ़े। हर फ़ील्ड जाँचें — पीले रंग वाले फ़ील्ड पर ध्यान दें।",
  readOpens: "बिल अपने पेज पर खुलता है: वहाँ पढ़ा गया जाँचें, जिन पर संदेह हो उन्हें बिल से मिलाकर टिक करें, और पुष्टि करें।",
  confirmBill: "पहले बिल की पुष्टि करें",
  billFields: "बिल से पढ़े गए फ़ील्ड",
  attachPhoto: "बिल की फ़ोटो लगाएँ",
  builtInRead: "बिल से पढ़ा: {v}",
  asReadFromBill: "बिल में जैसा पढ़ा",
  waiting: "मेरी प्रतीक्षा में",
  tabReturned: "लौटाए गए",
  tabApproved: "स्वीकृत",
  maker: "दर्ज करने वाले",
  mon1: "जन",
  mon2: "फ़र",
  mon3: "मार्च",
  mon4: "अप्रै",
  mon5: "मई",
  mon6: "जून",
  mon7: "जुला",
  mon8: "अग",
  mon9: "सितं",
  mon10: "अक्टू",
  mon11: "नवं",
  mon12: "दिसं",
};

const kn: Record<EsgKey, string> = {
  myTasks: "ನನ್ನ ಇಎಸ್‌ಜಿ ಕಾರ್ಯಗಳು",
  myTasksDesc: "ಪ್ರತಿ ತಿಂಗಳ ನಿಮ್ಮ ಡೇಟಾ ಐಟಂಗಳು ಮತ್ತು ಗಡುವುಗಳು. ಮೌಲ್ಯ ನಮೂದಿಸಲು ಮತ್ತು ಬಿಲ್ ಲಗತ್ತಿಸಲು ಐಟಂ ತೆರೆಯಿರಿ.",
  reviewQueue: "ಪರಿಶೀಲನಾ ಸರತಿ",
  reviewQueueDesc: "ನಿಮ್ಮ ಸೈಟ್‌ನ ಕೊಡುಗೆದಾರರು ಸಲ್ಲಿಸಿದ ಮೌಲ್ಯಗಳು. ಪ್ರತಿ ಮೌಲ್ಯವನ್ನು ಅದರ ಸಾಕ್ಷ್ಯದೊಂದಿಗೆ ಹೋಲಿಸಿ, ನಂತರ ಅನುಮೋದಿಸಿ ಅಥವಾ ಹಿಂತಿರುಗಿಸಿ.",
  month: "ತಿಂಗಳು",
  due: "ಗಡುವು",
  dueOn: "ಗಡುವು {date}",
  done: "ಪೂರ್ಣ",
  ofDone: "{total} ರಲ್ಲಿ {done} ಪೂರ್ಣ",
  returnedCount: "{n} ಹಿಂತಿರುಗಿಸಲಾಗಿದೆ",
  overdueCount: "{n} ಗಡುವು ಮೀರಿದೆ",
  overdue: "ಗಡುವು ಮೀರಿದೆ",
  status: "ಸ್ಥಿತಿ",
  item: "ಐಟಂ",
  site: "ಸೈಟ್",
  open: "ತೆರೆದಿದೆ",
  submitted: "ಸಲ್ಲಿಸಲಾಗಿದೆ",
  returned: "ಹಿಂತಿರುಗಿಸಲಾಗಿದೆ",
  approved: "ಅನುಮೋದಿಸಲಾಗಿದೆ",
  superseded: "ಬದಲಾಯಿಸಲಾಗಿದೆ",
  openItem: "ತೆರೆಯಿರಿ",
  viewItem: "ನೋಡಿ",
  noTasks: "ಈ ತಿಂಗಳು ಯಾವುದೇ ಕಾರ್ಯಗಳಿಲ್ಲ",
  noTasksDesc: "ಈ ತಿಂಗಳು ನಿಮಗೆ ಏನನ್ನೂ ನಿಯೋಜಿಸಲಾಗಿಲ್ಲ.",
  nothingToReview: "ಪರಿಶೀಲಿಸಲು ಏನೂ ಇಲ್ಲ",
  nothingToReviewDesc: "ಸಲ್ಲಿಸಿದ ಮೌಲ್ಯಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.",
  loading: "ಲೋಡ್ ಆಗುತ್ತಿದೆ…",
  loadError: "ಇದನ್ನು ಲೋಡ್ ಮಾಡಲು ಆಗಲಿಲ್ಲ",
  noAccess: "ಪ್ರವೇಶವಿಲ್ಲ",
  retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
  enterValue: "ಮೌಲ್ಯ ನಮೂದಿಸಿ",
  value: "ಮೌಲ್ಯ",
  unit: "ಘಟಕ",
  comment: "ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ)",
  evidence: "ಸಾಕ್ಷ್ಯ",
  uploadBill: "ಬಿಲ್ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ",
  takePhoto: "ಫೋಟೋ ತೆಗೆಯಿರಿ",
  uploadHint: "ಪಿಡಿಎಫ್ ಅಥವಾ ಫೋಟೋ, 15 ಎಂಬಿ ವರೆಗೆ.",
  uploading: "ಅಪ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ…",
  uploadedOk: "ಫೈಲ್ ಲಗತ್ತಿಸಲಾಗಿದೆ.",
  noEvidence: "ಇನ್ನೂ ಯಾವುದೇ ಫೈಲ್ ಲಗತ್ತಿಸಿಲ್ಲ.",
  extract: "ಎಐ ಮೂಲಕ ಬಿಲ್ ಓದಿ",
  extracting: "ಬಿಲ್ ಓದಲಾಗುತ್ತಿದೆ…",
  extracted: "ಎಐ ಬಿಲ್‌ನಿಂದ ಈ ಕ್ಷೇತ್ರಗಳನ್ನು ಓದಿದೆ. ಪ್ರತಿಯೊಂದನ್ನು ಪರಿಶೀಲಿಸಿ — ಹಳದಿ ಕ್ಷೇತ್ರಗಳಿಗೆ ಗಮನ ಕೊಡಿ.",
  aiNote: "ಎಐ ಬಿಲ್ ಅನ್ನು ಮಾತ್ರ ಓದುತ್ತದೆ. ಮೌಲ್ಯವನ್ನು ನೀವು ನಿರ್ಧರಿಸುತ್ತೀರಿ, ನಿಮ್ಮ ಪರಿಶೀಲಕರು ಅನುಮೋದಿಸುತ್ತಾರೆ.",
  field: "ಕ್ಷೇತ್ರ",
  readFromBill: "ಬಿಲ್‌ನಿಂದ ಓದಿದ್ದು",
  confidence: "ವಿಶ್ವಾಸ",
  lowConfidence: "ಕಡಿಮೆ ವಿಶ್ವಾಸ — ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ",
  correctField: "ಈ ಕ್ಷೇತ್ರವನ್ನು ಸರಿಪಡಿಸಿ",
  corrected: "ಪರಿಶೀಲಿಸಲಾಗಿದೆ",
  aiRead: "ಎಐ ಓದಿದ್ದು: {v}",
  notFound: "ಬಿಲ್‌ನಲ್ಲಿ ಕಂಡುಬಂದಿಲ್ಲ",
  useValue: "ಈ ಮೌಲ್ಯ ಬಳಸಿ",
  fieldConsumerNo: "ಗ್ರಾಹಕ ಸಂಖ್ಯೆ",
  fieldBillingPeriod: "ಬಿಲ್ಲಿಂಗ್ ಅವಧಿ",
  fieldUnitsKwh: "ಬಳಸಿದ ಯೂನಿಟ್‌ಗಳು (kWh)",
  fieldDemandKva: "ದಾಖಲಾದ ಬೇಡಿಕೆ (kVA)",
  fieldAmountInr: "ಪಾವತಿಸಬೇಕಾದ ಮೊತ್ತ (INR)",
  lastMonth: "ಹಿಂದಿನ ತಿಂಗಳು",
  noLastMonth: "ಹಿಂದಿನ ತಿಂಗಳ ಮೌಲ್ಯ ಇಲ್ಲ",
  variance: "ಹಿಂದಿನ ತಿಂಗಳಿಂದ ಬದಲಾವಣೆ",
  varianceWarn: "ಇದು ಹಿಂದಿನ ತಿಂಗಳಿಗಿಂತ 25% ಕ್ಕಿಂತ ಹೆಚ್ಚು ಭಿನ್ನವಾಗಿದೆ. ಮೌಲ್ಯ ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಕಾರಣ ವಿವರಿಸುವ ಟಿಪ್ಪಣಿ ಸೇರಿಸಿ.",
  submit: "ಪರಿಶೀಲನೆಗೆ ಸಲ್ಲಿಸಿ",
  submitting: "ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ…",
  submittedOk: "ಸಲ್ಲಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ಪರಿಶೀಲಕರು ಇದನ್ನು ಪರಿಶೀಲಿಸುತ್ತಾರೆ.",
  submittedValue: "ಸಲ್ಲಿಸಿದ ಮೌಲ್ಯ",
  conversion: "ಘಟಕ ಪರಿವರ್ತನೆ",
  valueRequired: "ಮೊದಲು ಮೌಲ್ಯ ನಮೂದಿಸಿ.",
  evidenceMissing: "ಸಲ್ಲಿಸುವ ಮೊದಲು ಬಿಲ್ ಅಥವಾ ಇನ್‌ವಾಯ್ಸ್ ಲಗತ್ತಿಸಿ.",
  returnedBy: "ಪರಿಶೀಲಕರು ಹಿಂತಿರುಗಿಸಿದ್ದಾರೆ",
  checkerComment: "ಪರಿಶೀಲಕರ ಟಿಪ್ಪಣಿ",
  readOnly: "ಈ ಐಟಂ ಅನ್ನು ಇನ್ನು ಬದಲಾಯಿಸಲಾಗುವುದಿಲ್ಲ.",
  back: "ನನ್ನ ಕಾರ್ಯಗಳಿಗೆ ಹಿಂತಿರುಗಿ",
  backToQueue: "ಪರಿಶೀಲನಾ ಸರತಿಗೆ ಹಿಂತಿರುಗಿ",
  nextItem: "ಮುಂದಿನ ತೆರೆದ ಐಟಂ",
  approve: "ಅನುಮೋದಿಸಿ",
  returnIt: "ಟಿಪ್ಪಣಿಯೊಂದಿಗೆ ಹಿಂತಿರುಗಿಸಿ",
  returnReason: "ಏನು ಬದಲಾಗಬೇಕು?",
  commentRequired: "ಟಿಪ್ಪಣಿ ಅಗತ್ಯ.",
  cancel: "ರದ್ದುಮಾಡಿ",
  approvedOk: "ಅನುಮೋದಿಸಲಾಗಿದೆ.",
  returnedOk: "ಕೊಡುಗೆದಾರರಿಗೆ ಹಿಂತಿರುಗಿಸಲಾಗಿದೆ.",
  makerIsYou: "ಈ ಮೌಲ್ಯವನ್ನು ನೀವು ನಮೂದಿಸಿದ್ದೀರಿ, ಆದ್ದರಿಂದ ಬೇರೊಬ್ಬರು ಇದನ್ನು ಪರಿಶೀಲಿಸಬೇಕು.",
  ownSubmission: "ನಿಮ್ಮ ಸಲ್ಲಿಕೆ",
  submittedBy: "ಸಲ್ಲಿಸಿದವರು",
  submittedOn: "ಸಲ್ಲಿಸಿದ ದಿನಾಂಕ",
  language: "ಭಾಷೆ",
  duplicateFile: "ಇದೇ ಫೈಲ್ ಹಿಂದೆಯೂ ಅಪ್‌ಲೋಡ್ ಆಗಿತ್ತು",
  duplicateFileDesc: "{name} ಅನ್ನು ಮೊದಲು {date} ರಂದು ಅಪ್‌ಲೋಡ್ ಮಾಡಲಾಗಿತ್ತು. ಹಿಂದಿನ ತಿಂಗಳ ಬಿಲ್ ಅನ್ನು ಮತ್ತೆ ಲಗತ್ತಿಸುತ್ತಿಲ್ಲ ಎಂದು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
  attached: "ಲಗತ್ತಿಸಲಾಗಿದೆ",
  required: "ಸಾಕ್ಷ್ಯ ಅಗತ್ಯ",
  periodLocked: "ಈ ತಿಂಗಳು ಲಾಕ್ ಆಗಿದೆ. ಬದಲಾವಣೆಗೆ ಪುನರ್‌ಹೇಳಿಕೆ ಅಗತ್ಯ.",
  side: "ಮೌಲ್ಯ ಮತ್ತು ಸಾಕ್ಷ್ಯ ಅಕ್ಕಪಕ್ಕ",
  viewer: "ಸಾಕ್ಷ್ಯ ವೀಕ್ಷಕ",
  openFile: "ತೆರೆಯಿರಿ",
  noPreview: "ಈ ಫೈಲ್ ಪ್ರಕಾರಕ್ಕೆ ಮುನ್ನೋಟವಿಲ್ಲ — ತೆರೆಯಿರಿ ಬಳಸಿ.",
  aiFields: "ಎಐ ಓದಿದ ಕ್ಷೇತ್ರಗಳು",
  correctedByUser: "ಕೊಡುಗೆದಾರರು ಪರಿಶೀಲಿಸಿದ್ದಾರೆ",
  asReadByAi: "ಎಐ ಓದಿದಂತೆ",
  aiAssisted: "ಎಐ-ಸಹಾಯಿತ",
  readBill: "ಬಿಲ್ ಓದಿ",
  readerNote: "ಟೆಸ್ಟ್ ರೀಡರ್ (ಉತ್ಪಾದನೆಗೆ ಅಲ್ಲ) ಪಿಡಿಎಫ್ ಬಿಲ್‌ನ ಮುದ್ರಿತ ಪಠ್ಯವನ್ನು ಮಾತ್ರ ಓದುತ್ತದೆ. ಅದು ಫೋಟೋ ಅಥವಾ ಸ್ಕ್ಯಾನ್ ಓದಲಾರದು: ಅವುಗಳಿಂದ ಮೌಲ್ಯವನ್ನು ನೀವೇ ನಮೂದಿಸಿ.",
  extractedBuiltIn: "ಟೆಸ್ಟ್ ರೀಡರ್ ಬಿಲ್‌ನಿಂದ ಈ ಕ್ಷೇತ್ರಗಳನ್ನು ಓದಿದೆ. ಪ್ರತಿಯೊಂದನ್ನು ಪರಿಶೀಲಿಸಿ — ಹಳದಿ ಕ್ಷೇತ್ರಗಳಿಗೆ ಗಮನ ಕೊಡಿ.",
  readOpens: "ಬಿಲ್ ತನ್ನದೇ ಪುಟದಲ್ಲಿ ತೆರೆಯುತ್ತದೆ: ಅಲ್ಲಿ ಓದಿದ್ದನ್ನು ಪರಿಶೀಲಿಸಿ, ಖಚಿತವಿಲ್ಲದವನ್ನು ಬಿಲ್ ಜೊತೆ ಹೋಲಿಸಿ ಗುರುತಿಸಿ, ಮತ್ತು ದೃಢೀಕರಿಸಿ.",
  confirmBill: "ಮೊದಲು ಬಿಲ್ ಅನ್ನು ದೃಢೀಕರಿಸಿ",
  billFields: "ಬಿಲ್‌ನಿಂದ ಓದಿದ ಕ್ಷೇತ್ರಗಳು",
  attachPhoto: "ಬಿಲ್‌ನ ಫೋಟೋ ಲಗತ್ತಿಸಿ",
  builtInRead: "ಬಿಲ್‌ನಿಂದ ಓದಿದ್ದು: {v}",
  asReadFromBill: "ಬಿಲ್‌ನಲ್ಲಿ ಓದಿದಂತೆ",
  waiting: "ನನಗಾಗಿ ಕಾಯುತ್ತಿದೆ",
  tabReturned: "ಹಿಂತಿರುಗಿಸಿದವು",
  tabApproved: "ಅನುಮೋದಿತ",
  maker: "ನಮೂದಿಸಿದವರು",
  mon1: "ಜನ",
  mon2: "ಫೆಬ್ರ",
  mon3: "ಮಾರ್ಚ್",
  mon4: "ಏಪ್ರಿ",
  mon5: "ಮೇ",
  mon6: "ಜೂನ್",
  mon7: "ಜುಲೈ",
  mon8: "ಆಗ",
  mon9: "ಸೆಪ್ಟೆಂ",
  mon10: "ಅಕ್ಟೋ",
  mon11: "ನವೆಂ",
  mon12: "ಡಿಸೆಂ",
};

const ta: Record<EsgKey, string> = {
  myTasks: "என் பதிவுகள்",
  myTasksDesc: "ஒவ்வொரு மாதத்துக்கான உங்கள் தரவு உருப்படிகள், கடைசி தேதிகளுடன். மதிப்பை உள்ளிட்டு பில்லை இணைக்க உருப்படியைத் திறக்கவும்.",
  reviewQueue: "சரிபார்ப்பு வரிசை",
  reviewQueueDesc: "உங்கள் தளத்தின் பங்களிப்பாளர்கள் சமர்ப்பித்த மதிப்புகள். ஒவ்வொரு மதிப்பையும் அதன் ஆதாரத்துடன் ஒப்பிட்டு, ஒப்புதல் அளிக்கவும் அல்லது திருப்பி அனுப்பவும்.",
  month: "மாதம்",
  due: "கடைசி தேதி",
  dueOn: "கடைசி தேதி {date}",
  done: "முடிந்தது",
  ofDone: "{total}-இல் {done} முடிந்தது",
  returnedCount: "{n} திருப்பி அனுப்பப்பட்டது",
  overdueCount: "{n} கெடு தாண்டியது",
  overdue: "கெடு தாண்டியது",
  status: "நிலை",
  item: "உருப்படி",
  site: "தளம்",
  open: "திறந்துள்ளது",
  submitted: "சமர்ப்பிக்கப்பட்டது",
  returned: "திருப்பி அனுப்பப்பட்டது",
  approved: "ஒப்புதல் அளிக்கப்பட்டது",
  superseded: "மாற்றப்பட்டது",
  openItem: "திற",
  viewItem: "பார்",
  noTasks: "இந்த மாதத்துக்குப் பணிகள் இல்லை",
  noTasksDesc: "இந்த மாதத்துக்கு உங்களுக்கு எதுவும் ஒதுக்கப்படவில்லை.",
  nothingToReview: "சரிபார்க்க எதுவும் இல்லை",
  nothingToReviewDesc: "சமர்ப்பிக்கப்பட்ட மதிப்புகள் இங்கே தோன்றும்.",
  loading: "ஏற்றுகிறது…",
  loadError: "இதை ஏற்ற முடியவில்லை",
  noAccess: "அணுகல் இல்லை",
  retry: "மீண்டும் முயலவும்",
  enterValue: "மதிப்பை உள்ளிடவும்",
  value: "மதிப்பு",
  unit: "அலகு",
  comment: "குறிப்பு (விருப்பத்தேர்வு)",
  evidence: "ஆதாரம்",
  uploadBill: "பில்லைப் பதிவேற்றவும்",
  takePhoto: "புகைப்படம் எடுக்கவும்",
  uploadHint: "PDF அல்லது புகைப்படம், 15 MB வரை.",
  uploading: "பதிவேற்றுகிறது…",
  uploadedOk: "கோப்பு இணைக்கப்பட்டது.",
  noEvidence: "இன்னும் கோப்பு இணைக்கப்படவில்லை.",
  extract: "AI மூலம் பில்லைப் படிக்கவும்",
  extracting: "பில்லைப் படிக்கிறது…",
  extracted: "AI இந்தப் புலங்களைப் பில்லில் இருந்து படித்தது. ஒவ்வொன்றையும் சரிபார்க்கவும் — மஞ்சள் நிறப் புலங்களைக் கவனிக்கவும்.",
  aiNote: "AI பில்லைப் படிக்க மட்டுமே செய்யும். மதிப்பை நீங்கள் முடிவு செய்கிறீர்கள், உங்கள் சரிபார்ப்பாளர் ஒப்புதல் அளிக்கிறார்.",
  field: "புலம்",
  readFromBill: "பில்லில் படித்தது",
  confidence: "நம்பகத்தன்மை",
  lowConfidence: "குறைந்த நம்பகத்தன்மை — சரிபார்க்கவும்",
  correctField: "இந்தப் புலத்தைத் திருத்தவும்",
  corrected: "சரிபார்க்கப்பட்டது",
  aiRead: "AI படித்தது: {v}",
  notFound: "பில்லில் காணப்படவில்லை",
  useValue: "இந்த மதிப்பைப் பயன்படுத்தவும்",
  fieldConsumerNo: "நுகர்வோர் எண்",
  fieldBillingPeriod: "பில் காலம்",
  fieldUnitsKwh: "பயன்படுத்திய யூனிட்கள் (kWh)",
  fieldDemandKva: "பதிவான தேவை (kVA)",
  fieldAmountInr: "செலுத்த வேண்டிய தொகை (INR)",
  lastMonth: "கடந்த மாதம்",
  noLastMonth: "கடந்த மாதத்துக்கு மதிப்பு இல்லை",
  variance: "கடந்த மாதத்துடன் மாற்றம்",
  varianceWarn: "இது கடந்த மாதத்தை விட 25%-க்கும் மேல் வேறுபடுகிறது. மதிப்பைச் சரிபார்க்கவும் அல்லது காரணத்தைக் குறிப்பில் எழுதவும்.",
  submit: "சரிபார்ப்புக்குச் சமர்ப்பிக்கவும்",
  submitting: "சமர்ப்பிக்கிறது…",
  submittedOk: "சமர்ப்பிக்கப்பட்டது. உங்கள் சரிபார்ப்பாளர் இதைப் பார்ப்பார்.",
  submittedValue: "சமர்ப்பித்த மதிப்பு",
  conversion: "அலகு மாற்றம்",
  valueRequired: "முதலில் ஒரு மதிப்பை உள்ளிடவும்.",
  evidenceMissing: "சமர்ப்பிக்கும் முன் பில் அல்லது விலைப்பட்டியலை இணைக்கவும்.",
  returnedBy: "சரிபார்ப்பாளர் திருப்பி அனுப்பினார்",
  checkerComment: "சரிபார்ப்பாளரின் குறிப்பு",
  readOnly: "இந்த உருப்படியை இனி திருத்த முடியாது.",
  back: "என் பதிவுகளுக்குத் திரும்பு",
  backToQueue: "சரிபார்ப்பு வரிசைக்குத் திரும்பு",
  nextItem: "அடுத்த திறந்த உருப்படி",
  approve: "ஒப்புதல் அளி",
  returnIt: "குறிப்புடன் திருப்பி அனுப்பு",
  returnReason: "என்ன மாற வேண்டும்?",
  commentRequired: "குறிப்பு அவசியம்.",
  cancel: "ரத்து செய்",
  approvedOk: "ஒப்புதல் அளிக்கப்பட்டது.",
  returnedOk: "பங்களிப்பாளருக்குத் திருப்பி அனுப்பப்பட்டது.",
  makerIsYou: "இந்த மதிப்பை நீங்கள் உள்ளிட்டீர்கள், எனவே வேறொருவர் சரிபார்க்க வேண்டும்.",
  ownSubmission: "உங்கள் சமர்ப்பிப்பு",
  submittedBy: "சமர்ப்பித்தவர்",
  submittedOn: "சமர்ப்பித்த தேதி",
  language: "மொழி",
  duplicateFile: "இதே கோப்பு முன்பே பதிவேற்றப்பட்டது",
  duplicateFileDesc: "{name} முதலில் {date} அன்று பதிவேற்றப்பட்டது. கடந்த மாதப் பில்லை மீண்டும் இணைக்கவில்லை என்பதை உறுதிசெய்யவும்.",
  attached: "இணைக்கப்பட்டது",
  required: "ஆதாரம் அவசியம்",
  periodLocked: "இந்த மாதம் பூட்டப்பட்டுள்ளது. மாற்றங்களுக்கு மறுஅறிக்கை தேவை.",
  side: "மதிப்பும் ஆதாரமும் அருகருகே",
  viewer: "ஆதாரப் பார்வையாளர்",
  openFile: "திற",
  noPreview: "இந்தக் கோப்பு வகைக்கு முன்னோட்டம் இல்லை — 'திற' பயன்படுத்தவும்.",
  aiFields: "AI படித்த புலங்கள்",
  correctedByUser: "பங்களிப்பாளர் சரிபார்த்தது",
  asReadByAi: "AI படித்தபடி",
  aiAssisted: "AI உதவியுடன்",
  readBill: "பில்லைப் படிக்கவும்",
  readerNote: "சோதனை வாசிப்பான் (உற்பத்திக்கு அல்ல) PDF பில்லின் அச்சிட்ட உரையை மட்டுமே படிக்கும். புகைப்படம் அல்லது ஸ்கேனைப் படிக்க முடியாது: அவற்றிலிருந்து மதிப்பை நீங்களே உள்ளிடவும்.",
  extractedBuiltIn: "சோதனை வாசிப்பான் இந்தப் புலங்களைப் பில்லில் இருந்து படித்தது. ஒவ்வொன்றையும் சரிபார்க்கவும் — மஞ்சள் நிறப் புலங்களைக் கவனிக்கவும்.",
  readOpens: "பில் தனிப் பக்கத்தில் திறக்கும்: அங்கே படித்ததைச் சரிபார்த்து, உறுதியில்லாதவற்றைப் பில்லுடன் ஒப்பிட்டுக் குறியிட்டு, உறுதிப்படுத்தவும்.",
  confirmBill: "முதலில் பில்லை உறுதிப்படுத்தவும்",
  billFields: "பில்லிலிருந்து படித்த புலங்கள்",
  attachPhoto: "பில்லின் புகைப்படத்தை இணைக்கவும்",
  builtInRead: "பில்லிலிருந்து படித்தது: {v}",
  asReadFromBill: "பில்லில் படித்தபடி",
  waiting: "எனக்காகக் காத்திருப்பவை",
  tabReturned: "திருப்பி அனுப்பியவை",
  tabApproved: "ஒப்புதல் பெற்றவை",
  maker: "உள்ளிட்டவர்",
  mon1: "ஜன",
  mon2: "பிப்",
  mon3: "மார்",
  mon4: "ஏப்",
  mon5: "மே",
  mon6: "ஜூன்",
  mon7: "ஜூலை",
  mon8: "ஆக",
  mon9: "செப்",
  mon10: "அக்",
  mon11: "நவ",
  mon12: "டிச",
};

export const DICT: Record<EsgLocale, Record<EsgKey, string>> = { en, hi, kn, ta };

const STORE = "esg.locale";
const isLocale = (v: string | null | undefined): v is EsgLocale => !!v && v in DICT;

// One language for every screen in this browser, kept in localStorage and shared
// between components (and tabs) through a tiny external store.
const listeners = new Set<() => void>();
let chosen: EsgLocale | null = null;
let loaded = false;
function readChosen(): EsgLocale | null {
  if (!loaded && typeof window !== "undefined") {
    loaded = true;
    try {
      const v = window.localStorage.getItem(STORE);
      chosen = isLocale(v) ? v : null;
    } catch {
      /* storage unavailable */
    }
  }
  return chosen;
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (ev: StorageEvent) => {
    if (ev.key !== STORE) return;
    chosen = isLocale(ev.newValue) ? ev.newValue : null;
    fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}
export function setEsgLocale(l: EsgLocale) {
  chosen = l;
  loaded = true;
  try {
    window.localStorage.setItem(STORE, l);
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((fn) => fn());
}

/** Replace {name} placeholders. */
export function fill(s: string, vars: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

export function useEsgI18n(defaultLocale?: string) {
  // The person's own choice wins, then the company's default language, then English.
  const own = useSyncExternalStore(subscribe, readChosen, () => null);
  const locale: EsgLocale = own ?? (isLocale(defaultLocale) ? defaultLocale : "en");
  const setLocale = useCallback((l: EsgLocale) => setEsgLocale(l), []);
  const t = useCallback((k: EsgKey, vars?: Record<string, string | number>): string => {
    const s = DICT[locale][k] ?? DICT.en[k];
    return vars ? fill(s, vars) : s;
  }, [locale]);
  /** "May 2026" in the active language. */
  const monthLabel = useCallback((iso: string | null | undefined): string => {
    if (!iso) return "—";
    const [y, m] = iso.split("-");
    return `${t(`mon${Number(m)}` as EsgKey)} ${y}`;
  }, [t]);
  /** DD-MMM-YYYY with the month abbreviation in the active language, as the date falls in India. */
  const dateLabel = useCallback((iso: string | null | undefined): string => {
    if (!iso) return "—";
    let y: number, m: number, d: number;
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      [y, m, d] = iso.split("-").map(Number);
    } else {
      const ms = new Date(iso).getTime();
      if (Number.isNaN(ms)) return "—";
      const s = new Date(ms + 330 * 60_000);
      [y, m, d] = [s.getUTCFullYear(), s.getUTCMonth() + 1, s.getUTCDate()];
    }
    return `${String(d).padStart(2, "0")}-${t(`mon${m}` as EsgKey)}-${y}`;
  }, [t]);
  const statusLabel = useCallback((s: string): string => {
    const k = ({ OPEN: "open", SUBMITTED: "submitted", RETURNED: "returned", APPROVED: "approved", SUPERSEDED: "superseded" } as Record<string, EsgKey>)[s];
    return k ? t(k) : s;
  }, [t]);
  return { locale, setLocale, t, monthLabel, dateLabel, statusLabel };
}

export type EsgI18n = ReturnType<typeof useEsgI18n>;

/** Metric name in the active locale (falls back to English). */
export function metricName(item: { metricName?: string | null; metricNameHi?: string | null; metricNameKn?: string | null; metricNameTa?: string | null }, locale: EsgLocale): string {
  if (locale === "hi" && item.metricNameHi) return item.metricNameHi;
  if (locale === "kn" && item.metricNameKn) return item.metricNameKn;
  if (locale === "ta" && item.metricNameTa) return item.metricNameTa;
  return item.metricName ?? "";
}

/** Bill field label key for an AI-extracted field name. */
export const FIELD_KEY: Record<string, EsgKey> = {
  consumerNo: "fieldConsumerNo",
  billingPeriod: "fieldBillingPeriod",
  unitsKwh: "fieldUnitsKwh",
  demandKva: "fieldDemandKva",
  amountInr: "fieldAmountInr",
};

/** A field read from a bill, in words: a screen never shows the field's internal name. */
export function fieldLabel(k: string, f: { label?: string | null } | null | undefined, t: (key: EsgKey) => string): string {
  if (FIELD_KEY[k]) return t(FIELD_KEY[k]);
  if (f?.label) return f.label;
  const s = k.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
