"use strict";

const $ = id => document.getElementById(id);
const presets = parseRoutes(examples);
let routes = structuredClone(presets);
let active = routes[0];
let jobs = [];
let selectedStation = -1;
let tiles = null;
let archiveURL;

function palette() {
    return Object.fromEntries(["background", "ink", "highlight", "past"].map(id => [id, $(id).value]));
}

function options(select, entries, value) {
    select.replaceChildren(...entries.map(([key, label]) => new Option(label, key)));
    select.value = value;
}

function centerOptions(select, {stations, center}) {
    options(select, stations.slice(1).map((s, i) => [i, stations[i].id + " / " + s.id]), center);
}

function realStops() {
    return active.stations.flatMap((s, i) => isGap(s.id) ? [] : [i]);
}

// 切换提示模式后仍能找回该线路上次选好的标杆站。
const remembered = new WeakMap();
$("guideMode").onchange = () => {
    const count = Number($("guideMode").value);
    const stops = realStops();
    const choices = remembered.get(active) ?? {};
    if (active.landmarks?.length) {
        choices[active.landmarks.length] = active.landmarks.map(i => active.stations[i]);
        remembered.set(active, choices);
    }
    const old = choices[count]?.map(s => active.stations.indexOf(s));
    active.landmarks = old?.every(i => stops.includes(i)) ? old
        : Array.from({length: count}, (_, i) => stops[Math.floor(i * stops.length / count)]);
    refresh();
};

function renderLoopOptions() {
    $("loopOptions").hidden = !active.loop;
    $("clockwiseLabel").hidden = !active.loop;
    if (!active.loop) return;
    $("clockwise").value = active.loop;
    const stops = realStops();
    const marks = active.landmarks ?? [];
    const mode = $("guideMode");
    for (const option of mode.options) option.disabled = Number(option.value) > stops.length;
    mode.value = marks.length;
    const entries = stops.map(i => [i, active.stations[i].id + " " + active.stations[i].name]);
    $("landmarks").replaceChildren(...marks.map((index, slot) => {
        const select = document.createElement("select");
        select.setAttribute("aria-label", "标杆站 " + (slot + 1));
        options(select, entries, index);
        if (!stops.includes(index)) select.add(new Option("请选择标杆站", "", true, true), 0);
        for (const opt of select.options) {
            opt.disabled = !opt.value || (Number(opt.value) !== index && marks.includes(Number(opt.value)));
        }
        select.onchange = () => {
            marks[slot] = Number(select.value);
            refresh();
            $("landmarks").children[slot].focus();
        };
        return select;
    }));
    $("loopHelp").textContent = "本站和下一站自动居中。预留空位计入站数，较近或等距的站号保留线路色。" +
        (marks.length ? "按行车顺序显示前方 " + Math.floor(marks.length / 2) + " 个标杆站，跳过本站。" : "");
}

function button(label, title, action) {
    const el = document.createElement("button");
    el.textContent = label;
    el.title = title;
    el.setAttribute("aria-label", title);
    el.onclick = action;
    return el;
}

function field(obj, key, title, type = "text") {
    const el = document.createElement(type === "style" ? "select" : "input");
    el.setAttribute("aria-label", title);
    if (type === "style") options(el, Object.entries(styles), obj[key]);
    else {
        el.type = type;
        el.value = obj[key];
        el.spellcheck = false;
    }
    el.oninput = () => {
        obj[key] = el.value.trim();
        refresh();
    };
    return el;
}

function renderTable() {
    const body = $("stations");
    body.replaceChildren();
    active.stations.forEach((station, i) => {
        const row = body.insertRow();
        const title = "第 " + (i + 1) + " 站";
        for (const [key, name, type] of [
            ["id", "站号"], ["name", "中文名"], ["latin", "拉丁名"],
            ["plus", "正方向", "style"], ["minus", "负方向", "style"]
        ]) {
            row.insertCell().append(field(station, key, title + name, type));
        }
        function group(...fields) {
            const div = document.createElement("div");
            div.className = "bar";
            div.append(...fields);
            row.insertCell().append(div);
        }
        station.transfers.forEach((t, j) => {
            const label = title + "换乘 " + (j + 1);
            group(field(t, "id", label), field(t, "color", label + "颜色", "color"));
        });
        const remove = button("×", "删除" + title, () => changeRows(i, true));
        remove.disabled = active.stations.length <= 2;
        group(button("＋", "在" + title + "之后插入", () => changeRows(i + 1)), remove);
    });
}

function changeRows(i, remove = false) {
    const {stations, number} = active;
    const marks = active.landmarks?.map(k => stations[k]);
    const anchor = stations[active.center];
    const current = stations[selectedStation];
    if (remove) stations.splice(i, 1);
    else {
        const prev = stations[i - 1] ?? stations[0];
        let n = Number(prev.id.slice(number.length));
        if (!Number.isSafeInteger(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER - stations.length - 1) n = 0;
        let id;
        do {
            n += i === 0 ? 1 : -1;
            id = number + (n >= 0 ? "+" : "-") + String(Math.abs(n)).padStart(2, "0");
        } while (stations.some(s => s.id === id));
        stations.splice(i, 0, newStation(id, prev));
    }
    const position = stations.indexOf(anchor);
    if (marks) active.landmarks = marks.map(s => stations.indexOf(s));
    active.center = Math.min(position < 0 ? i : position, stations.length - 2);
    renderTable();
    refresh(remove ? stations.indexOf(current) : i);
    if (!remove) {
        const input = $("stations").rows[i].querySelector("input");
        input.focus();
        input.select();
    }
}

function showRoute(route) {
    active = route;
    $("number").value = route.number;
    $("color").value = route.color;
    $("loop").value = route.loop ? "+" : "";
    renderTable();
    refresh(route.loop ? 0 : route.center + 1);
}

function validate(list) {
    const numbers = new Set();
    for (const route of list) {
        checkRoute(route);
        if (numbers.has(route.number)) throw Error("线路号 " + route.number + " 重复，请修改后重试。");
        numbers.add(route.number);
    }
}

function refresh(index = selectedStation) {
    const { color, stations } = active;
    $("mark").style.background = color;
    options($("route"), routes.map((r, i) => [i, r.number + " 号线" + (r.loop ? " · 环线" : "")]), routes.indexOf(active));
    $("orderHint").textContent = active.loop
        ? "首尾自动相连，每站只填一次。正方向沿表格向上，负方向向下。环线使用自动绘制。"
        : "从正到负排列，箭头表示行车方向。跳过的车站仍会出现在图中。";
    $("centerLabel").hidden = !!active.loop;
    if (!active.loop) centerOptions($("center"), active);
    renderLoopOptions();
    jobs = plans(active);
    $("stats").textContent = stations.filter(s => !isGap(s.id)).length + " 站 · " + jobs.length + " 张通长图";
    const indices = [...new Set(jobs.map(j => j.index))];
    options($("job"), indices.map(i => [i, stations[i].id + " " + stations[i].name]),
        indices.includes(index) ? index : indices[0]);
    preview();
    clearResult();
}

function previewDirection(job) {
    const { index, sign, right, double, filename } = job;
    // 先导入当前文档，让画布在插入页面前也能使用文档中的字体。
    const figure = document.importNode($("directionPreview").content.firstElementChild, true);
    const canvas = figure.querySelector("canvas");
    const details = figure.querySelector(".details");
    const save = figure.querySelector("button");
    const label = sign === "+" ? "＋方向" : "－方向";
    figure.querySelector("strong").textContent = label;
    canvas.setAttribute("aria-label", active.stations[index].id + " " + label + "通长图");
    save.setAttribute("aria-label", "下载" + label + " PNG");
    try {
        const journey = active.loop ? loopJourney(active, index, sign) : null;
        drawMap(canvas, job, palette(), tiles, journey);
        const dest = active.stations[journey?.next ?? (sign === "+" ? 0 : active.stations.length - 1)];
        const direction = journey ? (journey.guides.length ? guideText(journey.guides) : "下一站 " + (dest.name || dest.id))
            : dest === active.stations[index] ? "终点站" : "开往 " + (dest.name || dest.id);
        const travel = journey ? (journey.clockwise ? "顺时针 · " : "逆时针 · ") : "";
        details.textContent = [travel + direction, right ? "右行" : "左行", double ? "双行" : "单行",
            canvas.width + " × " + canvas.height + " px", tiles && !active.loop ? "原版图块" : "自动绘制"].join("  ·  ");
        figure.querySelector(".file").textContent = filename;
        save.onclick = async () => {
            try {
                download(await png(canvas), filename);
            } catch (e) {
                fail(e);
            }
        };
    } catch (e) {
        // 某一方向缺图块时，另一方向仍可预览和下载。
        details.classList.add("failed");
        details.setAttribute("role", "alert");
        details.textContent = e.message;
        figure.querySelector(".viewport").remove();
        save.hidden = true;
    }
    return figure;
}

function centerPreviews() {
    for (const view of $("stage").querySelectorAll(".viewport")) {
        view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
    }
}

function preview() {
    const select = $("job");
    selectedStation = select.selectedIndex < 0 ? -1 : Number(select.value);
    for (const row of $("stations").rows) row.classList.toggle("active", row.sectionRowIndex === selectedStation);
    select.disabled = !select.length;
    $("prev").disabled = $("next").disabled = select.length < 2;
    const stage = $("stage");
    try {
        checkRoute(active);
        if (selectedStation < 0) throw Error("当前线路没有可生成的通长图，请至少启用一个方向。");
        const pair = jobs.filter(j => j.index === selectedStation);
        stage.replaceChildren(...pair.map(previewDirection));
        $("error").hidden = true;
        if (stage.classList.contains("full")) centerPreviews();
    } catch (e) {
        stage.replaceChildren();
        $("error").textContent = e.message;
        $("error").hidden = false;
    }
    $("zoom").disabled = !stage.querySelector("canvas");
}

$("route").onchange = () => showRoute(routes[$("route").value]);
$("job").onchange = preview;
for (const [key, step] of [["prev", -1], ["next", 1]]) {
    $(key).onclick = () => {
        const select = $("job");
        select.selectedIndex = (select.selectedIndex + select.length + step) % select.length;
        preview();
    };
}
$("zoom").onclick = () => {
    const full = $("stage").classList.toggle("full");
    $("zoom").setAttribute("aria-pressed", full);
    $("zoom").textContent = full ? "适应宽度" : "查看原图";
    centerPreviews();
};
$("newLine").onclick = () => {
    let n = 1;
    while (routes.some(r => r.number === String(n))) n++;
    const route = {
        number: String(n), center: 0, color: "#ee1111",
        stations: [newStation(n + "+01"), newStation(n + "+00")]
    };
    routes.push(route);
    $("scope").value = "one";
    showRoute(route);
    $("number").focus();
    $("number").select();
};
$("prepend").onclick = () => changeRows(0);
$("add").onclick = () => changeRows(active.stations.length);
$("loop").onchange = () => {
    active.loop = $("loop").value;
    refresh();
};
$("clockwise").onchange = () => {
    active.loop = $("clockwise").value;
    refresh();
};
$("center").onchange = () => {
    active.center = Number($("center").value);
    refresh();
};
$("number").onchange = () => {
    const number = $("number").value.trim();
    $("number").value = number;
    if (number === active.number) return;
    if (!validLine.test(number) || routes.some(r => r.number === number)) {
        $("number").value = active.number;
        return fail(Error("请输入未使用的线路号，只能使用文字、数字或下划线。"));
    }
    for (const s of active.stations) {
        if (s.id.startsWith(active.number)) s.id = number + s.id.slice(active.number.length);
    }
    active.number = number;
    showRoute(active);
};
$("color").oninput = () => {
    active.color = $("color").value;
    refresh();
};
$("more").onclick = () => {
    $("advanced").hidden = !$("advanced").hidden;
    $("more").setAttribute("aria-expanded", !$("advanced").hidden);
};
for (const key of Object.keys(palette())) $(key).oninput = () => refresh();
$("reset").onclick = () => {
    for (const key of Object.keys(palette())) $(key).value = $(key).defaultValue;
    refresh();
};

function setTiles(images) {
    if (tiles) tiles.forEach(img => img.close());
    tiles = images;
    $("auto").hidden = !tiles;
    $("mode").textContent = tiles ? "正在使用 " + tiles.size + " 个原版图块" : "自动绘制，无需准备图块";
    refresh();
}
$("auto").onclick = () => setTiles(null);
$("loadTiles").onclick = () => $("tiles").click();
$("tiles").onchange = async () => {
    const list = Array.from($("tiles").files).filter(f => /^tc.*\.png$/.test(f.name));
    $("tiles").value = "";
    const images = new Map();
    $("loadTiles").disabled = true;
    $("zip").disabled = true;
    try {
        if (!list.length) throw Error("没有找到 tc*.png 图块。");
        for (const file of list) {
            if (images.has(file.name)) throw Error("图块重名 " + file.name);
            images.set(file.name, await createImageBitmap(file));
        }
        setTiles(images);
    } catch (e) {
        images.forEach(img => img.close());
        fail(e);
    } finally {
        $("loadTiles").disabled = false;
        $("zip").disabled = false;
    }
};

function yamlLineEditor(line) {
    const row = $("yamlLine").content.firstElementChild.cloneNode(true);
    const title = row.querySelector("strong");
    title.textContent = line.number + " 号线" + (line.loop ? " · 环线" : "");
    title.style.borderColor = line.color;
    const pair = row.querySelector(".pair");
    pair.closest("label").hidden = !!line.loop;
    if (!line.loop) centerOptions(pair, line);
    pair.onchange = () => { line.center = Number(pair.value); };

    const layout = row.querySelector(".layout");
    layout.setAttribute("aria-label", title.textContent + "全线版式");
    options(layout, [["", "混合排版"], ["1", "全线单行"], ["2", "全线双行"]], "");
    layout.options[0].disabled = true;
    function updateLayout() {
        const first = line.stations[0].plus[1];
        layout.value = line.stations.every(s => s.plus[1] === first && s.minus[1] === first) ? first : "";
    }
    updateLayout();

    const stops = row.querySelector(".yamlStops");
    const toggle = row.querySelector("button");
    toggle.onclick = () => {
        stops.hidden = !stops.hidden;
        toggle.setAttribute("aria-expanded", !stops.hidden);
        toggle.textContent = stops.hidden ? "逐站设置" : "收起设置";
    };
    // 批量切换或逐站修改版式时，保留从开门信息得到的箭头。
    const controls = [];
    for (const station of line.stations) {
        const name = document.createElement("span");
        name.textContent = station.id + " " + station.name;
        stops.append(name);
        for (const key of ["plus", "minus"]) {
            const label = document.createElement("label");
            const select = document.createElement("select");
            const arrow = station[key][0];
            const sign = key === "plus" ? "＋" : "－";
            select.setAttribute("aria-label", station.id + sign + "方向版式");
            options(select, ["1", "2"].map(n => [n, styles[arrow + n]]), station[key][1]);
            select.onchange = () => {
                station[key] = arrow + select.value;
                updateLayout();
            };
            label.append(sign, select);
            stops.append(label);
            controls.push(select);
        }
    }
    layout.onchange = () => {
        const size = layout.value;
        for (const s of line.stations) {
            s.plus = s.plus[0] + size;
            s.minus = s.minus[0] + size;
        }
        for (const select of controls) select.value = size;
    };
    return row;
}

$("uploadYaml").onclick = () => $("yamlFile").click();
$("yamlFile").onchange = async () => {
    const file = $("yamlFile").files[0];
    if (!file) return;
    $("yamlFile").value = "";
    try {
        const imported = parseChuangyouji(await file.text(), routes);
        const count = imported.reduce((sum, line) => sum + line.stations.length, 0);
        $("yamlCount").textContent = imported.length + " 条线路 · " + count + " 站次 · " + count * 2 + " 张图";
        $("yamlLines").replaceChildren(...imported.map(yamlLineEditor));
        $("yamlApply").onclick = () => {
            routes = imported;
            showRoute(routes.find(r => r.number === active.number) ?? routes[0]);
            $("yamlDialog").close();
        };
        $("yamlDialog").showModal();
        $("yamlLines").scrollTop = 0;
    } catch (e) {
        fail(Error("创游集导入失败。" + (e.name === "YAMLException" ? "请检查 YAML 格式，第 " + ((e.mark?.line ?? 0) + 1) + " 行附近。" : e.message)));
    }
};
$("yamlCancel").onclick = () => $("yamlDialog").close();

$("import").onclick = () => {
    $("source").value = serialize(routes);
    $("parseError").textContent = "";
    $("data").showModal();
    $("source").scrollTop = 0;
};
$("read").onclick = () => $("txt").click();
$("txt").onchange = async () => {
    const file = $("txt").files[0];
    if (!file) return;
    $("txt").value = "";
    try {
        $("source").value = await file.text();
        $("parseError").textContent = "";
    } catch (e) {
        $("parseError").textContent = e.message;
    }
};
$("example").onclick = () => { $("source").value = examples; };
$("cancel").onclick = () => $("data").close();
$("apply").onclick = () => {
    try {
        routes = parseRoutes($("source").value, presets);
        showRoute(routes[0]);
        $("data").close();
    } catch (e) {
        $("parseError").textContent = e.message;
    }
};

function clearResult() {
    if (archiveURL) URL.revokeObjectURL(archiveURL);
    archiveURL = null;
    $("result").classList.remove("failed");
    $("result").replaceChildren();
}

function fail(error) {
    clearResult();
    $("result").classList.add("failed");
    $("result").textContent = error.message;
}

function download(blob, name) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

$("save").onclick = () => {
    try {
        validate(routes);
        download(new Blob([serialize(routes)], {type: "text/plain;charset=utf-8"}), "stations.txt");
    } catch (e) {
        fail(e);
    }
};

function png(canvas) {
    return new Promise((resolve, reject) => canvas.toBlob(
        blob => blob ? resolve(blob) : reject(Error("PNG 编码失败。")), "image/png"
    ));
}

$("scope").onchange = clearResult;
$("zip").onclick = async () => {
    clearResult();
    const list = $("scope").value === "one" ? [active] : routes;
    const queue = list.flatMap(plans);
    const colors = palette();
    const result = $("result");
    const canvas = document.createElement("canvas");
    const main = document.querySelector("main");
    main.inert = true;
    try {
        validate(list);
        if (!queue.length) throw Error("所选线路没有可生成的通长图。");
        const archive = new JSZip();
        for (const [i, item] of queue.entries()) {
            result.textContent = "正在生成 " + (i + 1) + " / " + queue.length + "　" + item.filename;
            drawMap(canvas, item, colors, tiles);
            archive.file(item.filename, await png(canvas));
        }
        result.textContent = "正在打包 " + queue.length + " 张通长图…";
        const blob = await archive.generateAsync({type: "blob", compression: "STORE"});
        archiveURL = URL.createObjectURL(blob);
        result.textContent = "已打包 " + queue.length + " 张通长图。";
        const link = document.createElement("a");
        link.href = archiveURL;
        link.download = (list.length === 1 ? list[0].number + "号线" : "全部线路") + "-通长图.zip";
        link.textContent = "重新下载 ZIP";
        result.append(link);
        main.inert = false;
        link.click();
    } catch (e) {
        fail(e);
    } finally {
        main.inert = false;
    }
};

showRoute(active);
