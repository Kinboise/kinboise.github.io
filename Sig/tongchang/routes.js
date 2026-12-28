"use strict";

// 线路、站序及开门方式取自 tongchangzuhe/stations.txt。站名和换乘来自 images 图块。
const examples = `1:1+01,1+00,#ee1111
1+06,>1,>1,双城路,Bezevo:puto
1+05,>1,>1,焦游村,Horasifretigusta
1+04,>1,>1,南新里,Popinovidumone
1+03,<2,<2,贯虹门,Cabojerunito:cine,8+00#44dd44
1+02,<2,<2,神树园,Devideriploda,7+00#dd6622
1+01,<1,<1,宝音宫,kralidomo Bulicuta
1+00,>1,>1,八方阁,lubovice Doviniza,2+00#003399,3+00#3399cc
1-01,<1,<1,太衒,Honlinuma
1-02,<2,<2,广福里,Labekarifisoda
1-03,<2,<2,老金坪,Padikiminitfa
1-04,<2,<2,上司房,Bibihesilubo
1-05,>2,>2,静阳台,Naglasinitihila
1-06,>2,>2,北苔庄,Fofirezicigusta

2:2+01,2+00,#003399
2+07,<1,<1,渥滨,Fosasibuna
2--,0,0,,
2--,0,0,,
2+04,<1,<1,成惠门,Pojijehidaje:cine,8+05#44dd44
2+03,<2,<2,曈登榭,hililubo Nitibibe
2+02,<2,<2,代君苑,Dajrajiploda
2+01,<1,<1,杉公庙,Xemiduxirojone
2+00,<1,<1,八方阁,lubovice Doviniza,1+00#ee1111,3+00#3399cc
2-01,<1,<1,张家井,Dcanqovilipivebe
2-02,<2,<2,西麦仓,Kokimajgipume,4+00#ccaa11
2-03,<2,<2,翎霖路,Fligoriflivume
2--,0,0,,
2-06,<1,<1,新圆园,Raviploda nova
2-07,<1,<1,新响湖,Noviglaso:hajice

3:3+01,3+00,#3399cc
3+04,<2,<2,商建门,Sianhkubite:cine,8+06#44dd44
3+03,<2,<2,圆山路,Ravilere:puto
3+02,<2,<2,东粮库,Roririhilone
3+01,<1,<1,王爷府,Vanqrajoosdomumo
3+00,<1,<1,八方阁,lubovice Doviniza,1+00#ee1111,2+00#003399
3-01,0,0,百胜里,Tobelucidumone
3-02,<2,<2,崔仙馆,Tsvejdeviperone,4+01#ccaa11

4:4+01,4+00,#ccaa11
4+03,>2,>2,武桓门,Lafumiganda:cine,8-02#44dd44
4+02,>2,>2,㭜林坊,Akakijovizugilubo,7-02#dd6622
4+01,>2,>2,崔仙馆,Tsvejdeviperone,3-02#3399cc
4+00,<2,<2,西麦仓,Kokimajgipume,2-02#003399
4-01,<2,<2,西望楼,Kokikusurilubove
4-02,<2,<2,鹦鹉笼,Hafifligifidipume

7:7+01,7+00,#dd6622
7+08,<2,<2,崇文,Rojimunha
7+07,<2,<2,林西,Derovikoke
7+06,>2,>2,梓桑,Dzwsánq
7+05,0,0,荧烽桩,ganda Posicifilihora
7+04,>2,>2,旧直川,Padilamifosa
7+03,>2,>2,锦潮渡,Bulihapibrodone
7+02,<2,>2,水田山,Fosicakrilere
7+01,<2,>2,商弦南站,focone Sig-pope,8+01#44dd44
7+00,<2,<2,神树园,Devideriploda,1+02#ee1111
7-01,<2,<2,太平街,Curumodicafone
7-02,<2,<2,㭜林坊,Akakijovizugilubo,4+02#ccaa11

8:8+01,8+00,#44dd44
8+06,<2,<2,商建门,Sianhkubite:cine,3+04#3399cc
8+05,<1,<1,成惠门,Pojijehidaje:cine,2+04#003399
8+04,<2,<2,小东关,Rorikajice
8+03,<2,<2,莲寿河,Padmipadifosa
8+02,<2,<2,文襄门,Munhibibe:cine
8+01,<2,>2,商弦南站,focone Sig-pope,7+01#dd6622
8+00,<2,<2,贯虹门,Cabojerunito:cine,1+03#ee1111
8-01,<2,<2,丹泸,Danlu
8-02,<2,<2,武桓门,Lafumiganda:cine,4+03#ccaa11`;

const styles = { "<1": "← 单行", ">1": "→ 单行", "<2": "← 双行", ">2": "→ 双行", "0": "跳过" };
const hex = /^#[a-f\d]{6}$/i;
const validLine = /^[\p{L}\p{N}_]+$/u;
const suffix = /(?:[+-]\d+|--|\+\+)$/;
const isGap = id => /(--|\+\+)$/.test(id);

function newStation(id, template) {
    return {
        id, name: "", latin: "",
        plus: template?.plus && template.plus !== "0" ? template.plus : "<2",
        minus: template?.minus && template.minus !== "0" ? template.minus : "<2",
        transfers: [{id: "", color: "#003399"}, {id: "", color: "#3399cc"}]
    };
}

function checkRoute(route) {
    const { number, color, stations, center } = route;
    if (!validLine.test(number)) throw Error("线路号只能使用文字、数字或下划线。");
    if (!hex.test(color)) throw Error(number + " 号线的线路色应为 # 加六位十六进制数。");
    if (stations.length < 2) throw Error(number + " 号线至少需要两站。");
    const ids = new Set();
    stations.forEach(({ id, plus, minus, name, latin, transfers }, i) => {
        const hint = number + " 号线第 " + (i + 1) + " 行";
        if (id.replace(suffix, "") !== number || !suffix.test(id))
            throw Error(hint + "的站号应形如 " + number + "+01 或 " + number + "-01。");
        if (![plus, minus].every(s => Object.hasOwn(styles, s)))
            throw Error(hint + "的样式应为 <1、>1、<2、>2 或 0。");
        if (isGap(id)) {
            if (plus !== "0" || minus !== "0" || i === 0 || i === stations.length - 1)
                throw Error(hint + "的空位只能放在中途，两个方向均需跳过。");
        } else if (ids.has(id)) throw Error(hint + "的站号 " + id + " 重复。");
        ids.add(id);
        if (/[,，\t]/.test(name + latin)) throw Error(hint + "的站名不能含有逗号或制表符。");
        for (const t of transfers) {
            if (!t.id) continue;
            if (!validLine.test(t.id.replace(suffix, "")) || !suffix.test(t.id) || !hex.test(t.color))
                throw Error(hint + "的换乘应形如 2+00，颜色应为 # 加六位十六进制数。");
        }
    });
    if (!route.loop && (!stations[center + 1] || !stations[center])) throw Error(number + " 号线的居中站应按顺序相邻。");
    const marks = route.landmarks;
    if (route.loop && marks?.length) {
        if (![3, 5].includes(marks.length) || new Set(marks).size !== marks.length ||
            marks.some(i => !stations[i] || isGap(stations[i].id))) {
            throw Error(number + " 号线请选择 3 个或 5 个不同的标杆站，不能选择空位。");
        }
    }
}

function parseRoutes(text, defaults = []) {
    if (!text.trim()) throw Error("请先填写线路数据。");
    const numbers = new Set();
    return text.trim().split(/\r?\n\s*\r?\n/).map(block => {
        const rows = block.split(/\r?\n/);
        const [number, first, second, ...fields] = rows.shift().replace(/\s/g, "").split(/[:：,，]/);
        // 旧站表仍可导入，环线不使用其中的固定居中站和环向标记。
        const compact = first === "环线";
        const color = compact ? second : fields.shift();
        const type = compact ? "环线" : fields.shift();
        const clockwise = compact && /^[+-]顺时针$/.test(fields[0]) ? fields.shift()[0] : "+";
        const markers = fields;
        if (type && !["环线", "环+", "环-"].includes(type)) throw Error("环线首行应写成“线路号:环线,线路色”。");
        if (!first || (!compact && !second) || (!type && markers.length)) throw Error("请按“线路号:居中站一,居中站二,线路色”填写首行，线路色可省略。");
        if (numbers.has(number)) throw Error("重复的线路号 " + number);
        numbers.add(number);
        const preset = defaults.find(r => r.number === number);
        const stations = rows.map(row => {
            const fields = row.trim().replace(/^([^,，\t:：]+)[:：]/, "$1,").split(/[,，\t]/).map(f => f.trim());
            const [id, plus, minus = plus, name = "", latin = "", ...changes] = fields;
            // 原版 stations.txt 不含站名，优先补入对应示例的站名和换乘。
            if (fields.length <= 3) {
                const known = preset?.stations.find(s => s.id === id);
                if (known) return { ...structuredClone(known), plus, minus };
            }
            if (changes.length > 2) throw Error(id + " 最多可以填写两个换乘站号。");
            const transfers = ["#003399", "#3399cc"].map((fallback, i) => {
                const change = changes[i] || "";
                const hash = change.indexOf("#");
                if (hash === 0) throw Error(id + " 的换乘颜色前缺少站号。");
                return hash < 0 ? { id: change, color: fallback } : { id: change.slice(0, hash), color: change.slice(hash) };
            });
            return { id, plus, minus, name, latin, transfers };
        });
        const center = type ? Math.floor((stations.length - 2) / 2)
            : stations.findIndex((s, i) => s.id === first && stations[i+1]?.id === second);
        const route = { number, stations, center, color: color ?? preset?.color ?? "#ee1111" };
        if (type) route.loop = clockwise;
        if (markers.length) route.landmarks = markers.map(id => stations.findIndex(s => s.id === id));
        checkRoute(route);
        return route;
    });
}

function serialize(routes) {
    return routes.map(({number, color, stations, center, loop, landmarks = []}) => {
        const fields = loop ? ["环线", color, loop + "顺时针", ...landmarks.map(i => stations[i]?.id ?? "")]
            : [stations[center].id, stations[center+1].id, color];
        const header = number + ":" + fields.join(",");
        const rows = stations.map(s => [s.id, s.plus, s.minus, s.name, s.latin,
            ...s.transfers.map(t => t.id && t.id + t.color)].join(","));
        return [header, ...rows].join("\n");
    }).join("\n\n");
}

// 远近按站表格数计算（包括预留空位）。下一站和标杆站只显示实际车站。
function loopJourney(route, index, sign) {
    const {stations, landmarks = []} = route;
    const order = [];
    for (let d = 1; d < stations.length; d++) {
        order.push((index + (sign === "+" ? -d : d) + stations.length) % stations.length);
    }
    const steps = Math.floor(stations.length / 2);
    const nextOffset = order.findIndex(i => !isGap(stations[i].id));
    const guides = order.filter(i => landmarks.includes(i)).slice(0, Math.floor(landmarks.length / 2));
    return {
        clockwise: route.loop === sign,
        next: order[nextOffset],
        nextDistance: nextOffset + 1,
        lastNear: order[steps - 1],
        far: new Set(order.slice(steps)),
        guides: guides.map(i => stations[i])
    };
}

function guideText(guides) {
    return "往 " + guides.map(s => s.name || s.id).join(" ");
}

function plans(route) {
    const jobs = [];
    route.stations.forEach((station, index) => {
        for (const sign of ["+", "-"]) {
            const style = sign === "+" ? station.plus : station.minus;
            if (style === "0") continue;
            const right = style[0] === ">";
            const double = style[1] === "2";
            const filename = (double ? "sh" : "dh") + station.id + sign + (right ? "#" : "") + ".png";
            jobs.push({route, index, sign, right, double, filename});
        }
    });
    return jobs;
}
