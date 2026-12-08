(function (root, factory) {
    const api = factory()
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api
    }
    root.SenivaMorphology = api
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const LATIN_WORD = /^[A-Za-zÀ-ÖØ-öø-ÿĀ-ž'’.-]+$/u
    const PERFECTIVE_FROM_IMPERFECTIVE = {
        i: 'e',
        e: 'a',
        a: 'o',
        o: 'u',
        u: 'i',
    }
    const WHOLE_COMPOUND_SEGMENT_BONUS = 180
    const MAX_STEM_DEPTH = 5
    const STEM_CANDIDATE_LIMIT = 12
    const HANIVAKO_GRAMMAR = {
        '-i-': '之',
        '-i': '之',
        '-e': '兮',
        '-a': '也',
        '-o': '乎',
        '-u': '然',
    }
    const FITENKA_GRAMMAR = {
        '-i-': 'i',
        '-i': 'i',
        '-e': 'e',
        '-a': 'a',
        '-o': 'o',
        '-u': 'u',
        '-n': '_N',
        '-un': 'u`n',
    }
    const FITENKA_DEFAULT_PREFIXES = {
        'he-': 'h`',
        'be-': 'b`',
        'ra-': 'ra`',
    }
    const RESTRICTED_SINGLE_LETTER_AFFIXES = new Set(['-i-', '-u', '-e', '-a', '-o'])
    const NUMERAL_DIGITS = {
        nu: '0', je: '1', be: '2', ko: '3', fa: '4', pu: '5',
        re: '6', ca: '7', do: '8', za: '9', mo: '?',
    }
    const NUMERAL_OPERATORS = {
        vi: ['.', '小数点', 'decimal point'],
        ja: ['+', '加', 'plus'],
        hi: ['-', '减或负号', 'minus'],
        go: ['×', '乘', 'times'],
        se: ['/', '除以', 'divided by'],
        la: ['^', '乘方', 'to the power of'],
        to: ['×10^', '乘以 10 的幂', 'times a power of 10'],
    }
    const NUMERAL_ENDINGS = {
        n: ['quantity', '数量', 'quantity'],
        ne: ['emphatic-quantity', '强调数量', 'emphatic quantity'],
        no: ['number-name', '编号或数字名称', 'number name or label'],
        na: ['ordinal', '序数', 'ordinal'],
        ni: ['distributive', '分配副词', 'distributive adverb'],
    }
    const BINARY_NUMERAL_OPERATORS = new Set(['ja', 'hi', 'go', 'se', 'la'])

    function normalizeWord(value) {
        return String(value || '')
            .trim()
            .replace(/’/g, "'")
            .toLocaleLowerCase('en-US')
    }

    function markProperLatin(value, properNoun) {
        return properNoun && value
            ? `${value[0].toLocaleUpperCase('en-US')}${value.slice(1)}`
            : value
    }

    function unique(values) {
        return Array.from(new Set((values || []).filter(Boolean)))
    }

    function normalizeEntry(entry) {
        const key = normalizeWord(entry.key || entry.label)
        const hanivakoValue = Array.isArray(entry.hanivako)
            ? entry.hanivako[0]
            : entry.hanivako || entry.hnv3
        const fitenkaValues = Array.isArray(entry.fitenka)
            ? entry.fitenka
            : [entry.fitenka || entry.ftnk]
        return {
            key,
            label: entry.label || key,
            glossZh: unique(entry.glossZh),
            glossEn: unique(entry.glossEn),
            pos: unique(entry.pos),
            hanivako: String(hanivakoValue || '').trim(),
            fitenka: unique(fitenkaValues.map(normalizeFitenka).filter(Boolean)),
        }
    }

    function makeLexicon(entries) {
        const index = new Map()
        for (const rawEntry of entries || []) {
            const entry = normalizeEntry(rawEntry)
            if (entry.key && !index.has(entry.key)) {
                index.set(entry.key, entry)
            }
        }
        const singleConsonants = new Set([...index.keys()].filter(key => /^[a-z]$/i.test(key)))
        for (const entry of index.values()) {
            const surface = entry.key.replace(/-/g, '')
            const base = surface.replace(/u$/, '')
            entry.restrictedEndingBase = singleConsonants.has(surface)
                || (surface.endsWith('u') && singleConsonants.has(base))
        }
        return index
    }

    function hasPartOfSpeech(entry, englishName) {
        const needle = englishName.toLocaleLowerCase('en-US')
        return entry && entry.pos.some(value => value.toLocaleLowerCase('en-US').includes(needle))
    }

    function nounStemHanivako(entry) {
        const ending = HANIVAKO_GRAMMAR[`-${entry.key.slice(-1)}`]
        return ending && entry.hanivako.endsWith(ending)
            ? entry.hanivako.slice(0, -ending.length)
            : entry.hanivako
    }

    function normalizeFitenka(value) {
        let result = String(value || '')
            .trim()
            .replace(/’/g, "'")
            .replace(/\s+/g, '')
        if (!result) return ''
        // · and ˙ are always standalone Fitenka characters.  Canonicalize
        // optional separators on both sides; `-` is independently tokenized
        // by the notation parser below.
        result = result
            .replace(/_?([·˙])_?/g, '_$1_')
            .replace(/^_+|_+$/g, '')
        // The rendered dictionary writes the no-vowel mark as its own glyph
        // (`df_.`), while source Ftnk fields write it directly after the root
        // (`df.`).  Morphology uses one canonical spelling for both.
        return result.replace(/_+\./g, '.').replace(/__+/g, '_')
    }

    const PHONETIC_VOWELS = new Set(['i', 'e', 'a', 'o', 'u', 'y', 'w'])
    const PHONETIC_MULTIGRAPHS = ['nq', 'dc', 'xz']
    const PHONETIC_HANIVAKO = {
        i: '之', e: '兮', a: '也', o: '乎', u: '然', q: '呵', h: '在',
        p: '既', b: '依', t: '尒', d: '此', k: '至', g: '是', c: '豈',
        j: '而', s: '與', z: '自', f: '向', v: '且', m: '但', n: '無',
        l: '其', r: '由', y: '吁', w: '帀', nq: '兀', dc: '㞢', x: '氙', xz: '俟',
    }

    function phoneticTokens(word) {
        const source = String(word || '').toLocaleLowerCase('en-US').normalize('NFD')
        const tokens = []
        for (let index = 0; index < source.length;) {
            const character = source[index]
            if (/\p{M}/u.test(character)) {
                if (character === '\u0301' && tokens.length) tokens[tokens.length - 1].accent = true
                index += 1
                continue
            }
            const multigraph = PHONETIC_MULTIGRAPHS.find(value => source.startsWith(value, index))
            if (multigraph) {
                tokens.push({ token: multigraph, accent: false })
                index += multigraph.length
            } else if (/[a-z]/u.test(character)) {
                tokens.push({ token: character, accent: false })
                index += 1
            } else {
                index += 1
            }
        }
        return tokens
    }

    function phoneticSyllables(word) {
        const tokens = phoneticTokens(word)
        const nuclei = tokens.flatMap((item, index) => PHONETIC_VOWELS.has(item.token) ? [index] : [])
        if (!nuclei.length) return tokens.length ? [tokens] : []
        const boundaries = [0]
        for (let index = 0; index < nuclei.length - 1; index += 1) {
            const left = nuclei[index]
            const right = nuclei[index + 1]
            boundaries.push(left + 1 + Math.floor((right - left - 1) / 2))
        }
        boundaries.push(tokens.length)
        return boundaries.slice(0, -1).map((start, index) => tokens.slice(start, boundaries[index + 1]))
    }

    function phoneticFitenka(value, properNoun = false) {
        return String(value || '').split('-').filter(Boolean).map(part => {
            const units = phoneticSyllables(part).map(original => {
                const syllable = original[0] && PHONETIC_VOWELS.has(original[0].token)
                    ? [{ token: 'q', accent: false }, ...original]
                    : original
                const text = syllable.map(item => PHONETIC_MULTIGRAPHS.includes(item.token)
                    ? `${item.token[0].toUpperCase()}${item.token.slice(1)}`
                    : item.token.toUpperCase()).join('')
                return text + (syllable.some(item => item.accent) ? "'" : '')
            })
            return `${properNoun ? '·' : ''}${units.join('_')}`
        }).join('_-')
    }

    function phoneticHanivako(value, properNoun = false) {
        return String(value || '').split('-').filter(Boolean).map(part => {
            const tokens = phoneticTokens(part)
            let text = properNoun ? '・' : ''
            for (const item of tokens) {
                text += PHONETIC_HANIVAKO[item.token] || item.token
                if (item.accent) text += '哉'
            }
            if (tokens.length && !PHONETIC_VOWELS.has(tokens[tokens.length - 1].token)) text += '矣'
            return text
        }).join('-')
    }

    function addAcuteToLastVowel(value) {
        const characters = [...String(value || '')]
        for (let index = characters.length - 1; index >= 0; index -= 1) {
            if (!PHONETIC_VOWELS.has(characters[index].toLocaleLowerCase('en-US'))) continue
            characters[index] = `${characters[index]}\u0301`.normalize('NFC')
            break
        }
        return characters.join('')
    }

    function phoneticFitenkaToLatin(value) {
        const normalized = normalizeFitenka(value)
        if (!normalized) return ''
        const properNoun = normalized.startsWith('·')
        const input = properNoun ? normalized.slice(1).replace(/^_+/, '') : normalized
        const words = input.split(/_?\-_?/).filter(Boolean).map(rawWord => {
            const word = rawWord.replace(/^·_?/, '')
            let latin = ''
            for (const rawUnit of word.split('_').filter(Boolean)) {
                if (rawUnit === "'") {
                    latin = addAcuteToLastVowel(latin)
                    continue
                }
                const stressed = rawUnit.endsWith("'")
                let unit = stressed ? rawUnit.slice(0, -1) : rawUnit
                unit = unit.toLocaleLowerCase('en-US')
                if (/^q[ieaouyw]/.test(unit)) unit = unit.slice(1)
                latin += unit
                if (stressed) latin = addAcuteToLastVowel(latin)
            }
            return markProperLatin(latin, properNoun)
        })
        return words.join('-')
    }

    const PHONETIC_HANIVAKO_REVERSE = Object.fromEntries(
        Object.entries(PHONETIC_HANIVAKO).map(([latin, han]) => [han, latin]),
    )

    function phoneticHanivakoToLatin(value) {
        const normalized = normalizeHanivako(value)
        if (!normalized) return ''
        const properNoun = normalized.startsWith('・')
        const words = normalized.split('-').filter(Boolean).map(rawWord => {
            const word = rawWord.replace(/^・/, '').replace(/矣$/, '')
            let latin = ''
            for (const character of word) {
                if (character === '哉') {
                    latin = addAcuteToLastVowel(latin)
                } else if (PHONETIC_HANIVAKO_REVERSE[character]) {
                    latin += PHONETIC_HANIVAKO_REVERSE[character]
                } else {
                    return ''
                }
            }
            return markProperLatin(latin, properNoun)
        })
        if (words.some(word => !word)) return ''
        return words.join('-')
    }

    function primaryFitenka(entry) {
        return entry?.fitenka?.[0] || ''
    }

    function stripFitenkaNoVowel(value) {
        return normalizeFitenka(value).replace(/_?\.$/, '')
    }

    function nounStemFitenka(entry) {
        let value = stripFitenkaNoVowel(primaryFitenka(entry))
        const ending = entry.key.slice(-1)
        if ('eao'.includes(ending) && value.endsWith(ending)) {
            value = value.slice(0, -1)
        }
        return value
    }

    function componentFitenka(entry, role) {
        if (role === 'noun-stem') return nounStemFitenka(entry)
        if (role === 'prefix' && FITENKA_DEFAULT_PREFIXES[entry.key]) {
            return FITENKA_DEFAULT_PREFIXES[entry.key]
        }
        return primaryFitenka(entry)
    }

    function entryComponent(entry, role, display) {
        return {
            type: 'entry',
            role,
            lookup: entry.key,
            display: display || entry.label,
            glossZh: entry.glossZh,
            glossEn: entry.glossEn,
            hanivako: role === 'noun-stem' ? nounStemHanivako(entry) : entry.hanivako,
            fitenka: componentFitenka(entry, role),
            restrictedEndingBase: Boolean(entry.restrictedEndingBase),
        }
    }

    function grammarComponent(display, role, lookup, glossZh, glossEn) {
        return {
            type: 'grammar',
            role,
            lookup,
            display,
            glossZh: glossZh ? [glossZh] : [],
            glossEn: glossEn ? [glossEn] : [],
            hanivako: HANIVAKO_GRAMMAR[lookup] || '',
            fitenka: FITENKA_GRAMMAR[lookup] || '',
        }
    }

    function candidateHanivako(candidate) {
        let result = ''
        const components = candidate.components || []
        for (let index = 0; index < components.length; index += 1) {
            const component = components[index]
            if (component.role === 'hyphen') continue
            let value = component.hanivako || HANIVAKO_GRAMMAR[component.lookup]
            if (!value) return ''
            const nextComponent = components[index + 1]
            if (value.endsWith('矣') && nextComponent && nextComponent.role !== 'hyphen') {
                value = value.slice(0, -1)
            }
            result += value
        }
        return result
    }

    function appendToLastFitenkaUnit(value, addition) {
        const cleaned = stripFitenkaNoVowel(value)
        return `${cleaned}${addition}`
    }

    function candidateFitenka(candidate, lexicon, word) {
        let result = ''
        let pendingPrefixes = ''
        const components = candidate.components || []

        for (const component of components) {
            const value = component.fitenka || FITENKA_GRAMMAR[component.lookup] || ''
            if (component.role === 'hyphen') {
                result += '-'
                continue
            }
            if (component.role === 'prefix') {
                if (!value) return ''
                pendingPrefixes += value
                continue
            }
            if (component.role === 'linker') {
                result = `${appendToLastFitenkaUnit(result, 'i')}_`
                continue
            }
            if (component.role === 'suffix') {
                if (!value) return ''
                result = appendToLastFitenkaUnit(result, value)
                continue
            }
            if (component.role === 'noun-ending'
                || component.role === 'adverb-ending'
                || component.role === 'gerund-ending') {
                if (!value) return ''
                if (component.lookup === '-e') continue
                if ((component.lookup === '-a' || component.lookup === '-o')
                    && word
                    && lexicon
                    && !lexicon.has(`${word.slice(0, -1)}e`)) {
                    continue
                }
                result = appendToLastFitenkaUnit(result, value)
                continue
            }
            if (component.role === 'general-ending') {
                result = `${stripFitenkaNoVowel(result)}_N`
                continue
            }
            if (component.role === 'simulfix') {
                const units = result.split('_')
                const last = units.pop() || ''
                units.push(last.startsWith('|') ? last : `|${last}`)
                result = units.join('_')
                continue
            }
            if (!value) return ''
            result += `${pendingPrefixes}${value}`
            pendingPrefixes = ''
        }
        return pendingPrefixes ? '' : normalizeFitenka(result)
    }

    function candidateSignature(candidate) {
        return candidate.components
            .map(component => `${component.role}:${component.lookup || component.display}`)
            .join('|')
    }

    function isRestrictedShortComponent(component) {
        const form = normalizeWord(component.display || component.lookup).replace(/^-+|-+$/g, '')
        return Boolean(component.restrictedEndingBase) || /^[a-z]$/i.test(form)
    }

    function hasRestrictedSingleLetterCombination(candidate) {
        const components = candidate.components || []
        return components.some((component, index) => {
            if (!RESTRICTED_SINGLE_LETTER_AFFIXES.has(component.lookup)) return false
            const previousIsSingle = index > 0 && isRestrictedShortComponent(components[index - 1])
            const nextIsSingle = index + 1 < components.length
                && isRestrictedShortComponent(components[index + 1])
            return component.lookup === '-i-'
                ? previousIsSingle || nextIsSingle
                : previousIsSingle
        })
    }

    function bestCandidates(candidates, limit) {
        const seen = new Set()
        return candidates
            .sort((left, right) => right.score - left.score)
            .filter(candidate => {
                if (hasRestrictedSingleLetterCombination(candidate)) return false
                const signature = candidateSignature(candidate)
                if (seen.has(signature)) return false
                seen.add(signature)
                return true
            })
            .slice(0, limit || 3)
    }

    function isWholeStemCandidate(candidate, form) {
        return candidate.kind === 'root'
            && candidate.surface === form
            && candidate.components.length === 1
    }

    function consumesWholeStem(candidate, form) {
        return candidate.surface === form && candidate.components.length === 1
    }

    function preferWholeStem(candidates, form) {
        return [...candidates].sort((left, right) => {
            const exactStemDifference = Number(isWholeStemCandidate(right, form))
                - Number(isWholeStemCandidate(left, form))
            const wholeStemDifference = Number(consumesWholeStem(right, form))
                - Number(consumesWholeStem(left, form))
            return exactStemDifference || wholeStemDifference || right.score - left.score
        })
    }

    function candidateVariants(candidates, form, limit) {
        const preferred = preferWholeStem(candidates, form)
        const detailed = [...candidates].sort((left, right) => (
            right.components.length - left.components.length
            || right.score - left.score
        ))
        const seen = new Set()
        return [preferred[0], detailed[0], ...preferred.slice(1)]
            .filter(Boolean)
            .filter(candidate => {
                const signature = candidateSignature(candidate)
                if (seen.has(signature)) return false
                seen.add(signature)
                return true
            })
            .slice(0, limit || 4)
    }

    function rankFinalCandidates(candidates, limit) {
        const ranked = bestCandidates(candidates, 24)
        if (ranked.length < 2) return ranked.slice(0, limit)
        const mostDetailed = [...ranked.slice(1)].sort((left, right) => (
            right.components.length - left.components.length
            || right.score - left.score
        ))[0]
        const detailedForDisplay = {
            ...mostDetailed,
            components: mostDetailed.components.map(component => ({
                ...component,
                display: component.role === 'root'
                    ? component.display.replace(/-$/, '')
                    : component.display,
            })),
        }
        const ordered = [ranked[0], detailedForDisplay]
        const detailedSignature = candidateSignature(mostDetailed)
        ordered.push(...ranked.slice(1).filter(candidate => (
            candidateSignature(candidate) !== detailedSignature
        )))
        return ordered.slice(0, limit)
    }

    function makeAnalysisContext(lexicon) {
        const nounStems = new Map()
        for (const [key, entry] of lexicon) {
            if (key.includes('-') || !/[eao]$/.test(key) || !hasPartOfSpeech(entry, 'Noun')) continue
            const stem = key.slice(0, -1)
            if (!stem) continue
            const entries = nounStems.get(stem) || []
            entries.push(entry)
            nounStems.set(stem, entries)
        }
        return { lexicon, nounStems }
    }

    function cognateVerbForStem(form, lexicon) {
        const shifted = replaceLastVowel(form)
        if (!shifted) return null
        const entry = lexicon.get(shifted.base)
        return hasPartOfSpeech(entry, 'Verb') ? entry : null
    }

    function analyzeStem(form, context, depth, trail) {
        if (!form || depth > MAX_STEM_DEPTH || trail.has(form)) return []
        const { lexicon, nounStems } = context
        const nextTrail = new Set(trail)
        nextTrail.add(form)
        const candidates = []
        const exact = lexicon.get(form)

        if (exact) {
            candidates.push({
                kind: 'root',
                surface: form,
                score: 30,
                components: [entryComponent(exact, 'root')],
                notesZh: [],
                summaryZh: exact.glossZh.join('、'),
                summaryEn: exact.glossEn.join('; '),
            })
        }

        for (const noun of nounStems.get(form) || []) {
            const nounEnding = noun.key.slice(-1)
            const cognateVerb = cognateVerbForStem(form, lexicon)
            const notesZh = [`${form}- 是名词 ${noun.label} 的词干。`]
            if (cognateVerb) {
                notesZh.push(`${form}- 由 ${cognateVerb.label}- 经元音交替形成。`)
            }
            candidates.push({
                kind: 'noun-stem',
                surface: form,
                score: 28,
                components: [{
                    ...entryComponent(noun, 'noun-stem', form),
                    rootLookup: cognateVerb?.key || null,
                }],
                notesZh,
                summaryZh: noun.glossZh.join('、'),
                summaryEn: noun.glossEn.join('; '),
            })
        }

        const finalVowel = form.slice(-1)
        if ('eao'.includes(finalVowel) && form.length > 2) {
            const stemForm = form.slice(0, -1)
            const stemVariants = candidateVariants(
                analyzeStem(stemForm, context, depth + 1, nextTrail),
                stemForm,
                4,
            )
            for (const base of stemVariants) {
                candidates.push({
                    kind: 'noun-ending',
                    score: base.score + 25,
                    components: [
                        ...base.components,
                        endingComponent(lexicon, finalVowel, 'noun-ending', '名词词尾', 'noun ending'),
                    ],
                    notesZh: unique([...base.notesZh, `词干加 -${finalVowel} 构成名词。`]),
                    summaryZh: `${base.summaryZh}（名词）`,
                    summaryEn: base.summaryEn ? `${base.summaryEn} (noun)` : '',
                })
            }
        }

        for (const [key, prefix] of lexicon) {
            if (key.startsWith('-') || !key.endsWith('-')) continue
            const surface = key.slice(0, -1)
            if (!surface || !form.startsWith(surface) || form.length <= surface.length + 1) continue
            const rest = form.slice(surface.length)
            for (const base of candidateVariants(
                analyzeStem(rest, context, depth + 1, nextTrail),
                rest,
                3,
            )) {
                // A second consecutive prefix is possible, but prefer the analysis
                // that keeps the longest attested stem intact (be- + kusof rather
                // than be- + ku- + sof).
                const nestedPrefixPenalty = base.components.some(component => component.role === 'prefix')
                    ? 65
                    : 0
                // Likewise, do not let a prefix wrapped around an already valid
                // compound outrank a compound whose longer side is itself an
                // attested dictionary entry (kubit + -i- + rezova).
                const wrappedCompoundPenalty = base.components.some(component => component.role === 'linker')
                    ? 120
                    : 0
                candidates.push({
                    kind: 'prefix',
                    score: base.score + 45 + surface.length
                        - nestedPrefixPenalty
                        - wrappedCompoundPenalty,
                    components: [entryComponent(prefix, 'prefix', prefix.label), ...base.components],
                    notesZh: unique([...base.notesZh, `${prefix.label} 是前缀。`]),
                    summaryZh: [...prefix.glossZh, base.summaryZh].filter(Boolean).join(' + '),
                    summaryEn: [...prefix.glossEn, base.summaryEn].filter(Boolean).join(' + '),
                })
            }
        }

        for (let index = 1; index < form.length - 1; index += 1) {
            if (form[index] !== 'i') continue
            const leftForm = form.slice(0, index)
            const rightForm = form.slice(index + 1)
            const leftCandidates = candidateVariants(
                analyzeStem(leftForm, context, depth + 1, nextTrail),
                leftForm,
                4,
            )
            const rightCandidates = candidateVariants(
                analyzeStem(rightForm, context, depth + 1, nextTrail),
                rightForm,
                4,
            )
            if (!leftCandidates.length || !rightCandidates.length) continue
            const linker = lexicon.get('-i-')
            const linkerComponent = linker
                ? entryComponent(linker, 'linker', '-i-')
                : grammarComponent('-i-', 'linker', '-i-', '复合词连接标志', 'compound linker')
            for (const left of leftCandidates) {
                for (const right of rightCandidates) {
                    const wholeLeft = isWholeStemCandidate(left, leftForm)
                    const wholeRight = isWholeStemCandidate(right, rightForm)
                    const preserved = []
                    if (wholeLeft && leftCandidates.some(candidate => !isWholeStemCandidate(candidate, leftForm))) {
                        preserved.push(leftForm)
                    }
                    if (wholeRight && rightCandidates.some(candidate => !isWholeStemCandidate(candidate, rightForm))) {
                        preserved.push(rightForm)
                    }
                    const leftComponents = left.components.map((component, componentIndex) => ({
                        ...component,
                        display: left.components.length === 1
                            && componentIndex === left.components.length - 1
                            ? `${component.display.replace(/-$/, '')}-`
                            : component.display,
                    }))
                    const notesZh = unique([
                        ...left.notesZh,
                        ...right.notesZh,
                        '复合结构为“词根 + -i- + 词根”，后项通常是中心语。',
                    ])
                    if (preserved.length) {
                        notesZh.push(`词典已收录 ${preserved.join('、')}。`)
                    }
                    candidates.push({
                        kind: 'compound',
                        score: left.score + right.score + 55
                            + (wholeLeft ? WHOLE_COMPOUND_SEGMENT_BONUS : 0)
                            + (wholeRight ? WHOLE_COMPOUND_SEGMENT_BONUS : 0),
                        components: [...leftComponents, linkerComponent, ...right.components],
                        notesZh,
                        summaryZh: `与“${left.summaryZh}”有关的“${right.summaryZh}”`,
                        summaryEn: left.summaryEn && right.summaryEn
                            ? `“${right.summaryEn}” related to “${left.summaryEn}”`
                            : left.summaryEn || right.summaryEn,
                    })
                }
            }
        }

        for (const [key, suffix] of lexicon) {
            if (!key.startsWith('-') || !key.endsWith('-') || key === '-i-') continue
            const surface = key.slice(1, -1)
            if (!surface || !form.endsWith(surface) || form.length <= surface.length + 1) continue
            const baseForm = form.slice(0, -surface.length)
            for (const base of candidateVariants(
                analyzeStem(baseForm, context, depth + 1, nextTrail),
                baseForm,
                4,
            )) {
                candidates.push({
                    kind: 'suffix',
                    score: base.score + 40 + surface.length,
                    components: [...base.components, entryComponent(suffix, 'suffix', suffix.label)],
                    notesZh: unique([...base.notesZh, `${suffix.label} 是后缀。`]),
                    summaryZh: [base.summaryZh, ...suffix.glossZh].filter(Boolean).join(' + '),
                    summaryEn: [base.summaryEn, ...suffix.glossEn].filter(Boolean).join(' + '),
                })
            }
        }

        return bestCandidates(candidates, STEM_CANDIDATE_LIMIT)
    }

    function replaceLastVowel(form) {
        for (let index = form.length - 1; index >= 0; index -= 1) {
            const replacement = PERFECTIVE_FROM_IMPERFECTIVE[form[index]]
            if (replacement) {
                return {
                    base: `${form.slice(0, index)}${replacement}${form.slice(index + 1)}`,
                    from: replacement,
                    to: form[index],
                }
            }
        }
        return null
    }

    function endingComponent(lexicon, ending, role, fallbackZh, fallbackEn) {
        const key = `-${ending}`
        const entry = lexicon.get(key)
        return entry
            ? entryComponent(entry, role, key)
            : grammarComponent(key, role, key, fallbackZh, fallbackEn)
    }

    // Seniva English (2026), pp. 23–25. Parse the written expression without
    // evaluating arbitrary arithmetic or losing precision in a numeric label.
    function parseNumeralStem(stem) {
        if (!stem || stem.length % 2) return null
        const roots = stem.match(/../g)
        let index = 0
        let implicitOne = false

        function readDigits() {
            let digits = ''
            while (Object.hasOwn(NUMERAL_DIGITS, roots[index])) {
                digits += NUMERAL_DIGITS[roots[index]]
                index += 1
            }
            return digits
        }

        function readSign() {
            if (roots[index] !== 'hi') return ''
            index += 1
            return '-'
        }

        function readOperand() {
            const sign = readSign()
            let digits = readDigits()
            if (!digits && roots[index] === 'to') {
                digits = '1'
                implicitOne = true
            }
            if (!digits) return null
            if (roots[index] === 'vi') {
                index += 1
                const fraction = readDigits()
                if (!fraction) return null
                digits += `.${fraction}`
            }
            const mantissa = `${sign}${digits}`
            if (roots[index] !== 'to') {
                return { expression: mantissa, value: digits.includes('?') ? null : mantissa }
            }
            index += 1
            const exponentSign = readSign()
            const exponent = readDigits()
            if (!exponent) return null
            const expression = `${mantissa}×10^${exponentSign}${exponent}`
            // Expand short integer powers for display, while retaining the
            // exact expression for large, negative, or unspecified exponents.
            const value = !exponentSign && /^\d+$/.test(digits) && /^\d{1,2}$/.test(exponent)
                && Number(exponent) <= 32
                ? `${sign}${digits}${'0'.repeat(Number(exponent))}` : null
            return { expression, value }
        }

        let first
        if (roots[0] === 'se') {
            first = { expression: '1', value: '1' }
            implicitOne = true
        } else {
            first = readOperand()
        }
        if (!first) return null
        let { expression, value } = first
        while (index < roots.length) {
            const operator = roots[index]
            if (!BINARY_NUMERAL_OPERATORS.has(operator)) return null
            index += 1
            const operand = readOperand()
            if (!operand) return null
            expression += NUMERAL_OPERATORS[operator][0] + operand.expression
            value = null
        }
        return { roots, expression, value, implicitOne }
    }

    function analyzeNumeral(rawForm, lexicon) {
        const form = normalizeWord(rawForm)
        const operatorRoot = form.startsWith('-') && form.endsWith('-') ? form.slice(1, -1) : ''
        if (Object.hasOwn(NUMERAL_OPERATORS, operatorRoot)) {
            const [expression, zh, en] = NUMERAL_OPERATORS[operatorRoot]
            const lookup = lexicon?.has(operatorRoot) ? operatorRoot : null
            return {
                kind: 'numeral', score: 1000,
                components: [grammarComponent(form, 'numeral-operator', lookup, zh, en)],
                numeral: { usage: 'operator', expression, value: null },
                summaryZh: `${zh} ${expression}`,
                summaryEn: `${en} ${expression}`,
            }
        }
        const ending = form.match(/n[eoai]?$/)?.[0]
        const markedStem = form.endsWith('-')
        if (!ending && !markedStem) return null
        const stem = form.slice(0, -(ending?.length || 1))
        const parsed = parseNumeralStem(stem)
        if (!parsed) return null
        const { roots, expression, value, implicitOne } = parsed
        const [usage, meaningZh, meaningEn] = markedStem
            ? ['stem', '数词词干', 'numeral stem'] : NUMERAL_ENDINGS[ending]
        const components = roots.map(root => {
            const lookup = lexicon?.has(root) ? root : null
            const operator = NUMERAL_OPERATORS[root]
            if (operator) return grammarComponent(root, 'numeral-operator', lookup, operator[1], operator[2])
            const digit = NUMERAL_DIGITS[root]
            return grammarComponent(root, 'root', lookup, digit === '?' ? '某数' : digit, digit === '?' ? 'some' : digit)
        })
        if (ending) {
            components.push(grammarComponent(`-${ending}`, 'numeral-ending', null, meaningZh, meaningEn))
        }
        const displayZh = value ?? (/^\d+\?$/.test(expression) ? `${expression.slice(0, -1)}0多` : expression)
        const notesZh = []
        if (implicitOne) notesZh.push('省略的分子或系数按 1 分析。')
        if (expression.includes('?')) notesZh.push('mo 表示未指定的数位。')
        return {
            kind: 'numeral',
            score: 1000,
            components,
            numeral: { usage, expression, value },
            notesZh,
            summaryZh: usage === 'number-name' ? `${displayZh}号（编号或数字名称）` : `${meaningZh} ${displayZh}`,
            summaryEn: `${meaningEn}: ${value ?? expression}`,
        }
    }

    function normalizeHanivako(value) {
        return String(value || '').replace(/\s+/g, '')
    }

    function isAffixEntry(entry) {
        return entry.key.startsWith('-') || entry.key.endsWith('-')
    }

    function romanSurface(entry, nextEntry, onlyToken) {
        if (isAffixEntry(entry)) return entry.key.replace(/-/g, '')
        const nextKey = nextEntry?.key || ''
        const needsBareNounStem = !onlyToken
            && hasPartOfSpeech(entry, 'Noun')
            && /[eao]$/.test(entry.key)
            && nextKey.startsWith('-')
            && nextKey !== '-n'
        return needsBareNounStem ? entry.key.slice(0, -1) : entry.key
    }

    function latinFromHanivakoPath(path, lexicon) {
        const segments = [[]]
        for (const entry of path) {
            if (entry.key === '-i-') {
                segments.push([])
            } else {
                segments[segments.length - 1].push(entry)
            }
        }

        return segments.map((segment, segmentIndex) => {
            const hanivako = segment.map(entry => normalizeHanivako(entry.hanivako)).join('')
            const attested = [...lexicon.values()]
                .filter(entry => !isAffixEntry(entry)
                    && normalizeHanivako(entry.hanivako) === hanivako)
                .sort((left, right) => right.key.length - left.key.length)[0]
            let latin = attested
                ? attested.key
                : segment.map((entry, index) => romanSurface(
                    entry,
                    segment[index + 1],
                    segment.length === 1,
                )).join('')
            const hasFollowingSegment = segmentIndex < segments.length - 1
            if (hasFollowingSegment && hasPartOfSpeech(attested, 'Noun') && /[eao]$/.test(latin)) {
                latin = latin.slice(0, -1)
            }
            return `${latin}${hasFollowingSegment ? 'i' : ''}`
        }).join('')
    }

    function isRestrictedShortEntry(entry) {
        return Boolean(entry.restrictedEndingBase)
            || /^[a-z]$/i.test(entry.key.replace(/-/g, ''))
    }

    function isAllowedHanivakoPath(path) {
        return path.every((entry, index) => {
            if (['-i', '-e', '-a', '-o', '-u', '-n', '-un'].includes(entry.key)
                && index < path.length - 1) return false
            if (!RESTRICTED_SINGLE_LETTER_AFFIXES.has(entry.key)) return true
            const previousIsSingle = index > 0 && isRestrictedShortEntry(path[index - 1])
            const nextIsSingle = index + 1 < path.length && isRestrictedShortEntry(path[index + 1])
            return entry.key === '-i-'
                ? !previousIsSingle && !nextIsSingle
                : !previousIsSingle
        })
    }

    function hanivakoPathComponents(path) {
        return path.map((entry, index) => {
            const key = entry.key
            if (key === '-i-') return entryComponent(entry, 'linker')
            if (key.endsWith('-') && !key.startsWith('-')) {
                return entryComponent(entry, 'prefix')
            }
            if (key.startsWith('-') && key.endsWith('-')) {
                return entryComponent(entry, 'suffix')
            }
            if (key === '-e' || key === '-a' || key === '-o') {
                return entryComponent(entry, 'noun-ending')
            }
            if (key === '-u') return entryComponent(entry, 'adverb-ending')
            if (key === '-i') return entryComponent(entry, 'gerund-ending')
            if (key === '-n') return entryComponent(entry, 'general-ending')

            const nextEntry = path[index + 1]
            const nounStem = hasPartOfSpeech(entry, 'Noun')
                && /[eao]$/.test(key)
                && nextEntry?.key.startsWith('-')
                && nextEntry.key !== '-n'
            return entryComponent(
                entry,
                nounStem ? 'noun-stem' : 'root',
                nounStem ? key.slice(0, -1) : entry.label,
            )
        })
    }

    function directHanivakoCandidate(path, markedInput, lexicon, latin, properNoun) {
        const components = hanivakoPathComponents(path)
        const candidate = { components }
        const contentComponents = components.filter(component => component.role !== 'linker')
        const fitenka = candidateFitenka(candidate, lexicon, normalizeWord(latin))
        return {
            kind: 'hanivako-direct',
            components,
            notesZh: [],
            summaryZh: contentComponents
                .map(component => component.glossZh?.filter(Boolean).join('、'))
                .filter(Boolean)
                .join(' + '),
            summaryEn: contentComponents
                .map(component => component.glossEn?.filter(Boolean).join('; '))
                .filter(Boolean)
                .join(' + '),
            // Preserve the searched Hanivako exactly instead of regenerating
            // it from a Latin hypothesis.
            hanivako: markedInput,
            fitenka: properNoun && fitenka && !fitenka.startsWith('·')
                ? `·_${fitenka}`
                : fitenka,
        }
    }

    function fromHanivako(rawValue, entries) {
        const markedInput = normalizeHanivako(rawValue)
        if (!markedInput) return null
        const properNoun = markedInput.startsWith('・')
        const input = properNoun ? markedInput.slice(1) : markedInput
        if (!input) return null
        // 矣 marks a consonant with no following vowel.  It must disappear
        // when a vowel-bearing grammatical marker follows it.
        if (/矣[之兮也乎然]/u.test(input)) return null
        const lexicon = entries instanceof Map ? entries : makeLexicon(entries)
        const hanivakoEntries = [...lexicon.values()].filter(entry => entry.hanivako)
        const directEntries = hanivakoEntries
            .filter(entry => normalizeHanivako(entry.hanivako) === input)
            .sort((left, right) => Number(isAffixEntry(left)) - Number(isAffixEntry(right)))
        if (directEntries.length) {
            return {
                input: markedInput,
                latin: markProperLatin(directEntries[0].key, properNoun),
                parts: [directEntries[0].key],
                exact: true,
            }
        }

        const tokenIndex = new Map()
        const tokenSignatures = new Set()
        for (const entry of hanivakoEntries) {
            const hanivako = normalizeHanivako(entry.hanivako)
            const variants = [
                { hanivako, requiresContinuation: false },
                ...(hanivako.endsWith('矣')
                    ? [{ hanivako: hanivako.slice(0, -1), requiresContinuation: true }]
                    : []),
            ]
            for (const variant of variants) {
                const signature = `${variant.hanivako}|${entry.key}|${variant.requiresContinuation}`
                if (!variant.hanivako || tokenSignatures.has(signature)) continue
                tokenSignatures.add(signature)
                const initial = variant.hanivako[0]
                const tokens = tokenIndex.get(initial) || []
                tokens.push({ entry, ...variant })
                tokenIndex.set(initial, tokens)
            }
        }

        const paths = Array.from({ length: input.length + 1 }, () => [])
        paths[0].push({ entries: [], score: 0 })
        for (let index = 0; index < input.length; index += 1) {
            const currentPaths = paths[index]
                .sort((left, right) => right.score - left.score)
                .slice(0, 60)
            if (!currentPaths.length) continue
            for (const token of tokenIndex.get(input[index]) || []) {
                if (!input.startsWith(token.hanivako, index)) continue
                const nextIndex = index + token.hanivako.length
                if (token.requiresContinuation && nextIndex >= input.length) continue
                for (const path of currentPaths) {
                    paths[nextIndex].push({
                        entries: [...path.entries, token.entry],
                        score: path.score
                            + token.hanivako.length * 20
                            + (token.hanivako.length > 1 ? 15 : 0)
                            + (isAffixEntry(token.entry) ? 8 : 0)
                            + (token.entry.key === '-i-' ? 5 : 0),
                    })
                }
            }
        }

        const assembled = new Map()
        for (const path of paths[input.length]
            .sort((left, right) => right.score - left.score)
            .slice(0, 80)) {
            if (!isAllowedHanivakoPath(path.entries)) continue
            const latin = latinFromHanivakoPath(path.entries, lexicon)
            const signature = `${latin}|${path.entries.map(entry => entry.key).join('|')}`
            const previous = assembled.get(signature)
            if (!latin || (previous && previous.score >= path.score)) continue
            assembled.set(signature, { latin, path: path.entries, score: path.score })
        }

        const evaluated = [...assembled.values()]
            .map(item => {
                const linkerScore = item.path.reduce((score, entry, index) => {
                    if (entry.key === '-i-' && index > 0 && index < item.path.length - 1) return score + 20
                    if (entry.key === '-i' && index < item.path.length - 1) return score - 20
                    return score
                }, 0)
                const structureScore = item.path.reduce((score, entry) => (
                    score + (isAffixEntry(entry) ? 12 : 2)
                ), 0)
                return {
                    ...item,
                    score: item.score + linkerScore + structureScore,
                }
            })
            .sort((left, right) => right.score - left.score)
        if (!evaluated.length) return null
        const best = evaluated[0]
        const latin = markProperLatin(best.latin, properNoun)
        return {
            input: markedInput,
            latin,
            parts: best.path.map(entry => entry.key),
            exact: Boolean(lexicon.get(best.latin)),
            candidate: directHanivakoCandidate(best.path, markedInput, lexicon, latin, properNoun),
        }
    }

    function fitenkaEntryForms(entry) {
        const forms = []
        for (const rawForm of entry.fitenka || []) {
            const form = normalizeFitenka(rawForm)
            if (!form || form.includes('_') || form.includes('-')) continue
            forms.push({ form: stripFitenkaNoVowel(form), entry, stem: false, score: 80 })
            if (hasPartOfSpeech(entry, 'Noun') && /[eao]$/.test(entry.key)) {
                forms.push({
                    form: nounStemFitenka({ ...entry, fitenka: [form] }),
                    entry,
                    stem: true,
                    score: 70,
                })
            }
        }
        return forms.filter(item => item.form)
    }

    function shiftedImperfective(form) {
        const inverse = { e: 'i', a: 'e', o: 'a', u: 'o', i: 'u' }
        for (let index = form.length - 1; index >= 0; index -= 1) {
            if (inverse[form[index]]) {
                return `${form.slice(0, index)}${inverse[form[index]]}${form.slice(index + 1)}`
            }
        }
        return ''
    }

    function fitenkaAffixRepresentations(lexicon, type) {
        const representations = []
        for (const entry of lexicon.values()) {
            const isPrefix = entry.key.endsWith('-') && !entry.key.startsWith('-')
            const isSuffix = entry.key.startsWith('-') && entry.key.endsWith('-')
            if ((type === 'prefix' && !isPrefix) || (type === 'suffix' && !isSuffix)) continue
            if (entry.key === '-i-') continue
            const values = [...entry.fitenka]
            if (type === 'prefix' && FITENKA_DEFAULT_PREFIXES[entry.key]) {
                values.unshift(FITENKA_DEFAULT_PREFIXES[entry.key])
            }
            for (const value of unique(values.map(normalizeFitenka))) {
                if (!value || value.includes('_') || value.includes('-')) continue
                representations.push({ value, entry })
            }
        }
        if (type === 'suffix' && lexicon.has('-un')) {
            representations.push({ value: 'u`n', entry: lexicon.get('-un') })
        }
        return representations.sort((left, right) => right.value.length - left.value.length)
    }

    function consumeFitenkaPrefixes(value, representations, depth) {
        const results = [{ rest: value, entries: [], score: 0 }]
        if (depth >= 3) return results
        for (const representation of representations) {
            if (!value.startsWith(representation.value)) continue
            const rest = value.slice(representation.value.length)
            if (!rest) continue
            for (const next of consumeFitenkaPrefixes(rest, representations, depth + 1)) {
                results.push({
                    rest: next.rest,
                    entries: [representation.entry, ...next.entries],
                    score: next.score + 20,
                })
            }
        }
        return results
    }

    function consumeFitenkaSuffixes(value, representations, depth) {
        const results = [{ rest: value, entries: [], score: 0 }]
        if (depth >= 3) return results
        for (const representation of representations) {
            if (!value.endsWith(representation.value)) continue
            const rest = value.slice(0, -representation.value.length)
            if (!rest) continue
            for (const next of consumeFitenkaSuffixes(rest, representations, depth + 1)) {
                results.push({
                    rest: next.rest,
                    entries: [...next.entries, representation.entry],
                    score: next.score + 20,
                })
            }
        }
        return results
    }

    function decodeFitenkaUnit(rawUnit, continuation, lexicon, rootForms, prefixForms, suffixForms) {
        let unit = stripFitenkaNoVowel(rawUnit)
        let linker = false
        if (continuation && unit.endsWith('i')) {
            unit = unit.slice(0, -1)
            linker = true
        }
        const attestedForms = new Set()
        for (const entry of lexicon.values()) {
            if (!entry.fitenka.some(value => stripFitenkaNoVowel(value) === unit)) continue
            attestedForms.add(entry.key)
            if (hasPartOfSpeech(entry, 'Noun') && /[eao]$/.test(entry.key)) {
                attestedForms.add(entry.key.slice(0, -1))
            }
        }
        const endingOptions = [{ unit, ending: '', score: 0 }]
        const last = unit.slice(-1)
        if ('eaou'.includes(last)) {
            endingOptions.push({ unit: unit.slice(0, -1), ending: last, score: 8 })
        }
        const results = []

        for (const endingOption of endingOptions) {
            const alternating = endingOption.unit.startsWith('|')
            const unitVariants = alternating
                ? [endingOption.unit, endingOption.unit.slice(1)]
                : [endingOption.unit]
            for (const unitVariant of unitVariants) {
                for (const prefixPath of consumeFitenkaPrefixes(unitVariant, prefixForms, 0)) {
                    for (const suffixPath of consumeFitenkaSuffixes(prefixPath.rest, suffixForms, 0)) {
                        for (const root of rootForms) {
                            if (root.form !== suffixPath.rest) continue
                            let base = root.stem
                                ? root.entry.key.slice(0, -1)
                                : root.entry.key
                            if (continuation && /[eao]$/.test(base)) base = base.slice(0, -1)
                            if (endingOption.ending && /[eao]$/.test(base)) base = base.slice(0, -1)
                            if (suffixPath.entries.length && /[eao]$/.test(base)) base = base.slice(0, -1)
                            if (alternating && unitVariant === endingOption.unit.slice(1)) {
                                base = shiftedImperfective(base)
                                if (!base) continue
                            }
                            const prefixes = prefixPath.entries
                                .map(entry => entry.key.replace(/-/g, ''))
                                .join('')
                            const suffixes = suffixPath.entries
                                .map(entry => entry.key.replace(/-/g, ''))
                                .join('')
                            // A following vowel-initial affix (the compound
                            // linker -i- here) attaches to the consonant-final
                            // stem.  Do not restore an omitted noun ending
                            // between the stem/derivational suffix and linker.
                            const inferredEndings = linker
                                ? ['']
                                : endingOption.ending
                                    ? [endingOption.ending]
                                    : suffixPath.entries.length ? ['', 'e', 'a', 'o'] : ['']
                            for (const ending of inferredEndings) {
                                const latin = `${prefixes}${base}${suffixes}${ending}`
                                const rootRole = root.stem ? 'noun-stem' : 'root'
                                const components = [
                                    ...prefixPath.entries.map(entry => entryComponent(entry, 'prefix')),
                                    entryComponent(root.entry, rootRole, rootRole === 'noun-stem'
                                        ? root.entry.key.slice(0, -1)
                                        : root.entry.label),
                                    ...suffixPath.entries.map(entry => entryComponent(entry, 'suffix')),
                                ]
                                if (ending) {
                                    const role = ending === 'u'
                                        ? 'adverb-ending'
                                        : ending === 'i' ? 'gerund-ending' : 'noun-ending'
                                    components.push(endingComponent(
                                        lexicon,
                                        ending,
                                        role,
                                        '词尾',
                                        'ending',
                                    ))
                                }
                                results.push({
                                    latin,
                                    linker,
                                    components,
                                    score: root.score
                                        + prefixPath.score
                                        + suffixPath.score
                                        + endingOption.score
                                        + (lexicon.has(latin) ? 100 : 0)
                                        + (attestedForms.has(latin) ? 150 : 0)
                                        + (alternating ? 15 : 0),
                                })
                            }
                        }
                    }
                }
            }
        }
        const seen = new Set()
        return results
            .sort((left, right) => right.score - left.score)
            .filter(item => {
                if (!item.latin || seen.has(item.latin)) return false
                seen.add(item.latin)
                return true
            })
            .slice(0, 40)
    }

    function decodeFitenkaWord(notation, lexicon) {
        const rootForms = [...lexicon.values()]
            .filter(entry => !isAffixEntry(entry))
            .flatMap(fitenkaEntryForms)
        const prefixForms = fitenkaAffixRepresentations(lexicon, 'prefix')
        const suffixForms = fitenkaAffixRepresentations(lexicon, 'suffix')
        const rawUnits = notation.split('_').filter(Boolean)
        const generalNoun = rawUnits[rawUnits.length - 1] === 'N'
        if (generalNoun) rawUnits.pop()
        if (!rawUnits.length) return []

        let paths = [{ latin: '', components: [], score: 0 }]
        rawUnits.forEach((unit, index) => {
            if (unit === '.') return
            const continuation = index < rawUnits.length - 1
            const unitCandidates = decodeFitenkaUnit(
                unit,
                continuation,
                lexicon,
                rootForms,
                prefixForms,
                suffixForms,
            )
            const nextPaths = []
            for (const path of paths) {
                for (const candidate of unitCandidates) {
                    // A compound boundary is explicit in Fitenka: every
                    // non-final root unit carries the linker i.  Never invent
                    // -i- merely because two encoded characters are adjacent.
                    if (continuation && !candidate.linker) continue
                    const linkerComponent = path.components.length
                        ? [grammarComponent('-i-', 'linker', '-i-', '连接复合词', 'compound linker')]
                        : []
                    nextPaths.push({
                        latin: `${path.latin}${path.latin ? 'i' : ''}${candidate.latin}`,
                        components: [
                            ...path.components,
                            ...linkerComponent,
                            ...candidate.components,
                        ],
                        score: path.score + candidate.score + (candidate.linker ? 20 : 0),
                    })
                }
            }
            paths = nextPaths
                .sort((left, right) => right.score - left.score)
                .slice(0, 120)
        })
        if (generalNoun) {
            paths = paths.map(path => ({
                ...path,
                latin: `${path.latin}n`,
                components: [
                    ...path.components,
                    endingComponent(lexicon, 'n', 'general-ending', '一般名词标志', 'general noun ending'),
                ],
            }))
        }
        return paths
    }

    function directFitenkaCandidate(path, notation, properNoun) {
        const candidate = { components: path.components }
        const hanivako = candidateHanivako(candidate)
        const contentComponents = path.components.filter(component => component.role !== 'linker')
        return {
            kind: 'fitenka-direct',
            score: path.score,
            components: path.components,
            notesZh: [],
            summaryZh: contentComponents
                .map(component => component.glossZh?.filter(Boolean).join('、'))
                .filter(Boolean)
                .join(' + '),
            summaryEn: contentComponents
                .map(component => component.glossEn?.filter(Boolean).join('; '))
                .filter(Boolean)
                .join(' + '),
            hanivako: properNoun && hanivako && !hanivako.startsWith('・')
                ? `・${hanivako}`
                : hanivako,
            // Preserve the searched Fitenka exactly.  The direct structural
            // analysis must never regenerate it through a Latin hypothesis.
            fitenka: notation,
        }
    }

    function fromFitenka(rawValue, entries) {
        const markedInput = normalizeFitenka(rawValue)
        if (!markedInput) return null
        const properNoun = markedInput.startsWith('·')
        const input = properNoun ? markedInput.slice(1).replace(/^_+/, '') : markedInput
        if (!input) return null
        const lexicon = entries instanceof Map ? entries : makeLexicon(entries)
        const directEntries = [...lexicon.values()]
            .filter(entry => entry.fitenka.some(value => normalizeFitenka(value) === input))
            .sort((left, right) => Number(isAffixEntry(left)) - Number(isAffixEntry(right)))
        if (directEntries.length) {
            return {
                input: markedInput,
                notation: markedInput,
                latin: markProperLatin(directEntries[0].key, properNoun),
                exact: true,
            }
        }

        const adjacentUnits = input.split('_').filter(Boolean)
        const unclearBoundary = adjacentUnits.length > 1
            && adjacentUnits.slice(0, -1).some(unit => !stripFitenkaNoVowel(unit).endsWith('i'))
        if (unclearBoundary) {
            const unitResults = adjacentUnits.map(unit => decodeFitenkaWord(unit, lexicon)[0] || null)
            if (unitResults.every(Boolean)) {
                return {
                    input: markedInput,
                    notation: markedInput,
                    latin: unitResults.map(item => item.latin).join(' '),
                    units: unitResults.map((item, index) => ({
                        notation: adjacentUnits[index],
                        latin: item.latin,
                    })),
                    segmented: true,
                    exact: false,
                }
            }
        }

        const wordParts = input.split('-')
        let paths = [{ latin: '', components: [], score: 0 }]
        for (const wordPart of wordParts) {
            const decoded = decodeFitenkaWord(wordPart, lexicon)
            const nextPaths = []
            for (const path of paths) {
                for (const item of decoded) {
                    nextPaths.push({
                        latin: `${path.latin}${path.latin ? '-' : ''}${item.latin}`,
                        components: [
                            ...path.components,
                            ...(path.components.length
                                ? [grammarComponent('-', 'hyphen', null, '', '')]
                                : []),
                            ...item.components,
                        ],
                        score: path.score + item.score,
                    })
                }
            }
            paths = nextPaths.sort((left, right) => right.score - left.score).slice(0, 160)
        }

        const evaluated = paths
            .map(path => ({
                ...path,
                score: path.score + (lexicon.has(path.latin) ? 1000 : 0),
            }))
            .filter(item => item.components.length)
            .sort((left, right) => right.score - left.score)
        if (!evaluated.length) return null
        const best = evaluated[0]
        return {
            input: markedInput,
            notation: markedInput,
            latin: markProperLatin(best.latin, properNoun),
            exact: Boolean(lexicon.get(best.latin)),
            candidate: directFitenkaCandidate(best, markedInput, properNoun),
        }
    }

    function parseFitenkaNam(text) {
        const tokenToGlyph = new Map()
        const glyphToToken = new Map()
        for (const line of String(text || '').split(/\r?\n/)) {
            const match = line.trim().match(/^0x([0-9A-Fa-f]+)\s+(.+)$/)
            if (!match) continue
            const glyph = String.fromCodePoint(Number.parseInt(match[1], 16))
            const token = match[2].trim()
            if (!token || tokenToGlyph.has(token)) continue
            tokenToGlyph.set(token, glyph)
            glyphToToken.set(glyph, token)
        }
        return { tokenToGlyph, glyphToToken }
    }

    function fitenkaGlyphsToNotation(value, glyphToToken) {
        const tokens = []
        for (const glyph of String(value || '').replace(/\s+/g, '')) {
            const token = glyphToToken.get(glyph)
            if (!token) return ''
            tokens.push(token)
        }
        if (!tokens.length) return ''
        let notation = ''
        for (const token of tokens) {
            if (token === '-') {
                notation = notation.replace(/_+$/, '') + '-'
            } else if (token === '.' && notation && !notation.endsWith('-')) {
                notation = notation.replace(/_+$/, '') + '.'
            } else {
                notation += notation && !notation.endsWith('-') ? `_${token}` : token
            }
        }
        return normalizeFitenka(notation)
    }

    function fitenkaNotationUnits(value, tokenToGlyph) {
        const normalized = normalizeFitenka(value)
        if (!normalized) return []
        const tokens = []
        for (const hyphenPart of normalized.split(/(-)/)) {
            if (!hyphenPart) continue
            if (hyphenPart === '-') {
                tokens.push('-')
                continue
            }
            for (const unit of hyphenPart.split('_').filter(Boolean)) {
                if (tokenToGlyph.has(unit)) {
                    tokens.push(unit)
                } else if (unit !== "'" && unit.endsWith("'")) {
                    tokens.push(unit.slice(0, -1), "'")
                } else if (unit !== '...' && unit.endsWith('.')) {
                    tokens.push(unit.slice(0, -1), '.')
                } else {
                    tokens.push(unit)
                }
            }
        }
        return tokens.filter(Boolean).map(token => ({
            notation: token,
            glyph: tokenToGlyph.get(token) || '',
            encoded: tokenToGlyph.has(token),
        }))
    }

    function fitenkaNotationToGlyphs(value, tokenToGlyph) {
        const units = fitenkaNotationUnits(value, tokenToGlyph)
        if (!units.length || units.some(unit => !unit.encoded)) return ''
        return units.map(unit => unit.glyph).join('')
    }

    function analyze(rawWord, entries) {
        const input = String(rawWord || '').trim()
        const normalized = normalizeWord(input)
        const properNoun = Boolean(input && input[0] !== input[0].toLocaleLowerCase('en-US'))
        const lexicon = entries instanceof Map ? entries : makeLexicon(entries)
        const context = makeAnalysisContext(lexicon)
        const exact = lexicon.get(normalized) || null
        const result = {
            input,
            normalized,
            valid: Boolean(normalized && LATIN_WORD.test(input)),
            exact,
            properNoun,
            candidates: [],
        }
        if (!result.valid) return result

        const candidates = []
        const numeral = analyzeNumeral(normalized, lexicon)
        if (numeral) candidates.push(numeral)
        const stemCandidates = analyzeStem(normalized, context, 0, new Set())
        candidates.push(...stemCandidates.filter(candidate => candidate.components.length > 1))

        if (normalized.includes('-')) {
            const parts = normalized.split('-').filter(Boolean)
            const partEntries = parts.map(part => lexicon.get(part))
            if (parts.length > 1 && partEntries.every(Boolean)) {
                const components = []
                partEntries.forEach((entry, index) => {
                    if (index) components.push(grammarComponent('-', 'hyphen', null, '保留词尾的复合连接号', 'hyphen compound'))
                    components.push(entryComponent(entry, 'root'))
                })
                candidates.push({
                    kind: 'hyphen-compound',
                    score: 120,
                    components,
                    notesZh: ['连字符复合词保留各组成词的词尾。'],
                    summaryZh: partEntries.map(entry => entry.glossZh.join('、')).join(' + '),
                    summaryEn: partEntries.map(entry => entry.glossEn.join('; ')).filter(Boolean).join(' + '),
                })
            }
        }

        const last = normalized.slice(-1)

        if (normalized.endsWith('un') && normalized.length > 3) {
            const stem = normalized.slice(0, -2)
            const possibleBases = [stem, `${stem}e`, `${stem}a`, `${stem}o`]
            for (const baseForm of unique(possibleBases)) {
                const base = lexicon.get(baseForm)
                if (!base) continue
                candidates.push({
                    kind: 'prepositional',
                    score: 108,
                    components: [
                        entryComponent(base, 'base'),
                        endingComponent(lexicon, 'un', 'suffix', '介词词尾', 'prepositional ending'),
                    ],
                    notesZh: [`在 ${base.label} 的词干后加 -un，构成介词。`],
                    summaryZh: `${base.glossZh.join('、')}（介词）`,
                    summaryEn: base.glossEn.length
                        ? `${base.glossEn.join('; ')} (preposition)`
                        : '',
                })
            }
        }

        if (last === 'u' && normalized.length > 2) {
            const possibleBases = [normalized.slice(0, -1)]
            for (const ending of ['e', 'a', 'o']) {
                possibleBases.push(`${normalized.slice(0, -1)}${ending}`)
            }
            for (const baseForm of unique(possibleBases)) {
                const base = lexicon.get(baseForm)
                if (!base) continue
                const changedEnding = baseForm.length === normalized.length
                candidates.push({
                    kind: 'adverb',
                    score: 110 + (hasPartOfSpeech(base, 'Noun') ? 5 : 0),
                    components: [
                        entryComponent(base, 'base'),
                        endingComponent(lexicon, 'u', 'adverb-ending', '副词词尾', 'adverbial ending'),
                    ],
                    notesZh: [changedEnding
                        ? `把 ${base.label} 的词尾 -${baseForm.slice(-1)} 改为 -u，构成副词。`
                        : `在 ${base.label} 后加 -u，构成副词。`],
                    summaryZh: `以“${base.glossZh.join('、')}”的方式或时间`,
                    summaryEn: base.glossEn.length
                        ? `in the manner or time of “${base.glossEn.join('; ')}”`
                        : '',
                })
            }
        }

        if (last === 'n' && normalized.length > 2) {
            const base = lexicon.get(normalized.slice(0, -1))
            if (base && hasPartOfSpeech(base, 'Noun')) {
                candidates.push({
                    kind: 'general-noun',
                    score: 105,
                    components: [
                        entryComponent(base, 'base'),
                        endingComponent(lexicon, 'n', 'general-ending', '一般名词标志', 'general noun ending'),
                    ],
                    notesZh: [`在 ${base.label} 后加 -n，由特指名词变为一般名词。`],
                    summaryZh: `${base.glossZh.join('、')}（一般）`,
                    summaryEn: base.glossEn.length
                        ? `${base.glossEn.join('; ')} (general noun)`
                        : '',
                })
            }
        }

        if (last === 'i' && normalized.length > 2) {
            const base = lexicon.get(normalized.slice(0, -1))
            if (base && hasPartOfSpeech(base, 'Verb')) {
                candidates.push({
                    kind: 'gerund',
                    score: 105,
                    components: [
                        entryComponent(base, 'base'),
                        endingComponent(lexicon, 'i', 'gerund-ending', '动名词词尾', 'gerund ending'),
                    ],
                    notesZh: [`在动词 ${base.label} 后加 -i，构成动名词。`],
                    summaryZh: `${base.glossZh.join('、')}（动名词）`,
                    summaryEn: base.glossEn.length
                        ? `${base.glossEn.join('; ')} (gerund)`
                        : '',
                })
            }
        }

        const aspect = replaceLastVowel(normalized)
        if (aspect) {
            const base = lexicon.get(aspect.base)
            if (base && hasPartOfSpeech(base, 'Verb')) {
                candidates.push({
                    kind: 'imperfective',
                    score: 115,
                    components: [
                        entryComponent(base, 'base'),
                        grammarComponent(
                            `${aspect.from}→${aspect.to}`,
                            'simulfix',
                            null,
                            '元音循环变换（未完成体）',
                            'cyclic vowel shift (imperfective)',
                        ),
                    ],
                    notesZh: [`把 ${base.label} 最后一个元音 ${aspect.from} 按 i→u→o→a→e→i 循环变为 ${aspect.to}，构成未完成体。`],
                    summaryZh: `${base.glossZh.join('、')}（未完成体）`,
                    summaryEn: base.glossEn.length
                        ? `${base.glossEn.join('; ')} (imperfective)`
                        : '',
                })
            }
        }

        result.candidates = rankFinalCandidates(candidates, 3).map(candidate => {
            const hanivako = candidateHanivako(candidate)
            const fitenka = candidateFitenka(candidate, lexicon, normalized)
            return {
                ...candidate,
                hanivako: properNoun && hanivako && !hanivako.startsWith('・')
                    ? `・${hanivako}`
                    : hanivako,
                fitenka: properNoun && fitenka && !fitenka.startsWith('·')
                    ? `·_${fitenka}`
                    : fitenka,
            }
        })
        return result
    }

    return {
        analyze,
        analyzeNumeral,
        candidateFitenka,
        candidateHanivako,
        fitenkaGlyphsToNotation,
        fitenkaNotationUnits,
        fitenkaNotationToGlyphs,
        fromFitenka,
        fromHanivako,
        makeLexicon,
        normalizeFitenka,
        normalizeHanivako,
        normalizeWord,
        parseFitenkaNam,
        phoneticFitenka,
        phoneticFitenkaToLatin,
        phoneticHanivako,
        phoneticHanivakoToLatin,
    }
})
