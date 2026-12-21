import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { i18n, SUPPORTED_LOCALES, type AppLocale } from '@/i18n';

/**
 * 语言选择仅存内存（不写 localStorage / sessionStorage），刷新后回到 zh-CN。
 */
export const useLocaleStore = defineStore('locale', () => {
  const locale = ref<AppLocale>('zh-CN');

  const options = computed(() =>
    SUPPORTED_LOCALES.map((code) => ({
      value: code,
      // 语言选项使用各语言的自称，不随当前语言翻译
      label: { 'zh-CN': '简体中文', 'zh-TW': '繁體中文', 'en-US': 'English' }[code],
    })),
  );

  function setLocale(next: AppLocale): void {
    locale.value = next;
    i18n.global.locale.value = next;
    document.documentElement.lang = next;
  }

  return { locale, options, setLocale };
});
