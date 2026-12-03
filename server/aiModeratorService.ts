import { GoogleGenAI, Type } from '@google/genai';
import type { AiModeratorConfig, ChatMessage, CommunityReport } from '../src/types/community';

export interface AiModerationVerdict {
  flagged: boolean;
  level: 0 | 1 | 2 | 3 | 4; // 0=ok, 1=warning, 2=notify_moderator, 3=temp_hide_quarantine, 4=recommend_human_restriction
  category: 'clean' | 'offensive' | 'spam' | 'scam' | 'unauthorized_ad' | 'harassment';
  reasonUz: string;
  userWarningUz?: string;
  shouldQuarantine: boolean;
  notifyModerators: boolean;
  recommendRestriction: boolean; // NEVER permanently auto-bans without human confirmation!
  usedGemini: boolean;
}

const DEFAULT_OFFENSIVE_PATTERNS: RegExp[] = [
  /\b(ahmoq|axmoq|tentak|jinni|iflos|haromi|suka|blyat|fuck|shit|bitch|idiot|moron)\b/i,
  /(haqorat|so['ʼ`]kin|la['ʼ`]nat\s+bo['ʼ`]lsin)/i,
];

const SCAM_LINK_PATTERNS: RegExp[] = [
  /(bit\.ly|tinyurl\.com|t\.me\/joinchat\/[a-z0-9_-]{10,}|free[-_]?crypto|airdrop|1xbet|mostbet|melbet|pin-?up|casino|stavka|kredit\s+foizsiz|tez\s+pul\s+ishlash)/i,
  /(karta\s+raqam|cvv|sms\s+kodini\s+yuboring|parolni\s+yuboring)/i,
];

const AD_SPAM_PATTERNS: RegExp[] = [
  /(sotiladi|arzon\s+narxda|chegirma\s+\d+%|kanalimizga\s+obuna\s+bo['ʼ`]ling|reklama\s+uchun\s+lichkaga)/i,
  /(https?:\/\/\S+.*){3,}/i,
];

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey || !apiKey.trim()) return null;
  try {
    return new GoogleGenAI({
      apiKey: apiKey.trim(),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  } catch {
    return null;
  }
}

export async function evaluateCommunityMessageWithAI(params: {
  text: string;
  recentUserMessages: string[];
  config: AiModeratorConfig;
}): Promise<AiModerationVerdict> {
  const text = String(params.text || '').trim();
  const { config, recentUserMessages } = params;

  if (!config.enabled || !text) {
    return {
      flagged: false,
      level: 0,
      category: 'clean',
      reasonUz: '',
      shouldQuarantine: false,
      notifyModerators: false,
      recommendRestriction: false,
      usedGemini: false,
    };
  }

  // 1. Deterministic Fast-Path Rules (zero latency, reliable even offline/without quota)
  const lower = text.toLowerCase();

  // Custom admin blocked keywords
  const customHit = (config.customBlockedKeywords || []).find(
    (kw) => kw.trim().length >= 3 && lower.includes(kw.trim().toLowerCase())
  );
  if (customHit) {
    return {
      flagged: true,
      level: config.autoQuarantineLevel3 ? 3 : 2,
      category: 'unauthorized_ad',
      reasonUz: `Taqiqlangan kalit soʻz aniqlandi («${customHit}»).`,
      userWarningUz:
        'ASAKA ZIYO AI Moderator: Xabaringiz hamjamiyat qoidalariga zid kalit soʻz sabab tekshiruvga yuborildi.',
      shouldQuarantine: Boolean(config.autoQuarantineLevel3),
      notifyModerators: true,
      recommendRestriction: false,
      usedGemini: false,
    };
  }

  // Scam / phishing / gambling / financial fraud links -> Level 3 or 4 (still human confirmation for ban!)
  if (SCAM_LINK_PATTERNS.some((re) => re.test(text))) {
    return {
      flagged: true,
      level: 4,
      category: 'scam',
      reasonUz: 'Shubhali firibgarlik, qimor yoki zararli havola/soʻrov aniqlandi.',
      userWarningUz:
        'ASAKA ZIYO AI Moderator: Xavfsizlik qoidalariga koʻra shubhali havola yoki moliyaviy firibgarlik belgisi sabab xabar vaqtincha yashirildi va moderatorga yuborildi.',
      shouldQuarantine: true,
      notifyModerators: true,
      recommendRestriction: true, // Recommends restriction to human moderator; NEVER permanently auto-bans
      usedGemini: false,
    };
  }

  // Repeated identical spam messages (flooding)
  const normalized = lower.replace(/\s+/g, ' ').trim();
  const duplicateCount = recentUserMessages.filter(
    (m) => m.toLowerCase().replace(/\s+/g, ' ').trim() === normalized
  ).length;
  if (duplicateCount >= 2 && normalized.length >= 6) {
    return {
      flagged: true,
      level: duplicateCount >= 3 && config.autoQuarantineLevel3 ? 3 : 1,
      category: 'spam',
      reasonUz: 'Bir xil xabarni qisqa vaqt ichida takroriy yuborish (spam) aniqlandi.',
      userWarningUz:
        'ASAKA ZIYO AI Moderator: Iltimos, bir xil xabarni qayta-qayta yubormang. Hamjamiyat tartibini saqlaylik.',
      shouldQuarantine: duplicateCount >= 3 && Boolean(config.autoQuarantineLevel3),
      notifyModerators: duplicateCount >= 3,
      recommendRestriction: false,
      usedGemini: false,
    };
  }

  // Offensive language / slurs
  if (DEFAULT_OFFENSIVE_PATTERNS.some((re) => re.test(text))) {
    const level: 2 | 3 = config.sensitivity === 'relaxed' ? 2 : 3;
    return {
      flagged: true,
      level,
      category: 'offensive',
      reasonUz: 'Haqoratli yoki odob-axloq meʼyorlariga zid ibora aniqlandi.',
      userWarningUz:
        'ASAKA ZIYO AI Moderator: Iltimos, hurmat va odob chegarasidan chiqmay muloqot qiling. Xabaringiz moderator tekshiruviga yuborildi.',
      shouldQuarantine: level === 3 && Boolean(config.autoQuarantineLevel3),
      notifyModerators: true,
      recommendRestriction: false,
      usedGemini: false,
    };
  }

  // Unauthorized repetitive ads
  if (AD_SPAM_PATTERNS.some((re) => re.test(text))) {
    return {
      flagged: true,
      level: config.sensitivity === 'strict' && config.autoQuarantineLevel3 ? 3 : 2,
      category: 'unauthorized_ad',
      reasonUz: 'Ruxsatsiz reklama yoki koʻp havolali tijoriy xabar aniqlandi.',
      userWarningUz:
        'ASAKA ZIYO AI Moderator: Hamjamiyat guruhlarida ruxsatsiz reklama joylashtirish taqiqlanadi.',
      shouldQuarantine: config.sensitivity === 'strict' && Boolean(config.autoQuarantineLevel3),
      notifyModerators: true,
      recommendRestriction: false,
      usedGemini: false,
    };
  }

  // 2. Semantic evaluation via Gemini (only for longer/nuanced messages when GEMINI_API_KEY is configured)
  const ai = createGeminiClient();
  if (!ai || text.length < 18) {
    return {
      flagged: false,
      level: 0,
      category: 'clean',
      reasonUz: '',
      shouldQuarantine: false,
      notifyModerators: false,
      recommendRestriction: false,
      usedGemini: false,
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `You are "ASAKA ZIYO AI Moderator" protecting an Uzbek Islamic & community portal chat.
Evaluate the following message for: offensive language, harassment, hate speech, spam, unauthorized commercial ads, or scam/phishing links.
Sensitivity mode: ${config.sensitivity}.
Never flag polite religious questions, greetings, greetings in Uzbek/Arabic/Russian, or normal community discussion.
Return strict JSON. Levels: 0=clean, 1=gentle warning, 2=notify moderator, 3=temporary hide/quarantine, 4=severe scam/abuse (recommend human moderator restriction, never permanent auto-ban).

Message:
"""${text.slice(0, 800)}"""`,
            },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            flagged: { type: Type.BOOLEAN },
            level: { type: Type.INTEGER },
            category: { type: Type.STRING },
            reasonUz: { type: Type.STRING },
            userWarningUz: { type: Type.STRING },
          },
          required: ['flagged', 'level', 'category', 'reasonUz'],
        },
      },
    });

    const raw = response.text || '';
    const parsed = JSON.parse(raw);
    const levelNum = Math.min(4, Math.max(0, Number(parsed.level) || 0)) as 0 | 1 | 2 | 3 | 4;
    const flagged = Boolean(parsed.flagged) && levelNum > 0;
    const validCategories = new Set(['clean', 'offensive', 'spam', 'scam', 'unauthorized_ad', 'harassment']);
    const category = validCategories.has(parsed.category) ? parsed.category : flagged ? 'offensive' : 'clean';

    return {
      flagged,
      level: levelNum,
      category,
      reasonUz: String(parsed.reasonUz || ''),
      userWarningUz: flagged
        ? String(
            parsed.userWarningUz ||
              'ASAKA ZIYO AI Moderator: Iltimos, hamjamiyat odob-axloq qoidalariga rioya qiling.'
          )
        : undefined,
      shouldQuarantine: flagged && levelNum >= 3 && Boolean(config.autoQuarantineLevel3),
      notifyModerators: flagged && levelNum >= 2,
      recommendRestriction: flagged && levelNum === 4,
      usedGemini: true,
    };
  } catch {
    // Graceful degradation: never block chat if AI API temporarily unavailable
    return {
      flagged: false,
      level: 0,
      category: 'clean',
      reasonUz: '',
      shouldQuarantine: false,
      notifyModerators: false,
      recommendRestriction: false,
      usedGemini: false,
    };
  }
}

export async function answerCommunityQuestionWithAI(params: {
  question: string;
  groupTitle: string;
  config: AiModeratorConfig;
}): Promise<string> {
  const cleanQ = params.question.replace(/@(ai|moderator|asaka)/gi, '').trim();
  const ai = createGeminiClient();

  if (!ai) {
    return `Assalomu alaykum! Men ASAKA ZIYO AI Moderator (sunʼiy intellekt yordamchisi)man. «${params.groupTitle}» guruhidagi savolingiz qabul qilindi. Rasmiy fatvo va diniy masalalar boʻyicha «Imomdan soʻrash» (/ask-imam) boʻlimiga murojaat qilishingizni, hamjamiyat qoidalari boʻyicha esa guruh qoidalari boʻlimini koʻrib chiqishingizni tavsiya qilaman.`;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `You are "ASAKA ZIYO AI Moderator", an explicitly disclosed AI assistant in the "${params.groupTitle}" community group of ASAKA ZIYO (Uzbekistan).
Answer the user's question concisely in polite Uzbek (Latin script), max 4 sentences.
Rules:
- Clearly remember you are an AI assistant, NOT a human imam or mufti.
- If the question requires an official Islamic fatwa or complex fiqh ruling, politely refer the user to the "Imomdan soʻrash" (/ask-imam) section.
- Be helpful, respectful, accurate, and warm.

Question: ${cleanQ.slice(0, 600)}`,
            },
          ],
        },
      ],
    });
    const text = (response.text || '').trim();
    if (text) return text;
  } catch {
    // fallback below
  }

  return `Assalomu alaykum! Men ASAKA ZIYO AI Moderator (AI)man. Savolingiz uchun rahmat! Hamjamiyat guruhlari, tadbirlar, Stories va reyting boʻyicha yordam bera olaman. Diniy masalalarda rasmiy javob olish uchun «Imomdan soʻrash» boʻlimidan foydalaning.`;
}

export async function generateDailyAiModeratorReport(params: {
  messages: ChatMessage[];
  reports: CommunityReport[];
  dateKey: string;
}): Promise<{
  summary: string;
  flaggedCount: number;
  quarantinedCount: number;
  warningsCount: number;
  recommendedActions: string[];
}> {
  const recentMessages = params.messages.filter((m) => m.createdAt.startsWith(params.dateKey));
  const flagged = recentMessages.filter((m) => (m.aiFlagLevel || 0) > 0);
  const quarantined = recentMessages.filter((m) => m.moderationStatus === 'quarantined');
  const warnings = recentMessages.filter((m) => m.moderationStatus === 'warned');
  const openReports = params.reports.filter((r) => r.status === 'open' || r.status === 'reviewing');

  const recommendedActions: string[] = [];
  if (quarantined.length > 0) {
    recommendedActions.push(`${quarantined.length} ta karantindagi xabarni inson-moderator koʻrib chiqishi tavsiya etiladi.`);
  }
  if (openReports.length > 0) {
    recommendedActions.push(`${openReports.length} ta ochiq foydalanuvchi shikoyatini hal qilish kerak.`);
  }
  if (flagged.some((m) => m.aiFlagCategory === 'scam')) {
    recommendedActions.push('Shubhali havola yuborgan akkauntlarni tekshirib, zarur boʻlsa cheklovni tasdiqlang.');
  }
  if (recommendedActions.length === 0) {
    recommendedActions.push('Bugun hamjamiyat muhiti tinch va sogʻlom saqlandi. Qoʻshimcha chora talab qilinmaydi.');
  }

  let summary = `${params.dateKey} kuni jami ${recentMessages.length} ta xabar tahlil qilindi: ${flagged.length} ta qoidabuzarlik aniqlandi, ${warnings.length} ta ogohlantirish berildi, ${quarantined.length} ta xabar vaqtincha karantinga olindi. Ochiq shikoyatlar: ${openReports.length} ta.`;

  const ai = createGeminiClient();
  if (ai && (flagged.length > 0 || openReports.length > 0)) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Write a concise 2-sentence Uzbek daily moderator summary for ASAKA ZIYO admin panel.
Stats for ${params.dateKey}:
- Total messages: ${recentMessages.length}
- AI flagged: ${flagged.length}
- Warnings issued: ${warnings.length}
- Quarantined (pending human review): ${quarantined.length}
- Open user reports: ${openReports.length}
- Top categories: ${flagged.map((f) => f.aiFlagCategory).slice(0, 10).join(', ') || 'none'}
Keep it professional and remind that all permanent restrictions require human moderator confirmation.`,
              },
            ],
          },
        ],
      });
      if (response.text && response.text.trim()) {
        summary = response.text.trim();
      }
    } catch {
      // keep deterministic summary
    }
  }

  return {
    summary,
    flaggedCount: flagged.length,
    quarantinedCount: quarantined.length,
    warningsCount: warnings.length,
    recommendedActions,
  };
}
