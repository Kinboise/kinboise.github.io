"use strict";

const han = '"Source Han Sans CN", "思源黑体 CN", "Source Han Sans SC", "思源黑体", "Microsoft YaHei", sans-serif';
const titleFont = 'MiSans, ' + han;
const latinFont = 'Cabin, Arial, sans-serif';
const codeFont = 'Bahnschrift, "Arial Narrow", Arial, sans-serif';

// 状态后缀与 Go 组合器的 StationStatus 保持一致。
function tileSuffix(start, end, here, passed, right) {
    if (start) return here ? (right ? "@#" : "@") : (right ? "#=" : "=");
    if (end) return here ? (right ? "@#=" : "@=") : (right ? "#" : "");
    if (here) return right ? "@=" : "@";
    return passed ? "=" : "";
}

function stationColumns({route, index, sign, right}, slots, journey) {
    const n = route.stations.length;
    let count = Math.max(slots, n);
    if (journey) {
        // 在行车方向上旋转站序。两站之间若有空位，中心仍在两个实际站点的中点。
        const d = journey.nextDistance;
        if ((count - 1 - d) % 2) count++;
        const current = (count - 1 - d) / 2;
        const before = Math.ceil((n - 1 - d) / 2);
        const columns = Array(count).fill(null);
        for (let step = -before; step < n - before; step++) {
            columns[current + step] = (index + (sign === "+" ? -step : step) + n) % n;
        }
        return right ? columns : columns.reverse();
    }
    const reverse = right === (sign === "+");
    const middle = reverse ? n - 2 - route.center : route.center;
    const offset = Math.max(0, Math.min(count - n, slots / 2 - 1 - middle));
    return Array.from({length: count}, (_, col) => {
        const i = col - offset;
        return i < 0 || i >= n ? null : reverse ? n - 1 - i : i;
    });
}

// 逐段测量提示词和站名，横排超宽时整行等比例压缩。
function drawGuideHeading(ctx, guides, width, ink) {
    function line(parts, font, baseline, gap) {
        ctx.save();
        ctx.fillStyle = ink;
        ctx.textAlign = "left";
        const runs = parts.map(([value, size, weight]) => {
            ctx.font = weight + " " + size + "px " + font;
            return {value, font: ctx.font, width: ctx.measureText(value).width};
        });
        const total = runs.reduce((sum, run) => sum + run.width, gap * (runs.length - 1));
        ctx.translate(width / 2, baseline);
        ctx.scale(Math.min(1, (width - 24) / total), 1);
        let x = -total / 2;
        for (const run of runs) {
            ctx.font = run.font;
            ctx.fillText(run.value, x, 0);
            x += run.width + gap;
        }
        ctx.restore();
    }
    const bilingual = guides.some(s => s.latin);
    const names = guides.map(s => [s.name || s.id, 48, 600]);
    line([["往", 36, 400], ...names], titleFont, bilingual ? 76 : 82, 12);
    if (bilingual) {
        const parts = guides.flatMap(s => [["fu", 21, 400], [s.latin || s.name || s.id, 24, 700]]);
        line(parts, latinFont, 107, 7);
    }
}

function drawMap(canvas, job, palette, tiles, journey) {
    const { route, index, sign, right, double } = job;
    const { number, color, stations, loop } = route;
    if (loop) journey ??= loopJourney(route, index, sign);
    const next = journey?.next;
    // 顺时针在上边沿向右行驶，逆时针在上边沿向左行驶。
    const below = loop && right === journey.clockwise;
    const trackY = below ? 46 : 64;
    // 原版图块含固定端点和终点站，环线统一使用矢量绘制。
    if (loop) tiles = null;
    const { background, ink, highlight, past } = palette;
    const current = stations[index];
    const destIndex = next ?? (sign === "+" ? 0 : stations.length - 1);
    const dest = stations[destIndex];
    const terminal = !loop && index === destIndex;
    const slots = double ? 20 : 14;
    const columns = stationColumns(job, slots, journey);
    const count = columns.length;
    canvas.width = (double ? 20 : 22) * 128;
    canvas.height = double ? 256 : 128;
    const ctx = canvas.getContext("2d");
    ctx.textAlign = "center";

    function rect(fill, x, y, w, h, radius = 0) {
        ctx.fillStyle = fill;
        if (!radius) return ctx.fillRect(x, y, w, h);
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, radius);
        ctx.fill();
    }
    function text(value, x, baseline, size, weight, font, max, fill = ink, align = "center") {
        ctx.fillStyle = fill;
        ctx.font = weight + " " + size + "px " + font;
        ctx.textAlign = align;
        ctx.fillText(value, x, baseline, max);
    }
    // 256 像素站名占两个格。旧图块按原尺寸贴入，超过标准站数则对称裁剪。
    function tile(key, x, y, width, paint) {
        if (tiles) {
            const img = tiles.get("tc" + key + ".png");
            if (!img) throw Error("缺少图块 tc" + key + ".png，请重新选择图块或切回自动绘制。");
            const w = Math.max(128, width);
            if (img.width !== w || img.height !== 128) throw Error("tc" + key + ".png 应为 " + w + " × 128 像素。");
            ctx.drawImage(img, Math.floor((w - width) / 2), 0, width, 128, x, y, width, 128);
        } else {
            ctx.save();
            ctx.translate(x, y);
            paint();
            ctx.restore();
        }
    }
    rect(tiles ? "#fff" : background, 0, 0, canvas.width, canvas.height);

    // 表头从行车方向一侧向内排布。镜像格子的位置，文字始终正向书写。
    const head = (slot, key, paint, span = 1) => {
        const x = ((double ? 6 : 0) + slot) * 128;
        tile(key, right ? canvas.width - x - 128 * span : x, 0, span * 128, paint);
    };
    if (!terminal) head(0, right ? "you" : "zuo", () => {
        if (right) {
            ctx.translate(128, 0);
            ctx.scale(-1, 1);
        }
        ctx.fillStyle = ink;
        ctx.fill(new Path2D("M20 64 L50 27 H67 L42 57.5 H108 V70.5 H42 L67 101 H50 Z"));
    });
    head(1, number + sign, () => {
        rect(color, 14, 14, 100, 100);
        text(number + sign, 64, 88, 72, 700, codeFont, 90, background);
    });
    if (double) head(2, "fenge", () => rect(ink, 60, 14, 8, 100));
    head(double ? 3 : 5, "zm" + current.id, () => {
        text(current.name || current.id, 128, current.latin ? 73 : 86, 60, 600, titleFont, 248);
        text(current.latin, 128, 107, 24, 700, latinFont, 248);
    }, 2);

    const towards = double ? 5 : 2;
    if (terminal) {
        head(towards, "zhongdianzhan", () => {
            text("终点站", 6, 76, 48, 500, titleFont, 244, ink, "left");
            text("focone pojone", 6, 107, 24, 700, latinFont, 244, ink, "left");
        }, 2);
    } else if (journey?.guides.length) {
        const {guides} = journey;
        const span = double && guides.length === 2 ? 4 : 3;
        head(towards, "direction", () => drawGuideHeading(ctx, guides, span * 128, ink), span);
    } else {
        // 方向提示始终在目的地站名的左侧。
        head(towards + (right ? 2 : 0), "kaiwang", () => {
            text(loop ? "下一站" : "开往", 120, 76, 36, 400, titleFont, 118, ink, "right");
            text(loop ? "focone kasa" : "fu", 120, 107, 21, 400, latinFont, 118, ink, "right");
        });
        head(towards + (right ? 0 : 1), "kw" + number + sign, () => {
            text(dest.name || dest.id, 6, dest.latin ? 76 : 82, 48, 600, titleFont, 244, ink, "left");
            text(dest.latin, 6, 107, 24, 700, latinFont, 244, ink, "left");
        }, 2);
    }
    if (!double) head(7, number + (right ? "you" : "zuo"), () => {
        ctx.fillStyle = color;
        ctx.fill(new Path2D(right ? "M0 64 L64 128 H0 Z" : "M128 64 L64 128 H128 Z"));
    });

    const offset = columns.findIndex(i => i !== null);
    const origin = double || right ? 0 : 8 * 128;
    // 环线两端留出回弯位置。
    const inset = loop ? 32 : 0;
    const position = i => origin + inset + Math.round((slots * 128 - inset * 2) * i / count);
    const rowY = double ? 128 : 0;
    if (loop) {
        rect(color, origin, rowY + 116, slots * 128, 12);
        const stationX = i => {
            const col = columns.indexOf(i);
            return (position(col) + position(col + 1)) / 2;
        };
        drawLoopTrack(ctx, position(offset) - 18, position(offset + stations.length) + 18,
            rowY + trackY, below, right, stationX(index), stationX(journey.lastNear), color, past);
    }
    for (let col = 0; col < count; col++) {
        const width = position(col + 1) - position(col);
        const x = position(col), y = rowY;
        const i = columns[col];
        const station = stations[i];
        const stripe = () => rect(color, 0, 116, width, 12);
        if (!station) {
            tile(number, x, y, width, stripe);
            continue;
        }
        const here = i === index;
        const passed = loop ? journey.far.has(i) : (sign === "+" ? i > index : i < index);
        const end = i === destIndex, start = i === stations.length - 1 - destIndex;
        const key = station.id + tileSuffix(start, end, here, passed, right);
        tile(key, x, y, width, () => {
            stripe();
            const mid = width / 2;
            if (!loop) {
                const leftColor = passed || (here && right) ? past : color;
                const rightColor = passed || (here && !right) ? past : color;
                if (col !== offset) rect(leftColor, 0, 60, Math.ceil(mid), 8);
                if (col !== offset + stations.length - 1) rect(rightColor, Math.floor(mid), 60, Math.ceil(mid), 8);
            }
            if (isGap(station.id)) return;

            // 站号、换乘及站名一起跟随主轨移动，底部色带固定。
            if (below) ctx.translate(0, trackY - 64);
            const badgeWidth = Math.min(width - 2, 48);
            function badge(id, fill, top, cx = mid, w = badgeWidth) {
                rect(passed ? past : fill, cx - w / 2, top, w, 24, 8.49);
                text(id, cx, top + 19, 20, 500, codeFont, w - 3, background);
            }
            badge(station.id, color, 52);
            if (loop) {
                // 环线的两个换乘标识并排。
                const changes = station.transfers.filter(t => t.id);
                const w = Math.min(48, mid - 6);
                changes.forEach((t, j) => {
                    if (changes.length === 1) badge(t.id, t.color, 25);
                    else badge(t.id, t.color, 25, mid + (j - 0.5) * (w + 3), w);
                });
            } else station.transfers.forEach((t, j) => {
                if (t.id) badge(t.id, t.color, 27 - 25 * j);
            });
            const nameWidth = Math.min(108, width - 2);
            if (here) rect(highlight, mid - nameWidth / 2, 77, nameWidth, 35, 6);
            const fill = here ? background : passed ? past : ink;
            text(station.name, mid, station.latin ? 95 : 102, 21, 500, han, nameWidth - 2, fill);
            text(station.latin, mid, 110, 12, 600, latinFont, nameWidth - 2, fill);
        });
    }
}

function drawLoopTrack(ctx, left, end, y, below, right, from, to, color, past) {
    // 下绕时，环内的双语站名比换乘标识高，回弯需要多留 4 像素。
    const radius = below ? 29 : 27;
    ctx.save();
    ctx.translate(0, y);
    // 以车站所在的轨道为横轴，只翻转回线，文字始终正向。
    if (below) ctx.scale(1, -1);
    ctx.strokeStyle = past;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(left, -2 * radius, end - left, 2 * radius, radius);
    ctx.stroke();
    // 从本站沿行车方向涂到最后一个近站。
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(from, 0);
    if (right ? to < from : to > from) {
        const a = left + radius, b = end - radius, halfPi = Math.PI / 2;
        ctx.arc(right ? b : a, -radius, radius, halfPi, -halfPi, right);
        ctx.arc(right ? a : b, -radius, radius, -halfPi, halfPi, right);
    }
    ctx.lineTo(to, 0);
    ctx.stroke();
    ctx.restore();
}
