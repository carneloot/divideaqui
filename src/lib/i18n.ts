import i18n from 'i18next'

import en from '../locales/en.json'
import ptBR from '../locales/pt-BR.json'

const resources = {
	en: {
		translation: en,
	},
	'pt-BR': {
		translation: ptBR,
	},
}

i18n.init({
	resources,
	lng: 'pt-BR', // Default language
	fallbackLng: 'en',
	interpolation: {
		escapeValue: false,
	},
})

export default i18n

export function translator(language = 'pt-BR') {
	return i18n.getFixedT(language)
}
