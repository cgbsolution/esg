"use client";

// Pieces of the review queue that show what the anomaly checks found: flag chips,
// the explanations, the 13-month line, similar sites, return history, and the
// approve dialog that asks for a reason when a value has blocking flags.

import Link from "next/link";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";
import { AlertOctagon, AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, FileText, Image as ImageIcon, Lightbulb, Paperclip, Plug, ShieldCheck, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Spinner } from "@/components/esg/ui";
import { evidenceUrl } from "@/components/esg/core";
import { useEsgMe } from "@/components/esg/esg-provider";
import type { BillDoc } from "@/components/esg/bills";
import { esgApi, type EsgApiError } from "@/lib/esg/api";
import { fmtDateTime, fmtNum, fmtPct, fmtTick, groupIn } from "@/lib/esg/format";
import { defineCompleteMessages, useMessages } from "@/lib/esg/messages";
import { cn } from "@/lib/utils";

// ── types (as the API sends them) ───────────────────────────────────────────
export type Severity = "BLOCK" | "WARN";
export type Flag = {
  id: string; rule: string; title: string; severity: Severity; explanation: string; status: string;
  observed: number | null; expectedLow: number | null; expectedHigh: number | null; unit?: string | null;
  suggestion: { factor: number; value: number; unit: string; text: string } | null;
  reasonCode?: string | null; reasonLabel?: string | null; justification?: string | null; resolvedBy?: string | null; resolvedAt?: string | null;
};
export type SeriesPoint = { month: string; label: string; value: number | null; status: string | null; current: boolean };
export type Peer = { plantId: string; siteCode: string; siteName: string; value: number; perThousand: number | null; self: boolean };
export type ReturnItem = { version: number; value: number; unit: string; comment: string; by: string | null; at: string | null };
export type ReasonCode = { code: string; label: string };
/** Something wrong with a month, a site or a supplier: it has no waiting value to approve or return. */
export type PeriodIssue = {
  id: string; kind: "ISSUE" | "RESTATEMENT" | "WASTEWATER"; rule: string; title: string; severity: "BLOCK" | "WARN" | "INFO"; reason: string;
  siteCode: string | null; siteName: string | null; periodMonth: string | null; value: number | null; unit: string | null;
  expectedLow: number | null; expectedHigh: number | null; evidence: EvidenceRef; reference: string | null; href: string | null;
};
export type EvidenceRef = { id: string; name: string; mimeType: string } | null;

export const MIN_JUSTIFICATION = 20;
export const openBlocks = (flags: Flag[]) => flags.filter((f) => f.severity === "BLOCK" && f.status === "OPEN");

// ── strings ─────────────────────────────────────────────────────────────────
export const REVIEW_M = defineCompleteMessages({
  en: {
    issuesTitle: "Also open for these months, sites and suppliers", issuesDesc: "These concern a month or a supplier, not one waiting value, so there is nothing to approve here. Open one to put it right.", alsoOpen: "Also open for this site and month", sevBlock: "Blocking", sevWarn: "To check", sevInfo: "For information", flagValue: "Value", usual: "Expected", upTo: "up to {v}", fromLow: "from {v}", confidenceUnit: "confidence", noFile: "No file attached", openIssue: "Open", allCompany: "Company", showAll: "Show all {n}", leadTitle: "Only the Sustainability Lead can approve this", leadDesc: "A value with a blocking flag is approved only by the Sustainability Lead, who gives the reason. Return it with a comment, or leave it here: the lead sees it in the same queue.", close: "Close",
    onlyMonth: "Showing {month} only.", allMonths: "Show every month", flags: "Flags", vsLastMonth: "vs last month", vsLastYear: "vs same month last year", evidence: "Evidence",
    all: "All", blocked: "Blocked", warnings: "Warnings", clean: "Clean", ocr: "Read from a bill", supplier: "From a supplier", connector: "From a connector", viaConnector: "From {name}", connectorRun: "{rows} source rows · template version {v} · run started {at}", openRun: "Open the run",
    nBlock: "{n} blocking", nWarn: "{n} to check", noFlags: "No flags", noValue: "No value",
    found: "What the checks found", foundNone: "The checks found nothing unusual.", suggestion: "Suggested fix",
    history13: "Last 13 months at this site", peers: "Similar sites, same month", perThousand: "{unit} per 1,000 pieces",
    thisSite: "This site", offScale: "off scale", median: "Median", thisMonth: "This month", showTable: "Show as a table", month: "Month", value: "Value", site: "Site",
    returns: "Returned before", noReturns: "Not returned before.", returnedBy: "Returned by {by}, {at}",
    openFull: "Open the full page", keysHint: "Keyboard: ↑ ↓ or J K move between items, Enter opens one, X selects it.", selectRow: "Select {item}", selectAll: "Select every row", nSelected: "{n} selected", clear: "Clear",
    approveN: "Approve {n}", returnN: "Return {n}", bulkOnlyClean: "Only values with no flags and evidence attached can be approved together.",
    bulkReturnTitle: "Return {n} values", bulkReturnDesc: "The same comment goes to every contributor.",
    bulkRefused: "Nothing was changed. These need attention first:", bulkApproved: "{n} values approved.", bulkReturned: "{n} values returned.",
    approveTitle: "Approve despite blocking flags",
    approveDesc: "Say why the value is right. The reason stays with the value and is shown in lineage and to the assessor.",
    reason: "Reason", justification: "Why the value is right", justificationHint: "At least {min} characters ({n} so far).",
    reasonRequired: "Choose a reason.", justificationShort: "Write at least {min} characters.", approveWithReason: "Approve with this reason",
    overridden: "Approved over this flag", approvedReason: "Approved with reason: {reason}", flagsOff: "Anomaly checks are switched off for your company.",
    cancel: "Cancel", side: "Details",
    VERIFIED_WITH_SITE: "Verified with site", PLANT_SHUTDOWN: "Plant shutdown", METER_REPLACED: "Meter replaced", OTHER: "Other",
    ZERO_WHERE_HISTORY: "Zero where there is history", NEGATIVE: "Negative value", PHYSICAL_BOUND: "Physically impossible",
    MOM_SPIKE: "Change vs last month", YOY_SAME_MONTH: "Change vs same month last year", ZSCORE_HISTORY: "Unusual for this site",
    PEER_SITE_OUTLIER: "Unusual among similar sites", ORDER_OF_MAGNITUDE: "Order of magnitude off", UNIT_MISMATCH: "Unit does not fit the measure",
    DUPLICATE_EVIDENCE: "Evidence used twice", EVIDENCE_MISSING: "Evidence missing", OCR_LOW_CONFIDENCE: "Bill reading uncertain",
    EVIDENCE_VALUE_MISMATCH: "Differs from the bill",
  },
  hi: {
    issuesTitle: "इन महीनों, साइटों और आपूर्तिकर्ताओं के लिए यह भी खुला है", issuesDesc: "ये किसी महीने या आपूर्तिकर्ता के बारे में हैं, किसी एक मान के बारे में नहीं, इसलिए यहाँ कुछ स्वीकृत नहीं करना है। ठीक करने के लिए खोलें।", alsoOpen: "इस साइट और महीने के लिए यह भी खुला है", sevBlock: "रोकने वाली", sevWarn: "जाँचें", sevInfo: "जानकारी के लिए", flagValue: "मान", usual: "अपेक्षित", upTo: "{v} तक", fromLow: "{v} से", confidenceUnit: "विश्वास", noFile: "कोई फ़ाइल संलग्न नहीं", openIssue: "खोलें", allCompany: "कंपनी", showAll: "सभी {n} दिखाएँ", leadTitle: "इसे केवल सस्टेनेबिलिटी लीड स्वीकृत कर सकते हैं", leadDesc: "रोकने वाली चेतावनी वाला मान केवल सस्टेनेबिलिटी लीड कारण देकर स्वीकृत करते हैं। टिप्पणी के साथ वापस भेजें, या यहीं रहने दें: लीड को यह इसी सूची में दिखता है।", close: "बंद करें",
    onlyMonth: "केवल {month} दिख रहा है।", allMonths: "सभी महीने दिखाएँ", flags: "चेतावनियाँ", vsLastMonth: "पिछले महीने से", vsLastYear: "पिछले साल के इसी महीने से", evidence: "साक्ष्य",
    all: "सभी", blocked: "रोके गए", warnings: "चेतावनी", clean: "ठीक", ocr: "बिल से पढ़ा गया", supplier: "आपूर्तिकर्ता से", connector: "कनेक्टर से", viaConnector: "{name} से", connectorRun: "{rows} स्रोत पंक्तियाँ · टेम्पलेट संस्करण {v} · रन शुरू {at}", openRun: "रन खोलें",
    nBlock: "{n} रोकने वाली", nWarn: "{n} जाँचें", noFlags: "कोई चेतावनी नहीं", noValue: "कोई मान नहीं",
    found: "जाँच में क्या मिला", foundNone: "जाँच में कुछ असामान्य नहीं मिला।", suggestion: "सुझाया गया सुधार",
    history13: "इस साइट के पिछले 13 महीने", peers: "इसी महीने, इसी तरह की साइटें", perThousand: "{unit} प्रति 1,000 पीस",
    thisSite: "यह साइट", offScale: "पैमाने से बाहर", median: "माध्यिका", thisMonth: "यह महीना", showTable: "तालिका के रूप में देखें", month: "महीना", value: "मान", site: "साइट",
    returns: "पहले लौटाया गया", noReturns: "पहले नहीं लौटाया गया।", returnedBy: "{by} ने लौटाया, {at}",
    openFull: "पूरा पेज खोलें", keysHint: "कीबोर्ड: ↑ ↓ या J K से एक मद से दूसरे पर जाएँ, Enter से खोलें, X से चुनें।", selectRow: "{item} चुनें", selectAll: "सभी पंक्तियाँ चुनें", nSelected: "{n} चुने गए", clear: "हटाएँ",
    approveN: "{n} स्वीकृत करें", returnN: "{n} लौटाएँ", bulkOnlyClean: "केवल बिना चेतावनी और साक्ष्य वाले मान एक साथ स्वीकृत हो सकते हैं।",
    bulkReturnTitle: "{n} मान लौटाएँ", bulkReturnDesc: "हर योगदानकर्ता को यही टिप्पणी जाएगी।",
    bulkRefused: "कुछ नहीं बदला गया। पहले इन्हें देखें:", bulkApproved: "{n} मान स्वीकृत हुए।", bulkReturned: "{n} मान लौटाए गए।",
    approveTitle: "रोकने वाली चेतावनियों के बावजूद स्वीकृत करें",
    approveDesc: "बताएँ कि मान सही क्यों है। कारण मान के साथ रहता है और वंशावली में और आकलनकर्ता को दिखता है।",
    reason: "कारण", justification: "मान सही क्यों है", justificationHint: "कम से कम {min} अक्षर (अभी {n})।",
    reasonRequired: "एक कारण चुनें।", justificationShort: "कम से कम {min} अक्षर लिखें।", approveWithReason: "इस कारण से स्वीकृत करें",
    overridden: "इस चेतावनी के बावजूद स्वीकृत", approvedReason: "कारण सहित स्वीकृत: {reason}", flagsOff: "आपकी कंपनी के लिए विसंगति जाँच बंद है।",
    cancel: "रद्द करें", side: "विवरण",
    VERIFIED_WITH_SITE: "साइट से पुष्टि की", PLANT_SHUTDOWN: "प्लांट बंद था", METER_REPLACED: "मीटर बदला गया", OTHER: "अन्य",
    ZERO_WHERE_HISTORY: "इतिहास के बावजूद शून्य", NEGATIVE: "ऋणात्मक मान", PHYSICAL_BOUND: "भौतिक रूप से असंभव",
    MOM_SPIKE: "पिछले महीने से बदलाव", YOY_SAME_MONTH: "पिछले साल के इसी महीने से बदलाव", ZSCORE_HISTORY: "इस साइट के लिए असामान्य",
    PEER_SITE_OUTLIER: "इसी तरह की साइटों में असामान्य", ORDER_OF_MAGNITUDE: "परिमाण का क्रम गलत", UNIT_MISMATCH: "इकाई माप से मेल नहीं खाती",
    DUPLICATE_EVIDENCE: "साक्ष्य दो बार उपयोग", EVIDENCE_MISSING: "साक्ष्य नहीं है", OCR_LOW_CONFIDENCE: "बिल पढ़ने में अनिश्चितता",
    EVIDENCE_VALUE_MISMATCH: "बिल से अलग",
  },
  kn: {
    issuesTitle: "ಈ ತಿಂಗಳು, ಸ್ಥಳ ಮತ್ತು ಪೂರೈಕೆದಾರರಿಗೆ ಇವೂ ತೆರೆದಿವೆ", issuesDesc: "ಇವು ತಿಂಗಳು ಅಥವಾ ಪೂರೈಕೆದಾರರ ಬಗ್ಗೆ, ಒಂದು ಮೌಲ್ಯದ ಬಗ್ಗೆ ಅಲ್ಲ; ಇಲ್ಲಿ ಅನುಮೋದಿಸಲು ಏನೂ ಇಲ್ಲ. ಸರಿಪಡಿಸಲು ತೆರೆಯಿರಿ.", alsoOpen: "ಈ ಸ್ಥಳ ಮತ್ತು ತಿಂಗಳಿಗೆ ಇವೂ ತೆರೆದಿವೆ", sevBlock: "ತಡೆಯುವುದು", sevWarn: "ಪರಿಶೀಲಿಸಿ", sevInfo: "ಮಾಹಿತಿಗಾಗಿ", flagValue: "ಮೌಲ್ಯ", usual: "ನಿರೀಕ್ಷಿತ", upTo: "{v} ವರೆಗೆ", fromLow: "{v} ರಿಂದ", confidenceUnit: "ವಿಶ್ವಾಸ", noFile: "ಫೈಲ್ ಲಗತ್ತಿಸಿಲ್ಲ", openIssue: "ತೆರೆಯಿರಿ", allCompany: "ಕಂಪನಿ", showAll: "ಎಲ್ಲಾ {n} ತೋರಿಸಿ", leadTitle: "ಇದನ್ನು ಸಸ್ಟೈನಬಿಲಿಟಿ ಲೀಡ್ ಮಾತ್ರ ಅನುಮೋದಿಸಬಹುದು", leadDesc: "ತಡೆಯುವ ಎಚ್ಚರಿಕೆ ಇರುವ ಮೌಲ್ಯವನ್ನು ಸಸ್ಟೈನಬಿಲಿಟಿ ಲೀಡ್ ಮಾತ್ರ ಕಾರಣ ನೀಡಿ ಅನುಮೋದಿಸುತ್ತಾರೆ. ಟಿಪ್ಪಣಿಯೊಂದಿಗೆ ಹಿಂತಿರುಗಿಸಿ, ಅಥವಾ ಇಲ್ಲಿಯೇ ಬಿಡಿ: ಲೀಡ್‌ಗೆ ಇದು ಇದೇ ಪಟ್ಟಿಯಲ್ಲಿ ಕಾಣುತ್ತದೆ.", close: "ಮುಚ್ಚಿ",
    onlyMonth: "{month} ಮಾತ್ರ ತೋರಿಸಲಾಗುತ್ತಿದೆ.", allMonths: "ಎಲ್ಲಾ ತಿಂಗಳುಗಳನ್ನು ತೋರಿಸಿ", flags: "ಎಚ್ಚರಿಕೆಗಳು", vsLastMonth: "ಕಳೆದ ತಿಂಗಳಿಗೆ ಹೋಲಿಸಿ", vsLastYear: "ಕಳೆದ ವರ್ಷದ ಇದೇ ತಿಂಗಳಿಗೆ ಹೋಲಿಸಿ", evidence: "ಸಾಕ್ಷ್ಯ",
    all: "ಎಲ್ಲಾ", blocked: "ತಡೆಹಿಡಿದವು", warnings: "ಎಚ್ಚರಿಕೆಗಳು", clean: "ಸರಿ", ocr: "ಬಿಲ್‌ನಿಂದ ಓದಿದ್ದು", supplier: "ಪೂರೈಕೆದಾರರಿಂದ", connector: "ಕನೆಕ್ಟರ್‌ನಿಂದ", viaConnector: "{name} ನಿಂದ", connectorRun: "{rows} ಮೂಲ ಸಾಲುಗಳು · ಟೆಂಪ್ಲೇಟ್ ಆವೃತ್ತಿ {v} · ರನ್ ಆರಂಭ {at}", openRun: "ರನ್ ತೆರೆಯಿರಿ",
    nBlock: "{n} ತಡೆಯುವವು", nWarn: "{n} ಪರಿಶೀಲಿಸಿ", noFlags: "ಎಚ್ಚರಿಕೆ ಇಲ್ಲ", noValue: "ಮೌಲ್ಯ ಇಲ್ಲ",
    found: "ಪರಿಶೀಲನೆಯಲ್ಲಿ ಕಂಡದ್ದು", foundNone: "ಪರಿಶೀಲನೆಯಲ್ಲಿ ಅಸಾಮಾನ್ಯವಾದುದೇನೂ ಕಾಣಲಿಲ್ಲ.", suggestion: "ಸೂಚಿಸಿದ ತಿದ್ದುಪಡಿ",
    history13: "ಈ ಸೈಟ್‌ನ ಕಳೆದ 13 ತಿಂಗಳು", peers: "ಇದೇ ತಿಂಗಳು, ಇದೇ ರೀತಿಯ ಸೈಟ್‌ಗಳು", perThousand: "ಪ್ರತಿ 1,000 ಪೀಸ್‌ಗೆ {unit}",
    thisSite: "ಈ ಸೈಟ್", offScale: "ಅಳತೆಯ ಹೊರಗೆ", median: "ಮಧ್ಯಮ", thisMonth: "ಈ ತಿಂಗಳು", showTable: "ಕೋಷ್ಟಕವಾಗಿ ತೋರಿಸಿ", month: "ತಿಂಗಳು", value: "ಮೌಲ್ಯ", site: "ಸೈಟ್",
    returns: "ಹಿಂದೆ ಹಿಂತಿರುಗಿಸಿದ್ದು", noReturns: "ಹಿಂದೆ ಹಿಂತಿರುಗಿಸಿಲ್ಲ.", returnedBy: "{by} ಹಿಂತಿರುಗಿಸಿದರು, {at}",
    openFull: "ಪೂರ್ಣ ಪುಟ ತೆರೆಯಿರಿ", keysHint: "ಕೀಬೋರ್ಡ್: ↑ ↓ ಅಥವಾ J K ಒತ್ತಿ ಐಟಂಗಳ ನಡುವೆ ಸರಿಸಿ, Enter ಒತ್ತಿ ತೆರೆಯಿರಿ, X ಒತ್ತಿ ಆಯ್ಕೆಮಾಡಿ.", selectRow: "{item} ಆಯ್ಕೆಮಾಡಿ", selectAll: "ಎಲ್ಲಾ ಸಾಲುಗಳನ್ನು ಆಯ್ಕೆಮಾಡಿ", nSelected: "{n} ಆಯ್ಕೆಯಾಗಿವೆ", clear: "ತೆರವುಗೊಳಿಸಿ",
    approveN: "{n} ಅನುಮೋದಿಸಿ", returnN: "{n} ಹಿಂತಿರುಗಿಸಿ", bulkOnlyClean: "ಎಚ್ಚರಿಕೆ ಇಲ್ಲದ ಮತ್ತು ಸಾಕ್ಷ್ಯ ಲಗತ್ತಿಸಿದ ಮೌಲ್ಯಗಳನ್ನು ಮಾತ್ರ ಒಟ್ಟಿಗೆ ಅನುಮೋದಿಸಬಹುದು.",
    bulkReturnTitle: "{n} ಮೌಲ್ಯಗಳನ್ನು ಹಿಂತಿರುಗಿಸಿ", bulkReturnDesc: "ಪ್ರತಿ ಕೊಡುಗೆದಾರರಿಗೂ ಇದೇ ಟಿಪ್ಪಣಿ ಹೋಗುತ್ತದೆ.",
    bulkRefused: "ಏನನ್ನೂ ಬದಲಾಯಿಸಿಲ್ಲ. ಮೊದಲು ಇವನ್ನು ನೋಡಿ:", bulkApproved: "{n} ಮೌಲ್ಯಗಳು ಅನುಮೋದನೆಗೊಂಡವು.", bulkReturned: "{n} ಮೌಲ್ಯಗಳನ್ನು ಹಿಂತಿರುಗಿಸಲಾಗಿದೆ.",
    approveTitle: "ತಡೆಯುವ ಎಚ್ಚರಿಕೆಗಳಿದ್ದರೂ ಅನುಮೋದಿಸಿ",
    approveDesc: "ಮೌಲ್ಯ ಏಕೆ ಸರಿ ಎಂದು ತಿಳಿಸಿ. ಕಾರಣ ಮೌಲ್ಯದೊಂದಿಗೆ ಉಳಿಯುತ್ತದೆ ಮತ್ತು ವಂಶಾವಳಿಯಲ್ಲಿ ಹಾಗೂ ಮೌಲ್ಯಮಾಪಕರಿಗೆ ಕಾಣುತ್ತದೆ.",
    reason: "ಕಾರಣ", justification: "ಮೌಲ್ಯ ಏಕೆ ಸರಿ", justificationHint: "ಕನಿಷ್ಠ {min} ಅಕ್ಷರಗಳು (ಈಗ {n}).",
    reasonRequired: "ಒಂದು ಕಾರಣ ಆಯ್ಕೆಮಾಡಿ.", justificationShort: "ಕನಿಷ್ಠ {min} ಅಕ್ಷರಗಳನ್ನು ಬರೆಯಿರಿ.", approveWithReason: "ಈ ಕಾರಣದೊಂದಿಗೆ ಅನುಮೋದಿಸಿ",
    overridden: "ಈ ಎಚ್ಚರಿಕೆಯಿದ್ದರೂ ಅನುಮೋದಿಸಲಾಗಿದೆ", approvedReason: "ಕಾರಣದೊಂದಿಗೆ ಅನುಮೋದಿಸಲಾಗಿದೆ: {reason}", flagsOff: "ನಿಮ್ಮ ಕಂಪನಿಗೆ ಅಸಂಗತತೆ ಪರಿಶೀಲನೆ ಆಫ್ ಆಗಿದೆ.",
    cancel: "ರದ್ದುಮಾಡಿ", side: "ವಿವರಗಳು",
    VERIFIED_WITH_SITE: "ಸೈಟ್‌ನೊಂದಿಗೆ ದೃಢೀಕರಿಸಲಾಗಿದೆ", PLANT_SHUTDOWN: "ಘಟಕ ಸ್ಥಗಿತ", METER_REPLACED: "ಮೀಟರ್ ಬದಲಾಯಿಸಲಾಗಿದೆ", OTHER: "ಇತರೆ",
    ZERO_WHERE_HISTORY: "ಇತಿಹಾಸವಿದ್ದರೂ ಶೂನ್ಯ", NEGATIVE: "ಋಣಾತ್ಮಕ ಮೌಲ್ಯ", PHYSICAL_BOUND: "ಭೌತಿಕವಾಗಿ ಅಸಾಧ್ಯ",
    MOM_SPIKE: "ಕಳೆದ ತಿಂಗಳಿಗಿಂತ ಬದಲಾವಣೆ", YOY_SAME_MONTH: "ಕಳೆದ ವರ್ಷದ ಇದೇ ತಿಂಗಳಿಗಿಂತ ಬದಲಾವಣೆ", ZSCORE_HISTORY: "ಈ ಸೈಟ್‌ಗೆ ಅಸಾಮಾನ್ಯ",
    PEER_SITE_OUTLIER: "ಇದೇ ರೀತಿಯ ಸೈಟ್‌ಗಳಲ್ಲಿ ಅಸಾಮಾನ್ಯ", ORDER_OF_MAGNITUDE: "ಪ್ರಮಾಣದ ಕ್ರಮ ತಪ್ಪು", UNIT_MISMATCH: "ಘಟಕ ಅಳತೆಗೆ ಹೊಂದುವುದಿಲ್ಲ",
    DUPLICATE_EVIDENCE: "ಸಾಕ್ಷ್ಯ ಎರಡು ಬಾರಿ ಬಳಕೆ", EVIDENCE_MISSING: "ಸಾಕ್ಷ್ಯ ಇಲ್ಲ", OCR_LOW_CONFIDENCE: "ಬಿಲ್ ಓದುವಿಕೆ ಅನಿಶ್ಚಿತ",
    EVIDENCE_VALUE_MISMATCH: "ಬಿಲ್‌ಗಿಂತ ಭಿನ್ನ",
  },
  ta: {
    issuesTitle: "இந்த மாதங்கள், தளங்கள், விநியோகஸ்தர்களுக்கு இவையும் திறந்துள்ளன", issuesDesc: "இவை மாதம் அல்லது விநியோகஸ்தரைப் பற்றியவை, ஒரு மதிப்பைப் பற்றியவை அல்ல; இங்கு ஒப்புதல் அளிக்க எதுவும் இல்லை. சரிசெய்யத் திறக்கவும்.", alsoOpen: "இந்தத் தளம், மாதத்திற்கு இவையும் திறந்துள்ளன", sevBlock: "தடுப்பது", sevWarn: "சரிபார்க்கவும்", sevInfo: "தகவலுக்கு", flagValue: "மதிப்பு", usual: "எதிர்பார்ப்பது", upTo: "{v} வரை", fromLow: "{v} முதல்", confidenceUnit: "நம்பகத்தன்மை", noFile: "கோப்பு இணைக்கப்படவில்லை", openIssue: "திற", allCompany: "நிறுவனம்", showAll: "அனைத்து {n}ஐயும் காட்டு", leadTitle: "இதை நிலைத்தன்மைத் தலைவர் மட்டுமே ஒப்புதல் அளிக்க முடியும்", leadDesc: "தடுக்கும் எச்சரிக்கை உள்ள மதிப்பை நிலைத்தன்மைத் தலைவர் மட்டுமே காரணத்துடன் ஒப்புதல் அளிப்பார். குறிப்புடன் திருப்பி அனுப்பவும், அல்லது இங்கேயே விடவும்: தலைவர் இதை இதே வரிசையில் காண்பார்.", close: "மூடு",
    onlyMonth: "{month} மட்டும் காட்டப்படுகிறது.", allMonths: "அனைத்து மாதங்களையும் காட்டு", flags: "எச்சரிக்கைகள்", vsLastMonth: "கடந்த மாதத்துடன்", vsLastYear: "கடந்த ஆண்டின் இதே மாதத்துடன்", evidence: "சான்று",
    all: "அனைத்தும்", blocked: "தடுக்கப்பட்டவை", warnings: "எச்சரிக்கைகள்", clean: "சரியானவை", ocr: "பில்லிலிருந்து படித்தது", supplier: "சப்ளையரிடமிருந்து", connector: "இணைப்பியிலிருந்து", viaConnector: "{name} இலிருந்து", connectorRun: "{rows} மூல வரிசைகள் · வார்ப்புரு பதிப்பு {v} · ஓட்டம் தொடங்கியது {at}", openRun: "ஓட்டத்தைத் திற",
    nBlock: "{n} தடுப்பவை", nWarn: "{n} சரிபார்க்க", noFlags: "எச்சரிக்கை இல்லை", noValue: "மதிப்பு இல்லை",
    found: "சரிபார்ப்பில் கண்டவை", foundNone: "சரிபார்ப்பில் அசாதாரணமாக எதுவும் இல்லை.", suggestion: "பரிந்துரைக்கப்பட்ட திருத்தம்",
    history13: "இந்த தளத்தின் கடந்த 13 மாதங்கள்", peers: "இதே மாதம், இதே வகைத் தளங்கள்", perThousand: "1,000 துண்டுகளுக்கு {unit}",
    thisSite: "இந்த தளம்", offScale: "அளவுக்கு வெளியே", median: "இடைநிலை", thisMonth: "இந்த மாதம்", showTable: "அட்டவணையாகக் காட்டு", month: "மாதம்", value: "மதிப்பு", site: "தளம்",
    returns: "முன்பு திருப்பி அனுப்பியவை", noReturns: "முன்பு திருப்பி அனுப்பப்படவில்லை.", returnedBy: "{by} திருப்பி அனுப்பினார், {at}",
    openFull: "முழுப் பக்கத்தைத் திற", keysHint: "விசைப்பலகை: ↑ ↓ அல்லது J K மூலம் உருப்படிகளுக்கு இடையே நகருங்கள், Enter திறக்கும், X தேர்ந்தெடுக்கும்.", selectRow: "{item} தேர்ந்தெடு", selectAll: "எல்லா வரிசைகளையும் தேர்ந்தெடு", nSelected: "{n} தேர்ந்தெடுக்கப்பட்டன", clear: "அழி",
    approveN: "{n} அங்கீகரி", returnN: "{n} திருப்பி அனுப்பு", bulkOnlyClean: "எச்சரிக்கை இல்லாத, சான்று இணைக்கப்பட்ட மதிப்புகளை மட்டுமே ஒன்றாக அங்கீகரிக்க முடியும்.",
    bulkReturnTitle: "{n} மதிப்புகளைத் திருப்பி அனுப்பு", bulkReturnDesc: "ஒவ்வொரு பங்களிப்பாளருக்கும் இதே குறிப்பு செல்லும்.",
    bulkRefused: "எதுவும் மாற்றப்படவில்லை. முதலில் இவற்றைப் பாருங்கள்:", bulkApproved: "{n} மதிப்புகள் அங்கீகரிக்கப்பட்டன.", bulkReturned: "{n} மதிப்புகள் திருப்பி அனுப்பப்பட்டன.",
    approveTitle: "தடுக்கும் எச்சரிக்கைகள் இருந்தும் அங்கீகரி",
    approveDesc: "மதிப்பு ஏன் சரி என்று சொல்லுங்கள். காரணம் மதிப்புடன் இருக்கும்; வம்சாவளியிலும் மதிப்பீட்டாளருக்கும் காட்டப்படும்.",
    reason: "காரணம்", justification: "மதிப்பு ஏன் சரி", justificationHint: "குறைந்தது {min} எழுத்துகள் (இதுவரை {n}).",
    reasonRequired: "ஒரு காரணத்தைத் தேர்ந்தெடுங்கள்.", justificationShort: "குறைந்தது {min} எழுத்துகள் எழுதுங்கள்.", approveWithReason: "இந்தக் காரணத்துடன் அங்கீகரி",
    overridden: "இந்த எச்சரிக்கை இருந்தும் அங்கீகரிக்கப்பட்டது", approvedReason: "காரணத்துடன் அங்கீகரிக்கப்பட்டது: {reason}", flagsOff: "உங்கள் நிறுவனத்துக்கு முரண்பாடு சரிபார்ப்பு அணைக்கப்பட்டுள்ளது.",
    cancel: "ரத்து செய்", side: "விவரங்கள்",
    VERIFIED_WITH_SITE: "தளத்துடன் உறுதிசெய்யப்பட்டது", PLANT_SHUTDOWN: "ஆலை மூடப்பட்டிருந்தது", METER_REPLACED: "மீட்டர் மாற்றப்பட்டது", OTHER: "பிற",
    ZERO_WHERE_HISTORY: "வரலாறு இருந்தும் பூஜ்ஜியம்", NEGATIVE: "எதிர்மறை மதிப்பு", PHYSICAL_BOUND: "நடைமுறையில் சாத்தியமற்றது",
    MOM_SPIKE: "கடந்த மாதத்திலிருந்து மாற்றம்", YOY_SAME_MONTH: "கடந்த ஆண்டின் இதே மாதத்திலிருந்து மாற்றம்", ZSCORE_HISTORY: "இந்த தளத்துக்கு அசாதாரணம்",
    PEER_SITE_OUTLIER: "இதே வகைத் தளங்களில் அசாதாரணம்", ORDER_OF_MAGNITUDE: "அளவு வரிசை தவறு", UNIT_MISMATCH: "அலகு அளவீட்டுக்குப் பொருந்தவில்லை",
    DUPLICATE_EVIDENCE: "சான்று இருமுறை பயன்பாடு", EVIDENCE_MISSING: "சான்று இல்லை", OCR_LOW_CONFIDENCE: "பில் வாசிப்பு உறுதியற்றது",
    EVIDENCE_VALUE_MISMATCH: "பில்லிலிருந்து வேறுபடுகிறது",
  },
});
export type ReviewKey = keyof typeof REVIEW_M.en;
export const useReviewMessages = () => useMessages(REVIEW_M);
type T = ReturnType<typeof useReviewMessages>;

const ruleTitle = (t: T, f: Flag) => (f.rule in REVIEW_M.en ? t(f.rule as ReviewKey) : f.title);

// ── chips, change, evidence thumbnail ───────────────────────────────────────
export function FlagChips({ flags, t }: { flags: Flag[]; t: T }) {
  const b = flags.filter((f) => f.severity === "BLOCK");
  const w = flags.filter((f) => f.severity === "WARN");
  if (!flags.length) return <span className="inline-flex items-center gap-1 text-xs text-slate-500" data-testid="flags-none"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> {t("noFlags")}</span>;
  return (
    <span className="flex flex-wrap gap-1" data-testid="flag-chips">
      {b.length > 0 && (
        <Badge className="border-rose-200 bg-rose-50 text-rose-800" title={b.map((f) => ruleTitle(t, f)).join(" · ")} data-testid="chip-block">
          <AlertOctagon className="h-3 w-3" /> {t("nBlock", { n: b.length })}
        </Badge>
      )}
      {w.length > 0 && (
        <Badge className="border-amber-200 bg-amber-50 text-amber-900" title={w.map((f) => ruleTitle(t, f)).join(" · ")} data-testid="chip-warn">
          <AlertTriangle className="h-3 w-3" /> {t("nWarn", { n: w.length })}
        </Badge>
      )}
    </span>
  );
}

export function ChangeCell({ pct, base, unit }: { pct: number | null; base: number | null; unit: string }) {
  if (pct === null || pct === undefined) return <span className="text-slate-400">—</span>;
  const big = Math.abs(pct) > 40;
  const Icon = pct >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="whitespace-nowrap">
      <span className={cn("inline-flex items-center gap-0.5 font-medium tabular-nums", big ? "text-slate-900" : "text-slate-600")}>
        <Icon className="h-3.5 w-3.5" aria-hidden /> {fmtPct(pct)}
      </span>
      <span className="block text-xs text-slate-500 tabular-nums">{fmtNum(base, unit)} {unit}</span>
    </span>
  );
}

/** Paperclip with a preview of the first file on hover or focus. */
export function EvidenceThumb({ ev, count, label }: { ev: EvidenceRef; count: number; label: string }) {
  if (!ev) return <span className="text-slate-400" aria-label="—">—</span>;
  const isImg = ev.mimeType.startsWith("image/");
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <a href={evidenceUrl(ev.id)} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-1 text-xs text-slate-600 hover:border-primary-600" aria-label={`${label}: ${ev.name}`} data-testid="evidence-thumb">
            {isImg ? <ImageIcon className="h-3.5 w-3.5" /> : ev.mimeType === "application/pdf" ? <FileText className="h-3.5 w-3.5" /> : <Paperclip className="h-3.5 w-3.5" />}
            {count > 1 && <span className="tabular-nums">{count}</span>}
          </a>
        </TooltipTrigger>
        <TooltipContent side="left" className="w-[260px] max-w-none bg-white p-1.5 text-slate-700 shadow-pop ring-1 ring-slate-200">
          {isImg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={evidenceUrl(ev.id)} alt={ev.name} className="max-h-[320px] w-full object-contain" />
          ) : ev.mimeType === "application/pdf" ? (
            <iframe src={`${evidenceUrl(ev.id)}#toolbar=0&view=FitH`} title={ev.name} className="h-[320px] w-full" />
          ) : null}
          <p className="mt-1 truncate px-1 text-[11px] text-slate-500">{ev.name}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

// ── explanations ────────────────────────────────────────────────────────────
const plain = (v: number, unit?: string | null) => (unit === "confidence" ? `${groupIn(v * 100)}%` : fmtNum(v, unit?.split(" ")[0]));
const withUnit = (v: number, unit: string | null | undefined, t: T) =>
  `${plain(v, unit)}${unit ? ` ${unit === "confidence" ? t("confidenceUnit") : unit}` : ""}`;

/** The value a finding is about, what was expected, and the file behind it (``null``: none is attached). */
function FlagFacts({ value, unit, low, high, evidence, t }: {
  value: number | null; unit?: string | null; low: number | null; high: number | null; evidence?: EvidenceRef; t: T;
}) {
  const range = low !== null && low === high ? withUnit(low, unit, t) : low !== null && high !== null ? `${plain(low, unit)} – ${withUnit(high, unit, t)}` : high !== null ? t("upTo", { v: withUnit(high, unit, t) })
    : low !== null ? t("fromLow", { v: withUnit(low, unit, t) }) : null;
  if (value === null && !range && evidence === undefined) return null;
  return (
    <dl className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-[13px] text-slate-700" data-testid="flag-facts">
      {value !== null && <div className="flex gap-1"><dt className="text-slate-600">{t("flagValue")}</dt><dd className="font-medium tabular-nums" data-testid="flag-value">{withUnit(value, unit, t)}</dd></div>}
      {range && <div className="flex gap-1"><dt className="text-slate-600">{t("usual")}</dt><dd className="tabular-nums" data-testid="flag-range">{range}</dd></div>}
      {evidence !== undefined && (
        <div className="flex min-w-0 gap-1"><dt className="text-slate-600">{t("evidence")}</dt>
          <dd className="min-w-0">{evidence ? <a href={evidenceUrl(evidence.id)} target="_blank" rel="noreferrer" className="break-all text-primary-700 hover:underline" data-testid="flag-evidence">{evidence.name}</a> : t("noFile")}</dd></div>
      )}
    </dl>
  );
}

const SEV_TONE = { BLOCK: "border-rose-200 bg-rose-50 text-rose-800", WARN: "border-amber-200 bg-amber-50 text-amber-900", INFO: "border-sky-200 bg-sky-50 text-sky-800" };
function SevTag({ severity, t }: { severity: "BLOCK" | "WARN" | "INFO"; t: T }) {
  return <Badge className={SEV_TONE[severity]} data-testid="sev">{t(severity === "BLOCK" ? "sevBlock" : severity === "WARN" ? "sevWarn" : "sevInfo")}</Badge>;
}

const FIRST = 6;

/** Findings with no waiting value of their own: what each is, how much it matters, the value, what was expected and where the file is. */
export function IssueList({ issues, t, month, compact = false }: { issues: PeriodIssue[]; t: T; month: (iso: string) => string; compact?: boolean }) {
  const [all, setAll] = useState(false);
  const shown = all ? issues : issues.slice(0, FIRST);
  return (
    <div>
      <ul className="divide-y divide-slate-200" data-testid="issue-list">
        {shown.map((i) => (
          <li key={i.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:gap-4" data-testid="period-issue" data-rule={i.rule} data-site={i.siteCode ?? ""} data-severity={i.severity}>
            {!compact && (
              <p className="shrink-0 text-sm text-slate-600 sm:w-32">
                <span className="font-medium text-slate-800">{i.siteCode ?? t("allCompany")}</span>
                {i.periodMonth && <span className="sm:block"> {month(i.periodMonth)}</span>}
              </p>
            )}
            <div className="min-w-0 flex-1 text-sm">
              <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">{i.title} <SevTag severity={i.severity} t={t} /></p>
              <p className="mt-0.5 max-w-3xl text-slate-700">{i.reason}</p>
              <FlagFacts value={i.value} unit={i.unit} low={i.expectedLow} high={i.expectedHigh} evidence={i.evidence ?? undefined} t={t} />
              {!i.evidence && i.reference && <p className="mt-0.5 text-[13px] text-slate-600">{t("evidence")}: {i.reference}</p>}
            </div>
            {i.href && <Link href={i.href} className="shrink-0 self-start text-sm font-medium text-primary-700 hover:underline" data-testid="issue-link" aria-label={`${t("openIssue")}: ${i.title}, ${i.siteCode ?? t("allCompany")}`}>{t("openIssue")}</Link>}
          </li>
        ))}
      </ul>
      {issues.length > shown.length && <Button variant="ghost" size="sm" className="mt-2" onClick={() => setAll(true)} data-testid="issues-all">{t("showAll", { n: issues.length })}</Button>}
    </div>
  );
}

export function FlagList({ flags, t, flagsOn = true, evidence }: { flags: Flag[]; t: T; flagsOn?: boolean; evidence?: EvidenceRef }) {
  if (!flagsOn) return <p className="text-sm text-slate-500">{t("flagsOff")}</p>;
  if (!flags.length) return <p className="flex items-center gap-2 text-sm text-slate-600" data-testid="flags-clean"><ShieldCheck className="h-4 w-4 text-emerald-600" /> {t("foundNone")}</p>;
  return (
    <ul className="space-y-2" data-testid="flag-list">
      {flags.map((f) => {
        const block = f.severity === "BLOCK";
        const text = f.suggestion ? f.explanation.replace(f.suggestion.text, "").trim() : f.explanation;
        return (
          <li key={f.id} className={cn("rounded-md border p-3 text-sm", block ? "border-rose-200 bg-rose-50/60" : "border-amber-200 bg-amber-50/50")}
            data-testid={`flag-${f.rule}`} data-severity={f.severity}>
            <p className={cn("flex items-center gap-1.5 font-medium", block ? "text-rose-900" : "text-amber-900")}>
              {block ? <AlertOctagon className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />} {ruleTitle(t, f)} <SevTag severity={f.severity} t={t} />
            </p>
            <p className="mt-1 text-slate-700">{text}</p>
            <FlagFacts value={f.observed} unit={f.unit} low={f.expectedLow} high={f.expectedHigh} evidence={evidence} t={t} />
            {f.suggestion && (
              <p className="mt-2 flex items-start gap-1.5 rounded border border-river-200 bg-white p-2 text-slate-800" data-testid="flag-suggestion">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-river-600" /> <span><span className="font-medium">{t("suggestion")}:</span> {f.suggestion.text}</span>
              </p>
            )}
            {f.status === "OVERRIDDEN" && (
              <p className="mt-2 text-xs text-slate-600" data-testid="flag-overridden">
                {t("overridden")}{f.reasonLabel ? ` · ${f.reasonLabel}` : ""}{f.justification ? ` · “${f.justification}”` : ""}{f.resolvedBy ? ` · ${f.resolvedBy}` : ""}{f.resolvedAt ? `, ${fmtDateTime(f.resolvedAt)}` : ""}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// ── charts ──────────────────────────────────────────────────────────────────
const LINE = "#1f74a8"; // river-500, the app's single-series data colour
const PEER = "#778882"; // slate-400
const SEV_COLOUR: Record<string, string> = { BLOCK: "#b1392b", WARN: "#977000" }; // rose-600, amber-600 — status, with a label

function ValueTip({ active, payload, unit, t }: { active?: boolean; payload?: any[]; unit: string; t: T }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] shadow-pop">
      <p className="font-semibold text-slate-700">{p.label ?? p.siteName}{p.current ? ` · ${t("thisMonth")}` : ""}{p.self ? ` · ${t("thisSite")}` : ""}</p>
      <p className="tabular-nums text-slate-900">{p.value === null ? t("noValue") : `${fmtNum(p.shown ?? p.value, unit)} ${unit}`}</p>
    </div>
  );
}

export function Sparkline({ series, unit, worst, t }: { series: SeriesPoint[]; unit: string; worst: Severity | null; t: T }) {
  const cur = series.find((p) => p.current);
  const config: ChartConfig = { value: { label: unit, color: LINE } };
  const dot = (props: any) => {
    const { cx, cy, payload } = props;
    if (!payload.current || payload.value === null || cx === undefined) return <g key={props.key} />;
    return <circle key={props.key} cx={cx} cy={cy} r={5} fill={worst ? SEV_COLOUR[worst] : LINE} stroke="#fff" strokeWidth={2} />;
  };
  return (
    <figure className="space-y-1" data-testid="sparkline" aria-label={`${t("history13")}: ${series.map((p) => `${p.label} ${p.value === null ? "–" : fmtNum(p.value, unit)}`).join(", ")}`}>
      <ChartContainer config={config} className="h-28 w-full">
        <LineChart data={series} margin={{ top: 18, right: 44, bottom: 0, left: 28 }}>
          <CartesianGrid vertical={false} strokeWidth={1} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} interval={3} tick={{ fontSize: 11 }} />
          <YAxis hide domain={[0, "auto"]} />
          <ChartTooltip cursor={{ stroke: "#bdc8c3", strokeWidth: 1 }} content={<ValueTip unit={unit} t={t} />} />
          <Line dataKey="value" stroke="var(--color-value)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" dot={dot}
            activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }} connectNulls={false} isAnimationActive={false}>
            <LabelList dataKey="value" content={(p: any) => {
              const pt = series[p.index];
              if (!pt?.current || pt.value === null) return null;
              return <text x={p.x + 8} y={p.y - 8} fontSize={11} fill="#22302b" fontWeight={600}>{fmtTick(pt.value)}</text>;
            }} />
          </Line>
        </LineChart>
      </ChartContainer>
      {cur && <figcaption className="sr-only">{t("thisMonth")}: {cur.value === null ? t("noValue") : `${fmtNum(cur.value, unit)} ${unit}`}</figcaption>}
      <TableView t={t} head={[t("month"), t("value")]} rows={series.map((p) => [p.label + (p.current ? ` (${t("thisMonth")})` : ""), p.value === null ? "—" : `${fmtNum(p.value, unit)} ${unit}`])} />
    </figure>
  );
}

export function PeerBars({ peers, basis, unit, t }: { peers: Peer[]; basis: "perThousand" | "absolute"; unit: string; t: T }) {
  const per = basis === "perThousand";
  const shownUnit = per ? t("perThousand", { unit }) : unit;
  const data = useMemo(() => peers.map((p) => ({ ...p, shown: per ? p.perThousand ?? 0 : p.value, label: p.siteCode })), [peers, per]);
  const median = useMemo(() => {
    const v = data.map((d) => d.shown).sort((a, b) => a - b);
    if (!v.length) return null;
    const m = Math.floor(v.length / 2);
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }, [data]);
  const cap = useMemo(() => {
    if (median === null || median <= 0) return null;
    const own = data.find((d) => d.self)?.shown ?? 0;
    const limit = Math.max(median * 3, own);
    return data.some((d) => d.shown > limit) ? limit : null;
  }, [data, median]);
  const bars = useMemo(() => data.map((d) => ({ ...d, bar: cap !== null ? Math.min(d.shown, cap) : d.shown, clipped: cap !== null && d.shown > cap })), [data, cap]);
  if (data.length < 2) return null;
  const config: ChartConfig = { bar: { label: shownUnit, color: PEER } };
  return (
    <figure className="space-y-1" data-testid="peer-bars">
      <p className="text-xs text-slate-500">{shownUnit}</p>
      <ChartContainer config={config} className="w-full" style={{ height: Math.max(96, data.length * 22 + 24) }}>
        <BarChart data={bars} layout="vertical" margin={{ top: 20, right: 104, bottom: 0, left: 0 }} barCategoryGap={4}>
          <CartesianGrid horizontal={false} strokeWidth={1} />
          <XAxis type="number" hide domain={[0, cap ?? "auto"]} allowDataOverflow={cap !== null} />
          <YAxis type="category" dataKey="label" width={72} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
          <ChartTooltip cursor={{ fill: "#eaeeec" }} content={<ValueTip unit={shownUnit} t={t} />} />
          <Bar dataKey="bar" radius={[0, 4, 4, 0]} maxBarSize={16} isAnimationActive={false}>
            {bars.map((d) => <Cell key={d.plantId} fill={d.self ? LINE : PEER} />)}
            <LabelList dataKey="bar" content={(p: any) => {
              const d = bars[p.index];
              if (!d || (!d.self && !d.clipped)) return null;
              const text = d.self ? `${fmtTick(d.shown)} · ${t("thisSite")}` : `${fmtTick(d.shown)} · ${t("offScale")}`;
              return <text x={p.x + p.width + 6} y={p.y + p.height / 2 + 4} fontSize={11} fill="#22302b" fontWeight={d.self ? 600 : 400}>{text}</text>;
            }} />
          </Bar>
          {median !== null && (
            <ReferenceLine x={median} stroke="#586a64" strokeWidth={1.5} strokeDasharray="6 4"
              label={{ value: `${t("median")} ${fmtTick(median)}`, position: "top", fontSize: 11, fill: "#44554f" }} />
          )}
        </BarChart>
      </ChartContainer>
      <TableView t={t} head={[t("site"), shownUnit]} rows={data.map((d) => [`${d.siteName}${d.self ? ` (${t("thisSite")})` : ""}`, fmtNum(d.shown, per ? "" : unit)])} />
    </figure>
  );
}

function TableView({ t, head, rows }: { t: T; head: string[]; rows: string[][] }) {
  return (
    <details className="text-xs text-slate-600">
      <summary className="cursor-pointer select-none text-slate-500 hover:text-slate-800">{t("showTable")}</summary>
      <table className="mt-1 w-full">
        <thead><tr>{head.map((h) => <th key={h} className="py-0.5 text-left font-medium">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-slate-100">{r.map((c, j) => <td key={j} className={cn("py-0.5", j ? "text-right tabular-nums" : "")}>{c}</td>)}</tr>)}</tbody>
      </table>
    </details>
  );
}

// ── return history ──────────────────────────────────────────────────────────
export function ReturnHistory({ returns, t }: { returns: ReturnItem[]; t: T }) {
  if (!returns.length) return <p className="text-sm text-slate-500">{t("noReturns")}</p>;
  return (
    <ol className="space-y-2" data-testid="return-history">
      {returns.map((r) => (
        <li key={r.version} className="rounded-md border bg-slate-50 p-2.5 text-sm">
          <p className="flex items-center gap-1.5 text-xs text-slate-500"><Undo2 className="h-3.5 w-3.5" /> v{r.version} · {fmtNum(r.value, r.unit)} {r.unit} · {t("returnedBy", { by: r.by ?? "—", at: fmtDateTime(r.at) })}</p>
          <p className="mt-1 text-slate-800">{r.comment}</p>
        </li>
      ))}
    </ol>
  );
}

// ── approve with a reason ───────────────────────────────────────────────────
export function ApproveDialog({ open, onOpenChange, blocks, reasons, busy, error, onConfirm, t, errorView }: {
  open: boolean; onOpenChange: (v: boolean) => void; blocks: Flag[]; reasons: ReasonCode[]; busy: boolean; error: EsgApiError | null;
  onConfirm: (reasonCode: string, justification: string) => void; t: T; errorView?: React.ReactNode;
}) {
  const { has } = useEsgMe();
  const [reason, setReason] = useState("");
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const len = text.trim().length;
  const problem = !reason ? t("reasonRequired") : len < MIN_JUSTIFICATION ? t("justificationShort", { min: MIN_JUSTIFICATION }) : null;
  function submit() {
    setTried(true);
    if (!problem) onConfirm(reason, text.trim());
  }
  const why = (
    <ul className="space-y-1 text-sm">
      {blocks.map((f) => (
        <li key={f.id} className="flex gap-1.5 text-rose-900"><AlertOctagon className="mt-0.5 h-4 w-4 shrink-0" /> <span><span className="font-medium">{ruleTitle(t, f)}.</span> {f.explanation}</span></li>
      ))}
    </ul>
  );
  // The server refuses anyone else too, whatever this dialog shows.
  if (!has("ESG.FLAG_OVERRIDE")) return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl" data-testid="lead-only-dialog">
        <DialogHeader><DialogTitle>{t("leadTitle")}</DialogTitle><DialogDescription>{t("leadDesc")}</DialogDescription></DialogHeader>
        {why}
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>{t("close")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) { setTried(false); } onOpenChange(v); }}>
      <DialogContent className="max-w-xl" data-testid="approve-dialog">
        <DialogHeader>
          <DialogTitle>{t("approveTitle")}</DialogTitle>
          <DialogDescription>{t("approveDesc")}</DialogDescription>
        </DialogHeader>
        {why}
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium text-slate-800">{t("reason")}</legend>
          <RadioGroup value={reason} onValueChange={setReason} className="grid-cols-1 sm:grid-cols-2" aria-label={t("reason")}>
            {reasons.map((r) => (
              <label key={r.code} className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-slate-50" data-testid={`reason-${r.code}`}>
                <RadioGroupItem value={r.code} id={`reason-${r.code}`} /> {r.code in REVIEW_M.en ? t(r.code as ReviewKey) : r.label}
              </label>
            ))}
          </RadioGroup>
        </fieldset>
        <div className="space-y-1.5">
          <Label htmlFor="approve-justification">{t("justification")}</Label>
          <Textarea id="approve-justification" rows={4} value={text} onChange={(e) => setText(e.target.value)} data-testid="approve-justification"
            aria-describedby="approve-justification-hint" aria-invalid={tried && len < MIN_JUSTIFICATION} />
          <p id="approve-justification-hint" className={cn("text-xs", tried && len < MIN_JUSTIFICATION ? "text-rose-700" : "text-slate-500")}>
            {t("justificationHint", { min: MIN_JUSTIFICATION, n: len })}
          </p>
        </div>
        {tried && problem && <p className="text-sm text-rose-700" role="alert" data-testid="approve-problem">{problem}</p>}
        {error && errorView}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("cancel")}</Button>
          <Button variant="success" onClick={submit} disabled={busy} data-testid="approve-confirm">
            {busy ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} {t("approveWithReason")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── what the panel and the full page share ──────────────────────────────────
export type ReviewDetailData = {
  anomalies: Flag[]; series: SeriesPoint[]; peers: Peer[]; peerBasis: "perThousand" | "absolute"; returns: ReturnItem[];
  reasonCodes: ReasonCode[]; flagsOn: boolean; siteType: string | null; dqIssues?: PeriodIssue[]; evidence?: { id: string; name: string; mimeType: string }[]; documents?: BillDoc[]; connector?: ConnectorSource | null;
};
export type ConnectorSource = {
  connectorId: string; connectorName: string; kind: string; runId: string; trigger: string; sourceName: string | null;
  templateVersion: number; rows: number; rawPayloadHash: string | null; startedAt: string | null;
};

/** Where a connector's entry came from. The run is linked only for people who can open connectors. */
export function ConnectorSourceNote({ src, t, canOpen }: { src: ConnectorSource; t: T; canOpen: boolean }) {
  return (
    <section className="rounded-md border border-teal-200 bg-teal-50/50 p-3 text-sm" data-testid="connector-source">
      <p className="flex items-center gap-1.5 font-semibold text-slate-800"><Plug className="h-4 w-4 text-teal-700" aria-hidden /> {t("viaConnector", { name: src.connectorName })}</p>
      <p className="mt-0.5 text-slate-600">
        {t("connectorRun", { rows: groupIn(src.rows), v: src.templateVersion, at: fmtDateTime(src.startedAt) })}
        {src.sourceName && <span className="block truncate font-mono text-xs text-slate-500" title={src.sourceName}>{src.sourceName}</span>}
      </p>
      {canOpen && <Link href={`/connectors/${src.connectorId}?run=${src.runId}`} className="mt-1 inline-block font-medium text-primary-700 hover:underline">{t("openRun")}</Link>}
    </section>
  );
}

export function ReviewInsights({ d, unit, t }: { d: ReviewDetailData; unit: string; t: T }) {
  const open = d.anomalies.filter((f) => f.status === "OPEN");
  const shown = open.length ? open : d.anomalies;
  const worst: Severity | null = open.some((f) => f.severity === "BLOCK") ? "BLOCK" : open.length ? "WARN" : null;
  return (
    <div className="space-y-5">
      <section className="space-y-2" aria-labelledby="rv-found">
        <h3 id="rv-found" className="text-sm font-semibold text-slate-800">{t("found")}</h3>
        <FlagList flags={shown} t={t} flagsOn={d.flagsOn} evidence={d.evidence?.[0] ?? null} />
      </section>
      {!!d.dqIssues?.length && (
        <section className="space-y-2" aria-labelledby="rv-also" data-testid="also-open">
          <h3 id="rv-also" className="text-sm font-semibold text-slate-800">{t("alsoOpen")}</h3>
          <IssueList issues={d.dqIssues} t={t} month={(iso) => iso} compact />
        </section>
      )}
      {d.series.some((p) => p.value !== null) && (
        <section className="space-y-1" aria-labelledby="rv-hist">
          <h3 id="rv-hist" className="text-sm font-semibold text-slate-800">{t("history13")}</h3>
          <Sparkline series={d.series} unit={unit} worst={worst} t={t} />
        </section>
      )}
      {d.peers.length > 1 && (
        <section className="space-y-1" aria-labelledby="rv-peers">
          <h3 id="rv-peers" className="text-sm font-semibold text-slate-800">{t("peers")}</h3>
          <PeerBars peers={d.peers} basis={d.peerBasis} unit={unit} t={t} />
        </section>
      )}
      <section className="space-y-2" aria-labelledby="rv-returns">
        <h3 id="rv-returns" className="text-sm font-semibold text-slate-800">{t("returns")}</h3>
        <ReturnHistory returns={d.returns} t={t} />
      </section>
    </div>
  );
}

/** Approve and return for one entry. Approving a value with open blocking flags asks for a reason first. */
export function useReviewActions(taskId: string | null, onDone: (outcome: "APPROVED" | "RETURNED") => void) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<EsgApiError | null>(null);
  const [askReason, setAskReason] = useState<Flag[] | null>(null);
  async function call(kind: "approve" | "return", json: unknown) {
    setBusy(kind);
    setError(null);
    try {
      await esgApi(`/review/${taskId}/${kind}`, { method: "POST", json });
      setAskReason(null);
      onDone(kind === "approve" ? "APPROVED" : "RETURNED");
      return true;
    } catch (e: any) {
      const detail = e?.detail as any;
      if (kind === "approve" && e?.status === 422 && detail?.code === "JUSTIFICATION_REQUIRED") setAskReason(detail.flags ?? []);
      setError(e);
      return false;
    } finally {
      setBusy(null);
    }
  }
  return {
    busy, error, askReason, setAskReason,
    approve: (flags: Flag[]) => {
      const b = openBlocks(flags);
      if (b.length) { setError(null); setAskReason(b); return Promise.resolve(false); }
      return call("approve", {});
    },
    approveWithReason: (reasonCode: string, justification: string) => call("approve", { reasonCode, justification }),
    doReturn: (comment: string) => call("return", { comment }),
  };
}
