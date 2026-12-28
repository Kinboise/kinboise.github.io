"use strict";

// 在各方向自己的行驶顺序中解析开门变化，之后才能反转站序、按站号合并。
function readDirection(key, data) {
    const stops = data?.车站;
    const ids = stops?.站号;
    if (!Array.isArray(ids) || ids.length < 2) throw Error(key + " 的车站列表至少需要两个站号。");
    for (const field of ["中文", "帜和语", "开门"]) {
        if (field === "开门" && stops[field] === undefined) continue;
        if (!Array.isArray(stops[field]) || stops[field].length !== ids.length)
            throw Error(key + " 的“" + field + "”与站号数量不一致。");
    }
    const rows = ids.map((id, i) => {
        const name = stops.中文[i], latin = stops.帜和语[i];
        if (![id, name, latin].every(s => typeof s === "string" && s.trim()))
            throw Error(key + " 第 " + (i + 1) + " 站缺少站号、中文名或帜和语名。");
        const door = stops.开门 === undefined ? "0" : stops.开门[i];
        if (!["-1", "0", "1"].includes(door)) throw Error(key + " 的 " + id + " 开门值应为 -1、0 或 1。");
        return {id: id.trim(), name: name.trim(), latin: latin.trim(), door};
    });
    // 有些环线在末尾再次列出首站；站表只保留一个，避免重复出图。
    const closed = rows[0].id === rows.at(-1).id;
    if (closed) {
        const last = rows.pop();
        if (rows[0].door === "0") rows[0].door = last.door;
    }
    if (new Set(rows.map(s => s.id)).size !== rows.length) throw Error(key + " 存在重复站号。");
    return {rows, closed};
}

function doorSides(rows, previous) {
    // 首站若为 0，普通线路接续反向到站，环线接续本方向上一圈。
    let side = previous.findLast(s => s.door !== "0")?.door ?? "-1";
    const sides = new Map();
    for (const station of rows) {
        if (station.door !== "0") side = station.door;
        sides.set(station.id, side === "1" ? ">" : "<");
    }
    return sides;
}

function parseChuangyouji(text, previous = []) {
    // 保留 003399 等带前导零的线路色，也使有无引号的开门值一致。
    const traffic = jsyaml.load(text, {schema: jsyaml.FAILSAFE_SCHEMA})?.轨交;
    const numbers = new Set();
    for (const key of Object.keys(traffic ?? {})) {
        const match = /^dt([\p{L}\p{N}_]+)[+-]$/u.exec(key);
        if (match) numbers.add(match[1]);
    }
    if (!numbers.size) throw Error("未在“轨交”中找到矿铁线路，请选择创游集.yml。");

    const byName = new Map();
    const lines = Array.from(numbers, number => {
        const key = "dt" + number;
        const pos = traffic[key + "+"], neg = traffic[key + "-"];
        if (!pos || !neg) throw Error("缺少 " + key + (pos ? "-" : "+") + " 的线路数据。");
        const {rows: plus, closed: posClosed} = readDirection(key + "+", pos);
        const {rows: minus, closed: negClosed} = readDirection(key + "-", neg);
        const old = previous.find(r => r.number === number);
        const loop = old?.loop || (posClosed || negClosed ? "+" : "");
        const posSide = doorSides(plus, loop ? plus : minus);
        const negSide = doorSides(minus, loop ? minus : plus);
        if (plus.length !== minus.length || plus.some(s => !negSide.has(s.id)))
            throw Error(number + " 号线正负方向的站号不一致。");

        const color = "#" + String(pos.颜色 ?? neg.颜色 ?? old?.color ?? "ee1111").replace(/^#/, "");
        const prior = new Map(old?.stations.map(s => [s.id, s]));
        const stations = plus.reverse().map(({id, name, latin}) => {
            const station = newStation(id);
            station.name = name;
            station.latin = latin;
            // 只沿用版式，旧站表的“跳过”不代表 YAML 中的车站停用。
            const layout = prior.get(id);
            station.plus = posSide.get(id) + (layout?.plus[1] ?? "2");
            station.minus = negSide.get(id) + (layout?.minus[1] ?? "2");
            if (!byName.has(name)) byName.set(name, []);
            byName.get(name).push({number, id, color});
            return station;
        });

        function pairIndex(a, b) {
            return stations.findIndex((s, i) => s.id === a && stations[i + 1]?.id === b);
        }
        let center = old ? pairIndex(old.stations[old.center].id, old.stations[old.center + 1].id) : -1;
        if (center < 0) center = pairIndex(number + "+01", number + "+00");
        if (center < 0) center = Math.floor((stations.length - 2) / 2);
        const line = {number, color, stations, center, loop};
        if (loop && old?.landmarks?.length) {
            const marks = old.landmarks.map(i => stations.findIndex(s => s.id === old.stations[i]?.id));
            if (marks.every(i => i >= 0)) line.landmarks = marks;
        }
        return line;
    });

    // 与报站脚本一致，按其他矿铁线路正方向的中文站名查找换乘。
    for (const line of lines) {
        for (const station of line.stations) {
            const seen = new Set([line.number]);
            let i = 0;
            for (const {number, id, color} of byName.get(station.name)) {
                if (seen.has(number)) continue;
                if (i >= station.transfers.length) throw Error(station.name + " 超出当前通长图的两个换乘位置。");
                station.transfers[i++] = {id, color};
                seen.add(number);
            }
        }
        checkRoute(line);
    }
    return lines;
}
