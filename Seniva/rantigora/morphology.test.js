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
    { key: 'je', label: 'je', glossZh: ['1'], glossEn: ['1'], pos: ['数词 Numeral'], hanivako: '一', fitenka: ['J', 'JE'] },
    { key: 'ca', label: 'ca', glossZh: ['7'], glossEn: ['7'], pos: ['数词 Numeral'], hanivako: '七', fitenka: ['C', 'CA'] },
    { key: 'gi', label: 'gi', glossZh: ['主格关系代词'], glossEn: ['nominative relative pronoun'], pos: ['代词 Pronoun'], hanivako: '是之', fitenka: 'GI' },
    { key: 'ge', label: 'ge', glossZh: ['宾格关系代词'], glossEn: ['accusative relative pronoun'], pos: ['代词 Pronoun'], hanivako: '是兮', fitenka: 'GE' },
    { key: 'ga', label: 'ga', glossZh: ['属格关系代词'], glossEn: ['genitive relative pronoun'], pos: ['代词 Pronoun'], hanivako: '是也', fitenka: 'GA' },
    { key: 'gu', label: 'gu', glossZh: ['与格关系代词'], glossEn: ['dative relative pronoun'], pos: ['代词 Pronoun'], hanivako: '是然', fitenka: 'GU' },
    { key: 'ti', label: 'ti', glossZh: ['你'], glossEn: ['you'], pos: ['代词 Pronoun'], hanivako: '尒之', fitenka: 'TI' },
    { key: 'se', label: 'se', glossZh: ['自己'], glossEn: ['self'], pos: ['代词 Pronoun'], hanivako: '致己', fitenka: 'SE' },
    { key: 'kefe', label: 'kefe', glossZh: ['相信'], glossEn: ['believe'], pos: ['动词 Verb'], hanivako: '信', fitenka: 'kf' },
    { key: 'do', label: 'do', glossZh: ['8'], glossEn: ['8'], pos: ['数词 Numeral'], hanivako: '八', fitenka: ['D', 'DO'] },
    { key: 'vin', label: 'vin', glossZh: ['那些'], glossEn: ['those'], pos: ['代词 Pronoun'], hanivako: '位', fitenka: 'vn' },
    { key: '-iz-', label: '-iz-', glossZh: ['……化'], glossEn: ['-ize'], pos: ['词缀 Affix'], hanivako: '化', fitenka: '◌`z' },
    { key: 'viniza', label: 'viniza', glossZh: ['方向'], glossEn: ['direction'], pos: ['名词 Noun'], hanivako: '位化也', fitenka: 'vn`za' },
    { key: 'rav', label: 'rav', glossZh: ['圆', '旋转'], glossEn: ['rotate'], pos: ['动词 Verb'], hanivako: '圓', fitenka: 'rv' },
    { key: 'ploda', label: 'ploda', glossZh: ['园'], glossEn: ['garden, park'], pos: ['名词 Noun'], hanivako: '園', fitenka: "pl'd" },
    { key: '-i-', label: '-i-', glossZh: ['连接复合词'], glossEn: ['compound linker'], pos: ['词缀 Affix'], hanivako: '之', fitenka: '◌i◌' },
    { key: '-i', label: '-i', glossZh: ['动名词词尾'], glossEn: ['gerund ending'], pos: ['词缀 Affix'], hanivako: '之', fitenka: '◌i' },
    { key: 'be-', label: 'be-', glossZh: ['再'], glossEn: ['re-'], pos: ['词缀 Affix'], fitenka: 'be`' },
    { key: 'ku-', label: 'ku-', glossZh: ['开始'], glossEn: ['start to'], pos: ['词缀 Affix'], hanivako: '至', fitenka: '◌k`' },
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
    { key: 'vel', label: 'vel', glossZh: ['睡'], glossEn: ['sleep'], pos: ['动词 Verb'], hanivako: '睡', fitenka: 'vl' },
    { key: 'sar', label: 'sar', glossZh: ['仅仅'], glossEn: ['merely'], pos: ['副词 Adverb'], fitenka: 'sr' },
    { key: 'bit', label: 'bit', glossZh: ['是；存在'], glossEn: ['be; exist'], pos: ['动词 Verb'], hanivako: '爲', fitenka: 'bt' },
    { key: 'kubit', label: 'kubit', glossZh: ['开始，成为'], glossEn: ['begin; become'], pos: ['动词 Verb'], hanivako: '至爲', fitenka: 'k`bt' },
    { key: 'rezova', label: 'rezova', glossZh: ['草原'], glossEn: ['grassland'], pos: ['名词 Noun'], hanivako: '草衆', fitenka: 'rz`v' },
    { key: 'reza', label: 'reza', glossZh: ['草'], glossEn: ['grass'], pos: ['名词 Noun'], hanivako: '草', fitenka: 'rz' },
    { key: '-ov-', label: '-ov-', glossZh: ['集合'], glossEn: ['mass group'], pos: ['词缀 Affix'], hanivako: '衆', fitenka: '`v◌' },
    { key: '-a', label: '-a', glossZh: ['名词词尾'], glossEn: ['noun ending'], pos: ['词缀 Affix'], hanivako: '也' },
    { key: '-n', label: '-n', glossZh: ['一般名词标志', '基数词后缀'], glossEn: ['general noun ending', 'cardinal numeral suffix'], pos: ['词缀 Affix'], hanivako: '等', fitenka: 'N' },
    { key: '-n', label: '-n', glossZh: ['基数词后缀'], glossEn: ['cardinal numeral suffix'], pos: ['词缀 Affix'], hanivako: '等', fitenka: '◌`n' },
    { key: '-no', label: '-no', glossZh: ['标称数后缀'], glossEn: ['nominal numeral suffix'], pos: ['词缀 Affix'], hanivako: '等乎', fitenka: 'NO' },
    { key: '-un', label: '-un', glossZh: ['介词词尾'], glossEn: ['prepositional ending'], pos: ['词缀 Affix'] },
    { key: 'gike', label: 'gike', glossZh: ['下'], glossEn: ['down'], pos: ['名词 Noun'], fitenka: 'gk' },
    { key: 'deve', label: 'deve', glossZh: ['神；偶像'], glossEn: ['god; idol'], pos: ['名词 Noun'], hanivako: '所拜', fitenka: '|dv' },
    { key: 'dav', label: 'dav', glossZh: ['崇拜'], glossEn: ['worship'], pos: ['动词 Verb'], hanivako: '拜' },
    { key: 'dere', label: 'dere', glossZh: ['树；木'], glossEn: ['tree; wood'], pos: ['名词 Noun'], hanivako: '木', fitenka: 'dr' },
    { key: 'duf', label: 'duf', glossZh: ['假装'], glossEn: ['pretend'], pos: ['动词 Verb'], hanivako: '僞矣', fitenka: 'df.' },
    { key: 'haf', label: 'haf', glossZh: ['说'], glossEn: ['say'], pos: ['动词 Verb'], hanivako: '言', fitenka: 'hf' },
    { key: 'hafa', label: 'hafa', glossZh: ['语言'], glossEn: ['language'], pos: ['名词 Noun'], hanivako: '言也', fitenka: 'hf' },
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
assert.equal(SenivaMorphology.normalizeFitenka('◌k`'), 'k`')
assert.equal(SenivaMorphology.normalizeFitenka('`v◌'), '`v')
assert.equal(SenivaMorphology.normalizeFitenka('◌i◌'), 'i')

function lookups(word) {
    return analyze(word, entries).candidates[0].components.map(component => component.lookup)
}

const properCompound = analyze('Raviploda', entries)
assert.equal(properCompound.properNoun, true)
assert.deepEqual(lookups('Raviploda'), ['rav', '-i-', 'ploda'])
assert.match(properCompound.candidates[0].summaryZh, /圆|旋转/)
assert.match(properCompound.candidates[0].summaryEn, /rotate/)
assert.deepEqual(lookups('bekusofe'), ['bekusof', '-e'])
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
assert.equal(detailedCompound.fitenka, '·_k`bti_rz`va')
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
assert.equal(analyze('dufe', entries).candidates[0].fitenka, 'df')
assert.equal(analyze('dufa', entries).candidates[0].fitenka, 'dfa')
assert.equal(analyze('dufa', entries).candidates[0].hanivako, '僞也')
assert.equal(analyze('dufo', entries).candidates[0].fitenka, 'dfo')
assert.equal(analyze('dufo', entries).candidates[0].hanivako, '僞乎')
assert.equal(analyze('hafa', entries).candidates[0].fitenka, 'hf')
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

// dev- + -i- + dere competes with de + vi + dere. Only the former
// has two blocks, even when the whole expression modifies another noun.
const ambiguousEntries = [
    ...entries,
    { key: 'de', pos: ['代词 Pronoun'], fitenka: 'DE' },
    { key: 'vi', pos: ['代词 Pronoun'], fitenka: 'VI' },
]
const treeCandidates = analyze('Devidere', ambiguousEntries).candidates
assert.ok(treeCandidates.some(candidate => candidate.kind === 'pronoun-compound'))
assert.deepEqual(
    treeCandidates[0].components.map(component => component.lookup),
    ['deve', '-i-', 'dere'],
)
const nounStemCompound = analyze('Devideriploda', ambiguousEntries).candidates[0]
assert.equal(nounStemCompound.fitenka, "·_|dvi_dri_pl'd")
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
assert.ok(!analyze('ser', entries).candidates.some(candidate => (
    candidate.kind === 'imperfective' || candidate.kind === 'imperfective-stem'
)))
assert.ok(!analyze('sari', entries).candidates.some(candidate => (
    candidate.kind === 'gerund' || candidate.kind === 'imperfective-gerund'
)))

const imperfectiveGerund = analyze('vili', entries).candidates[0]
assert.equal(imperfectiveGerund.kind, 'imperfective-gerund')
assert.deepEqual(
    imperfectiveGerund.components.map(component => component.role),
    ['base', 'simulfix', 'gerund-ending'],
)
assert.equal(imperfectiveGerund.fitenka, '|vli')
assert.equal(analyze('Vili', entries).properNoun, true)
assert.equal(analyze('Vili', entries).candidates[0].fitenka, '·_|vli')

const imperfectiveCompound = analyze('viliploda', entries).candidates[0]
assert.equal(imperfectiveCompound.kind, 'compound')
assert.deepEqual(
    imperfectiveCompound.components.map(component => component.role),
    ['base', 'simulfix', 'linker', 'root'],
)
assert.equal(imperfectiveCompound.fitenka, "|vli_pl'd")
assert.equal(imperfectiveCompound.hanivako, '所睡之園')
assert.equal(analyze('Viliploda', entries).candidates[0].fitenka, "·_|vli_pl'd")
assert.equal(analyze('Viliploda', entries).candidates[0].hanivako, '・所睡之園')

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
assert.equal(analyze('jeno', entries).candidates[0].components[1].glossZh[0], '标称数后缀')
assert.equal(analyze('jeno', entries).candidates[0].fitenka, 'J_NO')
assert.equal(analyze('jeno', entries).candidates[0].hanivako, '一等乎')
assert.equal(analyze('jen', entries).candidates[0].components[1].glossZh[0], '基数词后缀')
assert.equal(analyze('jen', entries).candidates[0].fitenka, 'J_N')
assert.deepEqual(analyze('jen', entries).candidates[0].fitenkaVariants, ['J_N', 'JE`n'])
assert.equal(analyze('jen', entries).candidates[0].hanivako, '一等')
for (const form of ['gin', 'gen', 'gan', 'gun']) {
    const candidate = analyze(form, entries).candidates[0]
    assert.equal(candidate?.kind, 'general-reference', form)
    assert.equal(candidate.components[0].lookup, form.slice(0, -1), form)
    assert.equal(candidate.components[1].lookup, '-n', form)
}
assert.equal(analyze('gin', entries).candidates[0].fitenka, 'GI_N')
assert.equal(analyze('gin', entries).candidates[0].hanivako, '是之等')
assert.ok(!analyze('tin', entries).candidates.some(candidate => candidate.kind === 'general-reference'))
const numeralCompound = analyze('caploda', entries).candidates[0]
assert.equal(numeralCompound.kind, 'numeral-compound')
assert.deepEqual(numeralCompound.components.map(component => component.lookup), ['ca', 'ploda'])
assert.equal(numeralCompound.fitenka, "CA_pl'd")
assert.equal(numeralCompound.hanivako, '七園')
const largeAttestedNumeralCompound = analyze('doviniza', entries).candidates[0]
assert.equal(largeAttestedNumeralCompound.kind, 'numeral-compound')
assert.deepEqual(
    largeAttestedNumeralCompound.components.map(component => component.lookup),
    ['do', 'viniza'],
)
assert.equal(largeAttestedNumeralCompound.fitenka, 'DO_vn`za')
assert.equal(largeAttestedNumeralCompound.hanivako, '八位化也')
const pronounCompound = analyze('sekefe', entries).candidates[0]
assert.equal(pronounCompound.kind, 'pronoun-compound')
assert.deepEqual(pronounCompound.components.map(component => component.lookup), ['se', 'kefe'])
assert.equal(pronounCompound.fitenka, 'se`kf')
assert.equal(pronounCompound.hanivako, '己信')
const hyphenCompound = analyze('ploda-kefe', entries).candidates
    .find(candidate => candidate.kind === 'hyphen-compound')
assert.equal(hyphenCompound.hanivako, '園-信')
assert.equal(hyphenCompound.fitenka, "pl'd-kf")
assert.ok(!analyze('seiploda', entries).candidates.some(candidate => (
    candidate.components.some(component => component.lookup === 'se')
    && candidate.components.some(component => component.role === 'linker')
)))
assert.ok(!analyze('plodaise', entries).candidates.some(candidate => (
    candidate.kind === 'compound' && candidate.components.at(-1)?.lookup === 'se'
)))
assert.ok(!analyze('sea', entries).candidates.some(candidate => (
    candidate.kind === 'noun-ending' && candidate.components[0]?.lookup === 'se'
)))
assert.ok(!analyze('plodaje', entries).candidates.some(candidate => (
    candidate.kind === 'compound'
    && candidate.components.at(-1)?.lookup === 'je'
)))
assert.equal(fromFitenka('J_N', entries).latin, 'jen')
assert.equal(fromFitenka('J_N', entries).candidate.kind, 'numeral')
assert.equal(fromFitenka('JE`n', entries).latin, 'jen')
assert.equal(fromFitenka('JE`n', entries).candidate.fitenka, 'JE`n')
assert.equal(fromFitenka('J_NO', entries).latin, 'jeno')
assert.match(analyze('jeno', entries).candidates[0].summaryZh, /1号/)
for (const form of ['jevin', 'jegon', 'kotohon', 'jejezon', 'jenko']) {
    assert.ok(!analyze(form, entries).candidates.some(candidate => candidate.kind === 'numeral'), form)
}

const lookupPage = { SenivaMorphology, window: { addEventListener() {} } }
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'lik.js'), 'utf8'), lookupPage)
lookupPage.getMorphologyEntries = () => entries
assert.equal(lookupPage.hasDrawableFitenkaSvg({ querySelectorAll: () => [] }), false)
assert.equal(lookupPage.hasDrawableFitenkaSvg({
    querySelectorAll(selector) {
        return selector === 'polygon'
            ? [{ getAttribute: attribute => attribute === 'points' ? '1,1 2,2 3,1' : '' }]
            : []
    },
}), true)
assert.equal(lookupPage.canGenerateFitenkaNotation('GI_N', realFitenkaMap.tokenToGlyph), true)
lookupPage.prepare = () => ({})
lookupPage.latToFit = () => { throw new Error('generation failed') }
assert.equal(lookupPage.canGenerateFitenkaNotation('definitely-invalid', realFitenkaMap.tokenToGlyph), false)
assert.equal(lookupPage.normalizeFuzzyLatin('˙akakija'), 'akakija')
assert.equal(lookupPage.normalizeFuzzyLatin('˙ÁKAKIJA'), 'akakija')
assert.equal(lookupPage.normalizeFuzzyLatin('˙'), '')
assert.equal(lookupPage.convertFitenkaSearch('Raviploda', realFitenkaMap), null)
assert.equal(lookupPage.convertFitenkaSearch('Kubitirezova', realFitenkaMap), null)
assert.equal(
    lookupPage.shouldShowPossibleLatin('Raviploda', { source: 'notation', latin: 'raviploda' }),
    false,
)
assert.equal(
    lookupPage.shouldShowPossibleLatin('rvi_pl\'d', { source: 'notation', latin: 'raviploda' }),
    true,
)
for (const numeral of ['jeno', 'seben', 'revirekotohikofano', '-vi-']) {
    assert.equal(lookupPage.convertFitenkaSearch(numeral, realFitenkaMap), null, numeral)
}
for (const [notation, latin] of [['J_N', 'jen'], ['JE`n', 'jen'], ['J_NO', 'jeno']]) {
    const glyphs = fitenkaNotationToGlyphs(notation, realFitenkaMap.tokenToGlyph)
    assert.ok(glyphs, `Fitenka.nam should encode numeral ${notation}`)
    const conversion = lookupPage.convertFitenkaSearch(glyphs, realFitenkaMap)
    assert.equal(conversion?.latin, latin, notation)
    assert.equal(conversion?.candidate?.kind, 'numeral', notation)
}

const punsitaSection = {
    id: 'latin--2',
    dataset: { latin: 'latin' },
    querySelector(selector) {
        if (selector === '.pnst') return { textContent: 'PUNSITA' }
        return null
    },
    querySelectorAll() { return [] },
}
const punsitaPage = {
    SenivaMorphology,
    window: { addEventListener() {} },
    document: {
        querySelectorAll(selector) {
            return selector === 'main > section' ? [punsitaSection] : []
        },
    },
}
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'lik.js'), 'utf8'), punsitaPage)
const latinOnlyEntry = punsitaPage.getMorphologyEntries()[0]
assert.equal(latinOnlyEntry.key, 'latin')
assert.equal(latinOnlyEntry.label, 'latin')

console.log('Morphology tests passed, including numeral suffixes and arithmetic operators')
