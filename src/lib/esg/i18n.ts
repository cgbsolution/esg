"use client";

// UI strings for the plant contributor (F1) and checker (F2) flows in English,
// Hindi and Kannada. Every key exists in all three languages — the
// completeness check in e2e/esg/mobile.spec.ts fails otherwise.
// Hindi and Kannada strings are machine-drafted for the demo and are flagged
// for native-speaker review before go-live.

import { useCallback, useEffect, useState } from "react";

export type EsgLocale = "en" | "hi" | "kn";
export const LOCALES: { code: EsgLocale; label: string }[] = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "kn", label: "ಕನ್ನಡ" },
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
  corrected: "Corrected",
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
  back: "Back to my tasks",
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
  correctedByUser: "Corrected by the contributor",
  asReadByAi: "As read by AI",
  aiAssisted: "AI-assisted",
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
  corrected: "सुधारा गया",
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
  correctedByUser: "योगदानकर्ता द्वारा सुधारा गया",
  asReadByAi: "जैसा एआई ने पढ़ा",
  aiAssisted: "एआई-सहायता प्राप्त",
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
  corrected: "ಸರಿಪಡಿಸಲಾಗಿದೆ",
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
  correctedByUser: "ಕೊಡುಗೆದಾರರು ಸರಿಪಡಿಸಿದ್ದಾರೆ",
  asReadByAi: "ಎಐ ಓದಿದಂತೆ",
  aiAssisted: "ಎಐ-ಸಹಾಯಿತ",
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

export const DICT: Record<EsgLocale, Record<EsgKey, string>> = { en, hi, kn };

const STORE = "esg.locale";

/** Replace {name} placeholders. */
export function fill(s: string, vars: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

export function useEsgI18n(defaultLocale?: string) {
  const [locale, setLocaleState] = useState<EsgLocale>("en");
  useEffect(() => {
    let v: string | null = null;
    try {
      v = window.localStorage.getItem(STORE);
    } catch {
      /* storage unavailable */
    }
    const pick = v && v in DICT ? v : defaultLocale && defaultLocale in DICT ? defaultLocale : null;
    if (pick) setLocaleState(pick as EsgLocale);
  }, [defaultLocale]);
  const setLocale = useCallback((l: EsgLocale) => {
    setLocaleState(l);
    try {
      window.localStorage.setItem(STORE, l);
    } catch {
      /* storage unavailable */
    }
  }, []);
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
  /** DD-MMM-YYYY with the month abbreviation in the active language. */
  const dateLabel = useCallback((iso: string | null | undefined): string => {
    if (!iso) return "—";
    const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
    if (Number.isNaN(d.getTime())) return "—";
    return `${String(d.getDate()).padStart(2, "0")}-${t(`mon${d.getMonth() + 1}` as EsgKey)}-${d.getFullYear()}`;
  }, [t]);
  const statusLabel = useCallback((s: string): string => {
    const k = ({ OPEN: "open", SUBMITTED: "submitted", RETURNED: "returned", APPROVED: "approved", SUPERSEDED: "superseded" } as Record<string, EsgKey>)[s];
    return k ? t(k) : s;
  }, [t]);
  return { locale, setLocale, t, monthLabel, dateLabel, statusLabel };
}

export type EsgI18n = ReturnType<typeof useEsgI18n>;

/** Metric name in the active locale (falls back to English). */
export function metricName(item: { metricName?: string | null; metricNameHi?: string | null; metricNameKn?: string | null }, locale: EsgLocale): string {
  if (locale === "hi" && item.metricNameHi) return item.metricNameHi;
  if (locale === "kn" && item.metricNameKn) return item.metricNameKn;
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
