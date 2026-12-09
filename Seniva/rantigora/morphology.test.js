const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const SenivaMorphology = require('./morphology.js')
const {
    analyze,
    fitenkaGlyphsToNotation,
    fitenkaNotationUnits,
    fitenkaNotationToGlyphs,
    phoneticFitenka,
    phoneticFitenkaToLatin,
    phoneticHanivako,
    phoneticHanivakoToLatin,
    fromFitenka,
    fromHanivako,
    parseFitenkaNam,
} = SenivaMorphology

const entries = [
    { key: 'rav', label: 'rav', glossZh: ['圆', '旋转'], glossEn: ['rotate'], pos: ['动词 Verb'], hanivako: '圓', fitenka: 'rv' },
    { key: 'ploda', label: 'ploda', glossZh: ['园'], glossEn: ['garden, park'], pos: ['名词 Noun'], hanivako: '園', fitenka: "pl'd" },
    { key: '-i-', label: '-i-', glossZh: ['连接复合词'], glossEn: ['compound linker'], pos: ['词缀 Affix'], hanivako: '之' },
    { key: '-i', label: '-i', glossZh: ['动名词词尾'], glossEn: ['gerund ending'], pos: ['词缀 Affix'], hanivako: '之' },
    { key: 'be-', label: 'be-', glossZh: ['再'], glossEn: ['re-'], pos: ['词缀 Affix'], fitenka: 'be`' },
    { key: 'ku-', label: 'ku-', glossZh: ['开始'], glossEn: ['start to'], pos: ['词缀 Affix'], hanivako: '至', fitenka: 'k`' },
    { key: 'sof', label: 'sof', glossZh: ['生存'], glossEn: ['live'], pos: ['动词 Verb'], fitenka: 'sf' },
    { key: 'kusof', label: 'kusof', glossZh: ['生出'], glossEn: ['give birth to'], pos: ['动词 Verb'], fitenka: 'k`sf' },
    { key: 'bekusof', label: 'bekusof', glossZh: ['再生'], glossEn: ['be reborn'], pos: ['动词 Verb'], fitenka: 'be`k`sf' },
    { key: '-e', label: '-e', glossZh: ['名词词尾'], glossEn: ['noun ending'], pos: ['词缀 Affix'], hanivako: '兮' },
    { key: 'noco', label: 'noco', glossZh: ['夜'], glossEn: ['night'], pos: ['名词 Noun'], fitenka: 'nc' },
    { key: '-u', label: '-u', glossZh: ['副词词尾'], glossEn: ['adverbial ending'], pos: ['词缀 Affix'] },
    { key: 'z', label: 'z', glossZh: ['从'], glossEn: ['from'], pos: ['介词 Preposition'], hanivako: '自' },
    { key: 'zu-', label: 'zu-', glossZh: ['从，离'], glossEn: ['from, away'], pos: ['词缀 Affix'], hanivako: '自' },
    { key: 'h', label: 'h', glossZh: ['在'], glossEn: ['in'], pos: ['介词 Preposition'], hanivako: '在' },
    { key: 'hu', label: 'hu', glossZh: ['在'], glossEn: ['in'], pos: ['介词 Preposition'] },
    { key: 'vel', label: 'vel', glossZh: ['睡'], glossEn: ['sleep'], pos: ['动词 Verb'], fitenka: 'vl' },
    { key: 'bit', label: 'bit', glossZh: ['是；存在'], glossEn: ['be; exist'], pos: ['动词 Verb'], hanivako: '爲', fitenka: 'bt' },
    { key: 'kubit', label: 'kubit', glossZh: ['开始，成为'], glossEn: ['begin; become'], pos: ['动词 Verb'], hanivako: '至爲', fitenka: 'k`bt' },
    { key: 'rezova', label: 'rezova', glossZh: ['草原'], glossEn: ['grassland'], pos: ['名词 Noun'], hanivako: '草衆', fitenka: 'rz`v' },
    { key: 'reza', label: 'reza', glossZh: ['草'], glossEn: ['grass'], pos: ['名词 Noun'], hanivako: '草', fitenka: 'rz' },
    { key: '-ov-', label: '-ov-', glossZh: ['集合'], glossEn: ['mass group'], pos: ['词缀 Affix'], hanivako: '衆', fitenka: '`v' },
    { key: '-a', label: '-a', glossZh: ['名词词尾'], glossEn: ['noun ending'], pos: ['词缀 Affix'], hanivako: '也' },
    { key: '-n', label: '-n', glossZh: ['一般名词标志'], glossEn: ['general noun ending'], pos: ['词缀 Affix'] },
    { key: '-un', label: '-un', glossZh: ['介词词尾'], glossEn: ['prepositional ending'], pos: ['词缀 Affix'] },
    { key: 'gike', label: 'gike', glossZh: ['下'], glossEn: ['down'], pos: ['名词 Noun'], fitenka: 'gk' },
    { key: 'deve', label: 'deve', glossZh: ['神；偶像'], glossEn: ['god; idol'], pos: ['名词 Noun'], hanivako: '所拜', fitenka: '|dv' },
    { key: 'dav', label: 'dav', glossZh: ['崇拜'], glossEn: ['worship'], pos: ['动词 Verb'], hanivako: '拜' },
    { key: 'dere', label: 'dere', glossZh: ['树；木'], glossEn: ['tree; wood'], pos: ['名词 Noun'], hanivako: '木', fitenka: 'dr' },
    { key: 'duf', label: 'duf', glossZh: ['假装'], glossEn: ['pretend'], pos: ['动词 Verb'], hanivako: '僞矣', fitenka: 'df.' },
    { key: 'haf', label: 'haf', glossZh: ['说'], glossEn: ['say'], pos: ['动词 Verb'], hanivako: '言', fitenka: 'hf' },
    { key: 'fos', label: 'fos', glossZh: ['浸泡，淹没'], glossEn: ['soak, immerse'], pos: ['动词 Verb'], hanivako: '水矣', fitenka: 'fs.' },
    { key: 'fosa', label: 'fosa', glossZh: ['水体'], glossEn: ['water body'], pos: ['名词 Noun'], hanivako: '水也', fitenka: 'fsa' },
    { key: '-as-', label: '-as-', glossZh: ['富有……的，被……的'], glossEn: ['rich in'], pos: ['词缀 Affix'], hanivako: '焉', fitenka: '`s' },
    { key: 'fosase', label: 'fosase', glossZh: ['湿的'], glossEn: ['wet'], pos: ['名词 Noun'], hanivako: '水焉', fitenka: 'fs`s' },
    { key: 'buna', label: 'buna', glossZh: ['边缘，岸'], glossEn: ['edge, shore'], pos: ['名词 Noun'], hanivako: '邊也', fitenka: 'bna' },
    { key: 'kase', label: 'kase', glossZh: ['箱'], glossEn: ['box'], pos: ['名词 Noun'], fitenka: 'ks' },
    { key: 'veka', label: 'veka', glossZh: ['周'], glossEn: ['week'], pos: ['名词 Noun'], fitenka: 'vka' },
]

assert.equal(phoneticFitenka('Ingland', true), '·QIN_GLAND')
assert.equal(phoneticHanivako('Ingland', true), '・之無是其也無此矣')
assert.equal(phoneticFitenka('Giné-Bisáv', true), "·GI_NE'_-·BI_SAV'")
assert.equal(phoneticHanivako('Giné-Bisáv', true), '・是之無兮哉-・依之與也哉且矣')
assert.equal(phoneticFitenka('Enqals', true), '·QE_NqALS')
assert.equal(phoneticHanivako('Enqals', true), '・兮兀也其與矣')
assert.equal(phoneticFitenka('Cunqcínq', true), "·CUNq_CINq'")
assert.equal(phoneticHanivako('Cunqcínq', true), '・豈然兀豈之哉兀矣')
assert.equal(phoneticFitenkaToLatin('·PAR_TI_ZAN'), 'Partizan')
assert.equal(phoneticFitenkaToLatin("·PA_NA_MA'"), 'Panamá')
assert.equal(phoneticFitenkaToLatin("·GI_NE'_-·BI_SAV'"), 'Giné-Bisáv')
assert.deepEqual(
    fitenkaNotationUnits("·GI_NE'_-·BI_SAV'", new Map())
        .map(unit => unit.notation),
    ['·', 'GI', 'NE', "'", '-', '·', 'BI', 'SAV', "'"],
)
assert.deepEqual(
    fitenkaNotationUnits('AA·BB˙CC-DD', new Map()).map(unit => unit.notation),
    ['AA', '·', 'BB', '˙', 'CC', '-', 'DD'],
)
assert.equal(phoneticHanivakoToLatin('・既也由尒之自也無矣'), 'Partizan')

function lookups(word) {
    return analyze(word, entries).candidates[0].components.map(component => component.lookup)
}

const properCompound = analyze('Raviploda', entries)
assert.equal(properCompound.properNoun, true)
assert.deepEqual(lookups('Raviploda'), ['rav', '-i-', 'ploda'])
assert.match(properCompound.candidates[0].summaryZh, /圆|旋转/)
assert.match(properCompound.candidates[0].summaryEn, /rotate/)
assert.deepEqual(lookups('bekusofe'), ['be-', 'kusof', '-e'])
assert.deepEqual(lookups('nocu'), ['noco', '-u'])
assert.deepEqual(lookups('Kubitirezova'), ['kubit', '-i-', 'rezova'])
const detailedCompound = analyze('Kubitirezova', entries).candidates[1]
assert.deepEqual(
    detailedCompound.components.map(component => component.display),
    ['ku-', 'bit', '-i-', 'rez', '-ov-', '-a'],
)
assert.equal(analyze('Kubitirezova', entries).candidates[0].hanivako, '・至爲之草衆')
assert.equal(detailedCompound.hanivako, '・至爲之草衆也')
assert.equal(analyze('Raviploda', entries).candidates[0].hanivako, '・圓之園')
assert.equal(analyze('Raviploda', entries).candidates[0].fitenka, "·_rvi_pl'd")
assert.equal(analyze('Kubitirezova', entries).candidates[0].fitenka, '·_k`bti_rz`v')
assert.equal(detailedCompound.fitenka, '·_k`bti_rz`v')
assert.equal(
    fromHanivako('至爲之草衆', entries).latin,
    'kubitirezova',
)
assert.equal(
    fromHanivako('至爲之草衆也', entries).latin,
    'kubitirezova',
)
assert.equal(fromHanivako('・至爲之草衆', entries).latin, 'Kubitirezova')
assert.equal(fromHanivako('・至爲之草衆', entries).candidate.hanivako, '・至爲之草衆')
assert.deepEqual(
    fromHanivako('・水焉之邊也', entries).candidate.components.map(component => component.lookup),
    ['fos', '-as-', '-i-', 'buna'],
)
assert.equal(fromHanivako('・水焉之邊也', entries).latin, 'Fosasibuna')
assert.equal(fromHanivako('・水焉之邊也', entries).candidate.hanivako, '・水焉之邊也')
assert.equal(analyze('ziploda', entries).candidates.length, 0)
assert.equal(analyze('hiploda', entries).candidates.length, 0)
assert.equal(analyze('zuiploda', entries).candidates.length, 0)
assert.equal(analyze('huiploda', entries).candidates.length, 0)
assert.equal(analyze('zu', entries).candidates.length, 0)
assert.equal(fromHanivako('自之園', entries), null)
assert.equal(fromHanivako('自然', entries), null)
assert.equal(analyze('dufihaf', entries).candidates[0].hanivako, '僞之言')
assert.equal(fromHanivako('僞之言', entries).latin, 'dufihaf')
assert.equal(fromHanivako('僞矣之言', entries), null)
assert.equal(analyze('dufe', entries).candidates[0].hanivako, '僞兮')
assert.equal(fromHanivako('僞兮', entries).latin, 'dufe')
assert.equal(analyze('dufihaf', entries).candidates[0].fitenka, 'dfi_hf')
assert.equal(analyze('nocu', entries).candidates[0].fitenka, 'ncu')
assert.equal(fromFitenka("rvi_pl'd", entries).latin, 'raviploda')
assert.equal(fromFitenka('k`bti_rz`v', entries).latin, 'kubitirezova')
assert.equal(fromFitenka('·_k`bti_rz`v', entries).latin, 'Kubitirezova')
assert.equal(fromFitenka('dfi_hf', entries).latin, 'dufihaf')
assert.equal(fromFitenka('ncu', entries).latin, 'nocu')
assert.equal(analyze('Fosasibuna', entries).candidates[0].fitenka, '·_fs`si_bna')
assert.equal(analyze('Fosasibuna', entries).candidates[0].hanivako, '・水焉之邊也')
assert.equal(fromFitenka('·_fs`si_bna', entries).latin, 'Fosasibuna')
assert.equal(fromFitenka('·_fsa', entries).latin, 'Fosa')
assert.equal(fromFitenka('·_fs`si_bna', entries).candidate.fitenka, '·_fs`si_bna')
assert.deepEqual(
    fromFitenka('·_fs`si_bna', entries).candidate.components.map(component => component.lookup),
    ['fos', '-as-', '-i-', 'buna'],
)
assert.equal(analyze('gikun', entries).candidates[0].fitenka, 'gku`n')
assert.equal(fromFitenka('gku`n', entries).latin, 'gikun')
assert.equal(analyze('plodan', entries).candidates[0].fitenka, "pl'd_N")
assert.equal(fromFitenka("pl'd_N", entries).latin, 'plodan')
const unclearWords = fromFitenka("ksu`n_vka", entries)
assert.equal(unclearWords.segmented, true)
assert.equal(unclearWords.latin, 'kasun veka')
assert.deepEqual(unclearWords.units.map(item => item.latin), ['kasun', 'veka'])

const fitenkaMap = parseFitenkaNam([
    '0xF0001 .',
    '0xF0002 ·',
    '0xF0003 ˙',
    '0xF000B -',
    '0xF000C QI',
    '0xF000D TAL',
    '0xF000E JA',
    '0xF0100 df',
    '0xF0101 dfi',
    '0xF0102 hf',
    '0xF0103 hca',
    '0xF0104 td',
].join('\n'))
assert.deepEqual(
    fitenkaNotationUnits('·QI_TAL_JA', fitenkaMap.tokenToGlyph)
        .map(unit => unit.notation),
    ['·', 'QI', 'TAL', 'JA'],
)
assert.equal(
    fitenkaNotationToGlyphs('·QI_TAL_JA', fitenkaMap.tokenToGlyph),
    fitenkaNotationToGlyphs('·_QI_TAL_JA', fitenkaMap.tokenToGlyph),
)
assert.deepEqual(
    fitenkaNotationUnits('˙QI_TAL', fitenkaMap.tokenToGlyph)
        .map(unit => unit.notation),
    ['˙', 'QI', 'TAL'],
)
assert.equal(
    fitenkaGlyphsToNotation('\u{F0100}\u{F0001}', fitenkaMap.glyphToToken),
    'df.',
)
assert.equal(
    fitenkaGlyphsToNotation('\u{F0101}\u{F0102}', fitenkaMap.glyphToToken),
    'dfi_hf',
)
assert.equal(
    fitenkaGlyphsToNotation('\u{F0103}\u{F000B}\u{F0104}', fitenkaMap.glyphToToken),
    'hca-td',
)
assert.equal(
    fitenkaNotationToGlyphs('df_.', fitenkaMap.tokenToGlyph),
    '\u{F0100}\u{F0001}',
)
assert.equal(
    fitenkaNotationToGlyphs('hca-td', fitenkaMap.tokenToGlyph),
    '\u{F0103}\u{F000B}\u{F0104}',
)
assert.deepEqual(
    fitenkaNotationUnits('dfi_unknown_hf', fitenkaMap.tokenToGlyph),
    [
        { notation: 'dfi', glyph: '\u{F0101}', encoded: true },
        { notation: 'unknown', glyph: '', encoded: false },
        { notation: 'hf', glyph: '\u{F0102}', encoded: true },
    ],
)
assert.deepEqual(
    fitenkaNotationUnits('unknown.', fitenkaMap.tokenToGlyph).map(unit => [
        unit.notation,
        unit.encoded,
    ]),
    [['unknown', false], ['.', true]],
)

const realFitenkaMap = parseFitenkaNam(
    fs.readFileSync(path.join(__dirname, 'Fitenka.nam'), 'utf8'),
)
const phoneticPartizan = '\u{F0002}\u{F0555}\u{F006F}\u{F0556}'
const phoneticPartizanNotation = fitenkaGlyphsToNotation(
    phoneticPartizan,
    realFitenkaMap.glyphToToken,
)
assert.equal(phoneticPartizanNotation, '·_PAR_TI_ZAN')
assert.equal(phoneticFitenkaToLatin(phoneticPartizanNotation), 'Partizan')
assert.deepEqual(
    fitenkaNotationUnits("·PA_NA_MA'", realFitenkaMap.tokenToGlyph)
        .map(unit => unit.notation),
    ['·', 'PA', 'NA', 'MA', "'"],
)
const properFosasibunaGlyphs = '\u{F0002}\u{F0821}\u{F01B4}'
assert.equal(
    fitenkaGlyphsToNotation(properFosasibunaGlyphs, realFitenkaMap.glyphToToken),
    '·_fs`si_bna',
)
assert.equal(
    fromFitenka(
        fitenkaGlyphsToNotation(properFosasibunaGlyphs, realFitenkaMap.glyphToToken),
        entries,
    ).latin,
    'Fosasibuna',
)
for (const notation of ["rvi_pl'd", 'k`bti_rz`v', 'dfi_hf', '|vl', 'ncu', 'hca-td']) {
    const glyphs = fitenkaNotationToGlyphs(notation, realFitenkaMap.tokenToGlyph)
    assert.ok(glyphs, `Fitenka.nam should contain every unit in ${notation}`)
    assert.equal(fitenkaGlyphsToNotation(glyphs, realFitenkaMap.glyphToToken), notation)
}

const nounStemCompound = analyze('Devideriploda', entries).candidates[0]
assert.deepEqual(
    nounStemCompound.components.map(component => component.display),
    ['dev-', '-i-', 'der-', '-i-', 'ploda'],
)
assert.equal(
    nounStemCompound.components.find(component => component.display === 'dev-').rootLookup,
    'dav',
)
assert.match(nounStemCompound.notesZh.join(' '), /deve.*dav/)

const imperfective = analyze('vil', entries).candidates[0]
assert.equal(imperfective.kind, 'imperfective')
assert.equal(imperfective.components[0].lookup, 'vel')
assert.equal(imperfective.fitenka, '|vl')
assert.equal(fromFitenka('|vl', entries).latin, 'vil')

const numeralCases = [
    ['jen', 'quantity', '1', '1'],
    ['bene', 'emphatic-quantity', '2', '2'],
    ['jeno', 'number-name', '1', '1'],
    ['bena', 'ordinal', '2', '2'],
    ['beni', 'distributive', '2', '2'],
    ['fado-', 'stem', '48', '48'],
    ['konuzano', 'number-name', '309', '309'],
    ['puberejeno', 'number-name', '5261', '5261'],
    ['tobeno', 'number-name', '1×10^2', '100'],
    ['catofano', 'number-name', '7×10^4', '70000'],
    ['pumon', 'quantity', '5?', null],
    ['jevireno', 'number-name', '1.6', '1.6'],
    ['seben', 'quantity', '1/2', null],
    ['jekosefano', 'number-name', '13/4', null],
    ['revirekotohikofano', 'number-name', '6.63×10^-34', null],
    ['jejaben', 'quantity', '1+2', null],
    ['behijen', 'quantity', '2-1', null],
    ['begokon', 'quantity', '2×3', null],
    ['belakon', 'quantity', '2^3', null],
    ['-go-', 'operator', '×', null],
]
for (const [form, usage, expression, value] of numeralCases) {
    const candidate = analyze(form, entries).candidates[0]
    assert.equal(candidate?.kind, 'numeral', form)
    assert.deepEqual(candidate.numeral, { usage, expression, value }, form)
}
assert.deepEqual(
    analyze('jeno', entries).candidates[0].components.map(component => component.display),
    ['je', '-no'],
)
assert.match(analyze('jeno', entries).candidates[0].summaryZh, /1号/)
for (const form of ['jevin', 'jegon', 'kotohon', 'jejezon', 'jenko']) {
    assert.ok(!analyze(form, entries).candidates.some(candidate => candidate.kind === 'numeral'), form)
}

const lookupPage = { SenivaMorphology, window: { addEventListener() {} } }
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'lik.js'), 'utf8'), lookupPage)
lookupPage.getMorphologyEntries = () => entries
assert.equal(lookupPage.normalizeFuzzyLatin('˙akakija'), 'akakija')
assert.equal(lookupPage.normalizeFuzzyLatin('˙ÁKAKIJA'), 'akakija')
assert.equal(lookupPage.normalizeFuzzyLatin('˙'), '')
for (const numeral of ['jeno', 'seben', 'revirekotohikofano', '-vi-']) {
    assert.equal(lookupPage.convertFitenkaSearch(numeral, realFitenkaMap), null, numeral)
}

console.log('Morphology tests passed, including numeral suffixes and arithmetic operators')
