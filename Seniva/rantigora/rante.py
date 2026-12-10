import os
import re
import html
from collections import defaultdict

try:
    import yaml
except ModuleNotFoundError:
    yaml = None

# 将 Seniva.db 转换为列表
path = os.path.dirname(os.path.abspath(__file__)).replace('\\', '/') + '/' # 'Seniva/rantigora/'
dbpath = r'D:\hafa-zug\Lexique Pro Data\Seniva\Seniva.db'
with open(dbpath, 'r', encoding='utf-8') as f:
    db = f.readlines()

dic = []
i = -1

for line in db:
    #print(line)
    match = re.search(r'^\\(\S*)\s(.*?)$', line)
    #print(match)
    if match is None:
        continue
    if i == -1 and match.group(1) != 'lx':
        continue
    if match.group(1) == 'lx':
        i += 1
        dic.append({'lx': [match.group(2)]})
    elif match.group(1) == 'nt':
        # Some old entries omit the space after the note label (for example
        # ``\\nt Ftnk:`s``).  Treat both spellings as structured notes.
        note = re.search(r'^\\nt\s(.*?):\s*(.*?)$', line)
        if note is None:
            if 'nt' in dic[i]:
                dic[i]['nt'].append(match.group(2))
            else:
                dic[i]['nt'] = match.group(2)
        elif note.group(1) == 'Ftnk':
            ftnk = note.group(2).replace('.', '_.')
            fitenka = []
            ftnkn = ftnk.split('/')
            for ftnkj in ftnkn:
                kuatghauh = re.search(r'([^\(]*?)\(([^\)]*?)\)(.*?)', ftnkj)
                if kuatghauh is None:
                    fitenka.append(ftnkj)
                else:
                    fitenka.append(kuatghauh.group(1)+kuatghauh.group(3))
                    fitenka.append(kuatghauh.group(1)+kuatghauh.group(2)+kuatghauh.group(3))
            dic[i]['Ftnk'] = fitenka
        elif note.group(1) == '词源':
            dic[i]['et'] = [note.group(2)]
        elif note.group(1) == 'Han':
            han = note.group(2)
            hans = []
            hann = han.split('/')
            for hanj in hann:
                kuatghauh = re.search(r'([^\(]*?)\(([^\)]*?)\)(.*?)', hanj)
                if kuatghauh is None:
                    hans.append(hanj)
                else:
                    hans.append(kuatghauh.group(1)+kuatghauh.group(3))
                    hans.append(kuatghauh.group(1)+kuatghauh.group(2)+kuatghauh.group(3))
            dic[i]['Hnv1'] = hans
            dic[i]['Hnv3'] = hans
        elif note.group(1) == 'Hnv3':
            dic[i]['Hnv3'] = [note.group(2)]
    elif match.group(1) in dic[i]:
        dic[i][match.group(1)].append(match.group(2))
    else:
        dic[i][match.group(1)] = [match.group(2)]

missing_ps = [word['lx'][0] for word in dic if not word.get('ps')]
if missing_ps:
    raise ValueError('以下词条缺少 \\ps：' + '、'.join(missing_ps))

#print(dic)
if yaml is not None:
    with open(path + 'dic.yaml', 'w', encoding='utf-8') as g:
        g.write(yaml.dump(dic, allow_unicode=True))

# 生成 html

section = '''    <section id="{entry_id}" data-latin="{lat}">
        <div class="label">{lat}</div>
        <span class="search" data-fitenka="{fitenka_search}" data-variants="{variant_search}">{search}</span>
        <div class="card lab">
            <div class="ort">
                <button class="audio-button" onclick="haf('{lat}')" aria-label="朗读 {lat}" title="朗读 Read">🔊</button>
                <span class="hnv1" title="汉帜文 Haniva">{hnv1}</span> /
                <span class="hnv3" title="全汉帜文 Hanivako">{hnv3}</span> /
                <span class="pnst" title="五元文 Punsita">{pnst}</span>
            </div>
            <table>
                <tr>
                    <td title="{fitenka_search}"><span class="ftnk">{ftnk}</span></td>
                    <td>
{senses}
                    </td>
                </tr>
            </table>
{ety}
{variants}
{ex}
{cfs}
        </div>
    </section>
'''

sense = '''                        <div class="sense">
                            <abbr title="{0}">{1}</abbr>{2} <em>{3}</em>
                        </div>
'''
dn = '            <div class="dn"><abbr title="释义 Definition">释</abbr>{0}</div>'
ety = '            <div class="ety"><abbr title="词源 Etymology">源</abbr>{0}</div>'
variants = '            <div class="va"><abbr title="旧词形/变体 Obsolete/Variant">旧</abbr>{0}</div>'
ex = '            <div class="ex"><abbr title="用例 Example">例</abbr>{0} {1}</div>'
cfs = '            <div class="cf"><abbr title="参考 Reference">参</abbr>{0}</div>'
cf0 = '<a href="#{entry_id}" onclick="crom(\'{lat}\')">{lat}</a> '
ps = {
    'hf': ['叹', '感叹词 Interjection'],
    'v': ['动', '动词 Verb'],
    'vn': ['代', '代词 Pronoun'],
    'p': ['名', '名词 Noun'],
    'cp': ['名', '名词 Noun'],
    'fp': ['名', '名词 Noun'],
    'jp': ['专', '专有名词 Proper Noun'],
    'c': ['副', '副词 Adverb'],
    't': ['数', '数词 Numeral'],
    'h': ['连', '连词 Conjunction'],
    's': ['缀', '词缀 Affix'],
    'k': ['介', '介词 Preposition'],
    'j': ['助', '助词 Particle']
}

with open(path + 'Fitenka.nam', 'r', -1, 'utf-8') as nam:
    names = nam.readlines()

ftnkmap = {}

for name in names:
    tmp = name.split(' ')
    ftnkmap[tmp[1].strip('\n')] = (r'\U000' + tmp[0][2:]).encode('utf-8').decode('unicode_escape')

def genFtnk(lat):
    cv03 = False
    if '◌' in lat:
        lat = re.sub('◌', 'qq', lat)
        cv03 = True
    # These marks are always independent characters, with or without `_`.
    lat = re.split(r'(_|[·˙\-:])', lat)
    res = ''
    for word in lat:
        if word == '_':
            continue
        if word in ftnkmap:
            res += ftnkmap[word]
        # In phonetic Fitenka the post-syllabic stress mark is an independent
        # character even when the source notation omits the underscore
        # (`MA'` is equivalent to `MA_'`).  Keep encoded structural units such
        # as `pl'd` intact by checking the complete token first.
        elif word.endswith("'") and word[:-1] in ftnkmap and "'" in ftnkmap:
            res += ftnkmap[word[:-1]] + ftnkmap["'"]
    if cv03:
        return f'<span class="cv03">{res}</span>'
    return res

def genHnv1(lat):
    rub = {
        'i': ('over', '⟋'),
        'e': ('under', '⟍'),
        'a': ('under', '—'),
        'o': ('under', '⟋'),
        'u': ('over', '⟍'),
        '.': ('under', '・'),
    }
    fene = {
        'I': '<sup>⟋</sup>',
        'E': '<sub>⟍</sub>',
        'A': '<sub>—</sub>',
        'O': '<sub>⟋</sub>',
        'U': '<sup>⟍</sup>',
        '，': ' | ',
        '。': ' ‖ ',
    }

    # Mark suffix letters before inserting markup, matching the former
    # browser-side lat_rub() order without reparsing generated HTML.
    marker = '\u200c'
    for letter in rub:
        lat = lat.replace(letter, letter + marker)
    for letter, value in fene.items():
        lat = lat.replace(letter, value)
    for letter, (position, sign) in rub.items():
        pattern = re.compile(r'(.)' + re.escape(letter + marker), re.DOTALL)
        lat = pattern.sub(
            lambda match: (
                f'<ruby style="ruby-position:{position}">'
                f'{match.group(1)}<rt>{sign}</rt></ruby>'
            ),
            lat,
        )

    lat = re.sub(
        r'所([^<])',
        r'<ruby style="ruby-position:over">\1<rt>|</rt></ruby>',
        lat,
    )
    lat = re.sub(
        r'所<ruby style="ruby-position:over">(.)<rt>(.)</rt></ruby>',
        r'<ruby style="ruby-position:over">\1<rt>|\2</rt></ruby>',
        lat,
    )
    lat = re.sub(
        r'所(<ruby style="ruby-position:under">.<rt>.</rt></ruby>)',
        r'<ruby style="ruby-position:over">\1<rt>|</rt></ruby>',
        lat,
    )
    return lat

def genHnv3(lat):
    sub = {
        'i': '之',
        'e': '兮',
        'a': '也',
        'o': '乎',
        'u': '然',
        '\\.': '矣'
    }
    for letter, value in sub.items():
        lat = re.sub(letter, value, lat)
    return lat

sections = ''
lx_seen = defaultdict(int)
first_entry_ids = {}
entry_ids = []
for word in dic:
    lat = word['lx'][0]
    lx_seen[lat] += 1
    entry_id = lat if lx_seen[lat] == 1 else f'{lat}--{lx_seen[lat]}'
    entry_ids.append(entry_id)
    first_entry_ids.setdefault(lat, entry_id)

for word, entry_id in zip(dic, entry_ids):
    form = {
        'search': '',
        'fitenka_search': '',
        'ftnk': '',
        'hnv1': '',
        'hnv3': '',
        'senses': '',
        'dn': '',
        'eng': '',
        'ety': '',
        'variants': '',
        'variant_search': '',
        'ex': '',
        'cfs': '',
        'entry_id': entry_id,
    }
    # 解析拉丁
    form['search'] += (word['lx'][0] + ';')
    form['lat'] = word['lx'][0]
    # 旧词形或不推荐词形只作为显示内容和搜索别名。括号中的
    # “停用”等说明保留显示，但不属于实际检索词形。
    if 'va' in word:
        variant_aliases = []
        for value in word['va']:
            alias = re.sub(r'\s*[（(][^）)]*[）)]\s*$', '', value).strip()
            if alias:
                variant_aliases.append(alias)
        form['variants'] = variants.format('、'.join(html.escape(value) for value in word['va']))
        form['variant_search'] = html.escape(';'.join(variant_aliases), quote=True)
        form['search'] += ''.join(alias + ';' for alias in variant_aliases)
    # 解析五元
    form['pnst'] = word['lx'][0]
    if 'ph' in word:
        form['pnst'] = word['ph'][0]
    # 解析特正
    if 'Ftnk' in word:
        form['search'] += ''.join(ftnk + ';' for ftnk in word['Ftnk'])
        form['fitenka_search'] = ';'.join(word['Ftnk'])
        cv03 = False
        form['ftnk'] = genFtnk(word['Ftnk'][0])
    # 解析汉帜
    if 'Hnv1' in word:
        form['search'] += (word['Hnv1'][0] + ';')
        form['hnv1'] = genHnv1(word['Hnv1'][0])
    # 解析全汉帜
    if 'Hnv3' in word:
        form['search'] += (word['Hnv3'][0] + ';')
        form['hnv3'] = genHnv3(word['Hnv3'][0])
    # 解析释义
    sense_count = max(len(word.get('gn', [])), len(word.get('ge', [])))
    for i in range(sense_count):
        # Lexique Pro may give one part-of-speech field followed by several
        # numbered senses. Reuse the last declared POS for later senses.
        raw_pos = word['ps'][min(i, len(word['ps']) - 1)]
        ps1 = raw_pos[:-1]
        chinese = word.get('gn', [''])[i] if i < len(word.get('gn', [])) else ''
        english = word.get('ge', [''])[i] if i < len(word.get('ge', [])) else ''
        form['search'] += chinese + ';'
        form['senses'] += sense.format(ps[ps1][1], ps[ps1][0], chinese, english)
    if 'dn' in word:
        form['senses'] += dn.format(word['dn'][0])
    # 解析词源
    if 'et' in word:
        form['ety'] = ety.format(word['et'][0])
    # 解析用例
    if 'xv' in word:
        for x in range(len(word['xv'])):
            if 'xn' in word and len(word['xn']) > x:
                form['ex'] += ex.format(word['xv'][x], word['xn'][x])
            else:
                form['ex'] += ex.format(word['xv'][x], '')
    # 解析参见
    if 'cf' in word:
        cf1 = ''
        for cf in word['cf']:
            cf1 += cf0.format(entry_id=first_entry_ids.get(cf, cf), lat=cf)
        form['cfs'] = cfs.format(cf1)
    sections += section.format(**form)


with open(path + 'template.html', 'r', -1, 'utf-8') as html:
    template = html.read()

with open(path + 'index.html', 'w', -1, 'utf-8') as index:
    index.write(template.replace('{0}', sections))

temp = '''
                <tr>
                    <td><code>{code}</code></td>
                    <td>{snv}</td>
                    <td>{han}</td>
                    <td>{count}</td>
                </tr>
'''
with open(dbpath, 'r', -1, 'utf-8') as f:
    text = f.read()

pat = r'\\nt 词源: ([A-Z]{3}([A-Z:]{4})?)|(新造)'
alllangs = [x[0] if x[0] != '' else x[2] for x in re.findall(pat, text)]
langs = list(set(alllangs))
langs.sort()

with open(path + 'zune.csv', 'r', -1, 'utf-8') as f:
    zunes = [x.strip().split(',') for x in f]

diff = list(set(langs) - {x[0] for x in zunes})

if diff != []:
    with open(path + 'zune.csv', 'a', -1, 'utf-8') as f:
        f.write('\n,,'.join(diff))
else:
    dic = []
    for zune in zunes:
        if zune[0] == '新造':
            dic.append({
            'code': '-',
            'snv': '-',
            'han': '新造',
            'count': alllangs.count(zune[0])
            })
        else:
            dic.append({
                'code': zune[0].lower(),
                'snv': zune[1],
                'han': f'<u>{zune[2]}</u>语',
                'count': alllangs.count(zune[0])
            })
    data = ''
    dic.sort(key=lambda x: x['count'], reverse=True)
    for lang in dic:
        data += temp.format_map(lang)
    with open(path + 'about_template.html', 'r', -1, 'utf-8') as f:
        template = f.read()
    with open(path + 'about.html', 'w', -1, 'utf-8') as f:
        f.write(re.sub(r'\{data\}', data, template))
