async function lik() {
    const searchId = ++latestSearchId
    const input = document.getElementById('keyword')
    const requestedKeyword = input.value.trim()
    const fitenkaMaps = await getFitenkaMaps()
    if (searchId !== latestSearchId) return
    const conversion = convertFitenkaSearch(requestedKeyword, fitenkaMaps)
        || convertHanivakoSearch(requestedKeyword)
    const searchKeywords = Array.from(new Set([
        requestedKeyword,
        conversion?.notation,
        conversion?.latin,
    ].filter(Boolean)))
    const normalizedKeywords = searchKeywords.map(normalizeFuzzyLatin).filter(Boolean)
    const list = document.querySelectorAll('main > section')
    let exactFound = false
    let variantFound = false
    const normalizedRequested = normalizeFuzzyLatin(requestedKeyword)

    for (const section of list) {
        section.removeAttribute('class')
        const search = section.getElementsByClassName('search')[0]
        if (!search) continue
        const word = search.textContent
        const words = word.split(';')
        const fuzzyWords = words.map(normalizeFuzzyLatin)
        const variants = (search.dataset.variants || '')
            .split(';').map(normalizeFuzzyLatin).filter(Boolean)
        const exactVariant = Boolean(normalizedRequested && variants.includes(normalizedRequested))
        const sectionFitenka = extractFitenkaNotations(section)
        const exactFitenka = Boolean(conversion?.notation && sectionFitenka.some(value => (
            SenivaMorphology.normalizeFitenka(value) === conversion.notation
        )))
        const matches = !requestedKeyword || exactFitenka || normalizedKeywords.some(keyword => (
            fuzzyWords.some(value => value.includes(keyword))
        ))
        if (matches) {
            if (exactFitenka || exactVariant
                || normalizedKeywords.some(keyword => fuzzyWords.includes(keyword))) {
                section.setAttribute('class', 'exact')
                exactFound = true
                if (exactVariant) variantFound = true
            }
        } else {
            section.setAttribute('class', 'hidden')
        }
    }

    renderMorphologyAnalysis(requestedKeyword, exactFound, conversion, fitenkaMaps, variantFound)
}

function normalizeFuzzyLatin(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replace(/˙/g, '')
        .toLocaleLowerCase('en-US')
}

let morphologyEntries = null
let fitenkaMapsPromise = null
let latestSearchId = 0

function getFitenkaMaps() {
    if (!fitenkaMapsPromise) {
        fitenkaMapsPromise = fetch(new URL('Fitenka.nam', document.baseURI))
            .then(response => {
                if (!response.ok) throw new Error(`Fitenka.nam: ${response.status}`)
                return response.text()
            })
            .then(SenivaMorphology.parseFitenkaNam)
            .catch(() => ({ tokenToGlyph: new Map(), glyphToToken: new Map() }))
    }
    return fitenkaMapsPromise
}

function isExactChineseGloss(keyword, entries) {
    const normalized = keyword.trim()
    return entries.some(entry => entry.glossZh.some(gloss => (
        gloss === normalized
        || gloss.split(/[，,；;、]/).map(value => value.trim()).includes(normalized)
    )))
}

function convertHanivakoSearch(keyword) {
    if (!keyword) return null
    const entries = getMorphologyEntries()
    const normalized = SenivaMorphology.normalizeHanivako(keyword)
    const exactHanivako = entries.some(entry => (
        SenivaMorphology.normalizeHanivako(entry.hanivako) === normalized
    ))
    if (!exactHanivako && isExactChineseGloss(keyword, entries)) return null
    const result = SenivaMorphology.fromHanivako(keyword, entries)
    if (result) return { ...result, source: 'hanivako' }
    const latin = SenivaMorphology.phoneticHanivakoToLatin(keyword)
    return latin ? { input: normalized, latin, exact: false, source: 'hanivako-phonetic' } : null
}

function convertFitenkaSearch(keyword, maps) {
    if (!keyword || !maps) return null
    const entries = getMorphologyEntries()
    let notation = SenivaMorphology.fitenkaGlyphsToNotation(keyword, maps.glyphToToken)
    let source = 'glyph'
    if (!notation) {
        const latinAnalysis = SenivaMorphology.analyze(keyword, entries)
        const capitalizedLatin = /^[A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿĀ-ž'’.-]*$/u.test(keyword)
        if ((latinAnalysis.valid && (
            latinAnalysis.exact || latinAnalysis.candidates.length || capitalizedLatin
        )) || SenivaMorphology.analyzeNumeral(keyword)
            || !/^[A-Za-z0-9_`'|.·˙,?!:\/-]+$/u.test(keyword)) return null
        notation = SenivaMorphology.normalizeFitenka(keyword)
        source = 'notation'
    }
    const result = SenivaMorphology.fromFitenka(notation, entries)
    if (result) return { ...result, notation, source }
    const latin = SenivaMorphology.phoneticFitenkaToLatin(notation)
    return latin ? { input: notation, latin, exact: false, notation, source: `${source}-phonetic` } : null
}

function shouldShowPossibleLatin(keyword, conversion) {
    if (!conversion) return false
    if (conversion.source === 'glyph' || conversion.source === 'glyph-phonetic') return true
    if (conversion.source?.startsWith('hanivako')) return true
    // A bare ASCII unit is ambiguous with an ordinary Latin search. Only
    // label the result as a transliteration when Fitenka structure is explicit.
    return /[_`|]/.test(keyword)
}

function textWithoutChildren(element, selectors) {
    const copy = element.cloneNode(true)
    for (const selector of selectors) {
        for (const child of copy.querySelectorAll(selector)) child.remove()
    }
    return copy.textContent.trim()
}

function extractFitenkaNotations(section) {
    const declared = section.querySelector('.search')?.dataset.fitenka
        ?.split(';')
        .map(value => value.trim())
        .filter(Boolean)
    if (declared?.length) return declared
    const fields = section.querySelector('.search')?.textContent.split(';') || []
    const candidate = fields[1]?.trim() || ''
    if (!candidate || !/^[A-Za-z0-9_`'|.·˙,?!:\/-]+$/u.test(candidate)) return []
    return [candidate]
}

function getMorphologyEntries() {
    if (morphologyEntries) return morphologyEntries
    morphologyEntries = Array.from(document.querySelectorAll('main > section')).map(section => {
        // The current Lexique format uses lx for Latin and ph for Punsita.
        // Punsita remains visible in the dictionary card, but must never
        // become a morphology key or component spelling.
        const latin = section.dataset.latin || section.id
        const senses = Array.from(section.querySelectorAll('.sense'))
        return {
            key: latin,
            label: latin,
            // Hnv1/Hnv3 (including source "nt Han:" data) are Seniva
            // orthographies, not Chinese definitions. Only use actual senses.
            glossZh: senses.map(sense => textWithoutChildren(
                sense,
                ['abbr', 'em', '.hnv1', '.hnv3'],
            )),
            glossEn: senses.map(sense => sense.querySelector('em')?.textContent.trim()),
            pos: senses.map(sense => sense.querySelector('abbr')?.getAttribute('title')),
            hanivako: section.querySelector('.hnv3')?.textContent.trim(),
            fitenka: extractFitenkaNotations(section),
        }
    })
    return morphologyEntries
}

function ensureMorphologyPanel() {
    let panel = document.getElementById('morphology-analysis')
    if (panel) return panel

    panel = document.createElement('aside')
    panel.id = 'morphology-analysis'
    panel.className = 'card morphology-analysis hidden'
    panel.setAttribute('aria-live', 'polite')
    const searchCard = document.getElementById('likForm').closest('.card')
    searchCard.insertAdjacentElement('afterend', panel)
    return panel
}

function placeMorphologyPanel(panel, exactFound) {
    const exactSections = Array.from(document.querySelectorAll('main > section.exact'))
    const anchor = exactFound && exactSections.length
        ? exactSections[exactSections.length - 1]
        : document.getElementById('likForm').closest('.card')
    anchor.insertAdjacentElement('afterend', panel)
}

function appendText(parent, tag, className, text) {
    const element = document.createElement(tag)
    if (className) element.className = className
    element.textContent = text
    parent.appendChild(element)
    return element
}

const generatedFitenkaSvg = new Map()

function hasDrawableFitenkaSvg(svg) {
    const attributes = [
        ['path', 'd'],
        ['polygon', 'points'],
        ['polyline', 'points'],
        ['line', 'x1'],
        ['circle', 'r'],
        ['ellipse', 'rx'],
        ['rect', 'width'],
    ]
    return attributes.some(([selector, attribute]) => (
        Array.from(svg.querySelectorAll(selector)).some(element => (
            String(element.getAttribute(attribute) || '').trim().length > 0
        ))
    ))
}

function makeFitenkaSvg(notation) {
    if (generatedFitenkaSvg.has(notation)) {
        const cached = generatedFitenkaSvg.get(notation)
        return hasDrawableFitenkaSvg(cached) ? cached.cloneNode(true) : null
    }
    if (typeof prepare !== 'function' || typeof latToFit !== 'function') return null
    try {
        const source = latToFit(prepare(), notation)
        const documentNode = new DOMParser().parseFromString(source, 'image/svg+xml')
        const svg = documentNode.documentElement
        if (svg.localName !== 'svg'
            || svg.querySelector('parsererror')
            || !hasDrawableFitenkaSvg(svg)) return null
        svg.removeAttribute('width')
        svg.removeAttribute('height')
        svg.setAttribute('aria-hidden', 'true')
        generatedFitenkaSvg.set(notation, svg)
        return svg.cloneNode(true)
    } catch (error) {
        console.warn(`无法生成未编码的特正文单元：${notation}`, error)
        return null
    }
}

function appendFitenka(parent, notation, tokenToGlyph) {
    const units = SenivaMorphology.fitenkaNotationUnits(notation, tokenToGlyph)
    const missing = []
    let precedingEncodedGlyph = null
    for (const unit of units) {
        if (unit.encoded) {
            if ((unit.notation === "'" || unit.notation === '.') && precedingEncodedGlyph) {
                // Keep combining marks in the same shaping run as their base.
                // FontForge mark anchors cannot work across separate spans.
                precedingEncodedGlyph.textContent += unit.glyph
                precedingEncodedGlyph.title += unit.notation
                continue
            }
            const glyph = appendText(parent, 'span', 'morph-fitenka ftnk', unit.glyph)
            glyph.title = unit.notation
            precedingEncodedGlyph = glyph
            continue
        }

        precedingEncodedGlyph = null
        missing.push(unit.notation)
        const wrapper = document.createElement('span')
        wrapper.className = 'morph-fitenka-missing'
        wrapper.title = `未编码的特正文单元：${unit.notation}`
        const svg = makeFitenkaSvg(unit.notation)
        if (svg) {
            wrapper.appendChild(document.importNode(svg, true))
        } else {
            appendText(wrapper, 'span', 'morph-fitenka-missing-text', unit.notation)
        }
        parent.appendChild(wrapper)
    }
    if (missing.length) {
        appendText(
            parent,
            'span',
            'morph-fitenka-warning',
            `未编码：${Array.from(new Set(missing)).join('、')}`,
        )
    }
}

function canGenerateFitenkaNotation(notation, tokenToGlyph) {
    if (!notation) return true
    const units = SenivaMorphology.fitenkaNotationUnits(notation, tokenToGlyph)
    if (!units.length) return false
    // If the generator itself was not loaded, do not reject analyses merely
    // because validation is unavailable. In the normal dictionary page both
    // functions are provided by fitenkage-browser.js.
    if (typeof prepare !== 'function' || typeof latToFit !== 'function') return true
    return units.every(unit => unit.encoded || Boolean(makeFitenkaSvg(unit.notation)))
}

function candidateHasGeneratableFitenka(candidate, tokenToGlyph) {
    const variants = candidate.fitenkaVariants?.length
        ? candidate.fitenkaVariants
        : (candidate.fitenka ? [candidate.fitenka] : [])
    return variants.every(notation => canGenerateFitenkaNotation(notation, tokenToGlyph))
}

function componentGlosses(component) {
    return {
        chinese: (component.glossZh || []).filter(Boolean).join('、'),
        english: (component.glossEn || []).filter(Boolean).join('; '),
    }
}

function appendComponent(parent, component) {
    const wrapper = document.createElement('span')
    wrapper.className = `morph-component morph-${component.role}`

    if (component.lookup && document.getElementById(component.lookup)) {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'morph-token'
        button.textContent = component.display
        button.title = `在词典中查找 ${component.lookup}`
        button.addEventListener('click', () => crom(component.lookup))
        wrapper.appendChild(button)
    } else {
        appendText(wrapper, 'span', 'morph-token morph-token-static', component.display)
    }

    const glosses = componentGlosses(component)
    if (glosses.chinese || glosses.english) {
        const glossElement = document.createElement('span')
        glossElement.className = 'morph-glosses'
        if (glosses.chinese) {
            appendText(glossElement, 'span', 'morph-gloss morph-gloss-zh', glosses.chinese)
        }
        if (glosses.english) {
            appendText(glossElement, 'span', 'morph-gloss morph-gloss-en', glosses.english)
        }
        wrapper.appendChild(glossElement)
    }
    parent.appendChild(wrapper)
}

function renderMorphologyAnalysis(keyword, exactFound, conversion, fitenkaMaps, variantFound = false) {
    const panel = ensureMorphologyPanel()
    placeMorphologyPanel(panel, exactFound)
    panel.replaceChildren()
    if (variantFound) {
        panel.classList.add('hidden')
        return
    }
    if (conversion?.segmented) {
        if (!keyword) {
            panel.classList.add('hidden')
            return
        }
        panel.classList.remove('hidden')
        appendText(panel, 'h2', 'morph-title', `构词分析：${keyword}`)
        appendText(panel, 'p', 'morph-disclaimer', '词典未收录，自动分析仅供参考。')
        if (conversion.source === 'glyph') {
            appendText(panel, 'p', 'morph-transliteration', `特正文转写：${conversion.notation}`)
        }
        if (shouldShowPossibleLatin(keyword, conversion)) {
            appendText(panel, 'p', 'morph-transliteration', `可能的拉丁转写：${conversion.latin}`)
        }
        appendText(
            panel,
            'p',
            'morph-note',
            `词界不明确，按单字解析：${conversion.units.map(item => item.latin).join(' + ')}`,
        )
        return
    }
    const directFitenka = conversion?.candidate && ['glyph', 'notation'].includes(conversion.source)
    const directOrthography = directFitenka || Boolean(
        conversion?.candidate && conversion.source === 'hanivako',
    )
    const analysisWord = conversion?.latin || keyword
    const result = directOrthography
        ? {
            valid: true,
            exact: conversion.exact,
            properNoun: directFitenka
                ? conversion.notation.startsWith('·')
                : conversion.input.startsWith('・'),
            candidates: [conversion.candidate],
        }
        : SenivaMorphology.analyze(analysisWord, getMorphologyEntries())
    if (!keyword || !result.valid || result.exact) {
        panel.classList.add('hidden')
        return
    }

    const originalCandidateCount = result.candidates.length
    result.candidates = result.candidates.filter(candidate => (
        candidateHasGeneratableFitenka(candidate, fitenkaMaps.tokenToGlyph)
    ))
    if (originalCandidateCount && !result.candidates.length) {
        panel.classList.add('hidden')
        return
    }

    panel.classList.remove('hidden')
    appendText(panel, 'h2', 'morph-title', `构词分析：${keyword}`)
    appendText(panel, 'p', 'morph-disclaimer', '词典未收录，自动分析仅供参考。')

    if (conversion?.source === 'glyph') {
        appendText(panel, 'p', 'morph-transliteration', `特正文转写：${conversion.notation}`)
    }
    if (shouldShowPossibleLatin(keyword, conversion)) {
        appendText(panel, 'p', 'morph-transliteration', `可能的拉丁转写：${conversion.latin}`)
    }

    if (result.properNoun) {
        appendText(
            panel,
            'p',
            'morph-note',
            directOrthography ? '开头有专名标记，是专有名词。' : '大写开头，是专有名词。',
        )
    }

    if (!result.candidates.length) {
        appendText(panel, 'p', 'morph-empty', '未找到拆分。可能是音译词。')
        const phoneticFitenka = SenivaMorphology.phoneticFitenka(
            analysisWord,
            result.properNoun,
        )
        const phoneticHanivako = SenivaMorphology.phoneticHanivako(
            analysisWord,
            result.properNoun,
        )
        if (phoneticFitenka) {
            const fitenkaLine = document.createElement('div')
            fitenkaLine.className = 'morph-fitenka-line'
            appendText(fitenkaLine, 'span', 'morph-script-label', '特正文：')
            appendFitenka(fitenkaLine, phoneticFitenka, fitenkaMaps.tokenToGlyph)
            appendText(fitenkaLine, 'span', 'morph-fitenka-notation', `（${phoneticFitenka}）`)
            panel.appendChild(fitenkaLine)
        }
        if (phoneticHanivako) {
            const hanivakoLine = document.createElement('div')
            hanivakoLine.className = 'morph-hanivako'
            appendText(hanivakoLine, 'span', 'morph-script-label', '全汉帜文：')
            appendText(hanivakoLine, 'span', 'morph-hanivako-text', phoneticHanivako)
            panel.appendChild(hanivakoLine)
        }
    } else {
        result.candidates.forEach((candidate, candidateIndex) => {
            const candidateElement = document.createElement('div')
            candidateElement.className = 'morph-candidate'
            if (result.candidates.length > 1) {
                appendText(candidateElement, 'div', 'morph-candidate-label', `分析 ${candidateIndex + 1}`)
            }

            const expression = document.createElement('div')
            expression.className = 'morph-expression'
            candidate.components.forEach((component, componentIndex) => {
                if (componentIndex) appendText(expression, 'span', 'morph-plus', '+')
                appendComponent(expression, component)
            })
            candidateElement.appendChild(expression)

            const fitenkaVariants = candidate.fitenkaVariants?.length
                ? candidate.fitenkaVariants
                : (candidate.fitenka ? [candidate.fitenka] : [])
            if (fitenkaVariants.length) {
                const fitenkaLine = document.createElement('div')
                fitenkaLine.className = 'morph-fitenka-line'
                appendText(fitenkaLine, 'span', 'morph-script-label', '特正文：')
                fitenkaVariants.forEach((notation, index) => {
                    if (index) appendText(fitenkaLine, 'span', 'morph-plus', '／')
                    appendFitenka(fitenkaLine, notation, fitenkaMaps.tokenToGlyph)
                    appendText(
                        fitenkaLine,
                        'span',
                        'morph-fitenka-notation',
                        `（${notation}）`,
                    )
                })
                candidateElement.appendChild(fitenkaLine)
            }

            if (candidate.hanivako) {
                const hanivakoLine = document.createElement('div')
                hanivakoLine.className = 'morph-hanivako'
                appendText(hanivakoLine, 'span', 'morph-script-label', '全汉帜文：')
                const hanivako = appendText(
                    hanivakoLine,
                    'span',
                    'morph-hanivako-text',
                    candidate.hanivako,
                )
                hanivako.title = '全汉帜文'
                hanivako.lang = 'zh-Hant'
                candidateElement.appendChild(hanivakoLine)
            }

            for (const note of candidate.notesZh || []) {
                appendText(candidateElement, 'p', 'morph-note', note)
            }
            if (candidate.summaryZh) {
                appendText(candidateElement, 'p', 'morph-summary morph-summary-zh', candidate.summaryZh)
            }
            if (candidate.summaryEn) {
                appendText(candidateElement, 'p', 'morph-summary morph-summary-en', candidate.summaryEn)
            }
            panel.appendChild(candidateElement)
        })
    }

}

function crom(word) {
    document.getElementById('keyword').value = word
    void lik()
    // location.href += '#' + word
}
function haf(lat) {
    audio = document.getElementById('cute')
    audio.src = `https://r2.20121010.xyz/seniva-cute/${lat}.ogg`
    audio.play()
}
