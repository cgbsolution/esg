// The navigation in the plant languages. English is the label in nav.ts; a label missing
// here stays in English. Machine-drafted like the rest of the Hindi, Kannada and Tamil
// strings (lib/esg/i18n.ts), and flagged for native-speaker review before go-live.

import type { EsgLocale } from "@/lib/esg/i18n";
import type { NavStage } from "./nav";

type Dict = Record<string, string>;

const hi: Dict = {
  "Overview": "सारांश", "Collect": "संग्रह", "Measure": "मापन", "Report": "रिपोर्ट", "Improve": "सुधार", "Value chain": "मूल्य श्रृंखला",
  "Board": "बोर्ड", "Assessor workspace": "आकलनकर्ता कार्यक्षेत्र",
  "My entries": "मेरी प्रविष्टियाँ", "Bills": "बिल", "Social and governance forms": "सामाजिक और शासन फ़ॉर्म", "Review queue": "समीक्षा कतार",
  "Close readiness": "माह बंद करने की तैयारी", "Data quality": "डेटा गुणवत्ता", "Legacy import": "पुराना डेटा आयात", "Connectors": "कनेक्टर",
  "Bill reading": "बिल पढ़ना", "Calculations": "गणनाएँ", "Scope 3": "स्कोप 3", "SafeOps360 safety feed": "SafeOps360 सुरक्षा फ़ीड",
  "Factor library": "फ़ैक्टर लाइब्रेरी", "Periods and restatements": "अवधियाँ और पुनर्कथन", "BRSR": "BRSR", "Frameworks": "फ़्रेमवर्क",
  "Policy register": "नीति रजिस्टर", "Materiality": "महत्त्व आकलन", "Assurance": "आश्वासन", "Audit trail": "ऑडिट ट्रेल", "Copilot": "कोपायलट", "Missions": "मिशन",
  "Climate and net zero": "जलवायु और नेट ज़ीरो", "Abatement cost curve": "उत्सर्जन कटौती लागत वक्र", "Scenarios": "परिदृश्य",
  "Chemistry": "रसायन", "Partners": "भागीदार", "Disclosures": "प्रकटीकरण", "Supplier campaigns": "आपूर्तिकर्ता अभियान",
  "Supplier answers": "आपूर्तिकर्ता उत्तर", "Questionnaires": "प्रश्नावलियाँ", "Higg imports": "Higg आयात", "Board dashboard": "बोर्ड डैशबोर्ड",
  "Site dashboard": "साइट डैशबोर्ड", "Peer benchmarks": "समकक्ष तुलना", "Ask the data": "डेटा से पूछें",
};

const kn: Dict = {
  "Overview": "ಸಾರಾಂಶ", "Collect": "ಸಂಗ್ರಹ", "Measure": "ಅಳತೆ", "Report": "ವರದಿ", "Improve": "ಸುಧಾರಣೆ", "Value chain": "ಮೌಲ್ಯ ಸರಪಳಿ",
  "Board": "ಮಂಡಳಿ", "Assessor workspace": "ಮೌಲ್ಯಮಾಪಕರ ಕಾರ್ಯಕ್ಷೇತ್ರ",
  "My entries": "ನನ್ನ ನಮೂದುಗಳು", "Bills": "ಬಿಲ್‌ಗಳು", "Social and governance forms": "ಸಾಮಾಜಿಕ ಮತ್ತು ಆಡಳಿತ ನಮೂನೆಗಳು", "Review queue": "ಪರಿಶೀಲನಾ ಸರದಿ",
  "Close readiness": "ತಿಂಗಳು ಮುಚ್ಚುವ ಸಿದ್ಧತೆ", "Data quality": "ಡೇಟಾ ಗುಣಮಟ್ಟ", "Legacy import": "ಹಳೆಯ ಡೇಟಾ ಆಮದು", "Connectors": "ಸಂಪರ್ಕಕಗಳು",
  "Bill reading": "ಬಿಲ್ ಓದುವಿಕೆ", "Calculations": "ಲೆಕ್ಕಾಚಾರಗಳು", "Scope 3": "ಸ್ಕೋಪ್ 3", "SafeOps360 safety feed": "SafeOps360 ಸುರಕ್ಷತಾ ಫೀಡ್",
  "Factor library": "ಅಂಶ ಗ್ರಂಥಾಲಯ", "Periods and restatements": "ಅವಧಿಗಳು ಮತ್ತು ಮರುಹೇಳಿಕೆಗಳು", "BRSR": "BRSR", "Frameworks": "ಚೌಕಟ್ಟುಗಳು",
  "Policy register": "ನೀತಿ ನೋಂದಣಿ", "Materiality": "ಪ್ರಾಮುಖ್ಯತೆ ಮೌಲ್ಯಮಾಪನ", "Assurance": "ಭರವಸೆ ಪರಿಶೀಲನೆ", "Audit trail": "ಬದಲಾವಣೆಗಳ ದಾಖಲೆ", "Copilot": "ಕೋಪೈಲಟ್", "Missions": "ಮಿಷನ್‌ಗಳು",
  "Climate and net zero": "ಹವಾಮಾನ ಮತ್ತು ನೆಟ್ ಝೀರೋ", "Abatement cost curve": "ಹೊರಸೂಸುವಿಕೆ ಕಡಿತ ವೆಚ್ಚ ವಕ್ರರೇಖೆ", "Scenarios": "ಸನ್ನಿವೇಶಗಳು",
  "Chemistry": "ರಸಾಯನ", "Partners": "ಪಾಲುದಾರರು", "Disclosures": "ಬಹಿರಂಗಪಡಿಸುವಿಕೆಗಳು", "Supplier campaigns": "ಪೂರೈಕೆದಾರ ಅಭಿಯಾನಗಳು",
  "Supplier answers": "ಪೂರೈಕೆದಾರ ಉತ್ತರಗಳು", "Questionnaires": "ಪ್ರಶ್ನಾವಳಿಗಳು", "Higg imports": "Higg ಆಮದುಗಳು", "Board dashboard": "ಮಂಡಳಿ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
  "Site dashboard": "ಘಟಕ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್", "Peer benchmarks": "ಸಮಾನ ಕಂಪನಿಗಳ ಹೋಲಿಕೆ", "Ask the data": "ಡೇಟಾವನ್ನು ಕೇಳಿ",
};

const ta: Dict = {
  "Overview": "மேலோட்டம்", "Collect": "சேகரிப்பு", "Measure": "அளவீடு", "Report": "அறிக்கை", "Improve": "மேம்பாடு", "Value chain": "மதிப்புச் சங்கிலி",
  "Board": "வாரியம்", "Assessor workspace": "மதிப்பீட்டாளர் பணியிடம்",
  "My entries": "என் பதிவுகள்", "Bills": "பில்கள்", "Social and governance forms": "சமூக மற்றும் ஆளுகை படிவங்கள்", "Review queue": "மறுஆய்வு வரிசை",
  "Close readiness": "மாத மூடல் தயார்நிலை", "Data quality": "தரவுத் தரம்", "Legacy import": "பழைய தரவு இறக்குமதி", "Connectors": "இணைப்பான்கள்",
  "Bill reading": "பில் வாசிப்பு", "Calculations": "கணக்கீடுகள்", "Scope 3": "ஸ்கோப் 3", "SafeOps360 safety feed": "SafeOps360 பாதுகாப்பு ஊட்டம்",
  "Factor library": "காரணி நூலகம்", "Periods and restatements": "காலங்களும் மறுஅறிவிப்புகளும்", "BRSR": "BRSR", "Frameworks": "கட்டமைப்புகள்",
  "Policy register": "கொள்கைப் பதிவேடு", "Materiality": "முக்கியத்துவ மதிப்பீடு", "Assurance": "உறுதிப்படுத்தல்", "Audit trail": "மாற்றங்களின் பதிவு", "Copilot": "கோபைலட்", "Missions": "பணிகள்",
  "Climate and net zero": "காலநிலை மற்றும் நிகர பூஜ்யம்", "Abatement cost curve": "உமிழ்வு குறைப்புச் செலவு வளைவு", "Scenarios": "சூழ்நிலைகள்",
  "Chemistry": "வேதியியல்", "Partners": "கூட்டாளர்கள்", "Disclosures": "வெளிப்படுத்தல்கள்", "Supplier campaigns": "விநியோகஸ்தர் பிரச்சாரங்கள்",
  "Supplier answers": "விநியோகஸ்தர் பதில்கள்", "Questionnaires": "கேள்வித்தாள்கள்", "Higg imports": "Higg இறக்குமதிகள்", "Board dashboard": "வாரிய டாஷ்போர்டு",
  "Site dashboard": "தள டாஷ்போர்டு", "Peer benchmarks": "ஒப்பீட்டு நிறுவனங்கள்", "Ask the data": "தரவிடம் கேளுங்கள்",
};

const BY: Partial<Record<EsgLocale, Dict>> = { hi, kn, ta };

export function navLabel(label: string, locale: EsgLocale): string {
  return BY[locale]?.[label] ?? label;
}

/** The stages with their labels in the person's language. */
export function localiseStages(stages: NavStage[], locale: EsgLocale): NavStage[] {
  if (locale === "en") return stages;
  return stages.map((s) => ({ ...s, label: navLabel(s.label, locale), pages: s.pages.map((p) => ({ ...p, label: navLabel(p.label, locale) })) }));
}
