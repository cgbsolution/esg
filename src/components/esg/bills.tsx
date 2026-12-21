"use client";

// Bills read into drafts (WS2A): the strings of every bill screen, the page image
// with a box where each value was read, and the reviewer's view of the bills
// behind a value. Contributor screens, so every string has hi, kn and ta.

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, FileText, Loader2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fmtDate, fmtNum, groupTrim } from "@/lib/esg/format";
import { defineCompleteMessages, useMessages } from "@/lib/esg/messages";
import { cn } from "@/lib/utils";

// ── types (as the API sends them) ───────────────────────────────────────────
export type BillField = {
  name: string; label: string; kind: "number" | "date" | "text"; unit: string | null; key?: boolean; value: string | number | null;
  original?: string | number | null; confidence: number | null; page: number | null; bbox: [number, number, number, number] | null;
  corrected: boolean; checked?: boolean; low?: boolean;
  /** the model's own confidence, and why a deterministic check lowered it (the confidence shown is the lower of the two) */
  modelConfidence?: number | null; checkNote?: string | null;
};
export type BillPage = { n: number; width: number; height: number };
export type BillDoc = {
  id: string; name: string; evidenceId: string; docType: string | null; docTypeLabel: string | null; issuer: string | null; provider: string | null;
  promptVersions: Record<string, string> | null; pages: BillPage[]; fields: BillField[];
  portion: { start: string; end: string; days: number; value: number; confidence: number } | null;
};

export const pageUrl = (docId: string, n: number) => `/api/esg/intake/documents/${encodeURIComponent(docId)}/pages/${n}`;

// ── strings ─────────────────────────────────────────────────────────────────
export const BILL_M = defineCompleteMessages({
  en: {
    title: "Bills", desc: "Upload electricity, fuel, water and waste bills. Each is read into draft entries for you to check against the bill and confirm.",
    drop: "Drop bills here", dropHint: "PDF, JPEG, PNG or HEIC, up to {mb} MB each. Several at once is fine.", dropHintPdf: "PDF bills with a text layer, up to {mb} MB each. Several at once is fine. The Test reader (not for production) cannot read photos or scans.", choose: "Choose files", camera: "Take a photo",
    site: "Site", siteAuto: "Find the site from the meter number", uploading: "Uploading {name}…", uploaded: "{name} uploaded. Reading it now.", uploadedRead: "{name} uploaded and read.",
    duplicate: "{name} was uploaded before.", openEarlier: "Open the earlier upload", failedUpload: "{name} was not uploaded: {reason}",
    pagesUsed: "{used} of {cap} bill pages read this month", capTitle: "Monthly limit reached", email: "Email bills",
    emailDesc: "Send bills as attachments from your registered email address to:", emailOff: "Email-in is not set up on this server yet.",
    copy: "Copy", copied: "Copied", mine: "My uploads", allSites: "Uploads for my sites", none: "Nothing uploaded yet.",
    colDoc: "Document", colType: "Type", colSite: "Site", colStatus: "Status", colMonths: "Months", colUploaded: "Uploaded",
    stReading: "Reading…", stReady: "Ready to check", stConfirmed: "Confirmed", stFailed: "Could not read", byEmail: "by email",
    s_complete: "complete", s_partial: "part of the month", s_submitted: "submitted", s_approved: "approved", s_done: "already entered",
    s_typed: "typed in by hand", s_closed: "month closed", s_no_task: "not asked for",
    photoReady: "Photo ready", photoCropped: "Cropped to the bill and made smaller ({before} → {after}).", photoSmaller: "Made smaller ({before} → {after}).",
    useWhole: "Use the whole photo", useCropped: "Use the cropped photo", upload: "Upload", cancel: "Cancel", aiOff: "Reading bills is turned off for your company.",
    back: "Bills", reading: "Reading the document", readingDesc: "This takes a few seconds. The page updates by itself.",
    failed: "The document could not be read", docType: "Document type", readAgain: "Read again", checks: "Checks",
    fields: "What was read", fieldsHint: "Check each value against the document. The boxes show where it was read.",
    checkedThis: "I checked this against the document", notSure: "Not sure: check this value", sure: "{n}% sure", corrected: "Corrected",
    readAs: "Read as {v}", notRead: "Not read", tod: "Units by time of day", months: "Months",
    monthsHint: "A billing period is shared between months by days. Submitted months go to the review queue.",
    colMonth: "Month", colDays: "Days from this document", colFromDoc: "From this document", colTotal: "Month total", colCovered: "Days covered", colSubmit: "Submit",
    coveredOf: "{n} of {m}", partialNote: "Part of the month only. Tick it to submit anyway, or wait for the next bill.", bills: "{n} bills",
    save: "Save corrections", confirm: "Confirm and submit", confirmOnly: "Confirm", saved: "Saved. Checks and months are up to date.",
    submitted: "Submitted for review", skipped: "Not submitted: {reason}", doneTitle: "Confirmed", doneDesc: "Submitted values are now in the review queue.",
    toEntries: "Go to my entries", locked: "Values from this document are submitted, so it can no longer be changed.",
    pageOf: "Page {n} of {m}", chooseSite: "Choose the site", assignedTo: "Assigned to {name}", needCheck: "Tick the values marked “Not sure” before confirming.",
    flagBlocked: "Blocked for the checker", flagWarn: "For the checker to look at", source: "Read by {provider}", readerBuiltIn: "the Test reader (not for production)", readerClaude: "Claude (Anthropic)", readerAzure: "Azure OpenAI", stWithdrawn: "Withdrawn", lowered: "Marked unsure because {why}. The reader itself was {n}% sure.", sourceModel: "Read by {provider} · model {model}", testReader: "Not for production", withdraw: "Withdraw this bill", withdrawDesc: "For a wrong bill or a copy. Its values leave the drafts; the file stays as evidence and the step is in the history.", withdrawReason: "Reason (optional)", withdrawNow: "Withdraw", withdrawn: "This bill was withdrawn, so its values are not used.", answers: "What the AI answered", answersDesc: "For auditors: each call made to read this bill, with its model, prompt version and the answer as written.", answersShow: "Show the answers", noAnswers: "No calls recorded for this bill.", callLine: "{purpose} · {provider} · {model} · prompt v{version} · {status}", readFromBill: "Read from the bill", shareOf: "{days} days in this month: {value}",
    openDoc: "Open the document", ocrDraft: "Filled from bills", ocrDraftDesc: "This value adds up the days of each bill that fall in this month.",
    ocrCoverage: "{n} of {m} days covered", ocrCheck: "Check the bill", dupTitle: "This file was uploaded before", attachStored: "Attach the stored copy",
    openWhere: "Open where it is used", noText: "This document has no readable value boxes.",
  },
  hi: {
    title: "बिल", desc: "बिजली, ईंधन, पानी और कचरे के बिल अपलोड करें। हर बिल पढ़कर ड्राफ़्ट प्रविष्टियाँ बनती हैं, जिन्हें आप बिल से मिलाकर पुष्टि करते हैं।",
    drop: "बिल यहाँ छोड़ें", dropHint: "PDF, JPEG, PNG या HEIC, हर फ़ाइल {mb} MB तक। एक साथ कई फ़ाइलें चलेंगी।", dropHintPdf: "टेक्स्ट वाली PDF बिल, हर फ़ाइल {mb} MB तक। एक साथ कई फ़ाइलें चलेंगी। टेस्ट रीडर (उत्पादन के लिए नहीं) फ़ोटो या स्कैन नहीं पढ़ सकता।", choose: "फ़ाइलें चुनें", camera: "फ़ोटो लें",
    site: "साइट", siteAuto: "मीटर नंबर से साइट पहचानें", uploading: "{name} अपलोड हो रहा है…", uploaded: "{name} अपलोड हुआ। अब पढ़ा जा रहा है।", uploadedRead: "{name} अपलोड हुआ और पढ़ा गया।",
    duplicate: "{name} पहले अपलोड हो चुका है।", openEarlier: "पहले वाला अपलोड खोलें", failedUpload: "{name} अपलोड नहीं हुआ: {reason}",
    pagesUsed: "इस महीने {cap} में से {used} बिल पेज पढ़े गए", capTitle: "मासिक सीमा पूरी", email: "बिल ईमेल करें",
    emailDesc: "अपने पंजीकृत ईमेल पते से बिल अटैचमेंट के रूप में भेजें:", emailOff: "इस सर्वर पर ईमेल से बिल भेजना अभी चालू नहीं है।",
    copy: "कॉपी करें", copied: "कॉपी हुआ", mine: "मेरे अपलोड", allSites: "मेरी साइटों के अपलोड", none: "अभी कुछ अपलोड नहीं हुआ।",
    colDoc: "दस्तावेज़", colType: "प्रकार", colSite: "साइट", colStatus: "स्थिति", colMonths: "महीने", colUploaded: "अपलोड",
    stReading: "पढ़ा जा रहा है…", stReady: "जाँच के लिए तैयार", stConfirmed: "पुष्टि हुई", stFailed: "पढ़ा नहीं जा सका", byEmail: "ईमेल से",
    s_complete: "पूरा", s_partial: "महीने का कुछ हिस्सा", s_submitted: "जमा", s_approved: "स्वीकृत", s_done: "पहले से दर्ज",
    s_typed: "हाथ से भरा", s_closed: "महीना बंद", s_no_task: "माँगा नहीं गया",
    photoReady: "फ़ोटो तैयार", photoCropped: "बिल तक काटा और छोटा किया ({before} → {after})।", photoSmaller: "छोटा किया ({before} → {after})।",
    useWhole: "पूरी फ़ोटो लें", useCropped: "कटी हुई फ़ोटो लें", upload: "अपलोड करें", cancel: "रद्द करें", aiOff: "आपकी कंपनी के लिए बिल पढ़ना बंद है।",
    back: "बिल", reading: "दस्तावेज़ पढ़ा जा रहा है", readingDesc: "इसमें कुछ सेकंड लगते हैं। पेज अपने-आप अपडेट होगा।",
    failed: "दस्तावेज़ पढ़ा नहीं जा सका", docType: "दस्तावेज़ का प्रकार", readAgain: "फिर से पढ़ें", checks: "जाँच",
    fields: "क्या पढ़ा गया", fieldsHint: "हर मान को दस्तावेज़ से मिलाएँ। बॉक्स दिखाते हैं कि मान कहाँ से पढ़ा गया।",
    checkedThis: "मैंने इसे दस्तावेज़ से मिलाया", notSure: "पक्का नहीं: इस मान को जाँचें", sure: "{n}% भरोसा", corrected: "सुधारा गया",
    readAs: "पढ़ा गया: {v}", notRead: "नहीं पढ़ा गया", tod: "समय के अनुसार यूनिट", months: "महीने",
    monthsHint: "बिल की अवधि दिनों के हिसाब से महीनों में बाँटी जाती है। जमा किए महीने समीक्षा कतार में जाते हैं।",
    colMonth: "महीना", colDays: "इस दस्तावेज़ के दिन", colFromDoc: "इस दस्तावेज़ से", colTotal: "महीने का कुल", colCovered: "शामिल दिन", colSubmit: "जमा करें",
    coveredOf: "{m} में से {n}", partialNote: "महीने का केवल कुछ हिस्सा। फिर भी जमा करने के लिए टिक करें, या अगले बिल का इंतज़ार करें।", bills: "{n} बिल",
    save: "सुधार सहेजें", confirm: "पुष्टि करें और जमा करें", confirmOnly: "पुष्टि करें", saved: "सहेजा गया। जाँच और महीने अपडेट हैं।",
    submitted: "समीक्षा के लिए जमा", skipped: "जमा नहीं हुआ: {reason}", doneTitle: "पुष्टि हुई", doneDesc: "जमा किए मान अब समीक्षा कतार में हैं।",
    toEntries: "मेरी प्रविष्टियों पर जाएँ", locked: "इस दस्तावेज़ के मान जमा हो चुके हैं, इसलिए अब बदले नहीं जा सकते।",
    pageOf: "पेज {n} / {m}", chooseSite: "साइट चुनें", assignedTo: "{name} को सौंपा गया", needCheck: "पुष्टि से पहले “पक्का नहीं” वाले मानों पर टिक करें।",
    flagBlocked: "जाँचकर्ता के लिए रोका गया", flagWarn: "जाँचकर्ता देखेंगे", source: "{provider} ने पढ़ा", readerBuiltIn: "टेस्ट रीडर (उत्पादन के लिए नहीं)", readerClaude: "Claude (Anthropic)", readerAzure: "Azure OpenAI", stWithdrawn: "वापस लिया गया", lowered: "संदेह में चिह्नित क्योंकि {why}। रीडर स्वयं {n}% निश्चित था।", sourceModel: "{provider} ने पढ़ा · मॉडल {model}", testReader: "उत्पादन के लिए नहीं", withdraw: "यह बिल वापस लें", withdrawDesc: "गलत बिल या प्रति के लिए। इसके मान ड्राफ़्ट से हट जाते हैं; फ़ाइल साक्ष्य के रूप में रहती है और यह कदम इतिहास में दर्ज होता है।", withdrawReason: "कारण (वैकल्पिक)", withdrawNow: "वापस लें", withdrawn: "यह बिल वापस लिया गया, इसलिए इसके मान उपयोग नहीं होते।", answers: "एआई ने क्या उत्तर दिया", answersDesc: "लेखा-परीक्षकों के लिए: इस बिल को पढ़ने का हर अनुरोध, उसका मॉडल, प्रॉम्प्ट संस्करण और लिखा गया उत्तर।", answersShow: "उत्तर दिखाएँ", noAnswers: "इस बिल के लिए कोई अनुरोध दर्ज नहीं।", callLine: "{purpose} · {provider} · {model} · प्रॉम्प्ट v{version} · {status}", readFromBill: "बिल से पढ़ा गया", shareOf: "इस महीने के {days} दिन: {value}",
    openDoc: "दस्तावेज़ खोलें", ocrDraft: "बिलों से भरा गया", ocrDraftDesc: "यह मान हर बिल के उन दिनों को जोड़ता है जो इस महीने में आते हैं।",
    ocrCoverage: "{m} में से {n} दिन शामिल", ocrCheck: "बिल जाँचें", dupTitle: "यह फ़ाइल पहले अपलोड हो चुकी है", attachStored: "रखी हुई प्रति जोड़ें",
    openWhere: "जहाँ उपयोग हुई वहाँ खोलें", noText: "इस दस्तावेज़ में पढ़ने लायक मान नहीं मिले।",
  },
  kn: {
    title: "ಬಿಲ್‌ಗಳು", desc: "ವಿದ್ಯುತ್, ಇಂಧನ, ನೀರು ಮತ್ತು ತ್ಯಾಜ್ಯದ ಬಿಲ್‌ಗಳನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ. ಪ್ರತಿ ಬಿಲ್ ಓದಿ ಕರಡು ನಮೂದುಗಳಾಗುತ್ತವೆ; ನೀವು ಬಿಲ್ ಜೊತೆ ಹೋಲಿಸಿ ದೃಢೀಕರಿಸುತ್ತೀರಿ.",
    drop: "ಬಿಲ್‌ಗಳನ್ನು ಇಲ್ಲಿ ಬಿಡಿ", dropHint: "PDF, JPEG, PNG ಅಥವಾ HEIC, ಪ್ರತಿಯೊಂದೂ {mb} MB ವರೆಗೆ. ಒಮ್ಮೆಗೆ ಹಲವು ಸರಿ.", dropHintPdf: "ಪಠ್ಯವಿರುವ PDF ಬಿಲ್‌ಗಳು, ಪ್ರತಿಯೊಂದೂ {mb} MB ವರೆಗೆ. ಒಮ್ಮೆಗೆ ಹಲವು ಸರಿ. ಟೆಸ್ಟ್ ರೀಡರ್ (ಉತ್ಪಾದನೆಗೆ ಅಲ್ಲ) ಫೋಟೋ ಅಥವಾ ಸ್ಕ್ಯಾನ್ ಓದಲಾರದು.", choose: "ಫೈಲ್‌ಗಳನ್ನು ಆರಿಸಿ", camera: "ಫೋಟೋ ತೆಗೆಯಿರಿ",
    site: "ಸೈಟ್", siteAuto: "ಮೀಟರ್ ಸಂಖ್ಯೆಯಿಂದ ಸೈಟ್ ಹುಡುಕಿ", uploading: "{name} ಅಪ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ…", uploaded: "{name} ಅಪ್‌ಲೋಡ್ ಆಯಿತು. ಈಗ ಓದಲಾಗುತ್ತಿದೆ.", uploadedRead: "{name} ಅಪ್‌ಲೋಡ್ ಆಗಿ ಓದಲಾಗಿದೆ.",
    duplicate: "{name} ಮೊದಲೇ ಅಪ್‌ಲೋಡ್ ಆಗಿದೆ.", openEarlier: "ಹಿಂದಿನ ಅಪ್‌ಲೋಡ್ ತೆರೆಯಿರಿ", failedUpload: "{name} ಅಪ್‌ಲೋಡ್ ಆಗಲಿಲ್ಲ: {reason}",
    pagesUsed: "ಈ ತಿಂಗಳು {cap} ರಲ್ಲಿ {used} ಬಿಲ್ ಪುಟಗಳನ್ನು ಓದಲಾಗಿದೆ", capTitle: "ಮಾಸಿಕ ಮಿತಿ ತಲುಪಿದೆ", email: "ಬಿಲ್‌ಗಳನ್ನು ಇಮೇಲ್ ಮಾಡಿ",
    emailDesc: "ನಿಮ್ಮ ನೋಂದಾಯಿತ ಇಮೇಲ್ ವಿಳಾಸದಿಂದ ಬಿಲ್‌ಗಳನ್ನು ಲಗತ್ತಾಗಿ ಕಳುಹಿಸಿ:", emailOff: "ಈ ಸರ್ವರ್‌ನಲ್ಲಿ ಇಮೇಲ್ ಮೂಲಕ ಬಿಲ್ ಕಳುಹಿಸುವುದು ಇನ್ನೂ ಸಿದ್ಧವಿಲ್ಲ.",
    copy: "ನಕಲಿಸಿ", copied: "ನಕಲಿಸಲಾಗಿದೆ", mine: "ನನ್ನ ಅಪ್‌ಲೋಡ್‌ಗಳು", allSites: "ನನ್ನ ಸೈಟ್‌ಗಳ ಅಪ್‌ಲೋಡ್‌ಗಳು", none: "ಇನ್ನೂ ಏನೂ ಅಪ್‌ಲೋಡ್ ಆಗಿಲ್ಲ.",
    colDoc: "ದಾಖಲೆ", colType: "ಪ್ರಕಾರ", colSite: "ಸೈಟ್", colStatus: "ಸ್ಥಿತಿ", colMonths: "ತಿಂಗಳುಗಳು", colUploaded: "ಅಪ್‌ಲೋಡ್",
    stReading: "ಓದಲಾಗುತ್ತಿದೆ…", stReady: "ಪರಿಶೀಲನೆಗೆ ಸಿದ್ಧ", stConfirmed: "ದೃಢೀಕರಿಸಲಾಗಿದೆ", stFailed: "ಓದಲಾಗಲಿಲ್ಲ", byEmail: "ಇಮೇಲ್ ಮೂಲಕ",
    s_complete: "ಪೂರ್ಣ", s_partial: "ತಿಂಗಳ ಭಾಗ", s_submitted: "ಸಲ್ಲಿಸಲಾಗಿದೆ", s_approved: "ಅನುಮೋದಿಸಲಾಗಿದೆ", s_done: "ಈಗಾಗಲೇ ನಮೂದಿಸಲಾಗಿದೆ",
    s_typed: "ಕೈಯಾರೆ ಟೈಪ್ ಮಾಡಲಾಗಿದೆ", s_closed: "ತಿಂಗಳು ಮುಚ್ಚಲಾಗಿದೆ", s_no_task: "ಕೇಳಲಾಗಿಲ್ಲ",
    photoReady: "ಫೋಟೋ ಸಿದ್ಧ", photoCropped: "ಬಿಲ್‌ಗೆ ಕತ್ತರಿಸಿ ಚಿಕ್ಕದು ಮಾಡಲಾಗಿದೆ ({before} → {after}).", photoSmaller: "ಚಿಕ್ಕದು ಮಾಡಲಾಗಿದೆ ({before} → {after}).",
    useWhole: "ಪೂರ್ಣ ಫೋಟೋ ಬಳಸಿ", useCropped: "ಕತ್ತರಿಸಿದ ಫೋಟೋ ಬಳಸಿ", upload: "ಅಪ್‌ಲೋಡ್", cancel: "ರದ್ದುಮಾಡಿ", aiOff: "ನಿಮ್ಮ ಕಂಪನಿಗೆ ಬಿಲ್ ಓದುವಿಕೆ ಸ್ಥಗಿತಗೊಂಡಿದೆ.",
    back: "ಬಿಲ್‌ಗಳು", reading: "ದಾಖಲೆಯನ್ನು ಓದಲಾಗುತ್ತಿದೆ", readingDesc: "ಇದಕ್ಕೆ ಕೆಲವು ಸೆಕೆಂಡುಗಳು ಬೇಕು. ಪುಟ ತಾನಾಗಿಯೇ ನವೀಕರಿಸುತ್ತದೆ.",
    failed: "ದಾಖಲೆಯನ್ನು ಓದಲಾಗಲಿಲ್ಲ", docType: "ದಾಖಲೆಯ ಪ್ರಕಾರ", readAgain: "ಮತ್ತೆ ಓದಿ", checks: "ಪರಿಶೀಲನೆಗಳು",
    fields: "ಏನು ಓದಲಾಯಿತು", fieldsHint: "ಪ್ರತಿ ಮೌಲ್ಯವನ್ನು ದಾಖಲೆಯೊಂದಿಗೆ ಹೋಲಿಸಿ. ಎಲ್ಲಿ ಓದಲಾಯಿತು ಎಂದು ಚೌಕಗಳು ತೋರಿಸುತ್ತವೆ.",
    checkedThis: "ನಾನು ಇದನ್ನು ದಾಖಲೆಯೊಂದಿಗೆ ಹೋಲಿಸಿದ್ದೇನೆ", notSure: "ಖಚಿತವಿಲ್ಲ: ಈ ಮೌಲ್ಯ ಪರಿಶೀಲಿಸಿ", sure: "{n}% ಖಚಿತ", corrected: "ಸರಿಪಡಿಸಲಾಗಿದೆ",
    readAs: "ಓದಿದ್ದು: {v}", notRead: "ಓದಲಾಗಿಲ್ಲ", tod: "ಸಮಯದ ಪ್ರಕಾರ ಯೂನಿಟ್‌ಗಳು", months: "ತಿಂಗಳುಗಳು",
    monthsHint: "ಬಿಲ್ ಅವಧಿಯನ್ನು ದಿನಗಳ ಪ್ರಕಾರ ತಿಂಗಳುಗಳ ನಡುವೆ ಹಂಚಲಾಗುತ್ತದೆ. ಸಲ್ಲಿಸಿದ ತಿಂಗಳುಗಳು ಪರಿಶೀಲನಾ ಸಾಲಿಗೆ ಹೋಗುತ್ತವೆ.",
    colMonth: "ತಿಂಗಳು", colDays: "ಈ ದಾಖಲೆಯ ದಿನಗಳು", colFromDoc: "ಈ ದಾಖಲೆಯಿಂದ", colTotal: "ತಿಂಗಳ ಒಟ್ಟು", colCovered: "ಒಳಗೊಂಡ ದಿನಗಳು", colSubmit: "ಸಲ್ಲಿಸಿ",
    coveredOf: "{m} ರಲ್ಲಿ {n}", partialNote: "ತಿಂಗಳ ಭಾಗ ಮಾತ್ರ. ಆದರೂ ಸಲ್ಲಿಸಲು ಟಿಕ್ ಮಾಡಿ, ಅಥವಾ ಮುಂದಿನ ಬಿಲ್‌ಗಾಗಿ ಕಾಯಿರಿ.", bills: "{n} ಬಿಲ್‌ಗಳು",
    save: "ತಿದ್ದುಪಡಿಗಳನ್ನು ಉಳಿಸಿ", confirm: "ದೃಢೀಕರಿಸಿ ಮತ್ತು ಸಲ್ಲಿಸಿ", confirmOnly: "ದೃಢೀಕರಿಸಿ", saved: "ಉಳಿಸಲಾಗಿದೆ. ಪರಿಶೀಲನೆಗಳು ಮತ್ತು ತಿಂಗಳುಗಳು ನವೀಕರಿಸಲಾಗಿದೆ.",
    submitted: "ಪರಿಶೀಲನೆಗೆ ಸಲ್ಲಿಸಲಾಗಿದೆ", skipped: "ಸಲ್ಲಿಸಲಾಗಿಲ್ಲ: {reason}", doneTitle: "ದೃಢೀಕರಿಸಲಾಗಿದೆ", doneDesc: "ಸಲ್ಲಿಸಿದ ಮೌಲ್ಯಗಳು ಈಗ ಪರಿಶೀಲನಾ ಸಾಲಿನಲ್ಲಿವೆ.",
    toEntries: "ನನ್ನ ನಮೂದುಗಳಿಗೆ ಹೋಗಿ", locked: "ಈ ದಾಖಲೆಯ ಮೌಲ್ಯಗಳನ್ನು ಸಲ್ಲಿಸಲಾಗಿದೆ, ಆದ್ದರಿಂದ ಇನ್ನು ಬದಲಾಯಿಸಲಾಗದು.",
    pageOf: "ಪುಟ {n} / {m}", chooseSite: "ಸೈಟ್ ಆರಿಸಿ", assignedTo: "{name} ಅವರಿಗೆ ನಿಯೋಜಿಸಲಾಗಿದೆ", needCheck: "ದೃಢೀಕರಿಸುವ ಮೊದಲು “ಖಚಿತವಿಲ್ಲ” ಎಂದು ಗುರುತಿಸಿದ ಮೌಲ್ಯಗಳನ್ನು ಟಿಕ್ ಮಾಡಿ.",
    flagBlocked: "ಪರಿಶೀಲಕರಿಗಾಗಿ ತಡೆಹಿಡಿಯಲಾಗಿದೆ", flagWarn: "ಪರಿಶೀಲಕರು ನೋಡುತ್ತಾರೆ", source: "{provider} ಓದಿದೆ", readerBuiltIn: "ಟೆಸ್ಟ್ ರೀಡರ್ (ಉತ್ಪಾದನೆಗೆ ಅಲ್ಲ)", readerClaude: "Claude (Anthropic)", readerAzure: "Azure OpenAI", stWithdrawn: "ಹಿಂಪಡೆಯಲಾಗಿದೆ", lowered: "ಖಚಿತವಿಲ್ಲವೆಂದು ಗುರುತಿಸಲಾಗಿದೆ ಏಕೆಂದರೆ {why}. ರೀಡರ್ ಸ್ವತಃ {n}% ಖಚಿತವಾಗಿತ್ತು.", sourceModel: "{provider} ಓದಿದೆ · ಮಾದರಿ {model}", testReader: "ಉತ್ಪಾದನೆಗೆ ಅಲ್ಲ", withdraw: "ಈ ಬಿಲ್ ಅನ್ನು ಹಿಂಪಡೆಯಿರಿ", withdrawDesc: "ತಪ್ಪು ಬಿಲ್ ಅಥವಾ ಪ್ರತಿಗಾಗಿ. ಇದರ ಮೌಲ್ಯಗಳು ಕರಡುಗಳಿಂದ ಹೊರಹೋಗುತ್ತವೆ; ಫೈಲ್ ಸಾಕ್ಷ್ಯವಾಗಿ ಉಳಿಯುತ್ತದೆ ಮತ್ತು ಈ ಹಂತ ಇತಿಹಾಸದಲ್ಲಿರುತ್ತದೆ.", withdrawReason: "ಕಾರಣ (ಐಚ್ಛಿಕ)", withdrawNow: "ಹಿಂಪಡೆಯಿರಿ", withdrawn: "ಈ ಬಿಲ್ ಅನ್ನು ಹಿಂಪಡೆಯಲಾಗಿದೆ, ಆದ್ದರಿಂದ ಇದರ ಮೌಲ್ಯಗಳನ್ನು ಬಳಸುವುದಿಲ್ಲ.", answers: "ಎಐ ಏನು ಉತ್ತರಿಸಿತು", answersDesc: "ಲೆಕ್ಕಪರಿಶೋಧಕರಿಗಾಗಿ: ಈ ಬಿಲ್ ಓದಲು ಮಾಡಿದ ಪ್ರತಿಯೊಂದು ಕರೆ, ಅದರ ಮಾದರಿ, ಪ್ರಾಂಪ್ಟ್ ಆವೃತ್ತಿ ಮತ್ತು ಬರೆದ ಉತ್ತರ.", answersShow: "ಉತ್ತರಗಳನ್ನು ತೋರಿಸಿ", noAnswers: "ಈ ಬಿಲ್‌ಗೆ ಯಾವುದೇ ಕರೆ ದಾಖಲಾಗಿಲ್ಲ.", callLine: "{purpose} · {provider} · {model} · ಪ್ರಾಂಪ್ಟ್ v{version} · {status}", readFromBill: "ಬಿಲ್‌ನಿಂದ ಓದಲಾಗಿದೆ", shareOf: "ಈ ತಿಂಗಳ {days} ದಿನಗಳು: {value}",
    openDoc: "ದಾಖಲೆ ತೆರೆಯಿರಿ", ocrDraft: "ಬಿಲ್‌ಗಳಿಂದ ತುಂಬಲಾಗಿದೆ", ocrDraftDesc: "ಈ ಮೌಲ್ಯವು ಈ ತಿಂಗಳಿಗೆ ಬರುವ ಪ್ರತಿ ಬಿಲ್‌ನ ದಿನಗಳನ್ನು ಕೂಡಿಸುತ್ತದೆ.",
    ocrCoverage: "{m} ರಲ್ಲಿ {n} ದಿನಗಳು ಒಳಗೊಂಡಿವೆ", ocrCheck: "ಬಿಲ್ ಪರಿಶೀಲಿಸಿ", dupTitle: "ಈ ಫೈಲ್ ಮೊದಲೇ ಅಪ್‌ಲೋಡ್ ಆಗಿದೆ", attachStored: "ಉಳಿಸಿದ ಪ್ರತಿಯನ್ನು ಲಗತ್ತಿಸಿ",
    openWhere: "ಬಳಸಿದ ಸ್ಥಳ ತೆರೆಯಿರಿ", noText: "ಈ ದಾಖಲೆಯಲ್ಲಿ ಓದಬಹುದಾದ ಮೌಲ್ಯಗಳಿಲ್ಲ.",
  },
  ta: {
    title: "பில்கள்", desc: "மின்சாரம், எரிபொருள், தண்ணீர், கழிவு பில்களைப் பதிவேற்றுங்கள். ஒவ்வொன்றும் படிக்கப்பட்டு வரைவுப் பதிவுகளாகும்; நீங்கள் பில்லுடன் ஒப்பிட்டு உறுதிசெய்வீர்கள்.",
    drop: "பில்களை இங்கே விடுங்கள்", dropHint: "PDF, JPEG, PNG அல்லது HEIC, ஒவ்வொன்றும் {mb} MB வரை. ஒரே நேரத்தில் பலவும் சரி.", dropHintPdf: "உரையுள்ள PDF பில்கள், ஒவ்வொன்றும் {mb} MB வரை. ஒரே நேரத்தில் பலவும் சரி. சோதனை வாசிப்பான் (உற்பத்திக்கு அல்ல) புகைப்படம் அல்லது ஸ்கேனைப் படிக்க முடியாது.", choose: "கோப்புகளைத் தேர்வுசெய்க", camera: "புகைப்படம் எடுக்க",
    site: "தளம்", siteAuto: "மீட்டர் எண்ணிலிருந்து தளத்தைக் கண்டறிக", uploading: "{name} பதிவேறுகிறது…", uploaded: "{name} பதிவேற்றப்பட்டது. இப்போது படிக்கப்படுகிறது.", uploadedRead: "{name} பதிவேற்றப்பட்டு படிக்கப்பட்டது.",
    duplicate: "{name} முன்பே பதிவேற்றப்பட்டது.", openEarlier: "முந்தைய பதிவேற்றத்தைத் திற", failedUpload: "{name} பதிவேற்றப்படவில்லை: {reason}",
    pagesUsed: "இந்த மாதம் {cap} இல் {used} பில் பக்கங்கள் படிக்கப்பட்டன", capTitle: "மாத வரம்பு எட்டப்பட்டது", email: "பில்களை மின்னஞ்சல் செய்க",
    emailDesc: "உங்கள் பதிவுசெய்த மின்னஞ்சல் முகவரியிலிருந்து பில்களை இணைப்பாக இதற்கு அனுப்புங்கள்:", emailOff: "இந்த சர்வரில் மின்னஞ்சல் மூலம் பில் அனுப்புவது இன்னும் அமைக்கப்படவில்லை.",
    copy: "நகலெடு", copied: "நகலெடுக்கப்பட்டது", mine: "என் பதிவேற்றங்கள்", allSites: "என் தளங்களின் பதிவேற்றங்கள்", none: "இன்னும் எதுவும் பதிவேற்றப்படவில்லை.",
    colDoc: "ஆவணம்", colType: "வகை", colSite: "தளம்", colStatus: "நிலை", colMonths: "மாதங்கள்", colUploaded: "பதிவேற்றம்",
    stReading: "படிக்கப்படுகிறது…", stReady: "சரிபார்க்கத் தயார்", stConfirmed: "உறுதிசெய்யப்பட்டது", stFailed: "படிக்க முடியவில்லை", byEmail: "மின்னஞ்சல் மூலம்",
    s_complete: "முழுமை", s_partial: "மாதத்தின் ஒரு பகுதி", s_submitted: "சமர்ப்பிக்கப்பட்டது", s_approved: "அங்கீகரிக்கப்பட்டது", s_done: "ஏற்கெனவே பதியப்பட்டது",
    s_typed: "கையால் தட்டச்சு செய்யப்பட்டது", s_closed: "மாதம் மூடப்பட்டது", s_no_task: "கேட்கப்படவில்லை",
    photoReady: "புகைப்படம் தயார்", photoCropped: "பில் அளவுக்கு வெட்டி சிறிதாக்கப்பட்டது ({before} → {after}).", photoSmaller: "சிறிதாக்கப்பட்டது ({before} → {after}).",
    useWhole: "முழுப் புகைப்படத்தைப் பயன்படுத்து", useCropped: "வெட்டிய புகைப்படத்தைப் பயன்படுத்து", upload: "பதிவேற்று", cancel: "ரத்துசெய்", aiOff: "உங்கள் நிறுவனத்துக்கு பில் படித்தல் நிறுத்தப்பட்டுள்ளது.",
    back: "பில்கள்", reading: "ஆவணம் படிக்கப்படுகிறது", readingDesc: "இதற்கு சில விநாடிகள் ஆகும். பக்கம் தானாகப் புதுப்பிக்கப்படும்.",
    failed: "ஆவணத்தைப் படிக்க முடியவில்லை", docType: "ஆவண வகை", readAgain: "மீண்டும் படி", checks: "சரிபார்ப்புகள்",
    fields: "படிக்கப்பட்டவை", fieldsHint: "ஒவ்வொரு மதிப்பையும் ஆவணத்துடன் ஒப்பிடுங்கள். எங்கே படிக்கப்பட்டது என்பதைப் பெட்டிகள் காட்டும்.",
    checkedThis: "இதை ஆவணத்துடன் ஒப்பிட்டேன்", notSure: "உறுதியில்லை: இந்த மதிப்பைச் சரிபாருங்கள்", sure: "{n}% உறுதி", corrected: "திருத்தப்பட்டது",
    readAs: "படித்தது: {v}", notRead: "படிக்கப்படவில்லை", tod: "நேர வாரியான யூனிட்கள்", months: "மாதங்கள்",
    monthsHint: "பில் காலம் நாட்களின்படி மாதங்களுக்குப் பிரிக்கப்படுகிறது. சமர்ப்பித்த மாதங்கள் மதிப்பாய்வு வரிசைக்குச் செல்லும்.",
    colMonth: "மாதம்", colDays: "இந்த ஆவணத்தின் நாட்கள்", colFromDoc: "இந்த ஆவணத்திலிருந்து", colTotal: "மாத மொத்தம்", colCovered: "உள்ளடங்கிய நாட்கள்", colSubmit: "சமர்ப்பி",
    coveredOf: "{m} இல் {n}", partialNote: "மாதத்தின் ஒரு பகுதி மட்டும். இருந்தாலும் சமர்ப்பிக்க டிக் செய்யுங்கள், அல்லது அடுத்த பில்லுக்குக் காத்திருங்கள்.", bills: "{n} பில்கள்",
    save: "திருத்தங்களைச் சேமி", confirm: "உறுதிசெய்து சமர்ப்பி", confirmOnly: "உறுதிசெய்", saved: "சேமிக்கப்பட்டது. சரிபார்ப்புகளும் மாதங்களும் புதுப்பிக்கப்பட்டன.",
    submitted: "மதிப்பாய்வுக்குச் சமர்ப்பிக்கப்பட்டது", skipped: "சமர்ப்பிக்கப்படவில்லை: {reason}", doneTitle: "உறுதிசெய்யப்பட்டது", doneDesc: "சமர்ப்பித்த மதிப்புகள் இப்போது மதிப்பாய்வு வரிசையில் உள்ளன.",
    toEntries: "என் பதிவுகளுக்குச் செல்", locked: "இந்த ஆவணத்தின் மதிப்புகள் சமர்ப்பிக்கப்பட்டதால் இனி மாற்ற முடியாது.",
    pageOf: "பக்கம் {n} / {m}", chooseSite: "தளத்தைத் தேர்வுசெய்க", assignedTo: "{name} அவர்களுக்கு ஒதுக்கப்பட்டது", needCheck: "உறுதிசெய்வதற்கு முன் “உறுதியில்லை” எனக் குறித்த மதிப்புகளை டிக் செய்யுங்கள்.",
    flagBlocked: "சரிபார்ப்பவருக்காக நிறுத்தப்பட்டது", flagWarn: "சரிபார்ப்பவர் பார்ப்பார்", source: "{provider} படித்தது", readerBuiltIn: "சோதனை வாசிப்பான் (உற்பத்திக்கு அல்ல)", readerClaude: "Claude (Anthropic)", readerAzure: "Azure OpenAI", stWithdrawn: "திரும்பப் பெறப்பட்டது", lowered: "உறுதியில்லை எனக் குறிக்கப்பட்டது, ஏனெனில் {why}. வாசிப்பான் தானே {n}% உறுதியாக இருந்தது.", sourceModel: "{provider} படித்தது · மாதிரி {model}", testReader: "உற்பத்திக்கு அல்ல", withdraw: "இந்தப் பில்லைத் திரும்பப் பெறுக", withdrawDesc: "தவறான பில் அல்லது நகலுக்கு. அதன் மதிப்புகள் வரைவுகளிலிருந்து நீங்கும்; கோப்பு சான்றாக இருக்கும், இந்தப் படி வரலாற்றில் பதிவாகும்.", withdrawReason: "காரணம் (விருப்பம்)", withdrawNow: "திரும்பப் பெறுக", withdrawn: "இந்தப் பில் திரும்பப் பெறப்பட்டது, எனவே அதன் மதிப்புகள் பயன்படுத்தப்படாது.", answers: "AI என்ன பதிலளித்தது", answersDesc: "தணிக்கையாளர்களுக்கு: இந்தப் பில்லைப் படிக்க செய்த ஒவ்வொரு அழைப்பும், அதன் மாதிரி, ப்ராம்ப்ட் பதிப்பு மற்றும் எழுதப்பட்ட பதில்.", answersShow: "பதில்களைக் காட்டு", noAnswers: "இந்தப் பில்லுக்கு எந்த அழைப்பும் பதிவாகவில்லை.", callLine: "{purpose} · {provider} · {model} · ப்ராம்ப்ட் v{version} · {status}", readFromBill: "பில்லிலிருந்து படிக்கப்பட்டது", shareOf: "இந்த மாதத்தின் {days} நாட்கள்: {value}",
    openDoc: "ஆவணத்தைத் திற", ocrDraft: "பில்களிலிருந்து நிரப்பப்பட்டது", ocrDraftDesc: "இந்த மாதத்தில் வரும் ஒவ்வொரு பில்லின் நாட்களையும் இந்த மதிப்பு கூட்டுகிறது.",
    ocrCoverage: "{m} இல் {n} நாட்கள் உள்ளடங்கியுள்ளன", ocrCheck: "பில்லைச் சரிபார்", dupTitle: "இந்தக் கோப்பு முன்பே பதிவேற்றப்பட்டது", attachStored: "சேமித்த நகலை இணை",
    openWhere: "பயன்படுத்திய இடத்தைத் திற", noText: "இந்த ஆவணத்தில் படிக்கக்கூடிய மதிப்புகள் இல்லை.",
  },
});

export type BillKey = keyof typeof BILL_M.en;
export function useBillMessages(defaultLocale?: string) {
  return useMessages(BILL_M, defaultLocale);
}

/** A value as a person reads it on the page: Indian grouping for numbers, DD-MM-YYYY for dates. */
export function fieldText(f: Pick<BillField, "kind" | "value">): string {
  if (f.value === null || f.value === undefined || f.value === "") return "";
  // Inputs keep every decimal the bill shows (₹27,56,752.50, tariff 8.35), not the display rounding.
  if (f.kind === "number" && typeof f.value === "number") return groupTrim(f.value, 4);
  if (f.kind === "date" && typeof f.value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f.value)) return fmtDate(f.value);
  return String(f.value);
}

export function docStatus(d: { status: string; busy: boolean }): { key: BillKey; tone: string; icon: typeof Loader2 } {
  if (d.busy) return { key: "stReading", tone: "border-river-200 bg-river-50 text-river-800", icon: Loader2 };
  if (d.status === "FAILED") return { key: "stFailed", tone: "border-rose-200 bg-rose-50 text-rose-800", icon: XCircle };
  if (d.status === "CONFIRMED") return { key: "stConfirmed", tone: "border-emerald-200 bg-emerald-50 text-emerald-800", icon: CheckCircle2 };
  if (d.status === "WITHDRAWN") return { key: "stWithdrawn", tone: "border-slate-300 bg-slate-100 text-slate-700", icon: XCircle };
  return { key: "stReady", tone: "border-amber-300 bg-amber-50 text-amber-900", icon: AlertTriangle };
}

/** The message key for a month's draft state (complete, partial, submitted…). */
export const stateKey = (s: string) => `s_${s}` as BillKey;

export function boxTone(f: Pick<BillField, "low" | "corrected" | "checked">): "warn" | "ok" | "read" {
  if (f.corrected || f.checked) return "ok";
  return f.low ? "warn" : "read";
}

// ── one page with its boxes ─────────────────────────────────────────────────
/** The page image with a box on every value read from it. Boxes are positioned in fractions
 * of the page, so they stay on the value at any width. */
export function BillPageView({ docId, page, fields, active, onActive, label }: {
  docId: string; page: BillPage; fields: BillField[]; active?: string | null; onActive?: (name: string | null) => void; label: string;
}) {
  const here = fields.filter((f) => f.page === page.n && f.bbox && f.value !== null && f.value !== undefined);
  return (
    <div className="relative w-full overflow-hidden rounded-md border border-slate-300 bg-white" style={{ aspectRatio: `${page.width} / ${page.height}` }}
      data-testid={`bill-page-${page.n}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={pageUrl(docId, page.n)} alt={label} className="absolute inset-0 h-full w-full select-none" draggable={false} />
      {here.map((f) => {
        const [x, y, w, h] = f.bbox!;
        const tone = boxTone(f);
        const on = active === f.name;
        return (
          <button key={f.name} type="button" aria-label={`${f.label}: ${fieldText(f)}`} title={`${f.label}: ${fieldText(f)}`}
            onMouseEnter={() => onActive?.(f.name)} onMouseLeave={() => onActive?.(null)} onFocus={() => onActive?.(f.name)} onBlur={() => onActive?.(null)}
            onClick={() => document.getElementById(`bill-field-${f.name}`)?.focus()}
            data-testid={`bbox-${f.name}`} data-tone={tone}
            className={cn("absolute rounded-[3px] border-[1.5px] transition-[background-color,box-shadow]",
              tone === "warn" ? "border-amber-500 bg-amber-300/20" : tone === "ok" ? "border-emerald-600 bg-emerald-300/10" : "border-river-500 bg-river-200/10",
              on && "z-10 ring-4 ring-offset-0", on && (tone === "warn" ? "ring-amber-400/60" : tone === "ok" ? "ring-emerald-500/50" : "ring-river-400/60"))}
            // 3px outside the value on every side, so the border never covers the digits at small sizes.
            style={{ left: `calc(${x * 100}% - 3px)`, top: `calc(${y * 100}% - 3px)`, width: `calc(${w * 100}% + 6px)`, height: `calc(${h * 100}% + 6px)` }} />
        );
      })}
    </div>
  );
}

export function BillPages({ docId, pages, fields, active, onActive, t }: {
  docId: string; pages: BillPage[]; fields: BillField[]; active?: string | null; onActive?: (name: string | null) => void;
  t: (k: BillKey, v?: Record<string, string | number>) => string;
}) {
  const [n, setN] = useState(1);
  // a field chosen on the right shows its page
  const want = active ? fields.find((f) => f.name === active)?.page : null;
  const cur = pages.find((p) => p.n === (want ?? n)) ?? pages[0];
  if (!cur) return <p className="text-sm text-slate-500">{t("noText")}</p>;
  return (
    <div className="space-y-2">
      {pages.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("pageOf", { n: cur.n, m: pages.length })}>
          {pages.map((p) => (
            <Button key={p.n} size="sm" variant={p.n === cur.n ? "default" : "outline"} onClick={() => setN(p.n)} aria-current={p.n === cur.n ? "true" : undefined}>
              {p.n}
            </Button>
          ))}
        </div>
      )}
      <BillPageView docId={docId} page={cur} fields={fields} active={active} onActive={onActive} label={t("pageOf", { n: cur.n, m: pages.length })} />
    </div>
  );
}

// ── what the reviewer sees ──────────────────────────────────────────────────
/** The bills behind a value: each bill's share of the month, its page with boxes, and what was read. */
export function BillDocuments({ docs, unit, defaultLocale }: { docs: BillDoc[]; unit: string; defaultLocale?: string }) {
  const t = useBillMessages(defaultLocale);
  const [active, setActive] = useState<string | null>(null);
  const [sel, setSel] = useState(0);
  if (!docs.length) return null;
  const doc = docs[Math.min(sel, docs.length - 1)];
  return (
    <section className="space-y-3" data-testid="bill-documents">
      <h3 className="text-sm font-semibold text-slate-800">{t("readFromBill")}</h3>
      <div className="flex flex-wrap items-center gap-1.5">
        {docs.map((d, i) => (
          <Button key={d.id} size="sm" variant={i === sel ? "default" : "outline"} onClick={() => setSel(i)} data-testid={`bill-doc-${i}`}>
            <FileText className="h-3.5 w-3.5" /> {d.name}
          </Button>
        ))}
      </div>
      {doc.portion && (
        <p className="text-sm text-slate-700" data-testid="bill-share">
          {t("shareOf", { days: doc.portion.days, value: `${fmtNum(doc.portion.value)} ${unit}` })}
        </p>
      )}
      <BillPages docId={doc.id} pages={doc.pages} fields={doc.fields} active={active} onActive={setActive} t={t} />
      <ul className="divide-y rounded-md border text-sm">
        {doc.fields.map((f) => (
          <li key={f.name} className={cn("flex items-baseline justify-between gap-3 px-3 py-1.5", active === f.name && "bg-river-50")}
            onMouseEnter={() => setActive(f.name)} onMouseLeave={() => setActive(null)}>
            <span className="text-slate-600">{f.label}</span>
            <span className="flex items-center gap-2 text-right">
              <span className="tabular-nums text-slate-900">{fieldText(f)}{f.unit && f.kind === "number" && f.unit !== "count" ? ` ${f.unit}` : ""}</span>
              {f.corrected ? (
                <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800" title={t("readAs", { v: String(f.original ?? "—") })}>{t("corrected")}</Badge>
              ) : f.confidence !== null && f.confidence < 0.85 ? (
                <Badge className="border-amber-300 bg-amber-50 text-amber-900">{t("sure", { n: Math.round(f.confidence * 100) })}</Badge>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>{t("source", { provider: readerName(doc.provider, t) })}</span>
        <Link href={`/intake/${doc.id}`} className="text-river-700 underline underline-offset-4">{t("openDoc")}</Link>
      </div>
    </section>
  );
}

/** Who read the document, in words (never the server's internal provider or prompt names). */
export function readerName(provider: string | null | undefined, t: (k: BillKey, v?: Record<string, string | number>) => string): string {
  if (provider === "anthropic") return t("readerClaude");
  if (provider === "azure_openai") return t("readerAzure");
  if (provider === "mock") return t("readerBuiltIn");
  return "—";
}
