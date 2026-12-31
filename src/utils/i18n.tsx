import React, { createContext, useContext, useState } from 'react';

export type AppLanguage = 'en' | 'te' | 'hi' | 'ta';

export const LANGUAGE_OPTIONS: { id: AppLanguage; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'te', label: 'తెలుగు' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'ta', label: 'தமிழ்' },
];

const LANG_KEY = 'smart_shop_language';

const DICT = {
  en: {
    nav_home: 'Home',
    nav_buy: 'Buy',
    nav_stock: 'Stock',
    nav_sell: 'Sell',
    nav_more: 'More',
    today_sales: "Today's Sales",
    today_profit: "Today's Profit",
    this_month: 'This Month',
    spent_exp: 'Spent / Exp',
    month_profit: 'Month Profit',
    qa_new_sale: 'New Sale',
    qa_add_buy: 'Add Buy',
    qa_product: 'Product',
    qa_expense: 'Expense',
    qty_calc: 'Quantity Calculator',
    day_summary: "Today's Cash Summary",
    cash_in_hand: 'Cash in Hand',
    share_summary: 'Share',
    to_collect: 'To Collect',
    to_pay: 'To Pay',
    low_stock: 'Low Stock',
    stock_value: 'Stock Value',
    pending_dues: 'Pending Dues',
    low_stock_items: 'Low Stock Items',
    recent_activity: 'Recent Activity',
    language: 'App Language',
  },
  te: {
    nav_home: 'హోమ్',
    nav_buy: 'కొనుగోలు',
    nav_stock: 'స్టాక్',
    nav_sell: 'అమ్మకం',
    nav_more: 'మరిన్ని',
    today_sales: 'నేటి అమ్మకాలు',
    today_profit: 'నేటి లాభం',
    this_month: 'ఈ నెల',
    spent_exp: 'ఖర్చులు',
    month_profit: 'నెల లాభం',
    qa_new_sale: 'కొత్త బిల్',
    qa_add_buy: 'కొనుగోలు',
    qa_product: 'వస్తువు',
    qa_expense: 'ఖర్చు',
    qty_calc: 'క్వాంటిటీ కాలిక్యులేటర్',
    day_summary: 'నేటి నగదు సారాంశం',
    cash_in_hand: 'చేతిలో నగదు',
    share_summary: 'పంపండి',
    to_collect: 'రావాలి',
    to_pay: 'ఇవ్వాలి',
    low_stock: 'తక్కువ స్టాక్',
    stock_value: 'స్టాక్ విలువ',
    pending_dues: 'బాకీలు',
    low_stock_items: 'తక్కువ స్టాక్ వస్తువులు',
    recent_activity: 'తాజా వివరాలు',
    language: 'భాష (Language)',
  },
  hi: {
    nav_home: 'होम',
    nav_buy: 'खरीद',
    nav_stock: 'स्टॉक',
    nav_sell: 'बिक्री',
    nav_more: 'और',
    today_sales: 'आज की बिक्री',
    today_profit: 'आज का लाभ',
    this_month: 'इस महीने',
    spent_exp: 'खर्च',
    month_profit: 'मासिक लाभ',
    qa_new_sale: 'नया बिल',
    qa_add_buy: 'खरीद जोड़ें',
    qa_product: 'सामान',
    qa_expense: 'खर्च',
    qty_calc: 'क्वांटिटी कैलकुलेटर',
    day_summary: 'आज का नकद हिसाब',
    cash_in_hand: 'हाथ में नकद',
    share_summary: 'भेजें',
    to_collect: 'लेना बाकी',
    to_pay: 'देना बाकी',
    low_stock: 'कम स्टॉक',
    stock_value: 'स्टॉक मूल्य',
    pending_dues: 'बकाया राशि',
    low_stock_items: 'कम स्टॉक सामान',
    recent_activity: 'हाल की गतिविधि',
    language: 'भाषा (Language)',
  },
  ta: {
    nav_home: 'முகப்பு',
    nav_buy: 'கொள்முதல்',
    nav_stock: 'இருப்பு',
    nav_sell: 'விற்பனை',
    nav_more: 'மேலும்',
    today_sales: 'இன்றைய விற்பனை',
    today_profit: 'இன்றைய லாபம்',
    this_month: 'இந்த மாதம்',
    spent_exp: 'செலவுகள்',
    month_profit: 'மாத லாபம்',
    qa_new_sale: 'புதிய பில்',
    qa_add_buy: 'வாங்குதல்',
    qa_product: 'பொருள்',
    qa_expense: 'செலவு',
    qty_calc: 'அளவு கால்குலேட்டர்',
    day_summary: 'இன்றைய பண கணக்கு',
    cash_in_hand: 'கையில் பணம்',
    share_summary: 'பகிர்',
    to_collect: 'வர வேண்டியது',
    to_pay: 'கொடுக்க வேண்டியது',
    low_stock: 'குறைந்த இருப்பு',
    stock_value: 'இருப்பு மதிப்பு',
    pending_dues: 'நிலுவை பாக்கி',
    low_stock_items: 'குறைந்த இருப்பு பொருட்கள்',
    recent_activity: 'சமீபத்திய செயல்பாடு',
    language: 'மொழி (Language)',
  },
} as const;

export type TranslationKey = keyof typeof DICT.en;

interface I18nContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY) as AppLanguage | null;
      if (saved && saved in DICT) return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const setLanguage = (lang: AppLanguage) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // ignore
    }
  };

  const t = (key: TranslationKey): string => DICT[language][key] || DICT.en[key];

  return (
    <I18nContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
