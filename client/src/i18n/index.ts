import { createI18n } from 'vue-i18n';
import zhCN from './locales/zh-CN/dashboard.json';
import zhTW from './locales/zh-TW/dashboard.json';
import enUS from './locales/en-US/dashboard.json';

export const SUPPORTED_LOCALES = ['zh-CN', 'zh-TW', 'en-US'] as const;

export type AppLocale = (typeof SUPPORTED_LOCALES)[number];

export const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  fallbackLocale: 'zh-CN',
  messages: {
    'zh-CN': zhCN,
    'zh-TW': zhTW,
    'en-US': enUS,
  },
});

export default i18n;
