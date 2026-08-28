import { createI18n } from "vue-i18n";
import { useLocalStorage } from "@vueuse/core";
import { computed } from "vue";

const currentLang = useLocalStorage('lang', navigator.language || 'en');

const supportedAppLocales = {
    'en_GB': 'English (UK)',
    'fr_FR': 'Français (France)',
    'pt_BR': 'Português (Brasil)',
}

const defaultLocale = 'en_GB';

const fallbackMap = {
    'en': 'en_GB',
    'fr': 'fr_FR',
    'pt': 'pt_BR',
    'default': 'en_GB',
};

const userLang = computed({
    get() {
        return resolveLocale(currentLang.value);
    },
    set(value) {
        currentLang.value = value;
        const resolvedLocale = resolveLocale(value);

        // Dynamically load the new locale messages when the language changes
        loadLocaleMessages(resolvedLocale)
            .then(() => {
                i18n.global.locale.value = resolvedLocale;
            })
            .catch(error => {
                console.error(`Failed to load locale ${resolvedLocale}:`, error);
            });
        // update html document lang attribute
        document.documentElement.lang = resolvedLocale.replace('_', '-');
    }
});

function resolveLocale(locale) {
    const normalizedLocale = locale.replace('-', '_');
    const supportedLocales = ['en_GB', 'fr_FR', 'pt_BR'];

    if (supportedLocales.includes(normalizedLocale)) {
        return normalizedLocale;
    }
    return fallbackMap[normalizedLocale] || fallbackMap[normalizedLocale.split('_')[0]] || fallbackMap['default'];
}

/**
 * Recursively remove empty string messages.
 * vue-i18n treats an empty string as a valid translation, which would prevent falling back to the
 * fallback locale or the default message given in the code. Untranslated keys added by the extraction
 * tooling are empty strings, so they are removed here to be treated as missing.
 */
type Messages = { [key: string]: unknown };

function stripEmptyMessages(messages: Messages): Messages {
    const result: Messages = {};
    for (const [key, value] of Object.entries(messages)) {
        if (value !== null && typeof value === 'object') {
            const nested = stripEmptyMessages(value as Messages);
            if (Object.keys(nested).length > 0) {
                result[key] = nested;
            }
        } else if (value !== '') {
            result[key] = value;
        }
    }
    return result;
}

async function loadLocaleMessages(locale: string) {
    if (Object.keys(i18n.global.getLocaleMessage(locale)).length > 0) {
        return;
    }
    const messages = (await import(`../../../locales/${locale}.json`)).default;
    i18n.global.setLocaleMessage(locale, stripEmptyMessages(messages));
}

const i18n = createI18n({
    legacy: false,
    locale: resolveLocale(currentLang.value),
    fallbackLocale: defaultLocale,
    globalInjection: true,
    // Missing translations are expected to fall back to the default locale or default message in the code
    fallbackWarn: false,
    missingWarn: false,
});


const getAcceptLanguageHeader = () => {
    const acceptLanguage = navigator.language || 'en';
    const resolvedLocale = resolveLocale(acceptLanguage);
    return resolvedLocale.replace('_', '-');
};

try {
    const initialLoads = [loadLocaleMessages(i18n.global.locale.value)];
    if (i18n.global.locale.value !== defaultLocale) {
        initialLoads.push(loadLocaleMessages(defaultLocale));
    }
    await Promise.all(initialLoads);
    // set html document lang attribute
    document.documentElement.lang = i18n.global.locale.value.replace('_', '-');
} catch (error) {
    console.error(`Failed to load locale ${i18n.global.locale.value}:`, error);
}

export {
    i18n,
    supportedAppLocales,
    userLang,
    getAcceptLanguageHeader,
}