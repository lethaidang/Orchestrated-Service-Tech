import { useState } from 'react';

const LANGUAGES: Record<string, string> = {
  en: 'English',
  ko: '한국어',
  zh: '中文',
  ja: '日本語',
};

interface TranslateButtonProps {
  language: string | null;
  hasText: boolean;
  onTranslate: () => Promise<void>;
}

/** Chỉ hiện khi khách nhắn bằng ngôn ngữ khác tiếng Việt. */
export function TranslateButton({ language, hasText, onTranslate }: TranslateButtonProps) {
  const [isTranslating, setIsTranslating] = useState(false);
  const languageName = language && LANGUAGES[language];
  if (!languageName) return null;
  const translate = async () => {
    if (!hasText) return;
    setIsTranslating(true);
    await onTranslate();
    setIsTranslating(false);
  };
  return (
    <button type="button" className="co-translate" disabled={isTranslating} onClick={translate}>
      Dịch sang {languageName}
    </button>
  );
}
