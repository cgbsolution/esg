"use client";

// Social and governance (WS6): what the API sends, the words of the forms screens
// and the blocks the BRSR workspace shares with them.
//
// The forms are filled by HR, safety, legal, CSR and customer-service owners, so
// their words come in English, Hindi, Kannada and Tamil (defineCompleteMessages
// makes a missing key a type error). Table, row and column labels come from the
// API in the chosen language. The Hindi, Kannada and Tamil text is a
// machine-assisted draft, flagged for native-speaker review before go-live.

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RestatedMark, type Restated } from "@/components/esg/restated";
import { LineageValue } from "@/components/esg/ui";
import { fmtValue } from "@/lib/esg/format";
import { defineCompleteMessages, useMessages } from "@/lib/esg/messages";
import { cn } from "@/lib/utils";
import type { FyCell, Figure } from "@/app/(portal)/_reporting/figures";

// ── types ───────────────────────────────────────────────────────────────────
export type LayoutCell = { code: string; op: string; unit: string; editable: boolean };
export type Layout = {
  key: string; brsr: string; principle: string; title: string; owner: string; gri: string[]; indicator: string; feed: string | null; note: string | null;
  cols: { key: string; label: string }[]; rows: { key: string; label: string; cells: Record<string, LayoutCell> }[];
};
export type FormItem = {
  key: string; brsr: string; principle: string; title: string; owner: string; gri: string[]; indicator: string; feed: string | null;
  status: string; counts: Record<string, number>;
};
export type FormsOut = { fy: string; catalogue: string; month: string; periodStatus: string | null; principles: { key: string; label: string }[]; forms: FormItem[] };
export type Entry = {
  state: string; draft: number | null; value: number | null; recordId: string | null; taskId: string | null; maker: string | null; makerId: string | null;
  checker: string | null; reviewComment: string | null; origin: string | null; lastComment: string | null;
};
export type FormOut = Layout & {
  fy: string; status: string; counts: Record<string, number>; periodStatus: string | null; locked: boolean; month: string; catalogue: string;
  entries: Record<string, Entry>; cells: Record<string, { value: number | null; note: string | null; formula: string | null }>;
  checks: { code: string; row: string; col: string; message: string }[];
  canEdit: boolean; canReview: boolean; reasonCodes: { code: string; label: string }[];
};
export type MatrixCell = { value: string; policies: string[]; detail?: string };
/** A Section B question. "principle" rows answer for each principle (cells); "company" rows (7, 8, 9) answer once (value). */
export type MatrixRow = {
  key: string; label: string; scope?: "principle" | "company"; kind?: "yesno" | "text"; value?: string; detail?: string | null;
  cells: Record<string, MatrixCell>;
};
export type PolicyMatrix = {
  fy: string; principles: string[]; rows: MatrixRow[]; policies: Record<string, string>;
  missing: string[]; answered?: Record<string, boolean>; source: string;
};

// ── words of the forms screens ──────────────────────────────────────────────
const en = {
  title: "Social and governance forms",
  desc: "The BRSR social and governance tables, one form each, for the financial year. Enter the figures, save a draft, then submit; a reviewer approves or returns the whole form. Only approved figures reach the report.",
  yearLocked: "{fy} is locked. A figure changes only through a restatement.",
  yearOpen: "Figures are filed for {month}, the last month of {fy}.",
  form: "Form", owner: "Owner", status: "Status", progress: "Progress", approvedOf: "{n} of {m} approved", open: "Open",
  noForms: "No forms for this year.", allForms: "All forms", sectionA: "Section A", principle: "Principle {n}",
  EMPTY: "Not started", DRAFT: "Draft", SUBMITTED: "Waiting for review", RETURNED: "Returned", APPROVED: "Approved", FEED: "From the Safety page", FEED_HR: "From the HR returns",
  HR: "HR", SAFETY: "Safety", LEGAL: "Legal and secretarial", CSR: "CSR", FINANCE: "Finance", CUSTOMER: "Customer service",
  feedNote: "This table is filled every month, site by site, from each site's safety source: SafeOps360, or the monthly safety return from the site's incident register. It is not entered here.",
  openFeed: "Open the Safety page",
  feedNoteHr: "For {fy} this table is worked out from the monthly HR returns of each site: headcount at the latest month, leavers and wages over the year. It is not entered here.",
  openFeedHr: "Open HR and headcount",
  saveDraft: "Save draft", submit: "Submit for review", cancel: "Cancel", approve: "Approve", return: "Return",
  submitTitle: "Submit this form for review?",
  submitDesc: "Every figure you have entered goes to the reviewer. You cannot change them until they are approved or returned.",
  comment: "Comment (optional)",
  approveTitle: "Approve the form",
  approveDesc: "Every figure waiting on this form is approved together. Approved figures are used in the next calculation.",
  returnTitle: "Return the form",
  returnDesc: "Say what needs to change. The figures go back to the person who entered them.",
  whatToChange: "What needs to change",
  flagged: "Some figures on this form have a blocking flag. Choose a reason and explain in at least 20 characters.",
  reason: "Reason", explanation: "Explanation",
  saved: "Draft saved.", submittedMsg: "Submitted for review.", approvedMsg: "Approved.", returnedMsg: "Returned to the person who entered it.",
  checks: "Look again", reviewerSaid: "The reviewer said: {comment}",
  yes: "Yes", no: "No", workedOut: "Worked out from the figures above", unsaved: "{n} unsaved changes",
  ownFigures: "You entered figures on this form, so someone else reviews them.",
  waiting: "{n} figures wait for review.",
  enteredBy: "Entered by {name}", checkedBy: "Checked by {name}",
  VERIFIED_WITH_SITE: "Verified with site", PLANT_SHUTDOWN: "Plant shutdown", METER_REPLACED: "Meter replaced", OTHER: "Other",
  wholeNumber: "Enter a whole number.", notNegative: "Cannot be negative.", atMost100: "At most 100%.",
};
type K = keyof typeof en;

const hi: Record<K, string> = {
  title: "सामाजिक और शासन प्रपत्र",
  desc: "वित्त वर्ष के लिए BRSR की सामाजिक और शासन तालिकाएँ, हर एक का एक प्रपत्र। आँकड़े भरें, मसौदा सहेजें, फिर जमा करें; समीक्षक पूरा प्रपत्र स्वीकृत या वापस करता है। केवल स्वीकृत आँकड़े रिपोर्ट में जाते हैं।",
  yearLocked: "{fy} लॉक है। कोई आँकड़ा केवल पुनर्कथन से बदलता है।",
  yearOpen: "आँकड़े {fy} के अंतिम माह {month} के लिए दर्ज होते हैं।",
  form: "प्रपत्र", owner: "ज़िम्मेदार", status: "स्थिति", progress: "प्रगति", approvedOf: "{m} में से {n} स्वीकृत", open: "खोलें",
  noForms: "इस वर्ष के लिए कोई प्रपत्र नहीं।", allForms: "सभी प्रपत्र", sectionA: "खंड A", principle: "सिद्धांत {n}",
  EMPTY: "शुरू नहीं हुआ", DRAFT: "मसौदा", SUBMITTED: "समीक्षा की प्रतीक्षा", RETURNED: "वापस किया गया", APPROVED: "स्वीकृत", FEED: "सुरक्षा पेज से", FEED_HR: "मासिक HR रिटर्न से",
  HR: "मानव संसाधन", SAFETY: "सुरक्षा", LEGAL: "विधि और सचिवीय", CSR: "सीएसआर", FINANCE: "वित्त", CUSTOMER: "ग्राहक सेवा",
  feedNote: "यह तालिका हर महीने, साइट के अनुसार, हर साइट के सुरक्षा स्रोत से भरी जाती है: SafeOps360, या साइट के घटना रजिस्टर से मासिक सुरक्षा रिटर्न। इसे यहाँ नहीं भरा जाता।",
  openFeed: "सुरक्षा पेज खोलें",
  feedNoteHr: "{fy} के लिए यह तालिका हर साइट के मासिक HR रिटर्न से निकाली जाती है: कर्मचारी संख्या वर्ष के अंतिम महीने की, छोड़ने वाले और वेतन पूरे वर्ष के। इसे यहाँ नहीं भरा जाता।",
  openFeedHr: "HR और कर्मचारी संख्या खोलें",
  saveDraft: "मसौदा सहेजें", submit: "समीक्षा के लिए जमा करें", cancel: "रद्द करें", approve: "स्वीकृत करें", return: "वापस करें",
  submitTitle: "यह प्रपत्र समीक्षा के लिए जमा करें?",
  submitDesc: "आपके भरे सभी आँकड़े समीक्षक के पास जाते हैं। स्वीकृत या वापस होने तक आप उन्हें बदल नहीं सकते।",
  comment: "टिप्पणी (वैकल्पिक)",
  approveTitle: "प्रपत्र स्वीकृत करें",
  approveDesc: "इस प्रपत्र पर प्रतीक्षारत सभी आँकड़े एक साथ स्वीकृत होते हैं। स्वीकृत आँकड़े अगली गणना में उपयोग होते हैं।",
  returnTitle: "प्रपत्र वापस करें",
  returnDesc: "बताएँ कि क्या बदलना है। आँकड़े भरने वाले व्यक्ति के पास वापस जाते हैं।",
  whatToChange: "क्या बदलना है",
  flagged: "इस प्रपत्र के कुछ आँकड़ों पर रोकने वाला संकेत है। कारण चुनें और कम से कम 20 अक्षरों में समझाएँ।",
  reason: "कारण", explanation: "स्पष्टीकरण",
  saved: "मसौदा सहेजा गया।", submittedMsg: "समीक्षा के लिए जमा किया गया।", approvedMsg: "स्वीकृत।", returnedMsg: "भरने वाले व्यक्ति को वापस किया गया।",
  checks: "फिर से देखें", reviewerSaid: "समीक्षक ने कहा: {comment}",
  yes: "हाँ", no: "नहीं", workedOut: "ऊपर के आँकड़ों से निकाला गया", unsaved: "{n} बिना सहेजे बदलाव",
  ownFigures: "इस प्रपत्र पर आँकड़े आपने भरे हैं, इसलिए कोई और उनकी समीक्षा करेगा।",
  waiting: "{n} आँकड़े समीक्षा की प्रतीक्षा में हैं।",
  enteredBy: "{name} द्वारा भरा गया", checkedBy: "{name} द्वारा जाँचा गया",
  VERIFIED_WITH_SITE: "साइट से सत्यापित", PLANT_SHUTDOWN: "संयंत्र बंद", METER_REPLACED: "मीटर बदला गया", OTHER: "अन्य",
  wholeNumber: "पूर्ण संख्या भरें।", notNegative: "ऋणात्मक नहीं हो सकता।", atMost100: "अधिकतम 100%।",
};

const kn: Record<K, string> = {
  title: "ಸಾಮಾಜಿಕ ಮತ್ತು ಆಡಳಿತ ನಮೂನೆಗಳು",
  desc: "ಹಣಕಾಸು ವರ್ಷಕ್ಕೆ BRSR ಸಾಮಾಜಿಕ ಮತ್ತು ಆಡಳಿತ ಕೋಷ್ಟಕಗಳು, ಪ್ರತಿಯೊಂದಕ್ಕೂ ಒಂದು ನಮೂನೆ. ಅಂಕಿಗಳನ್ನು ನಮೂದಿಸಿ, ಕರಡು ಉಳಿಸಿ, ನಂತರ ಸಲ್ಲಿಸಿ; ಪರಿಶೀಲಕರು ಇಡೀ ನಮೂನೆಯನ್ನು ಅನುಮೋದಿಸುತ್ತಾರೆ ಅಥವಾ ಹಿಂತಿರುಗಿಸುತ್ತಾರೆ. ಅನುಮೋದಿತ ಅಂಕಿಗಳು ಮಾತ್ರ ವರದಿಗೆ ಹೋಗುತ್ತವೆ.",
  yearLocked: "{fy} ಲಾಕ್ ಆಗಿದೆ. ಅಂಕಿಯು ಮರುಹೇಳಿಕೆಯ ಮೂಲಕ ಮಾತ್ರ ಬದಲಾಗುತ್ತದೆ.",
  yearOpen: "ಅಂಕಿಗಳನ್ನು {fy} ರ ಕೊನೆಯ ತಿಂಗಳು {month} ಗೆ ದಾಖಲಿಸಲಾಗುತ್ತದೆ.",
  form: "ನಮೂನೆ", owner: "ಹೊಣೆಗಾರರು", status: "ಸ್ಥಿತಿ", progress: "ಪ್ರಗತಿ", approvedOf: "{m} ರಲ್ಲಿ {n} ಅನುಮೋದಿತ", open: "ತೆರೆಯಿರಿ",
  noForms: "ಈ ವರ್ಷಕ್ಕೆ ನಮೂನೆಗಳಿಲ್ಲ.", allForms: "ಎಲ್ಲಾ ನಮೂನೆಗಳು", sectionA: "ವಿಭಾಗ A", principle: "ತತ್ವ {n}",
  EMPTY: "ಪ್ರಾರಂಭಿಸಿಲ್ಲ", DRAFT: "ಕರಡು", SUBMITTED: "ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿದೆ", RETURNED: "ಹಿಂತಿರುಗಿಸಲಾಗಿದೆ", APPROVED: "ಅನುಮೋದಿತ", FEED: "ಸುರಕ್ಷತಾ ಪುಟದಿಂದ", FEED_HR: "ಮಾಸಿಕ HR ವರದಿಗಳಿಂದ",
  HR: "ಮಾನವ ಸಂಪನ್ಮೂಲ", SAFETY: "ಸುರಕ್ಷತೆ", LEGAL: "ಕಾನೂನು ಮತ್ತು ಕಾರ್ಯದರ್ಶಿ", CSR: "ಸಿಎಸ್‌ಆರ್", FINANCE: "ಹಣಕಾಸು", CUSTOMER: "ಗ್ರಾಹಕ ಸೇವೆ",
  feedNote: "ಈ ಕೋಷ್ಟಕವನ್ನು ಪ್ರತಿ ತಿಂಗಳು, ತಾಣವಾರು, ಪ್ರತಿ ತಾಣದ ಸುರಕ್ಷತಾ ಮೂಲದಿಂದ ತುಂಬಲಾಗುತ್ತದೆ: SafeOps360, ಅಥವಾ ತಾಣದ ಘಟನಾ ರಿಜಿಸ್ಟರ್‌ನಿಂದ ಮಾಸಿಕ ಸುರಕ್ಷತಾ ವರದಿ. ಇದನ್ನು ಇಲ್ಲಿ ನಮೂದಿಸುವುದಿಲ್ಲ.",
  openFeed: "ಸುರಕ್ಷತಾ ಪುಟ ತೆರೆಯಿರಿ",
  feedNoteHr: "{fy} ಗಾಗಿ ಈ ಕೋಷ್ಟಕವನ್ನು ಪ್ರತಿ ತಾಣದ ಮಾಸಿಕ HR ವರದಿಗಳಿಂದ ಲೆಕ್ಕ ಹಾಕಲಾಗುತ್ತದೆ: ನೌಕರರ ಸಂಖ್ಯೆ ವರ್ಷದ ಕೊನೆಯ ತಿಂಗಳದ್ದು, ತೊರೆದವರು ಮತ್ತು ವೇತನ ಇಡೀ ವರ್ಷದ್ದು. ಇದನ್ನು ಇಲ್ಲಿ ನಮೂದಿಸುವುದಿಲ್ಲ.",
  openFeedHr: "HR ಮತ್ತು ನೌಕರರ ಸಂಖ್ಯೆ ತೆರೆಯಿರಿ",
  saveDraft: "ಕರಡು ಉಳಿಸಿ", submit: "ಪರಿಶೀಲನೆಗೆ ಸಲ್ಲಿಸಿ", cancel: "ರದ್ದುಮಾಡಿ", approve: "ಅನುಮೋದಿಸಿ", return: "ಹಿಂತಿರುಗಿಸಿ",
  submitTitle: "ಈ ನಮೂನೆಯನ್ನು ಪರಿಶೀಲನೆಗೆ ಸಲ್ಲಿಸುವುದೇ?",
  submitDesc: "ನೀವು ನಮೂದಿಸಿದ ಎಲ್ಲಾ ಅಂಕಿಗಳು ಪರಿಶೀಲಕರಿಗೆ ಹೋಗುತ್ತವೆ. ಅನುಮೋದನೆ ಅಥವಾ ಹಿಂತಿರುಗುವವರೆಗೆ ನೀವು ಅವುಗಳನ್ನು ಬದಲಿಸಲಾಗುವುದಿಲ್ಲ.",
  comment: "ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ)",
  approveTitle: "ನಮೂನೆಯನ್ನು ಅನುಮೋದಿಸಿ",
  approveDesc: "ಈ ನಮೂನೆಯಲ್ಲಿ ಕಾಯುತ್ತಿರುವ ಎಲ್ಲಾ ಅಂಕಿಗಳನ್ನು ಒಟ್ಟಿಗೆ ಅನುಮೋದಿಸಲಾಗುತ್ತದೆ. ಅನುಮೋದಿತ ಅಂಕಿಗಳನ್ನು ಮುಂದಿನ ಲೆಕ್ಕಾಚಾರದಲ್ಲಿ ಬಳಸಲಾಗುತ್ತದೆ.",
  returnTitle: "ನಮೂನೆಯನ್ನು ಹಿಂತಿರುಗಿಸಿ",
  returnDesc: "ಏನು ಬದಲಾಗಬೇಕು ಎಂದು ತಿಳಿಸಿ. ಅಂಕಿಗಳು ನಮೂದಿಸಿದ ವ್ಯಕ್ತಿಗೆ ಹಿಂತಿರುಗುತ್ತವೆ.",
  whatToChange: "ಏನು ಬದಲಾಗಬೇಕು",
  flagged: "ಈ ನಮೂನೆಯ ಕೆಲವು ಅಂಕಿಗಳಿಗೆ ತಡೆಯುವ ಸೂಚನೆ ಇದೆ. ಕಾರಣವನ್ನು ಆರಿಸಿ ಮತ್ತು ಕನಿಷ್ಠ 20 ಅಕ್ಷರಗಳಲ್ಲಿ ವಿವರಿಸಿ.",
  reason: "ಕಾರಣ", explanation: "ವಿವರಣೆ",
  saved: "ಕರಡು ಉಳಿಸಲಾಗಿದೆ.", submittedMsg: "ಪರಿಶೀಲನೆಗೆ ಸಲ್ಲಿಸಲಾಗಿದೆ.", approvedMsg: "ಅನುಮೋದಿಸಲಾಗಿದೆ.", returnedMsg: "ನಮೂದಿಸಿದ ವ್ಯಕ್ತಿಗೆ ಹಿಂತಿರುಗಿಸಲಾಗಿದೆ.",
  checks: "ಮತ್ತೊಮ್ಮೆ ನೋಡಿ", reviewerSaid: "ಪರಿಶೀಲಕರು ಹೇಳಿದ್ದು: {comment}",
  yes: "ಹೌದು", no: "ಇಲ್ಲ", workedOut: "ಮೇಲಿನ ಅಂಕಿಗಳಿಂದ ಲೆಕ್ಕಹಾಕಲಾಗಿದೆ", unsaved: "{n} ಉಳಿಸದ ಬದಲಾವಣೆಗಳು",
  ownFigures: "ಈ ನಮೂನೆಯಲ್ಲಿ ನೀವು ಅಂಕಿಗಳನ್ನು ನಮೂದಿಸಿದ್ದೀರಿ, ಆದ್ದರಿಂದ ಬೇರೆಯವರು ಅವುಗಳನ್ನು ಪರಿಶೀಲಿಸುತ್ತಾರೆ.",
  waiting: "{n} ಅಂಕಿಗಳು ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿವೆ.",
  enteredBy: "{name} ನಮೂದಿಸಿದ್ದು", checkedBy: "{name} ಪರಿಶೀಲಿಸಿದ್ದು",
  VERIFIED_WITH_SITE: "ಸೈಟ್‌ನೊಂದಿಗೆ ದೃಢೀಕರಿಸಲಾಗಿದೆ", PLANT_SHUTDOWN: "ಘಟಕ ಸ್ಥಗಿತ", METER_REPLACED: "ಮೀಟರ್ ಬದಲಿಸಲಾಗಿದೆ", OTHER: "ಇತರೆ",
  wholeNumber: "ಪೂರ್ಣ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ.", notNegative: "ಋಣಾತ್ಮಕವಾಗಿರಬಾರದು.", atMost100: "ಗರಿಷ್ಠ 100%.",
};

const ta: Record<K, string> = {
  title: "சமூக மற்றும் நிர்வாகப் படிவங்கள்",
  desc: "நிதியாண்டுக்கான BRSR சமூக மற்றும் நிர்வாக அட்டவணைகள், ஒவ்வொன்றுக்கும் ஒரு படிவம். எண்ணிக்கைகளை உள்ளிட்டு, வரைவைச் சேமித்து, பின்னர் சமர்ப்பிக்கவும்; மதிப்பாய்வாளர் முழுப் படிவத்தையும் அங்கீகரிப்பார் அல்லது திருப்பி அனுப்புவார். அங்கீகரிக்கப்பட்ட எண்ணிக்கைகள் மட்டுமே அறிக்கைக்குச் செல்லும்.",
  yearLocked: "{fy} பூட்டப்பட்டுள்ளது. ஒரு எண்ணிக்கை மறுஅறிவிப்பின் மூலம் மட்டுமே மாறும்.",
  yearOpen: "எண்ணிக்கைகள் {fy} இன் கடைசி மாதமான {month} க்குப் பதிவு செய்யப்படும்.",
  form: "படிவம்", owner: "பொறுப்பாளர்", status: "நிலை", progress: "முன்னேற்றம்", approvedOf: "{m} இல் {n} அங்கீகரிக்கப்பட்டது", open: "திற",
  noForms: "இந்த ஆண்டுக்குப் படிவங்கள் இல்லை.", allForms: "எல்லாப் படிவங்களும்", sectionA: "பிரிவு A", principle: "கொள்கை {n}",
  EMPTY: "தொடங்கப்படவில்லை", DRAFT: "வரைவு", SUBMITTED: "மதிப்பாய்வுக்குக் காத்திருக்கிறது", RETURNED: "திருப்பி அனுப்பப்பட்டது", APPROVED: "அங்கீகரிக்கப்பட்டது", FEED: "பாதுகாப்புப் பக்கத்திலிருந்து", FEED_HR: "மாதாந்திர HR அறிக்கைகளிலிருந்து",
  HR: "மனிதவளம்", SAFETY: "பாதுகாப்பு", LEGAL: "சட்டம் மற்றும் செயலகம்", CSR: "சிஎஸ்ஆர்", FINANCE: "நிதி", CUSTOMER: "வாடிக்கையாளர் சேவை",
  feedNote: "இந்த அட்டவணை ஒவ்வொரு மாதமும், தளம் வாரியாக, ஒவ்வொரு தளத்தின் பாதுகாப்பு மூலத்திலிருந்து நிரப்பப்படுகிறது: SafeOps360, அல்லது தளத்தின் சம்பவப் பதிவேட்டிலிருந்து மாதாந்திரப் பாதுகாப்பு அறிக்கை. இது இங்கே உள்ளிடப்படுவதில்லை.",
  openFeed: "பாதுகாப்புப் பக்கத்தைத் திற",
  feedNoteHr: "{fy} க்கு இந்த அட்டவணை ஒவ்வொரு தளத்தின் மாதாந்திர HR அறிக்கைகளிலிருந்து கணக்கிடப்படுகிறது: பணியாளர் எண்ணிக்கை ஆண்டின் கடைசி மாதத்தினுடையது, விலகியவர்களும் ஊதியமும் முழு ஆண்டினுடையவை. இது இங்கே உள்ளிடப்படுவதில்லை.",
  openFeedHr: "HR மற்றும் பணியாளர் எண்ணிக்கையைத் திற",
  saveDraft: "வரைவைச் சேமி", submit: "மதிப்பாய்வுக்குச் சமர்ப்பி", cancel: "ரத்துசெய்", approve: "அங்கீகரி", return: "திருப்பி அனுப்பு",
  submitTitle: "இந்தப் படிவத்தை மதிப்பாய்வுக்குச் சமர்ப்பிக்கவா?",
  submitDesc: "நீங்கள் உள்ளிட்ட எல்லா எண்ணிக்கைகளும் மதிப்பாய்வாளருக்குச் செல்லும். அங்கீகரிக்கப்படும் வரை அல்லது திருப்பி அனுப்பப்படும் வரை அவற்றை மாற்ற முடியாது.",
  comment: "கருத்து (விருப்பத்தேர்வு)",
  approveTitle: "படிவத்தை அங்கீகரி",
  approveDesc: "இந்தப் படிவத்தில் காத்திருக்கும் எல்லா எண்ணிக்கைகளும் ஒன்றாக அங்கீகரிக்கப்படும். அங்கீகரிக்கப்பட்டவை அடுத்த கணக்கீட்டில் பயன்படும்.",
  returnTitle: "படிவத்தைத் திருப்பி அனுப்பு",
  returnDesc: "என்ன மாற வேண்டும் என்று சொல்லுங்கள். எண்ணிக்கைகள் உள்ளிட்டவருக்குத் திரும்பச் செல்லும்.",
  whatToChange: "என்ன மாற வேண்டும்",
  flagged: "இந்தப் படிவத்தின் சில எண்ணிக்கைகளில் தடுக்கும் குறி உள்ளது. காரணத்தைத் தேர்ந்தெடுத்து குறைந்தது 20 எழுத்துகளில் விளக்கவும்.",
  reason: "காரணம்", explanation: "விளக்கம்",
  saved: "வரைவு சேமிக்கப்பட்டது.", submittedMsg: "மதிப்பாய்வுக்குச் சமர்ப்பிக்கப்பட்டது.", approvedMsg: "அங்கீகரிக்கப்பட்டது.", returnedMsg: "உள்ளிட்டவருக்குத் திருப்பி அனுப்பப்பட்டது.",
  checks: "மீண்டும் பாருங்கள்", reviewerSaid: "மதிப்பாய்வாளர் கூறியது: {comment}",
  yes: "ஆம்", no: "இல்லை", workedOut: "மேலே உள்ள எண்ணிக்கைகளிலிருந்து கணக்கிடப்பட்டது", unsaved: "{n} சேமிக்காத மாற்றங்கள்",
  ownFigures: "இந்தப் படிவத்தில் நீங்கள் எண்ணிக்கைகளை உள்ளிட்டீர்கள், எனவே வேறொருவர் அவற்றை மதிப்பாய்வு செய்வார்.",
  waiting: "{n} எண்ணிக்கைகள் மதிப்பாய்வுக்குக் காத்திருக்கின்றன.",
  enteredBy: "{name} உள்ளிட்டது", checkedBy: "{name} சரிபார்த்தது",
  VERIFIED_WITH_SITE: "தளத்துடன் சரிபார்க்கப்பட்டது", PLANT_SHUTDOWN: "ஆலை மூடல்", METER_REPLACED: "மீட்டர் மாற்றப்பட்டது", OTHER: "மற்றவை",
  wholeNumber: "முழு எண்ணை உள்ளிடவும்.", notNegative: "எதிர்மறையாக இருக்கக்கூடாது.", atMost100: "அதிகபட்சம் 100%.",
};

export const SOCIAL_M = defineCompleteMessages<K>({ en, hi, kn, ta });
export type SocialKey = K;
export const useSocialMessages = (defaultLocale?: string) => useMessages(SOCIAL_M, defaultLocale);
export type ST = ReturnType<typeof useSocialMessages>;
export const sayCode = (t: ST, code: string | null | undefined) => (code && code in en ? t(code as K) : (code ?? "—"));

const TONE: Record<string, string> = {
  EMPTY: "border-slate-200 bg-slate-50 text-slate-600", DRAFT: "border-slate-300 bg-white text-slate-700",
  SUBMITTED: "border-blue-200 bg-blue-50 text-blue-800", RETURNED: "border-amber-200 bg-amber-50 text-amber-900",
  APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-800", FEED: "border-teal-200 bg-teal-50 text-teal-800", FEED_HR: "border-teal-200 bg-teal-50 text-teal-800",
};

export function FormStatus({ status, t, className }: { status: string; t: ST; className?: string }) {
  return <Badge className={cn(TONE[status] ?? TONE.EMPTY, className)} data-status={status}>{sayCode(t, status)}</Badge>;
}

/** A form value as people read it: yes / no for a flag, Indian grouping otherwise. */
export function cellText(value: number | null | undefined, unit: string, t?: ST): string {
  if (value === null || value === undefined) return "—";
  if (unit === "flag") return value >= 0.5 ? (t ? t("yes") : "Yes") : (t ? t("no") : "No");
  return fmtValue(value, unit === "count" ? null : unit);
}

// ── the BRSR workspace ──────────────────────────────────────────────────────
/** A BRSR table as the BRSR lays it out, the reporting year first and then each comparative year;
 *  each cell is a figure of the disclosure, one click from its lineage. */
export function BrsrTable({ table, figures, fys, restated }: { table: Layout; figures: Figure[]; fys: string[]; restated?: Restated }) {
  const latest = fys[fys.length - 1];
  return (
    <div className="space-y-3" data-testid={`brsr-table-${table.key}`}>
      {[...fys].reverse().map((fy) => <YearTable key={fy} table={table} figures={figures} fy={fy} reporting={fy === latest} restated={restated} />)}
      {table.note && <p className="text-xs text-slate-500">{table.note}</p>}
      <p className="text-xs text-slate-500">
        GRI {table.gri.join(", ") || "—"}{table.feed ? " · filled from SafeOps360, monthly" : ""}
      </p>
    </div>
  );
}

function YearTable({ table, figures, fy, reporting, restated }: { table: Layout; figures: Figure[]; fy: string; reporting: boolean; restated?: Restated }) {
  const byCode = new Map(figures.filter((f) => f.kind === "METRIC").map((f) => [f.resultCode, (f.byFy as Record<string, FyCell>)[fy] ?? null]));
  return (
      <div className="overflow-x-auto rounded-md border border-slate-200" data-fy={fy}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[12rem] whitespace-nowrap">{fy}{reporting ? " (reporting)" : ""}</TableHead>
              {table.cols.map((c) => <TableHead key={c.key} className="text-right">{c.label}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.rows.map((r) => (
              <TableRow key={r.key}>
                <TableCell className="text-sm">{r.label}</TableCell>
                {table.cols.map((c) => {
                  const cell = r.cells[c.key];
                  if (!cell) return <TableCell key={c.key} />;
                  const v = byCode.get(cell.code);
                  return (
                    <TableCell key={c.key} className="whitespace-nowrap text-right" data-code={cell.code}>
                      {!v ? <span className="text-xs italic text-slate-400">Not reported</span>
                        : cell.unit === "flag" && v.computable && v.value !== null
                          ? <Link href={`/lineage/${v.resultId}`} title="Show how this figure was calculated" data-testid="lineage-link"
                              className="font-semibold text-slate-900 underline decoration-river-400 decoration-dotted decoration-[1.5px] underline-offset-[5px] hover:text-river-700 hover:decoration-solid">
                              {cellText(v.value, "flag")}</Link>
                          : <LineageValue resultId={v.resultId} value={v.value} unit={cell.unit === "count" ? null : cell.unit}
                              computable={v.computable} note={v.note} />}
                      <RestatedMark cell={restated?.figures[cell.code]?.[fy]} />
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
  );
}

function YesNo({ v }: { v: string }) {
  return <span className={v === "Yes" ? "font-medium text-emerald-800" : "text-slate-500"}>{v}</span>;
}

/** BRSR Section B, questions 1 to 12: the policy register, and the answers kept beside it for the year. */
export function PolicyMatrixTable({ m }: { m: PolicyMatrix }) {
  const open = Object.entries(m.answered ?? {}).filter(([, done]) => !done).map(([k]) => k);
  return (
    <div className="space-y-2" data-testid="policy-matrix">
      <div className="overflow-x-auto rounded-md border border-slate-200">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[18rem]">Disclosure questions</TableHead>
              {m.principles.map((p) => <TableHead key={p} className="text-center">{p}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {m.rows.map((r) => (
              <TableRow key={r.key} data-row={r.key}>
                <TableCell className="align-top text-sm"><span className="mr-1 font-mono text-xs text-slate-500">{r.key}</span>{r.label}</TableCell>
                {r.scope === "company" ? (
                  <TableCell colSpan={m.principles.length} className="align-top text-xs" data-scope="company">
                    <div className="max-w-3xl">
                      {r.kind === "yesno" ? <YesNo v={r.value ?? "—"} /> : <span className="whitespace-pre-line">{r.value ?? "—"}</span>}
                      {r.detail && <span className="mt-1 block whitespace-pre-line text-slate-500">{r.detail}</span>}
                    </div>
                  </TableCell>
                ) : m.principles.map((p) => {
                  const c = r.cells[p];
                  if (!c) return <TableCell key={p} />;
                  const yn = c.value === "Yes" || c.value === "No";
                  const long = r.kind === "text" && c.value.length > 40;
                  return (
                    <TableCell key={p} className={cn("align-top text-xs", yn ? "text-center" : "", long ? "min-w-[13rem]" : "")} data-principle={p}
                      title={c.policies.map((id) => m.policies[id]).filter(Boolean).join("; ")}>
                      {yn ? <YesNo v={c.value} />
                        : c.value.startsWith("http") ? c.value.split("; ").map((u) => <a key={u} href={u} className="block break-all text-primary-700 hover:underline" target="_blank" rel="noreferrer">{u.replace(/^https?:\/\//, "")}</a>)
                          : <span className={c.value === "Not applicable" ? "text-slate-500" : "whitespace-pre-line"}>{c.value}</span>}
                      {c.detail && <span className="block text-slate-500">{c.detail}</span>}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-slate-500">
        Questions 1 to 4, 10 and 11 come from the <Link href="/governance" className="text-primary-700 hover:underline">policy register</Link> as
        it stood at the end of {m.fy}; questions 5 to 9 and 12 from its <Link href="/governance#answers" className="text-primary-700 hover:underline">Section B answers</Link>.
        {m.missing.length > 0 && <> No policy covers {m.missing.join(", ")}.</>}
        {open.length > 0 && <> Still to answer: question{open.length > 1 ? "s" : ""} {open.join(", ")}.</>}
      </p>
    </div>
  );
}
