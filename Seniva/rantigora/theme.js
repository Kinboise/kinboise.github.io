(function () {
    const STORAGE_KEY = 'seniva-dictionary-theme'
    const THEMES = new Set(['auto', 'green', 'blue', 'brown', 'grey', 'violet', 'dark', 'invert'])
    const DARK_MEDIA = window.matchMedia('(prefers-color-scheme: dark)')
    const THEME_COLORS = {
        green: '#6f837a', blue: '#6f7a83', brown: '#837a6f', grey: '#7a7a7a',
        violet: '#7a6f83', dark: '#7c9085', invert: '#907c85',
    }

    function storedPreference() {
        try {
            const value = localStorage.getItem(STORAGE_KEY) || 'green'
            return THEMES.has(value) ? value : 'green'
        } catch (_) {
            return 'green'
        }
    }

    function resolvedTheme(preference) {
        return preference === 'auto' ? (DARK_MEDIA.matches ? 'dark' : 'green') : preference
    }

    function applyTheme(preference) {
        const safePreference = THEMES.has(preference) ? preference : 'green'
        const theme = resolvedTheme(safePreference)
        document.documentElement.dataset.theme = theme
        document.documentElement.dataset.themePreference = safePreference
        const themeColor = document.querySelector('meta[name="theme-color"]')
        if (themeColor) themeColor.content = THEME_COLORS[theme]
        const picker = document.getElementById('theme-select')
        if (picker) picker.value = safePreference
    }

    function saveTheme(preference) {
        try {
            localStorage.setItem(STORAGE_KEY, preference)
        } catch (_) {
            // Theme switching still works when storage is unavailable.
        }
        applyTheme(preference)
    }

    applyTheme(storedPreference())
    DARK_MEDIA.addEventListener('change', () => {
        if (storedPreference() === 'auto') applyTheme('auto')
    })
    window.addEventListener('DOMContentLoaded', () => {
        const picker = document.getElementById('theme-select')
        if (!picker) return
        applyTheme(storedPreference())
        picker.addEventListener('change', () => saveTheme(picker.value))
    })
})()
