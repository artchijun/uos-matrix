/* 화면 시험: 실제 브라우저로 앱을 열고 Firebase 에뮬레이터에 저장한다.
   실제 DB로 가는 요청은 모두 막으므로 운영 자료를 건드리지 않는다.  실행: tests 폴더에서 npm install, npm test */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { PASSWORD } from './prepare.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    try {
        const file = join(ROOT, path === '/' ? 'index.html' : path);
        const body = await readFile(file);
        res.writeHead(200, { 'Content-Type': `${TYPES[extname(file)] || 'application/octet-stream'}; charset=utf-8` }).end(body);
    } catch { res.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise(done => server.once('listening', done));
const APP = `http://127.0.0.1:${server.address().port}/`;

const FIXTURE = JSON.parse(await readFile(new URL('fixture.json', import.meta.url), 'utf8'));
const VERSION = FIXTURE.currentVersion;
async function api(method, path, data) {
    const url = `http://127.0.0.1:9000/${path.split('/').map(encodeURIComponent).join('/')}.json?ns=uosmatrix-default-rtdb`;
    const res = await fetch(url, { method, headers: { Authorization: 'Bearer owner' }, body: data === undefined ? undefined : JSON.stringify(data) });
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
    return res.json();
}

const USE_EMULATOR = `
;(() => { const start = firebase.initializeApp.bind(firebase); firebase.initializeApp = config => { const app = start(config);
    firebase.database().useEmulator('127.0.0.1', 9000); firebase.auth().useEmulator('http://127.0.0.1:9099', { disableWarnings: true }); return app; }; })();`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });

async function openApp(options = {}) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', ...options });
    await context.route(/uosmatrix-default-rtdb/, route => (/^https?:\/\/127\.0\.0\.1/.test(route.request().url()) ? route.continue() : route.abort()));
    await context.route('**/firebase-database-compat.js', async route => {
        const response = await route.fetch();
        await route.fulfill({ response, body: await response.text() + USE_EMULATOR });
    });
    const page = await context.newPage();
    page.said = [];
    page.failed = [];
    page.accept = true;
    page.on('dialog', d => { page.said.push(d.message()); return page.accept ? d.accept() : d.dismiss(); });
    // 앱의 확인창(.ask-dialog)도 기본 창처럼 바로 답한다. page.accept가 null이면 그대로 둔다
    await page.exposeFunction('answerAsk', text => { if (page.accept !== null) page.said.push(text); return page.accept; });
    await page.addInitScript(() => setInterval(async () => {
        const dialog = document.querySelector('.ask-dialog:not([data-seen])');
        if (!dialog) return;
        dialog.dataset.seen = 1;
        const answer = await window.answerAsk(dialog.innerText);
        if (answer !== null) [...dialog.querySelectorAll('button')].filter(b => !b.hidden).at(answer ? -1 : 0).click();
    }, 30));
    page.on('pageerror', e => page.failed.push(e.message));
    await page.goto(APP);
    await page.waitForSelector('#cloudLoadingOverlay', { state: 'detached', timeout: 30000 });
    await page.waitForTimeout(800);
    return page;
}
// 모든 탭을 '자동'(한 화면에 들어갈 때까지 글자를 줄임)으로
const fitAll = page => page.evaluate(() => { document.querySelectorAll('.content').forEach(c => { fitManual[c.id] = 'auto'; }); scheduleFit(); });
async function unlock(page, password = PASSWORD) {
    if (!await page.locator('#editLockDialog[open]').count()) await page.click('#editLockButton');
    await page.fill('#editLockPassword', password);
    await page.evaluate(() => { autoSaveOn = false; }); // 자동 저장은 그 시험에서만 켠다
    await page.click('#editLockDialog [type=submit]');
    await page.waitForTimeout(1500);
}
const save = async page => { await page.evaluate(() => writeVersion(currentVersion, versions[currentVersion].metadata?.description || '', false)); await page.waitForTimeout(300); }; // 같은 이름에 덮어쓰기

/* ---------- 시험 목록 ---------- */
const tests = [];
const test = (name, run) => tests.push([name, run]);
const same = (a, b, what = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} 기대 ${JSON.stringify(b)?.slice(0, 200)}, 실제 ${JSON.stringify(a)?.slice(0, 200)}`); };
const yes = (value, what) => { if (!value) throw new Error(what); };

test('열기만 해서는 DB가 바뀌지 않는다', async () => {
    const page = await openApp();
    for (const tab of ['courses', 'matrix', 'curriculum', 'commonValues', 'analysis']) await page.evaluate(t => showTab(t), tab);
    same(await api('GET', ''), before(), 'DB');
    same(page.failed, [], '오류');
});

test('비밀번호가 틀리면 편집할 수 없다', async () => {
    const page = await openApp();
    await unlock(page, 'wrong');
    yes(!await page.evaluate(() => isEditor), '틀린 비밀번호로 편집이 열렸다');
    yes((await page.textContent('#editLockDialog .edit-lock-error')).includes('맞지 않습니다'), '안내가 없다');
});

test('저장하면 전 내용이 백업되고 되살릴 수 있다', async () => {
    const page = await openApp();
    await unlock(page);
    const original = await api('GET', `versions/${VERSION}`);
    await page.evaluate(() => { courses[3].courseName = '바뀐 과목'; });
    await save(page);
    same((await api('GET', `versions/${VERSION}/coursesTab/courses/3/courseName`)), '바뀐 과목', '저장');
    const backups = await api('GET', `settings/backups/${VERSION}`);
    same(Object.values(backups), [original], '백업');
    yes(await page.evaluate(([v, s]) => restoreBackup(v, s), [VERSION, Object.keys(backups)[0]]), '되살리기 실패');
    same((await api('GET', `versions/${VERSION}`)).coursesTab, original.coursesTab, '되살린 내용');
    same(await page.evaluate(() => courses[3].courseName), original.coursesTab.courses[3].courseName, '화면');
});

// 저장을 눌러 이름을 적는다
async function saveAndName(page, name) {
    await page.click('.btn-save');
    await nameIt(page, name);
}
async function nameIt(page, name) {
    await page.fill('#versionRenameDialog [name=name]', name);
    await page.click('#versionRenameDialog [type=submit]');
    await page.waitForTimeout(600);
}

test('이름을 붙일 때 이미 있는 이름은 막고, 백업 단추는 없다', async () => {
    const page = await openApp();
    await unlock(page);
    const original = await api('GET', `versions/${VERSION}`), count = (await api('GET', 'versionList')).length;
    await page.evaluate(() => { autoSaveOn = false; courses[3].courseName = '바뀐 과목'; });
    await saveAndName(page, VERSION);
    yes((await page.innerText('#versionRenameDialog .edit-lock-error')).includes('이미 있습니다'), '알림');
    same(await api('GET', `versions/${VERSION}`), original, '그대로');
    await nameIt(page, '새 이름');
    same([(await api('GET', 'versionList')).length, (await api('GET', 'versions/새 이름/coursesTab/courses/3/courseName'))], [count + 1, '바뀐 과목'], '새 이름');
    // 고친 것을 이어서 저장하면 이름 붙인 안은 그대로 있고 새 기록이 생긴다. 기록 창에서도 이름을 붙인다
    await page.evaluate(() => { courses[3].courseName = '또 바뀜'; });
    await page.evaluate(() => saveCurrentVersion());
    await page.click('#draftRecordButton');
    await page.click('#draftRecords [data-tool=name]');
    await nameIt(page, '둘째 안');
    same(await page.evaluate(() => [currentVersion, versions['새 이름'].coursesTab.courses[3].courseName, versions['둘째 안'].coursesTab.courses[3].courseName, hasUnsavedChanges()]), ['둘째 안', '바뀐 과목', '또 바뀜', false], '둘째 안');
    await page.evaluate(() => showVersionManager());
    yes(await page.locator('#versionManagerModal >> text=버전 파일 내보내기').isVisible(), '파일로 내보내기');
    same(await page.evaluate(() => [...document.querySelectorAll('#versionList button')].filter(b => /백업|기록$/.test(b.textContent)).length), 0, '백업 단추');
    same(page.failed, [], '오류');
});

test('지운 버전을 되살릴 수 있다', async () => {
    const page = await openApp();
    await unlock(page);
    const name = FIXTURE.versionList[0], original = await api('GET', `versions/${name}`);
    await page.evaluate(() => showVersionManager());
    await page.evaluate(n => deleteVersion(n), name);
    same(await api('GET', `versions/${name}`), null, '삭제');
    await page.click('.version-deleted summary');
    // 이름이 짓눌리거나 단추가 창 밖으로 밀리지 않는다
    same(await page.evaluate(() => { const row = document.querySelector('.version-deleted .history-item'), edge = document.getElementById('versionList').getBoundingClientRect().right; return [row.firstElementChild.offsetWidth >= 200, [...row.querySelectorAll('button')].every(b => b.offsetHeight && b.getBoundingClientRect().right <= edge)]; }), [true, true], '줄 모양');
    await page.click('.version-deleted [data-act=restore]');
    await page.waitForTimeout(800);
    same((await api('GET', `versions/${name}`)).coursesTab, original.coursesTab, '되살린 내용');
    yes((await api('GET', 'versionList')).includes(name), '목록에 없다');
});

test('다른 곳에서 먼저 저장했으면 묻고, 거절하면 덮어쓰지 않는다', async () => {
    const page = await openApp();
    await unlock(page);
    await api('PUT', `versions/${VERSION}/metadata/timestamp`, 1);
    await page.evaluate(() => { courses[3].courseName = '늦은 저장'; });
    page.accept = false;
    await save(page);
    yes(page.said.some(m => m.includes('다른 곳에서 저장')), '묻지 않았다');
    yes((await api('GET', `versions/${VERSION}/coursesTab/courses/3/courseName`)) !== '늦은 저장', '덮어썼다');
});

test('서버가 거부하면 아무것도 바뀌지 않는다', async () => {
    const page = await openApp();
    await unlock(page);
    await api('DELETE', `editors/${await page.evaluate(() => firebase.auth().currentUser.uid)}`);
    const all = await api('GET', '');
    await page.evaluate(() => { courses[3].courseName = '거부될 저장'; });
    await save(page);
    same(await api('GET', ''), all, 'DB');
    yes(page.said.some(m => m.includes('저장하지 못했습니다')), '실패를 알리지 않았다');
});

test('되돌리기와 다시 하기', async () => {
    const page = await openApp();
    await unlock(page);
    await page.evaluate(() => { showTab('commonValues'); showValueSide('assign'); });
    const dot = page.locator('.value-dot:not([disabled])').first();
    const id = await dot.getAttribute('data-assign'), count = () => page.evaluate(i => getValueCourses().find(c => c.course.id === i).values.length, id);
    const start = await count();
    await dot.click(); await page.waitForTimeout(300);
    const changed = await count();
    yes(changed !== start, '배정되지 않았다');
    await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
    same(await count(), start, '되돌리기');
    await page.keyboard.press('Control+y'); await page.waitForTimeout(300);
    same(await count(), changed, '다시 하기');
});

test('자동 점검이 문제를 찾아낸다', async () => {
    const page = await openApp();
    const titles = await page.evaluate(() => {
        const clean = getPlanChecks().map(c => c.title);
        const list = JSON.parse(JSON.stringify(courses)), major = list.filter(c => c.category !== '교양' && c.courseNumber);
        major[0].courseNumber = major[1].courseNumber;
        list.push({ ...major[2], id: 'twin' });
        major[3].yearSemester = '가을';
        return [clean, getPlanChecks(list, {}).map(c => c.title)];
    });
    for (const title of ['담당 과목이 없는 기준', '과목번호가 같은 다른 과목', '같은 학기에 이름이 같은 과목', '학기를 알 수 없는 과목', '이수모형에 자리가 없는 과목']) {
        yes(titles[1].includes(title) && !titles[0].includes(title), title);
    }
});

test('내보내기와 보고서가 A3 가로를 채운다', async () => {
    const page = await openApp();
    for (const [tab, run] of [['matrix', 'exportMatrixAsPDF'], ['curriculum', 'exportCurriculumAsPDF'], ['commonValues', 'exportCommonValuesAsPDF'], ['analysis', 'openPlanReport']]) {
        const box = await page.evaluate(([t, f]) => { showTab(t); window[f](); const v = document.querySelector('.export-preview svg').viewBox.baseVal; return { ratio: v.width / v.height, text: document.querySelectorAll('.export-preview svg text').length }; }, [tab, run]);
        yes(Math.abs(box.ratio - 420 / 297) < 0.02 && box.text > 50, `${tab} ${JSON.stringify(box)}`);
        await page.click('#exportDialog .close-btn');
    }
});

const assignRandomly = async (page, seed, share) => page.evaluate(([start, chance]) => {
    let s = start * 7919 + 13;
    const next = () => (s = (s * 16807) % 2147483647) / 2147483647, blocks = {};
    courses.filter(c => c.category !== '교양').forEach(c => VALUE_KEYS.forEach(k => {
        if (next() < chance) { const t = c.subjectType; blocks[t] = blocks[t] || { value1: [], value2: [], value3: [] }; blocks[t][k].push(c.id); }
    }));
    commonValuesCopiedBlocks = blocks;
    renderCommonValuesNetworkGraph();
    const g = bubbleGraph;
    if (!g) return { wrong: 0, cut: 0 };
    cancelAnimationFrame(g.frame);
    for (let i = 0; i < 400 && stepBubbles(g) > 0.05; i++);
    paintBubbles(g);
    let wrong = 0, cut = 0;
    VALUE_KEYS.forEach(k => g.rings[k] && g.bubbles.forEach(b => {
        const inside = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([x, y]) => isInsideRing({ x: b.x + x * b.w / 2, y: b.y + y * b.h / 2 }, g.rings[k]));
        if (b.item.values.includes(k)) { if (!inside.every(Boolean)) cut++; } else if (inside.some(Boolean)) wrong++;
    }));
    return { wrong, cut };
}, [seed, share]);

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
for (const [name, options] of [['컴퓨터', {}], ['휴대폰', PHONE]]) {
    test(`버블 그래프: 과목이 소속 영역 안에만 있다 (${name})`, async () => {
        const page = await openApp(options);
        await page.evaluate(() => { valueView.mode = 'map'; showTab('commonValues'); });
        for (const loose of [0, 0.5, 1]) for (const share of [0.1, 0.35, 0.7]) {
            await page.evaluate(v => { bubbleMemory.loose = v; }, loose);
            same(await assignRandomly(page, 3, share), { wrong: 0, cut: 0 }, `여유 ${loose}, 배정 ${share}`);
        }
    });
}

test('휴대폰에서 화면이 옆으로 넘치지 않는다', async () => {
    const page = await openApp(PHONE);
    for (const tab of ['courses', 'matrix', 'curriculum', 'commonValues', 'analysis', 'drafts']) {
        await page.evaluate(t => showTab(t), tab);
        await page.waitForTimeout(400);
        yes(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), tab);
    }
    same(page.failed, [], '오류');
});

const DESKTOP = { viewport: { width: 1920, height: 950 } };
test('컴퓨터에서 다섯 탭이 스크롤 없이 한 화면에 들어간다', async () => {
    const page = await openApp(DESKTOP);
    await fitAll(page);
    for (const tab of ['courses', 'matrix', 'curriculum', 'commonValues', 'analysis', 'drafts']) {
        await page.evaluate(t => showTab(t), tab);
        await page.waitForTimeout(700);
        const over = await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]);
        yes(over.every(v => v <= 0), `${tab} 넘침 ${over}`);
    }
    await page.evaluate(() => showTab('curriculum'));
    await page.click('#fitToggle');
    yes(await page.evaluate(() => !document.body.classList.contains('fit') && document.documentElement.scrollHeight > innerHeight), '끄기');
    same(page.failed, [], '오류');
});

test('한 화면 맞춤은 표의 구성을 바꾸지 않고, 글자 크기를 고를 수 있다', async () => {
    const page = await openApp({ viewport: { width: 1744, height: 820 } });
    // 줄마다 보이는 칸(합친 크기와 글)과, 칸 안의 블록이 아래로 쌓였는지 옆으로 놓였는지
    const shape = sel => page.evaluate(s => [...document.querySelector(s).rows].filter(r => r.offsetHeight).map(r => [...r.cells].filter(c => c.offsetWidth).map(c => {
        const blocks = [...c.querySelectorAll('.course-block')].filter(b => b.offsetWidth).map(b => b.getBoundingClientRect());
        return `${c.rowSpan}/${c.colSpan}/${c.innerText.replace(/\s+/g, '')}/${blocks.slice(1).map((b, i) => (b.top >= blocks[i].bottom - 1 ? '아래' : '옆'))}`;
    }).join('|')).join('\n'), sel);
    for (const [tab, table] of [['courses', '#coursesTable'], ['matrix', '#matrixTable'], ['curriculum', '.curriculum-table'], ['commonValues', '#commonValuesTable']]) {
        await page.evaluate(t => showTab(t), tab);
        await page.waitForTimeout(500);
        const fitted = await shape(table);
        await page.evaluate(() => toggleFitPage());
        await page.waitForTimeout(300);
        yes(fitted === await shape(table), `${tab} 구성이 다르다`);
        await page.evaluate(() => toggleFitPage());
        await page.waitForTimeout(300);
    }
    await page.evaluate(() => showTab('matrix'));
    await page.waitForTimeout(500);
    const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#matrixTable tbody td')).fontSize));
    same(await size(), 13, '기본 글자');
    for (let i = 0; i < 4; i++) await page.click('#fitFontUp');
    same(await size(), 17, '글자 키우기');
    await page.click('#fitFontValue');
    same(await size(), 13, '기본으로 돌아가기');
    await page.click('#fitFontValue');
    yes(await size() < 13 && await page.evaluate(() => !document.body.classList.contains('fit-over')), '자동은 한 화면에 들어간다');
    await page.click('#fitFontValue');
    same(await size(), 13, '다시 기본');
    for (const tab of ['courses', 'curriculum', 'commonValues', 'analysis']) {
        await page.evaluate(t => showTab(t), tab);
        await page.waitForTimeout(400);
        same(await page.evaluate(() => getComputedStyle(document.querySelector('.content.active table td')).fontSize), '13px', `${tab} 기본 글자`);
    }
});

test('한 화면 맞춤에서도 교과목 단추가 가려지지 않는다', async () => {
    for (const width of [1100, 1366, 1440, 1920]) {
        const page = await openApp({ viewport: { width, height: 900 } });
        await unlock(page);
        await page.evaluate(() => showTab('courses'));
        await page.waitForTimeout(500);
        const hidden = await page.evaluate(() => [...document.querySelectorAll('#coursesTable [onclick^="deleteCourse("]')].filter(b => {
            const r = b.getBoundingClientRect();
            const top = document.elementFromPoint(r.right - 3, r.top + r.height / 2);
            return r.bottom < innerHeight && !b.contains(top) && top?.closest('#coursesTable, .fit-head, body > .container'); // 잠깐 뜨는 알림은 뺀다
        }).length);
        same(hidden, 0, `${width} 가려진 단추`);
        await page.context().close();
    }
});

test('편집을 시작하면 공통가치 표에서 바로 과목을 끌 수 있다', async () => {
    const page = await openApp(DESKTOP);
    await page.evaluate(() => showTab('commonValues'));
    await page.waitForTimeout(500);
    const block = page.locator('#commonValuesTable td:not([id*="-value"]) .course-block').first();
    const box = await block.boundingBox();
    await page.mouse.move(box.x + 10, box.y + 5); await page.mouse.down(); await page.mouse.move(box.x + 90, box.y + 40, { steps: 5 }); await page.mouse.up();
    yes(await page.evaluate(() => document.body.innerText.includes("'편집 시작'을 먼저")), '잠긴 채 끌 때 안내가 없다');
    await unlock(page);
    await block.dragTo(page.locator('#commonValuesTable td[id*="-value1"]').first());
    await page.waitForTimeout(400);
    same(await page.evaluate(() => getValueCourses().filter(c => c.values.includes('value1')).length), 1, '배정');
});

test('공통가치 표의 왼쪽은 좁고, 배정한 과목만 흐리며, 내보내기에서는 흐리지 않다', async () => {
    const page = await openApp({ viewport: { width: 1600, height: 900 } });
    await unlock(page);
    await page.evaluate(() => showTab('commonValues'));
    await page.waitForTimeout(600);
    const dim = () => page.evaluate(() => document.querySelectorAll('#commonValuesTable .assigned').length);
    const before = await dim();
    same(await page.evaluate(() => document.querySelectorAll('#commonValuesTable [id*="-value"] .assigned').length), 0, '가치 칸은 흐리지 않다');
    yes(await page.evaluate(() => document.getElementById('commonValues-cell-설계-필수').offsetWidth < document.getElementById('commonValues-cell-설계-value1').offsetWidth), '너비');
    await page.locator('#commonValuesTable td:not([id*="-value"]) .course-block:not(.assigned)').first().dragTo(page.locator('#commonValuesTable td[id*="-value1"]').first());
    await page.waitForTimeout(400);
    same(await dim(), before + 1, '배정하면 흐려진다');
    const exported = await page.evaluate(() => { const { root } = withoutFit(() => buildExportStage(document.querySelector('#commonValues .value-table-side'), {})); const n = root.querySelectorAll('.assigned').length; document.getElementById('exportHost').remove(); return n; });
    same(exported, 0, '내보내기');
    await page.evaluate(() => undoEdit());
    await page.waitForTimeout(400);
    same(await dim(), before, '되돌리기');
    // 경계선으로 왼쪽 네 칸을 접는다
    const heads = () => page.evaluate(() => [...document.querySelectorAll('#commonValuesTable thead th')].filter(th => th.offsetWidth).length);
    const gap = selector => page.evaluate(s => { const b = document.querySelector(s).getBoundingClientRect(); return Math.abs((b.left + b.right) / 2 - document.querySelector('#commonValuesTable th[data-value-key=value1]').getBoundingClientRect().left); }, selector);
    yes(await gap('.to-fold') < 2, '경계선 위');
    await page.click('.to-fold');
    await page.waitForTimeout(400);
    same(await heads(), 4, '접기');
    yes(await gap('.to-open') < 2, '접은 뒤에도 경계선 위');
    const full = await page.evaluate(() => { const { root } = withoutFit(() => buildExportStage(document.querySelector('#commonValues .value-table-side'), {})); const n = [!!root.querySelector('.col-major-required').offsetWidth, root.querySelectorAll('.fold-majors').length]; document.getElementById('exportHost').remove(); return n; });
    same(full, [true, 0], '접어도 전체 표를 내보낸다');
    await page.evaluate(() => markDataSaved());
    await page.reload();
    await page.waitForTimeout(2500);
    await page.evaluate(() => showTab('commonValues'));
    await page.waitForTimeout(600);
    same(await heads(), 4, '접은 채로 기억');
    await page.click('.to-open i');
    same(await heads(), 6, '펼치기');
    // 표 가운데의 선을 끌어도 된다. 표의 다른 곳까지 끌어도 한 번만 바뀐다
    await page.waitForTimeout(500);
    const drag = async (selector, by) => { const b = await page.locator(selector).boundingBox(); const y = b.y + b.height * .7; await page.mouse.move(b.x + 6, y); await page.mouse.down(); await page.mouse.move(b.x + 6 + by, y, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(500); };
    await drag('.to-fold', -90);
    same(await heads(), 4, '왼쪽으로 끌어 접기');
    await drag('.to-open', 90);
    same(await heads(), 6, '오른쪽으로 끌어 펼치기');
    await drag('.to-fold', 60);
    same(await heads(), 4, '반대쪽으로 끌면 누른 것과 같다');
});

test('색상 범례를 가리키면 그 분야의 과목만 또렷하다', async () => {
    const page = await openApp(DESKTOP);
    for (const tab of ['curriculum', 'commonValues']) {
        await page.evaluate(t => showTab(t), tab);
        await page.waitForTimeout(600);
        const clear = () => page.evaluate(t => [...document.querySelectorAll(`#${t} .course-block`)].filter(b => Number(getComputedStyle(b).opacity) > 0.5).map(b => b.dataset.field), tab);
        const all = (await clear()).length;
        await page.hover(`#${tab} .color-legend-item[data-key="역사"]`);
        await page.waitForTimeout(400);
        const shown = await clear();
        yes(shown.length > 2 && shown.length < all && shown.every(f => f === '역사'), `${tab} ${shown}`);
        await page.mouse.move(5, 5);
        await page.waitForTimeout(400);
        same((await clear()).length, all, `${tab} 벗어나면 되돌아온다`);
        await page.click(`#${tab} .color-legend-item[data-key="도시"]`);
        await page.mouse.move(5, 5);
        await page.evaluate(t => (t === 'curriculum' ? renderCurriculumTable() : renderCommonValuesTable()), tab);
        await page.waitForTimeout(400);
        yes((await clear()).every(f => f === '도시'), `${tab} 고정`);
        await page.click(`#${tab} .color-legend-item[data-key="도시"]`);
        await page.mouse.move(5, 5);
        await page.waitForTimeout(400);
        same((await clear()).length, all, `${tab} 고정 풀기`);
    }
});

test('새 보기 세 가지가 모든 과목을 보여 준다', async () => {
    const page = await openApp(DESKTOP);
    await page.evaluate(() => showTab('drafts'));
    const shown = () => page.evaluate(() => new Set([...document.querySelectorAll('.draft-main [data-draft]')].map(e => e.dataset.draft)).size);
    const total = await page.evaluate(() => courses.length);
    for (const view of ['tower', 'index', 'weave']) {
        await page.click(`[data-draft-view="${view}"]`);
        same(await shown(), view === 'weave' ? await page.evaluate(() => courses.filter(c => draftMarks(c).length).length) : total, view);
        yes(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), `${view} 넘침`);
    }
    await page.click('[data-draft-view="index"]');
    await page.fill('#draftQuery', '3학년 필수');
    same(await page.locator('.draft-item.hit').count(), await page.evaluate(() => courses.filter(c => /^3/.test(c.yearSemester) && c.isRequired === '필수').length), '찾기');
    same(page.failed, [], '오류');
});

test('학년별 흐름에서 끌어 배정하고, 분야별 흐름은 배정한 과목만 보인다', async () => {
    const page = await openApp(DESKTOP);
    await page.evaluate(() => { valueView.mode = 'years'; showTab('commonValues'); });
    await unlock(page);
    await page.waitForTimeout(500);
    const values = () => page.evaluate(() => getValueCourses().find(i => i.course.courseName === '건축설계I').values.join());
    const drag = async (from, to, shift) => {
        const a = await page.locator(`.value-cell[data-row="${from}"] .value-chip`, { hasText: /^건축설계I(?!I)/ }).first().boundingBox();
        const b = await page.locator(`.value-cell[data-row="${to}"]`).nth(6).boundingBox();
        await page.mouse.move(a.x + 20, a.y + 6); await page.mouse.down();
        await page.mouse.move(b.x + b.width / 2, b.y + 12, { steps: 5 });
        if (shift) await page.keyboard.down('Shift');
        await page.mouse.up();
        if (shift) await page.keyboard.up('Shift');
        await page.waitForTimeout(250);
    };
    const none = await page.evaluate(() => VALUE_NONE);
    await drag(none, 'value1');
    same(await values(), 'value1', '배정');
    await drag('value1', 'value3');
    same(await values(), 'value1,value3', '가치 더하기');
    await drag('value1', 'value2', true);
    same(await values(), 'value2,value3', 'Shift로 옮기기');
    await drag('value3', none);
    same(await values(), 'value2', '빼기');
    await page.click('[data-view="fields"]');
    await page.waitForTimeout(300);
    same(await page.locator('.value-fields g[data-course]').count(), 1, '분야별 흐름의 과목 수');
    await page.click('#undoButton');
    await page.waitForTimeout(300);
    same(await values(), 'value2,value3', '되돌리기');
});

test('분포 막대가 모든 과목을 한 번씩 세고 교양을 따로 둔다', async () => {
    const page = await openApp(DESKTOP);
    await page.evaluate(() => showTab('analysis'));
    await page.waitForTimeout(500);
    const total = await page.evaluate(() => courses.length);
    for (const id of ['categoryDistribution', 'subjectTypeDistribution']) {
        const rows = await page.evaluate(i => [...document.querySelectorAll(`#${i} .dist-row`)].map(r => [r.querySelector('.dist-name').textContent, Number(r.querySelector('b').textContent), [...r.querySelectorAll('.dist-part')].reduce((n, p) => n + Number(p.textContent), 0)]), id);
        same(rows.reduce((n, r) => n + r[1], 0), total, id);
        yes(rows.every(r => r[1] === r[2]) && rows.some(r => r[0] === '교양'), `${id} ${JSON.stringify(rows)}`);
    }
    await page.hover('#categoryDistribution .dist-part');
    yes((await page.textContent('#distTip')).length > 20, '과목명 설명');
});

test('편집을 시작하면 매트릭스와 이수모형을 바로 고칠 수 있다', async () => {
    const page = await openApp(DESKTOP);
    const term = () => page.evaluate(() => courses.find(c => c.courseName === '건축비평').yearSemester);
    const marks = () => page.evaluate(() => JSON.stringify(matrixData));
    const drag = async () => {
        const a = await page.locator('.curriculum-table .course-block', { hasText: '건축비평' }).first().boundingBox();
        const b = await page.locator('[id="cell-전공선택-이론-5-1"]').boundingBox();
        await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
        await page.mouse.move(a.x + a.width, a.y + 4, { steps: 4 });
        await page.waitForTimeout(700); // 끄는 동안 표가 다시 그려지면 놓을 수 없다
        await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 }); await page.mouse.up();
        await page.waitForTimeout(500);
    };
    const mark = async () => { await page.locator('#matrixTableBody tr').nth(3).locator('td[data-course-name]').nth(3).click(); await page.waitForTimeout(300); };
    await page.evaluate(() => showTab('curriculum'));
    await page.waitForTimeout(700);
    const before = await term();
    await drag();
    same(await term(), before, '잠긴 채');
    yes(await page.evaluate(() => document.body.innerText.includes('끌어 옮기려면')), '잠긴 채 안내');
    await unlock(page);
    await page.waitForTimeout(500);
    await drag();
    same(await term(), '5-1', '이수모형 끌기');
    await page.evaluate(() => showTab('matrix'));
    await page.waitForTimeout(500);
    const old = await marks();
    await mark();
    yes(await marks() !== old, '매트릭스 누르기');
    same(await page.locator('[id^=editModeToggle]:visible').count(), 0, '표 수정 단추는 없다');
    await page.evaluate(() => showTab('courses'));
    const professor = i => page.evaluate(i => courses.filter(c => !c.isDeleted)[i].professor || '', i);
    const cell = i => page.evaluate(i => { const c = courses.filter(c => !c.isDeleted)[i]; return `#coursesTableBody tr[data-course-id="${c.id}"] td:nth-child(4)`; }, i);
    await page.evaluate(() => { const [a, b] = courses.filter(c => !c.isDeleted); a.professor = ''; b.professor = '가나다'; renderCourses(); });
    const type = async (i, text) => { await page.click(await cell(i)); if (text !== null) await page.fill('.cell-edit-input', text); await page.locator('.cell-edit-input').blur(); return professor(i); };
    same([await type(0, null), await type(0, '홍길동'), await type(1, '')], ['', '홍길동', ''], '담당교수: 눌렀다 나오기, 적기, 지우기');
});

test('휴대폰에서 과목 설명이 화면 아래에 붙는다', async () => {
    const page = await openApp(PHONE);
    await page.evaluate(() => { valueView.mode = 'map'; showTab('commonValues'); });
    await assignRandomly(page, 3, 0.35);
    await page.evaluate(() => { graphState.node = getValueCourses().find(c => c.values.length).course.id; drawValueView(); document.querySelector('.value-view-bar').scrollIntoView(); });
    const place = () => page.evaluate(() => { const r = document.querySelector('.value-course').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), scroll: Math.round(scrollY), stage: !!document.querySelector('.value-table-side > .map-stage') }; });
    for (let i = 0; i < 25 && (await place()).bottom > 845; i++) await page.waitForTimeout(200); // 휴대폰 배치는 조금 늦게 끝난다
    yes((await place()).bottom <= 845, `설명이 화면 밖 ${JSON.stringify(await place())}`);
});

test('주요 단추가 메뉴 안에 숨지 않고 바로 보인다', async () => {
    const page = await openApp();
    const seen = async selectors => { for (const s of selectors) yes(await page.locator(s).first().isVisible(), `${s} 안 보임`); };
    await page.evaluate(() => showTab('matrix'));
    await seen(['.current-version-display', 'text=변경 이력', '#editLockButton', '#fitToggle', '#viewModeToggleMatrix', '#fullscreen-text']);
    await unlock(page);
    await seen(['.btn-save']);
    same(await page.locator('img[alt="uosarch 로고"]').count(), 0, '로고');
    for (const width of [1280, 1366, 1744]) {
        await page.setViewportSize({ width, height: 800 });
        for (const tab of ['courses', 'matrix', 'curriculum', 'commonValues', 'analysis']) {
            await page.evaluate(t => showTab(t), tab);
            await page.waitForTimeout(200);
            const spread = await page.evaluate(() => { const r = [...document.querySelectorAll('.tabs button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect()), y = r.map(q => q.top + q.height / 2); return [Math.round(Math.max(...y) - Math.min(...y)), Math.round(Math.max(...r.map(q => q.height))), r.some(q => q.right > innerWidth)]; });
            yes(spread[0] <= 10 && spread[1] <= 45 && !spread[2], `${width} ${tab} 한 줄이 아님 ${spread}`);
            const spare = await page.evaluate(() => { const r = Math.min(...[...document.querySelectorAll('.tabs > :is(.tab-tools, .fit-font)')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().left)), tabs = [...document.querySelectorAll('.tabs > .tab')]; return Math.round(r - tabs.at(-1).getBoundingClientRect().right); });
            yes(spare >= 20, `${width} ${tab} 탭과 단추 사이 ${spare}px (글꼴 폭 차이를 견딜 여유)`);
        }
    }
    await page.evaluate(() => showTab('matrix'));
    await page.evaluate(() => { document.documentElement.requestFullscreen = () => Promise.reject(new Error('거절')); });
    await page.click('#fullscreen-text');
    await page.waitForTimeout(200);
    yes(await page.locator('#matrix > .matrix-controls #fullscreen-text').isVisible(), '전체 화면에서 단추가 제자리');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    yes(await page.locator('.table-tools #fullscreen-text').isVisible(), '전체 화면을 나오면 표 바로 위');
    await page.click('#fitToggle');
    await page.waitForTimeout(300);
    same(await page.evaluate(() => getComputedStyle(document.querySelector('#matrixTable tbody td')).fontSize), '13px', '맞춤을 끈 글자');
    same(page.failed, [], '오류');
});

test('지우기 전에 앱의 확인창으로 묻고, 취소하면 그대로 둔다', async () => {
    const page = await openApp();
    await unlock(page);
    const count = () => page.evaluate(() => courses.length);
    const first = await count();
    page.accept = null;
    await page.evaluate(() => { showTab('courses'); deleteCourse(0); });
    yes(await page.isVisible('.ask-dialog'), '확인창');
    await page.keyboard.press('Escape');
    same([await count(), await page.locator('.ask-dialog').count()], [first, 0], '취소');
    await page.evaluate(() => { deleteCourse(0); });
    await page.click('.ask-dialog .danger');
    await page.waitForTimeout(300);
    same(await count(), first - 1, '삭제');
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(300);
    same(await count(), first, '되돌리기');
    await page.evaluate(() => showModal());
    same(await page.isVisible('#deleteCourseBtn'), false, '새 과목 창의 삭제 단추');
});

test('한 화면 맞춤은 화면 아래에 빈 자리를 남기지 않는다', async () => {
    const page = await openApp();
    await fitAll(page);
    for (const [width, height] of [[1366, 768], [1744, 900], [1932, 1210]]) {
        await page.setViewportSize({ width, height });
        for (const tab of ['courses', 'matrix', 'curriculum', 'commonValues', 'analysis']) {
            await page.evaluate(t => showTab(t), tab);
            await page.waitForTimeout(900);
            const [gap, over] = await page.evaluate(() => [Math.round(innerHeight - Math.max(...[...document.querySelectorAll('.content.active :is(table, .table-container, .chart-wrapper)')].map(e => e.getBoundingClientRect().bottom))), document.documentElement.scrollHeight - innerHeight]);
            yes(gap >= 0 && gap <= 10 && over <= 0, `${width} ${tab} 아래 ${gap}px, 넘침 ${over}px`);
        }
    }
});

test('필터와 범례 줄의 높이와 글자가 탭마다 같다', async () => {
    const page = await openApp();
    for (const width of [1280, 1744]) {
        await page.setViewportSize({ width, height: 800 });
        for (const tab of ['courses', 'matrix', 'curriculum', 'commonValues', 'drafts']) {
            await page.evaluate(t => showTab(t), tab);
            await page.waitForTimeout(400);
            const row = await page.evaluate(() => { const r = document.querySelector('.content.active > :is(.filters, .matrix-controls, .draft-bar)'), last = r.lastElementChild; return [r.offsetHeight, last.getBoundingClientRect().right <= innerWidth, [...new Set([...r.querySelectorAll('label, .color-legend-item, .filter-label span')].filter(e => e.offsetParent).map(e => getComputedStyle(e).fontSize))]]; });
            same(row, [30, true, ['11px']], `${width} ${tab}`);
        }
    }
});

test('전체 화면은 브라우저 껍데기만 숨기고 우리 화면은 그대로 둔다', async () => {
    const page = await openApp();
    const state = () => page.evaluate(() => [!!document.fullscreenElement, !!document.querySelector('.content.fullscreen-active'), document.body.classList.contains('fit'), document.querySelector('.tabs').offsetHeight > 0]);
    for (const [tab, id] of [['matrix', '#fullscreen-text'], ['curriculum', '#curriculum-fullscreen-text'], ['commonValues', '#commonValues-fullscreen-text']]) {
        await page.evaluate(t => showTab(t), tab);
        await page.waitForTimeout(300);
        await page.click(id);
        await page.waitForTimeout(700);
        same([await state(), await page.innerText(id)], [[true, false, true, true], '전체 화면 끝'], `${tab} 켜기`);
        await page.click(id);
        await page.waitForTimeout(700);
        same([await state(), await page.innerText(id)], [[false, false, true, true], '전체 화면'], `${tab} 끄기`);
    }
    same(page.failed, [], '오류');
});

test('매트릭스의 두 표가 한 표처럼 이어진다', async () => {
    const page = await openApp();
    for (const [width, height, font] of [[1153, 800, 11], [1366, 768, 0], [1365, 768, 12], [1533, 960, 11], [1932, 1210, 0]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(f => { fitManual = f ? { matrix: f } : {}; showTab('matrix'); }, font);
        await page.waitForTimeout(900);
        const bad = await page.evaluate(() => {
            const a = matrixTable.getBoundingClientRect(), x = document.querySelector('.matrix-extra-table'), b = x.getBoundingClientRect(), row = [...matrixTable.tBodies[0].rows].at(-1);
            const lines = [...row.cells, ...matrixTable.querySelectorAll('thead th')].map(c => c.getBoundingClientRect().left);
            const off = [...x.querySelectorAll('td')].map(c => c.getBoundingClientRect().left).filter(l => !lines.some(m => Math.abs(m - l) <= 1.5) && Math.abs(l - b.left) > 1.5);
            const bars = [...document.querySelectorAll('#matrix, #matrix *')].filter(e => e.offsetWidth - e.clientWidth > 8 && /auto|scroll/.test(getComputedStyle(e).overflowY)).length;
            return { gap: Math.abs(b.top - a.bottom) > 1.5, corner: getComputedStyle(document.querySelector('#matrix > .table-container')).borderBottomLeftRadius, sides: Math.abs(a.left - b.left) + Math.abs(a.right - b.right) > 1, off: off.length, bars };
        });
        same(bad, { gap: false, corner: '0px', sides: false, off: 0, bars: 0 }, `${width} ${font}`);
    }
});

test('내보내기에서 글자를 키우면 종이 위에서 실제로 커지고 A3를 벗어나지 않는다', async () => {
    const page = await openApp();
    for (const [tab, run] of [['matrix', 'exportMatrixAsPDF'], ['curriculum', 'exportCurriculumAsPDF'], ['commonValues', 'exportCommonValuesAsPDF']]) {
        await page.evaluate(([t, f]) => { showTab(t); window[f](); }, [tab, run]);
        const read = () => page.evaluate(() => { const svg = document.querySelector('.export-preview svg'), v = svg.viewBox.baseVal, sizes = [...svg.querySelectorAll('text')].map(t => parseFloat(getComputedStyle(t).fontSize)).sort((a, b) => a - b); return [sizes[Math.floor(sizes.length / 2)] / v.width, v.width / v.height]; });
        const [before] = await read();
        for (let i = 0; i < 40 && !await page.isDisabled('[data-font="1"]'); i++) await page.click('[data-font="1"]');
        const [after, ratio] = await read();
        yes(after > before * 1.25, `${tab} 글자 ${(after / before).toFixed(2)}배`);
        yes(Math.abs(ratio - 420 / 297) < 0.02, `${tab} 비율 ${ratio}`);
        await page.click('#exportDialog .close-btn');
    }
    same(page.failed, [], '오류');
});

test('옮긴 과목마다 선이 하나씩 있고, 꺾은선은 과목을 지나지 않으며, 가리키면 그 선만 또렷하다', async () => {
    const page = await openApp();
    for (const [width, height] of [[1366, 768], [1932, 1210]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => { moveLineStyle = 'side'; showTab('curriculum'); drawMoveArrows(); });
        await page.waitForTimeout(900);
        yes(await page.evaluate(() => document.querySelectorAll('#moveArrowsCanvas.style-side g .line').length > 0), '기본 모양');
        await page.evaluate(() => { moveLineStyle = 'grid'; drawMoveArrows(); });
        const found = await page.evaluate(() => {
            const svg = document.getElementById('moveArrowsCanvas'), blocks = [...document.querySelectorAll('#curriculum .course-block')], o = svg.getBoundingClientRect();
            const sums = [...document.querySelectorAll('#curriculum tbody td:not([colspan])')].filter(c => /^\d+$/.test(c.textContent.trim())).map(c => { const g = document.createRange(); g.selectNodeContents(c); return { textContent: c.textContent, getBoundingClientRect: () => g.getBoundingClientRect() }; });
            const hit = [...svg.querySelectorAll('.line')].flatMap(path => { const n = path.getTotalLength(), over = new Set(); for (let i = 0; i <= n; i += 2) { const q = path.getPointAtLength(i), x = q.x + o.left, y = q.y + o.top; [...blocks, ...sums].forEach(b => { const r = b.getBoundingClientRect(); if (x > r.left + 3 && x < r.right - 3 && y > r.top + 3 && y < r.bottom - 3) over.add(b.textContent); }); } return [...over]; });
            const moved = blocks.filter(b => b.classList.contains('ghost') && blocks.some(c => !c.classList.contains('ghost') && !c.classList.contains('deleted') && c.dataset.courseId === b.dataset.courseId && c.closest('td') !== b.closest('td'))).length;
            return { hit, lines: svg.querySelectorAll('g').length, moved };
        });
        yes(found.moved > 0, '옮긴 과목이 없다');
        same(found, { hit: [], lines: found.moved, moved: found.moved }, `${width}`);
    }
    const count = await page.evaluate(async () => { let n = 0; const real = drawMoveArrows; drawMoveArrows = () => { n++; real(); }; await new Promise(r => setTimeout(r, 1000)); drawMoveArrows = real; return n; });
    yes(count <= 1, `가만히 있는데 ${count}번 다시 그린다`);
    await page.hover('#curriculum .course-block.ghost');
    await page.waitForTimeout(400);
    same(await page.locator('#moveArrowsCanvas.focus g.on').count(), 1, '강조');
    const ghosts = await page.evaluate(() => [...document.querySelectorAll('#curriculum .course-block.ghost')].map(b => getComputedStyle(b)).map(c => c.borderTopColor));
    same([...new Set(ghosts)].sort(), ['rgb(112, 112, 112)', 'rgb(189, 189, 189)'], '떠나는 자리도 화살표와 같은 색');
    same(ghosts.filter(c => c === 'rgb(112, 112, 112)').length, 1, '가리킨 자리만 진하게');
    same(page.failed, [], '오류');
});

test('한 화면 맞춤에서 가리킨 칸을 큰 글자로 보여 준다', async () => {
    const page = await openApp();
    await fitAll(page);
    await page.evaluate(() => showTab('matrix'));
    await page.waitForTimeout(700);
    const cell = page.locator('#matrixTableBody td[data-current-value="1"]').first();
    const want = await cell.evaluate(c => [c.dataset.courseName, `${+c.dataset.colIndex + 1}. `]);
    await cell.hover();
    const note = await page.innerText('.lens-note');
    yes(want.every(t => note.includes(t)) && note.includes('●'), note);
    yes(await cell.evaluate(c => { const r = c.getBoundingClientRect(); return c.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), '쪽지가 누르기를 막는다');
    await page.click('#fitToggle');
    await page.waitForTimeout(300);
    await cell.hover();
    same(await page.isVisible('.lens-note'), false, '맞춤을 끄면 사라진다');
    same(page.failed, [], '오류');
});

test('평가기준이 26개인 옛 버전도 열고 고치고 비교할 수 있다', async () => {
    const old = JSON.parse(JSON.stringify(FIXTURE.versions[VERSION]));
    const id = old.coursesTab.courses[0].id;
    old.matrixTab.criteriaSet = '2018';
    old.matrixTab.matrixData = old.matrixTab.initialMatrixData = Object.fromEntries(old.coursesTab.courses.map(c => [c.id, new Array(26).fill(0)]));
    old.matrixTab.matrixData[id][3] = 1;
    old.metadata.timestamp = 1;
    await api('PUT', 'versions/옛 기준', old);
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), '옛 기준']);
    const page = await openApp();
    const heads = () => page.evaluate(() => [CRITERIA_NAMES.length, document.querySelectorAll('#matrixTable thead tr:nth-child(4) th').length, document.querySelector('#matrixTable tbody tr').querySelectorAll('td[data-col-index]').length]);
    same(await heads(), [18, 18, 18], '지금 기준');
    await page.evaluate(() => { showTab('matrix'); return restoreVersion('옛 기준'); });
    await page.waitForTimeout(700);
    same(await heads(), [26, 26, 26], '옛 기준');
    same(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight > 1), false, '한 화면을 넘침');
    const compared = await page.evaluate(v => compareVersions('옛 기준', v).changed.flatMap(x => x.criteria.map(c => c.label.replace(/^\d+\. /, ''))), VERSION);
    yes(compared.every(name => ['세계 건축의 역사와 문화', '한국 건축과 전통', '건축과 사회', '형태 및 공간구성', '건물시스템 통합설계', '건축과 도시설계', '시공 및 건설관리', '건축재료와 구성방법'].includes(name)), `이름이 다른 기준을 견주었다: ${compared}`);
    await unlock(page);
    await page.evaluate(k => { matrixData[k][25] = 1; }, id);
    await save(page);
    const saved = await api('GET', 'versions/옛 기준/matrixTab');
    same([saved.criteriaSet, saved.matrixData[id].length, saved.matrixData[id][25]], ['2018', 26, 1], '저장');
    await page.evaluate(v => restoreVersion(v), VERSION);
    await page.waitForTimeout(500);
    same(await heads(), [18, 18, 18], '되돌아온 기준');
    same(page.failed, [], '오류');
});

test('버전 묶음은 물은 뒤 없는 이름만 넣는다', async () => {
    // 오늘 고친 버전과 아주 옛 버전 사이에 끼워야 한다
    for (const [name, timestamp] of [['최근', 1.9e12], ['옛날', 1e12]]) await api('PUT', `versions/${name}`, { ...FIXTURE.versions[VERSION], metadata: { status: 'final', timestamp } });
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), '최근', '옛날']);
    await api('PUT', 'versionOrder', ['최근', '옛날']);
    stored = await api('GET', '');
    const page = await openApp();
    const go = async () => { await page.evaluate(() => { location.hash = ''; location.hash = '#import=20261225'; }); await page.waitForTimeout(1200); };
    await go();
    yes(await page.isVisible('#editLockDialog[open]'), '비밀번호를 묻지 않았다');
    same(await api('GET', ''), before(), '편집을 열기 전 DB');
    page.accept = false;
    await unlock(page);
    await page.waitForTimeout(1200);
    yes(page.said.some(t => t.includes('버전 7개를 넣을까요')), '묻지 않았다');
    same(await api('GET', 'versions'), before().versions, '거절하면 그대로');
    page.accept = true;
    await go();
    await page.waitForTimeout(2500);
    const now = await api('GET', '');
    same(before().versionList.every(n => JSON.stringify(now.versions[n]) === JSON.stringify(before().versions[n])), true, '있던 버전');
    same(now.versionList.length, before().versionList.length + 7, '버전 목록');
    same(now.currentVersion, before().currentVersion, '열려 있는 버전');
    same(now.versionOrder, ['최근', '2026 최종', '2026 수정안', '2025 최종', '2024 최종', '2024 초안', '2021 최종', '2021 첫 최종안', '옛날'], '날짜에 맞는 자리');
    same(now.versions['2021 최종'].matrixTab.criteriaSet, '2018', '2021 최종');
    await page.waitForTimeout(1500);
    page.said.length = 0;
    await go();
    yes(page.said.some(t => t.includes('넣을 버전이 없습니다')), `두 번째: ${page.said}`);
    same(page.failed, [], '오류');
});

test('공통가치 배정은 물은 뒤 비어 있는 버전에만 채우고 전 내용을 남긴다', async () => {
    const bundle = JSON.parse(await readFile(join(ROOT, 'imports/20261225.json'), 'utf8'));
    const final = bundle['2026 최종'];
    const draft = (timestamp, extra) => ({ ...final, ...extra, metadata: { status: 'draft', startedFrom: '2026 최종', timestamp } });
    const added = {
        '2026 최종': final,
        '옛 수정중': draft(1.78e12),
        '새 수정중': draft(1.79e12)
    };
    for (const [name, data] of Object.entries(added)) await api('PUT', `versions/${name}`, data);
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), ...Object.keys(added)]);
    stored = await api('GET', '');
    const page = await openApp();
    await unlock(page);
    const go = async () => { page.said.length = 0; await page.evaluate(() => { location.hash = ''; location.hash = '#import=20261225-values'; }); await page.waitForTimeout(2500); };
    page.accept = false;
    await go();
    yes(page.said.some(t => t.includes('공통가치 배정을 채울까요') && t.includes('새 수정중') && !t.includes('옛 수정중')), `물음: ${page.said}`);
    const after = await api('GET', '');
    same([after.versions, after.settings], [before().versions, before().settings], '거절하면 그대로');
    page.accept = true;
    await go();
    await page.waitForTimeout(1500);
    const now = await api('GET', '');
    for (const name of ['2026 최종', '새 수정중']) {
        const { commonValuesTab, metadata, ...rest } = now.versions[name];
        const { commonValuesTab: oldTab, metadata: oldMeta, ...oldRest } = before().versions[name];
        same(rest, oldRest, `${name}: 교과목·매트릭스·이수모형`);
        const count = key => Object.values(commonValuesTab.commonValuesCopiedBlocks).flatMap(cells => cells[key] || []).length;
        same(['value1', 'value2', 'value3'].map(count), [12, 12, 17], `${name}: 배정`);
        same(Object.values(now.settings.backups[name]).length, 1, `${name}: 기록`);
    }
    const others = Object.keys(before().versions).filter(n => !['2026 최종', '새 수정중'].includes(n));
    same(others.every(n => JSON.stringify(now.versions[n]) === JSON.stringify(before().versions[n])), true, '다른 버전');
    await go();
    yes(page.said.some(t => t.includes('채울 버전이 없습니다')), `두 번째: ${page.said}`);
    // 비교과 하나를 끌어 놓은 적이 있어도 다른 비교과 이름이 사라지지 않는다
    await page.evaluate(() => { restoreVersion('2026 최종'); });
    await page.waitForTimeout(700);
    same(await page.evaluate(() => { window.extracurricularNameMap = { 'extracurricular-다른 것': '다른 것' }; showTab('commonValues'); renderCommonValuesTable(); const text = commonValuesTable.innerText; return [text.includes('undefined'), text.includes('포트폴리오 공모전')]; }), [false, true], '비교과 이름');
    same(page.failed, [], '오류');
});

test('배정된 비교과가 왼쪽 목록에도 보이고, 목록을 고치면 배정도 따라간다', async () => {
    const page = await openApp();
    await unlock(page);
    await page.evaluate(() => {
        autoSaveOn = false;
        extracurricularMergedTexts = ['적은 것'];
        extracurricularBlocks = { value1: [], value2: [], value3: [] };
        commonValuesCopiedBlocks['비교과'] = { value1: [], value2: ['extracurricular-특강 & 전시'], value3: ['extracurricular-공모전'] };
        showTab('commonValues');
        if (!isEditModeCommonValues) toggleEditModeCommonValues();
        renderCommonValuesTable();
        markDataSaved();
    });
    const cell = page.locator('[id="commonValues-cell-비교과-필수"]');
    const names = () => cell.locator('.course-block').allInnerTexts();
    const ids = () => page.evaluate(() => [commonValuesCopiedBlocks['비교과'].value2, commonValuesCopiedBlocks['비교과'].value3]);
    same(await names(), ['적은 것', '특강 & 전시', '공모전'], '목록');
    const edit = async change => {
        await cell.click({ position: { x: 5, y: 3 } });
        await cell.evaluate((td, change) => { td.innerHTML = new Function('html', `return ${change}`)(td.innerHTML); td.blur(); }, change);
        await page.waitForTimeout(200);
    };
    await edit('html');
    same(await page.evaluate(() => hasUnsavedChanges()), false, '그대로 나오면 수정이 아니다');
    await edit("html.replace('공모전', '새 공모전')");
    same(await ids(), [['extracurricular-특강 & 전시'], ['extracurricular-새 공모전']], '이름 바꾸기');
    await edit("html + '<div>답사</div>'");
    same(await names(), ['적은 것', '특강 & 전시', '새 공모전', '답사'], '더하기');
    await edit("html.replace('<br>새 공모전', '')");
    same([await names(), await ids()], [['적은 것', '특강 & 전시', '답사'], [['extracurricular-특강 & 전시'], []]], '지우기');
    // 비교과 관리 창
    await page.click('#valueSideSwitch [data-side=activity]');
    const add = page.locator('.activity-add input');
    await add.fill('새 <답사>');
    await page.evaluate(() => drawValueAssignBox(getValueCourses())); // 적는 사이에 다시 그려도
    same(await add.inputValue(), '새 <답사>', '적던 글');
    await add.press('Enter');
    await page.keyboard.type('워크숍'); // 적는 칸에 그대로 있다
    await page.keyboard.press('Enter');
    const rows = () => page.evaluate(() => [...document.querySelectorAll('.activity-name input')].map(i => i.value));
    same(await rows(), ['적은 것', '특강 & 전시', '답사', '새 <답사>', '워크숍'], '추가');
    const dot = (name, key) => page.evaluate(([name, key]) => [...document.querySelectorAll('.activities .value-dot')].find(d => d.dataset.assign === `extracurricular-${name}` && d.dataset.value === key).click(), [name, key]);
    await dot('워크숍', 'value3');
    await dot('특강 & 전시', 'value2');
    same(await ids(), [[], ['extracurricular-워크숍']], '배정과 빼기');
    yes((await rows()).includes('특강 & 전시'), '배정을 빼도 목록에 남는다');
    const field = page.locator('.activity-name input').nth(4);
    await field.fill('여름 워크숍');
    await field.press('Enter');
    same(await ids(), [[], ['extracurricular-여름 워크숍']], '이름 바꾸기');
    await page.locator('[data-remove-activity="여름 워크숍"]').click();
    same([(await rows()).length, await ids()], [4, [[], []]], '지우기');
    await page.waitForTimeout(200);
    await page.evaluate(() => undoEdit());
    same(await ids(), [[], ['extracurricular-여름 워크숍']], '되돌리기');
    await page.click('#valueSideSwitch [data-side=assign]');
    same((await rows()).length, 5, '과목별 배정에도 있다');
    same(page.failed, [], '오류');
});

test('배정에서 빼는 자리는 표를 가리지 않고, 놓으면 빠진다', async () => {
    const page = await openApp({ viewport: { width: 1600, height: 900 } });
    await unlock(page);
    await page.evaluate(() => {
        autoSaveOn = false;
        commonValuesCopiedBlocks['비교과'] = { value1: [], value2: [], value3: ['extracurricular-공모전', 'extracurricular-답사'] };
        showTab('commonValues');
        if (!isEditModeCommonValues) toggleEditModeCommonValues();
        renderCommonValuesTable();
    });
    await page.waitForTimeout(600);
    const drag = (cell, name) => page.evaluate(([cell, name]) => new Promise(done => {
        const block = [...document.getElementById(cell).querySelectorAll('.course-block')].find(b => b.textContent.includes(name));
        window.dragData = new DataTransfer();
        block.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: window.dragData }));
        setTimeout(() => {
            const zone = document.getElementById('deleteZone');
            if (!zone?.offsetHeight) return done(null);
            const z = zone.getBoundingClientRect(), t = document.getElementById('commonValuesTable').getBoundingClientRect();
            done({ over: z.left < t.right - 1 && z.right > t.left + 1 && z.top < t.bottom && z.bottom > t.top, inside: z.top >= 0 && z.bottom <= innerHeight && z.height >= 40 });
        }, 50);
    }), [cell, name]);
    const [left, right] = ['commonValues-cell-비교과-필수', 'commonValues-cell-비교과-value3'];
    same(await drag(left, '공모전'), null, '왼쪽 목록에서는 나오지 않는다');
    same(await drag(right, '공모전'), { over: false, inside: true }, '자리');
    // 화면을 내려도 표를 가리지 않는다
    await page.evaluate(() => hideDeleteZone());
    await page.evaluate(() => { document.body.style.minHeight = '3000px'; window.scrollTo(0, 400); });
    same(await drag(right, '공모전'), { over: false, inside: true }, '내린 화면');
    await page.evaluate(() => document.getElementById('deleteZone').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: window.dragData })));
    same(await page.evaluate(() => [commonValuesCopiedBlocks['비교과'].value3, getActivityNames().sort()]), [['extracurricular-답사'], ['공모전', '답사']], '빠짐');
    // 비교과 목록은 한 줄에 여러 개
    same(await page.evaluate(() => { const [a, b] = document.getElementById('commonValues-cell-비교과-필수').querySelectorAll('.course-block'); return Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top) < 2; }), true, '한 줄');
    same(page.failed, [], '오류');
});

test('버전을 열면 공통가치 세 칸의 배정이 모두 보인다', async () => {
    const bundle = JSON.parse(await readFile(join(ROOT, 'imports/20261225.json'), 'utf8'))['2026 최종'];
    const ids = Object.values(bundle.coursesTab.courses).filter(c => c.subjectType === '설계').slice(0, 3).map(c => c.id);
    const name = '배정 있는 버전';
    await api('PUT', `versions/${name}`, { ...bundle, commonValuesTab: { ...bundle.commonValuesTab, commonValuesCopiedBlocks: {
        설계: { value1: [ids[0]], value2: [ids[1]], value3: [ids[2]] },
        비교과: { value1: ['extracurricular-가'], value2: ['extracurricular-나'], value3: ['extracurricular-다'] }
    } } });
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), name]);
    const page = await openApp();
    await page.evaluate(name => { showTab('commonValues'); restoreVersion(name); }, name);
    await page.waitForTimeout(800);
    same(await page.evaluate(() => ['설계', '비교과'].map(type => ['value1', 'value2', 'value3'].map(key => document.getElementById(`commonValues-cell-${type}-${key}`).querySelectorAll('.course-block').length))), [[1, 1, 1], [1, 1, 1]], '칸마다');
    same(page.failed, [], '오류');
});

test('공통가치와 비교과의 변경이 변경 이력과 저장 기록에 남는다', async () => {
    const bundle = JSON.parse(await readFile(join(ROOT, 'imports/20261225.json'), 'utf8'))['2026 최종'];
    const [a, b] = Object.values(bundle.coursesTab.courses).filter(c => c.subjectType === '설계');
    const name = '배정 있는 버전', junk = '가짜(3)\n   옛 블록 글자(3)';
    await api('PUT', `versions/${name}`, { ...bundle, commonValuesTab: { ...bundle.commonValuesTab,
        commonValuesCellTexts: { 설계: { value1: '', value2: '', value3: junk } },
        commonValuesCopiedBlocks: { 설계: { value1: [a.id], value3: [b.id] }, 비교과: { value3: ['extracurricular-공모전', 'extracurricular-답사'] } } } });
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), name]);
    await api('PUT', 'currentVersion', name);
    const page = await openApp();
    await unlock(page);
    await page.evaluate(name => { autoSaveOn = false; if (currentVersion !== name) restoreVersion(name); showTab('commonValues'); toggleChangeHistoryPanel(); }, name);
    await page.waitForTimeout(500);
    const lines = () => page.evaluate(() => [...document.querySelectorAll('#changeHistoryPanelList li')].filter(li => li.textContent.includes('공통가치')).map(li => li.querySelector('.change-history-summary, div').textContent.replace(/\s+/g, ' ').trim()));
    same(await lines(), [], '처음');
    await page.evaluate(([a, b]) => { toggleCourseValue(a, 'value2'); toggleCourseValue(b, 'value3'); addActivity('특강'); toggleActivityValue('공모전', 'value1'); removeActivity('답사'); }, [a.id, b.id]);
    await page.waitForTimeout(300);
    same((await lines()).sort(), [`${a.courseName} 환경→환경·기술`, `${b.courseName} 창의→없음`, '공모전 비교과 창의→환경·창의', '답사 비교과 삭제 창의→없음', '특강 비교과 추가'].sort(), '목록');
    // 배정을 뺀 칸에 옛 블록 글자가 나타나지 않는다
    same(await page.evaluate(() => document.getElementById('commonValues-cell-설계-value3').textContent.trim()), '', '빈 칸');
    await page.evaluate(() => saveCurrentVersion());
    await page.waitForTimeout(500);
    const saved = await page.evaluate(() => currentVersion), stored = await api('GET', `versions/${saved}`);
    yes(stored.metadata.description.includes('공통가치 5'), `설명: ${stored.metadata.description}`);
    same(Object.values(stored.commonValuesTab.commonValuesCellTexts).flatMap(c => Object.values(c)).filter(Boolean), [], '블록 글자는 저장하지 않는다');
    // 하나씩 되돌리기
    const undoLine = name => page.evaluate(name => [...document.querySelectorAll('#changeHistoryPanelList li')].find(li => li.querySelector('b')?.textContent === name).querySelector('.change-history-delete-btn').click(), name);
    for (const n of [a.courseName, '답사', '특강', '공모전']) await undoLine(n);
    same(await lines(), [`${b.courseName} 창의→없음`], '되돌린 뒤');
    // 초기화는 공통가치도 되돌린다
    await page.evaluate(() => resetAllChanges());
    await page.waitForTimeout(300);
    same([await lines(), await page.evaluate(id => getValueCourses().find(i => i.course.id === id).values, b.id)], [[], ['value3']], '초기화');
    await page.evaluate(id => toggleCourseValue(id, 'value3'), b.id);
    // 확정하면 비워지고 확정 기록에 남는다
    await page.evaluate(() => confirmAllChanges());
    await page.waitForTimeout(800);
    same([await lines(), await page.evaluate(() => confirmLog[0].items.map(x => x.type))], [[], ['공통가치']], '확정 뒤');
    same(page.failed, [], '오류');
});

test('저장은 수정중, 확정은 확정 버전을 따로 만든다', async () => {
    const page = await openApp();
    await unlock(page);
    await page.evaluate(() => { initialCourses = JSON.parse(JSON.stringify(courses)); initialMatrixData = JSON.parse(JSON.stringify(matrixData)); setConfirmLog([]); });
    const name = await page.evaluate(() => { const c = courses[0]; c.yearSemester = '5-2'; c.professor = '<b>새 교수</b>'; matrixData[c.id] = emptyMarks(); matrixData[c.id][9] = 0.5; initialMatrixData[c.id] = emptyMarks(); courses.pop(); return c.courseName; });
    await page.evaluate(() => saveCurrentVersion());
    const list = async () => (await api('GET', 'versionList')).slice(before().versionList.length);
    let made = await list();
    yes(made.length === 1 && /^\d{8}_\d\d:\d\d:\d\d 수정중$/.test(made[0]), `저장: ${made}`);
    same(await page.evaluate(() => [currentVersion.endsWith('수정중'), hasUnsavedChanges(), listPendingChanges().length]), [true, false, 2], '저장해도 변경 표시는 남는다');
    await page.evaluate(() => confirmAllChanges());
    await page.waitForTimeout(400);
    made = await list();
    yes(made.length === 2 && /확정$/.test(made[1]), `확정: ${made}`);
    same(await api('GET', `versions/${VERSION}`), before().versions[VERSION], '원래 버전');
    same(await page.evaluate(() => [currentVersion.endsWith('확정'), listPendingChanges().length, hasUnsavedChanges()]), [true, 0, false], '확정 뒤');
    const draft = await api('GET', `versions/${made[0]}`), final = await api('GET', `versions/${made[1]}`);
    same([draft.metadata.status, final.metadata.status, draft.metadata.description], ['draft', 'final', '수정 1 · 삭제 1'], '상태');
    same([draft.metadata.confirmedAs, JSON.stringify(draft.coursesTab.courses) === JSON.stringify(final.coursesTab.courses)], [made[1], true], '저장한 기록을 그대로 확정하면 같은 내용');
    const log = Object.values(final.settings.confirmLog);
    same(log.length, 1, '기록 수');
    // 수정중 버전을 다시 열면 변경 표시가 살아 있다
    await page.evaluate(v => restoreVersion(v), made[0]);
    same(await page.evaluate(() => listPendingChanges().length), 2, '수정중으로 돌아가기');
    await page.evaluate(v => restoreVersion(v), made[1]);
    const edit = log[0].items.find(x => x.type === '수정');
    same([edit.name, edit.changes.map(c => [c[0], c[2]])], [name, [['학년학기', '5-2'], ['담당교수', '<b>새 교수</b>'], ['10. 건축과 도시설계', '◐']]], '수정');
    same(log[0].items.filter(x => x.type === '삭제').length, 1, '삭제');
    await page.evaluate(() => toggleChangeHistoryPanel());
    same(await page.locator('#confirmLog details').count(), 1, '화면');
    yes((await page.evaluate(() => document.querySelector('#confirmLog').textContent)).includes('<b>새 교수</b>'), '글자 그대로 보여야 한다');
    same(page.failed, [], '오류');
});

test('이름을 붙인 기록은 안이 되고, 안과 확정본을 서로 바꿀 수 있다', async () => {
    const page = await openApp();
    await unlock(page);
    await page.evaluate(() => { autoSaveOn = false; courses[3].courseName = '바뀐 과목'; recordUndo(); });
    await saveAndName(page, '회의안');
    const status = () => api('GET', 'versions/회의안/metadata/status');
    same([await status(), await page.evaluate(() => [isDraftVersion('회의안'), hasUnsavedChanges()])], ['draft', [true, false]], '저장');
    await page.evaluate(() => showVersionManager());
    const line = page.locator('.version-item[data-version-name="회의안"]');
    await page.click('.version-item.working');
    await page.click('#versionActions [data-action=records]'); // 지금 고치는 것의 기록은 위쪽 창에서 다룬다
    const content = await api('GET', 'versions/회의안/coursesTab');
    same(await page.locator('#draftRecords ol button').count(), await page.locator('#draftRecords li').count(), '줄에는 되풀이되는 단추가 없다');
    await page.evaluate(() => setVersionStatus('회의안', 'final'));
    await page.waitForTimeout(500);
    await page.evaluate(() => showVersionManager());
    same([await status(), await line.locator('.version-status').innerText(), await page.evaluate(() => [listPendingChanges().length, hasUnsavedChanges()])], ['final', '확정', [0, false]], '확정본으로');
    await line.click();
    await page.click('#versionActions [data-action=status]');
    await page.waitForTimeout(500);
    same([await status(), await api('GET', 'versions/회의안/coursesTab')], ['draft', content], '다시 안으로');
    same(page.failed, [], '오류');
});

test('버전 정리 묶음은 상태와 자리만 바꾸고 내용은 그대로 둔다', async () => {
    const bundle = JSON.parse(await readFile(join(ROOT, 'imports/20261226-arrange.json'), 'utf8')).arrange, all = [...bundle.finals.flatMap(f => [f.name, ...f.proposals]), ...bundle.archive];
    for (const name of all) await api('PUT', `versions/${name}`, { ...FIXTURE.versions[VERSION], metadata: { timestamp: 8e12 } });
    const old = (await api('GET', 'versionList')).filter(n => !all.includes(n)), mine = '새로 저장한 것';
    await api('PUT', `versions/${mine}`, { ...FIXTURE.versions[VERSION], coursesTab: { courses: [], initialCourses: FIXTURE.versions[VERSION].coursesTab.courses }, metadata: { timestamp: 9e12 } });
    await api('PUT', 'versionList', [...old, ...all, mine]);
    await api('PUT', 'versionOrder', [...all].reverse().concat(old));
    stored = await api('GET', '');
    const page = await openApp();
    await unlock(page);
    page.accept = false;
    await page.evaluate(() => { location.hash = '#import=20261226-arrange'; });
    await page.waitForTimeout(1500);
    same((await api('GET', '')).versions, before().versions, '거절하면 그대로');
    page.accept = true;
    await page.evaluate(() => { location.hash = ''; location.hash = '#import=20261226-arrange'; });
    await page.waitForTimeout(3000);
    const now = await api('GET', ''), strip = ({ metadata, ...rest }) => rest;
    for (const name of all) same(strip(now.versions[name]), strip(before().versions[name]), `${name} 내용`);
    same(old.every(n => JSON.stringify(now.versions[n]) === JSON.stringify(before().versions[n])), true, '다른 버전');
    same([...now.versionOrder].sort(), [...before().versionOrder].sort(), '빠진 버전이 없다');
    same(await page.evaluate(names => getVersionGroups().filter(g => g.names.some(n => names.includes(n))).map(g => g.names.filter(n => names.includes(n))), all.slice(0, -bundle.archive.length)), [...bundle.finals].reverse().flatMap(f => [[f.name], f.proposals]), '묶음');
    same([now.versions[mine].metadata.status, now.versions[mine].metadata.startedFrom], ['draft', bundle.finals[0].name], '상태 없이 저장된 최근 버전');
    same(await page.evaluate(names => names.map(isArchived), bundle.archive), bundle.archive.map(() => true), '보관');
    same(page.failed, [], '오류');
});

test('버전 관리는 지금 고치는 것과 완성본, 그 전의 작업을 나눠 보인다', async () => {
    const [now, final, older, first] = ['20260103_10:00:00 수정중', '20260102_10:00:05 확정', '20260101_10:00:00 수정중', '20251231_10:00:00 확정'];
    const time = { [now]: 4e12, [final]: 3e12, [older]: 2.9e12, [first]: 2.8e12 };
    for (const name of [now, final, older, first]) await api('PUT', `versions/${name}`, { ...FIXTURE.versions[VERSION], metadata: { status: name.endsWith('확정') ? 'final' : 'draft', timestamp: time[name], ...(name === now ? { startedFrom: final } : {}) } });
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), now, final, older, first]);
    await api('PUT', 'versionOrder', [now, final, older, first, ...before().versionOrder || before().versionList]);
    const page = await openApp();
    await unlock(page);
    await page.evaluate(() => showVersionManager());
    const shown = () => page.evaluate(() => [...document.querySelectorAll('.version-item')].filter(i => i.offsetHeight).map(i => i.dataset.versionName));
    let names = await shown();
    same(names.slice(0, 2), [now, final], '맨 위');
    yes(names.includes(first) && !names.includes(older), `접힌 작업: ${names}`);
    same(await page.evaluate(() => [...document.querySelectorAll('.version-heading')].map(h => h.textContent)), ['지금 고치는 중', '확정본'], '제목');
    yes((await page.textContent('.version-item .version-item-name')).includes('2026.01.02 10:00 확정에서 이어 고치는 중'), '시작한 버전');
    same(await page.evaluate(() => [document.querySelector('.version-item.working').dataset.versionName, document.querySelectorAll('.version-item.working').length]), [now, 1], '지금 고치는 것은 한 줄');
    same(await page.evaluate(() => [...document.querySelectorAll('.version-item:not(.draft)')].every(i => i.querySelector('.version-status.final'))), true, '확정 딱지');
    same(await page.locator('.version-now').count(), 1, '지금 보는 중은 한 곳');
    // 숨은 버전도 순서에서 빠지지 않는다
    await page.evaluate(() => saveVersionOrder());
    yes((await api('GET', 'versionOrder')).includes(older), '순서에서 빠졌다');
    await page.locator('.draft-group [data-action=toggle]').first().click();
    names = await shown();
    yes(names.includes(older), `펼친 작업: ${names}`);
    // 줄에는 단추가 없고, 고른 버전에 작동하는 한 벌이 아래에 있다
    same(await page.locator('#versionList .version-item button').count(), 0, '줄의 단추');
    const keys = () => page.evaluate(() => [document.querySelector('#versionActions b').textContent, ...[...document.querySelectorAll('#versionActions button')].filter(b => b.offsetWidth).map(b => b.dataset.action)]);
    const line = page.locator(`.version-item[data-version-name="${final}"]`);
    await line.click();
    same(await keys(), ['2026.01.02 10:00 확정', 'open', 'compare', 'rename', 'status', 'archive', 'delete'], '고른 확정본');
    await page.evaluate(() => setEditor(false));
    same((await keys()).slice(1), ['open', 'compare'], '잠겼을 때');
    await page.click('#versionActions [data-action=open]');
    await page.waitForTimeout(500);
    same(await page.evaluate(() => [currentVersion, document.getElementById('versionManagerModal').style.display]), [final, 'none'], '열기');
    same(page.failed, [], '오류');
});

test('변경 이력의 기준을 다른 버전으로 바꿔 보고, 저장에는 새어 들어가지 않는다', async () => {
    const old = JSON.parse(JSON.stringify(FIXTURE.versions[VERSION])), other = '예전 버전';
    const list = Object.values(old.coursesTab.courses), [renamed, gone] = list;
    renamed.courseName = '예전 이름';
    const key = Object.keys(old.coursesTab.courses).find(k => old.coursesTab.courses[k] === gone);
    old.coursesTab.courses[key] = { ...gone, id: 'old-only', courseName: '없어진 과목' };
    await api('PUT', `versions/${other}`, old);
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), other]);
    const page = await openApp();
    await unlock(page);
    await page.evaluate(() => { showTab('curriculum'); toggleChangeHistoryPanel(); });
    const own = await page.evaluate(() => JSON.stringify([initialCourses, initialMatrixData]));
    const start = await page.evaluate(() => listPendingChanges().length);
    await page.selectOption('#baselineBar select', other);
    const lines = await page.evaluate(() => [...document.querySelectorAll('#changeHistoryPanelList li')].map(li => li.textContent));
    yes(lines.some(t => t.includes('예전 이름')) && lines.some(t => t.startsWith('삭제없어진 과목')) && lines.some(t => t.startsWith(`추가${gone.courseName}`)), `목록: ${lines}`);
    yes((await page.textContent('#curriculumVersionText')).includes(other), '기준 이름');
    same(await page.evaluate(() => hasUnsavedChanges()), false, '기준을 바꾼 것은 수정이 아니다');
    // 견주는 동안 고치고 되돌리고 저장
    await page.evaluate(() => { courses[3].credits = 9; recordUndo(); undoEdit(); });
    same(await page.evaluate(() => [courses[3].credits === 9, baselineVersion]), [false, other], '되돌리기');
    await page.evaluate(() => { courses[3].credits = 9; });
    await page.evaluate(() => saveCurrentVersion());
    const saved = await page.evaluate(() => { const v = versions[currentVersion]; return JSON.stringify([v.coursesTab.initialCourses, v.matrixTab.initialMatrixData]); });
    yes(saved === own, '저장된 기준은 원래 것이어야 한다');
    same(await page.evaluate(() => [baselineVersion, hasUnsavedChanges()]), [other, false], '저장 뒤');
    await page.selectOption('#baselineBar select', '');
    same(await page.evaluate(() => [listPendingChanges().length, JSON.stringify([initialCourses, initialMatrixData])]), [start + 1, own], '원래 기준');
    // 다른 버전을 열면 기준은 처음으로
    await page.selectOption('#baselineBar select', other);
    await page.evaluate(v => restoreVersion(v), other);
    same(await page.evaluate(() => baselineVersion), '', '버전을 열면');
    same(page.failed, [], '오류');
});

test('닫거나 다른 버전을 열거나 편집을 끝내기 전에 저장할지 묻는다', async () => {
    const other = '20260101_10:00:05 확정';
    await api('PUT', `versions/${other}`, { ...FIXTURE.versions[VERSION], metadata: { status: 'final', timestamp: 1 } });
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), other]);
    const page = await openApp();
    await unlock(page);
    const versionCount = async () => (await api('GET', 'versionList')).length, first = await versionCount();
    const edit = n => page.evaluate(k => { courses[3].credits = k; }, n);
    const press = async name => { await page.locator('.ask-dialog').getByRole('button', { name, exact: true }).click(); await page.waitForTimeout(500); };
    page.accept = null;
    page.removeAllListeners('dialog');
    let native = 0;
    page.on('dialog', d => { native++; return d.dismiss(); });
    // 창 닫기: 브라우저 창에서 남기를 고르면 저장할지 묻는다
    await page.mouse.click(5, 5);
    await edit(7);
    await page.close({ runBeforeUnload: true });
    await page.waitForSelector('.ask-dialog');
    same(native, 1, '브라우저 창');
    await press('저장');
    same([await versionCount(), await page.evaluate(() => hasUnsavedChanges())], [first + 1, false], '저장');
    // 다른 버전 열기: 취소, 저장, 저장 안 함
    await edit(8);
    const now = await page.evaluate(() => currentVersion);
    const open = async (name, answer) => { await page.evaluate(v => { restoreVersion(v); }, name); await press(answer); };
    await open(other, '취소');
    same(await page.evaluate(() => [currentVersion, courses[3].credits]), [now, 8], '취소');
    await open(other, '저장');
    same([await page.evaluate(() => currentVersion), await versionCount()], [other, first + 2], '저장하고 열기');
    await edit(9);
    await open(now, '저장 안 함');
    same([await page.evaluate(() => [currentVersion, Number(courses[3].credits)]), await versionCount()], [[now, 7], first + 2], '저장 안 함');
    // 편집 끝
    await edit(9);
    await page.evaluate(() => { lockEditing(); });
    await press('저장');
    await page.waitForTimeout(500);
    same([await page.evaluate(() => isEditor), await versionCount()], [false, first + 3], '저장하고 편집 끝');
    same(page.failed, [], '오류');
});

test('두 확정본 사이의 저장은 수정중 하나로 묶이고 그 안에서 기록을 찾아본다', async () => {
    const made = [['A 확정', 'final'], ['20270101_10:00:00 수정중', 'draft'], ['20270102_10:00:00 수정중', 'draft'], ['20270103_10:00:00 수정중', 'draft'], ['B 확정', 'final']];
    for (const [i, [name, status]] of made.entries()) await api('PUT', `versions/${name}`, { ...FIXTURE.versions[VERSION], metadata: { status, timestamp: 1.9e12 + i } });
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), ...made.map(m => m[0])]);
    const page = await openApp();
    const now = () => page.evaluate(() => currentVersion), settle = () => page.waitForTimeout(300);
    await page.evaluate(() => restoreVersion('B 확정'));
    same([await now(), await page.isVisible('#draftRecordButton')], ['B 확정', false], '확정본');
    await page.evaluate(() => showVersionManager());
    await page.locator('.draft-group [data-action=toggle]').first().click();
    await page.click(`.version-item[data-version-name="${made[3][0]}"]`);
    await page.click('#versionActions [data-action=open]');
    await settle();
    same([await now(), (await page.innerText('#draftRecordButton')).replace(' ▾', '')], [made[3][0], '기록 3/3'], '수정중은 최신 기록부터');
    await page.click('#draftRecordButton');
    same(await page.locator('#draftRecords li').count(), 3, '기록 수');
    await page.locator('#draftRecords li button').nth(1).click();
    await settle();
    same([await now(), await page.isVisible('#draftRecords')], [made[2][0], true], '이전 기록');
    await page.click(`#draftRecords [data-name="${made[1][0]}"]`);
    await settle();
    same(await now(), made[1][0], '골라서 열기');
    await page.keyboard.press('Escape');
    same(await page.isVisible('#draftRecords'), false, '닫기');
    same(await page.locator('.version-info-line button').allInnerTexts().then(t => t.length), 2, '이름과 기록 단추뿐이다');
    same(page.failed, [], '오류');
});

test('확정은 기록을 더 만들지 않고, 저장한 기록을 확정하면 그 기록에 적힌다', async () => {
    const page = await openApp();
    await unlock(page);
    const credits = name => page.evaluate(v => Number(versions[v].coursesTab.courses[0].credits), name);
    const edit = async n => { await page.evaluate(k => { courses[0].credits = k; }, n); };
    const newest = () => page.evaluate(() => getVersionOrder().slice(0, 5));
    for (const n of [7, 8]) { await edit(n); await page.evaluate(() => saveCurrentVersion()); await page.waitForTimeout(1100); }
    const old = (await newest())[1];
    same(await credits(old), 7, '옛 기록');
    await page.evaluate(v => restoreVersion(v), old);
    await page.evaluate(() => confirmAllChanges());
    await page.waitForTimeout(1100);
    const count = () => page.evaluate(() => Object.keys(versions).length), total = await count();
    const [first] = await newest();
    same([await credits(first), await page.evaluate(v => getConfirmedAs(v), old)], [7, first], '옛 기록에서 확정');
    await edit(9);
    await page.evaluate(() => confirmAllChanges());
    const [final] = await newest(), last = old;
    same([await credits(final), await count(), (await api('GET', `versions/${final}/metadata`)).startedFrom], [9, total + 1, first], '저장 안 하고 확정하면 확정본만 생긴다');
    await page.evaluate(v => renameVersion(v, '2027 최종', ''), first);
    same((await api('GET', `versions/${last}/metadata`)).confirmedAs, '2027 최종', '확정본 이름을 바꾸면 따라간다');
    same(page.failed, [], '오류');
});

test('확정본을 고치면 수정중 기록에 자동 저장되고 확정본은 그대로다', async () => {
    const final = 'A 확정';
    await api('PUT', `versions/${final}`, { ...FIXTURE.versions[VERSION], metadata: { status: 'final', timestamp: 1.7e12 } });
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), final]);
    const kept = await api('GET', `versions/${final}`);
    const page = await openApp();
    await unlock(page);
    await page.evaluate(v => restoreVersion(v), final);
    const memory = await page.evaluate(v => JSON.stringify(versions[v]), final);
    await page.evaluate(() => { autoSaveOn = true; AUTO_SAVE.wait = 300; });
    const made = async () => (await api('GET', 'versionList')).slice(before().versionList.length + 1);
    const edit = async n => { await page.evaluate(k => { courses[0].credits = k; versions[currentVersion].matrixTab.matrixTitleText = `제목 ${k}`; recordUndo(); }, n); await page.waitForTimeout(1300); };
    const saved = async name => { const v = await api('GET', `versions/${name}`); return [Object.values(v.coursesTab.courses)[0].credits, v.metadata.status, !!v.metadata.auto]; };
    await edit(7);
    let list = await made();
    same(list.length, 1, '새 수정중');
    same(await saved(list[0]), [7, 'draft', true], '내용');
    same(await page.evaluate(() => [currentVersion, hasUnsavedChanges()]), [list[0], false], '화면');
    same(await api('GET', `versions/${final}`), kept, '서버의 확정본');
    yes(await page.evaluate(v => JSON.stringify(versions[v]), final) === memory, '화면이 가진 확정본도 그대로');
    // 이어서 고치면 같은 기록에
    await edit(8);
    same([(await made()).length, (await saved(list[0]))[0]], [1, 8], '이어 쓰기');
    // 되돌리기도 저장된다
    await page.evaluate(() => undoEdit());
    await page.waitForTimeout(1300);
    same((await saved(list[0]))[0], 7, '되돌리기');
    // 글을 쓰는 동안에는 기다린다
    await page.evaluate(() => { const i = document.body.appendChild(document.createElement('input')); i.id = 'typing'; i.focus(); });
    await edit(6);
    same((await saved(list[0]))[0], 7, '쓰는 중');
    await page.evaluate(() => document.getElementById('typing').remove());
    await page.waitForTimeout(1800);
    same((await saved(list[0]))[0], 6, '다 쓴 뒤');
    // 저장을 누르면 굳고, 다시 고치면 새 기록
    await page.evaluate(() => saveCurrentVersion());
    same([(await made()).length, await saved(list[0])], [1, [6, 'draft', false]], '저장');
    await edit(5);
    list = await made();
    same([list.length, (await saved(list[0]))[0], (await saved(list[1]))[0]], [2, 6, 5], '새 기록');
    // 확정하면 자동 저장은 그 확정본이 되고 기록으로 남지 않는다
    const auto = list[1];
    await page.evaluate(() => confirmAllChanges());
    await page.waitForTimeout(500);
    list = await made();
    same([list.length, list[1].endsWith('확정'), await api('GET', `versions/${auto}`), (await saved(list[1]))[0]], [2, true, null, 5], '확정');
    same(page.failed, [], '오류');
});

test('자동 저장은 하나만 고쳐 쓰고, 저장·이름 붙이기·버리기로 정리된다', async () => {
    const final = 'A 확정', other = 'B안';
    await api('PUT', `versions/${final}`, { ...FIXTURE.versions[VERSION], metadata: { status: 'final', timestamp: 1.7e12 } });
    await api('PUT', `versions/${other}`, { ...FIXTURE.versions[VERSION], metadata: { status: 'draft', timestamp: 1.71e12, startedFrom: final } });
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), final, other]);
    let page = await openApp();
    await unlock(page);
    const on = () => page.evaluate(() => { autoSaveOn = true; AUTO_SAVE.wait = 300; });
    const edit = async n => { await page.evaluate(k => { courses[0].credits = k; recordUndo(); }, n); await page.waitForTimeout(1300); };
    const autos = async () => Object.entries(await api('GET', 'versions')).filter(([, v]) => v.metadata?.auto).map(([n, v]) => [n, Object.values(v.coursesTab.courses)[0].credits]);
    const label = () => page.innerText('#draftRecordButton').then(t => t.replace(' ▾', ''));
    await page.evaluate(v => restoreVersion(v), final);
    await on();
    await edit(7);
    const [[first]] = await autos();
    same(await label(), '자동 저장', '단추');
    // 새로고침해도 이어 쓴다
    await page.reload();
    await page.waitForFunction(() => typeof isEditor !== 'undefined' && isEditor && currentVersion, null, { timeout: 15000 });
    await page.waitForTimeout(800);
    await on();
    await edit(8);
    same(await autos(), [[first, 8]], '새로고침 뒤');
    await page.click('#draftRecordButton');
    same(await page.evaluate(() => [document.querySelector('.pending-work b').textContent, document.querySelectorAll('#draftRecords li').length]), ['자동 저장', 1], '기록 창');
    await page.evaluate(() => toggleDraftRecords(false));
    // 다른 버전을 고치면 묻고, 남기면 기록이 된다
    await page.evaluate(v => restoreVersion(v), other);
    page.accept = true;
    page.said.length = 0;
    await edit(5);
    await page.waitForTimeout(1200);
    yes(page.said.some(t => t.includes("'자동 저장'에 남아")), `물음: ${page.said}`);
    let now = await autos();
    same([now.length, now[0][1], !!(await api('GET', `versions/${first}`)).metadata.auto], [1, 5, false], '남기기');
    same(Object.values((await api('GET', `versions/${other}`)).coursesTab.courses)[0].credits === 5, false, '안은 그대로');
    // 이름을 붙여 저장하면 그리로 옮겨 간다
    await saveAndName(page, '이름 붙인 안');
    same([await autos(), (await api('GET', 'versionList')).includes(now[0][0]), await api('GET', `versions/${now[0][0]}`), Object.values((await api('GET', 'versions/이름 붙인 안')).coursesTab.courses)[0].credits], [[], false, null, 5], '이름 붙이기');
    // 버리면 시작한 버전으로 돌아가고 지운 버전에 남는다
    await edit(3);
    now = await autos();
    same(now.length, 1, '새 자동 저장');
    await page.evaluate(() => toggleDraftRecords(true));
    await page.click('#draftRecords [data-pending=discard]');
    await page.waitForTimeout(900);
    same([await autos(), await page.evaluate(() => [currentVersion, hasUnsavedChanges()]), !!(await api('GET', `settings/backupIndex/${now[0][0]}`))], [[], [final, false], true], '버리기');
    // 되살리면 보통 기록이다
    await page.evaluate(async name => restoreBackup(name, Object.keys(await loadDataFromFirebase(`settings/backupIndex/${name}`))[0]), now[0][0]);
    same([await autos(), !!(await api('GET', `versions/${now[0][0]}`))], [[], true], '되살리기');
    same(page.failed, [], '오류');
});

test('긴 이전 과목명이 있어도 이수모형의 학기 칸 너비가 모두 같다', async () => {
    const page = await openApp({ viewport: { width: 1500, height: 900 } });
    await page.evaluate(() => { initialCourses.forEach((c, i) => { if (i % 2) c.courseName = `아주 긴 이전 과목 이름 캡스톤디자인건축설계 ${i}`; }); showTab('curriculum'); renderCurriculumTable(); });
    await page.waitForTimeout(600);
    const seen = await page.evaluate(() => {
        const table = document.querySelector('.curriculum-table'), row = [...table.rows].find(r => r.cells.length === 10 && /학기/.test(r.cells[0].textContent));
        const names = [...table.querySelectorAll('.course-block-original-name')].filter(e => e.textContent);
        return { widths: [...row.cells].map(c => c.offsetWidth), over: table.offsetWidth - table.parentElement.clientWidth, names: names.length, hidden: names.filter(e => e.offsetWidth < 40 || !e.offsetHeight).length };
    });
    yes(Math.max(...seen.widths) - Math.min(...seen.widths) <= 2, `너비 ${seen.widths}`);
    yes(seen.over <= 2 && seen.names > 3 && !seen.hidden, JSON.stringify(seen));
    same(page.failed, [], '오류');
});

test('수정중 기록마다 어느 버전에서 시작했는지 남는다', async () => {
    for (const [i, name] of ['A 확정', 'B 확정'].entries()) await api('PUT', `versions/${name}`, { ...FIXTURE.versions[VERSION], metadata: { status: 'final', timestamp: 1.7e12 + i } });
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), 'A 확정', 'B 확정']);
    const page = await openApp();
    await unlock(page);
    const saveFrom = async (name, n) => {
        await page.evaluate(v => restoreVersion(v), name);
        await page.evaluate(k => { courses[0].credits = k; }, n);
        await page.evaluate(() => saveCurrentVersion());
        await page.waitForTimeout(1100);
        return page.evaluate(() => currentVersion);
    };
    const start = async name => (await api('GET', `versions/${name}/metadata`)).startedFrom;
    const first = await saveFrom('A 확정', 7), second = await saveFrom('B 확정', 8), third = await saveFrom(first, 9);
    same([await start(first), await start(second), await start(third)], ['A 확정', 'B 확정', 'A 확정'], '시작한 버전');
    // 이름을 바꾸면 따라가고, 창에 보인다
    await page.evaluate(() => renameVersion('A 확정', '2027 최종', ''));
    same([await start(first), await start(second)], ['2027 최종', 'B 확정'], '이름 바꾸기');
    await page.click('#draftRecordButton');
    same(await page.locator('#draftRecords .started-from').allInnerTexts(), ["'B 확정'에서 시작"], '묶음과 다른 시작만 적는다');
    // 긴 저장 이름 대신 버전 이름과 기록 번호로 부르고, 기록은 위쪽 창에서 지운다
    same(await page.evaluate(() => [document.getElementById('currentVersion').textContent, document.getElementById('curriculumVersionText').textContent]), ['2027 최종에서 이어 고치는 중', '2027 최종에서 이어 고치는 중 · 기록 4'], '이름'); // 시험 자료에 옛 기록이 하나 더 있다
    page.accept = true;
    await page.click('#draftRecords [data-tool=delete]');
    await page.waitForTimeout(900);
    same([await page.evaluate(() => currentVersion), await api('GET', `versions/${third}`), await page.locator('#draftRecords li').count()], [second, null, 3], '기록 삭제');
    // 여기서 확정하고, 알림에서 확정본 이름을 붙인다
    await page.click('#draftRecords [data-tool=confirm]');
    await nameIt(page, '2028 최종');
    same([await page.evaluate(() => [currentVersion, isDraftVersion('2028 최종'), document.getElementById('currentVersion').textContent, document.getElementById('draftRecordButton').hidden, versions[getVersionOrder()[1]].metadata.confirmedAs]), (await api('GET', 'versions/2028 최종/metadata')).status], [['2028 최종', false, '2028 최종', true, '2028 최종'], 'final'], '확정');
    same(page.failed, [], '오류');
});

test('공통가치의 오른쪽은 표와 과목별 배정을 오가고, 두 영역의 너비를 끌어서 바꾼다', async () => {
    const page = await openApp({ viewport: { width: 1600, height: 900 } });
    await unlock(page);
    await page.evaluate(() => showTab('commonValues'));
    await page.waitForTimeout(600);
    const seen = () => page.evaluate(() => [!!document.getElementById('commonValuesTable').offsetHeight, document.querySelectorAll('.value-dot').length > 10, !!document.querySelector('#commonValuesNetworkGraph').offsetHeight]);
    same(await seen(), [true, false, true], '표');
    await page.click('#valueSideSwitch [data-side=assign]');
    await page.waitForTimeout(400);
    same(await seen(), [false, true, true], '배정');
    same(await page.locator('.value-view-bar [data-view]').count(), 3, '왼쪽 보기');
    // 아래쪽에서 눌러도 보던 자리가 그대로다
    const scroll = () => page.evaluate(() => document.getElementById('valueAssignBox').scrollTop);
    await page.evaluate(() => { document.getElementById('valueAssignBox').scrollTop = 300; });
    const before = await scroll();
    await page.evaluate(() => [...document.querySelectorAll('.value-dot:not([disabled])')].find(d => d.getBoundingClientRect().top > 400).click());
    await page.waitForTimeout(300);
    yes(before > 0 && Math.abs(await scroll() - before) < 3, '자리');
    // 배정 화면이어도 표를 내보낸다
    const exported = await page.evaluate(() => { const { root } = withoutFit(() => buildExportStage(document.querySelector('#commonValues .value-table-side'), {})); const found = !!document.querySelector('#exportRoot #commonValuesTable, #exportRoot .common-values-table')?.offsetHeight; document.getElementById('exportHost').remove(); return found; });
    yes(exported, '내보내기');
    await page.click('#valueSideSwitch [data-side=table]');
    await page.waitForTimeout(400);
    // 너비
    const left = () => page.evaluate(() => document.querySelector('#commonValuesNetworkGraph').offsetWidth);
    const start = await left(), bar = await page.locator('#valueSplitter').boundingBox();
    await page.mouse.move(bar.x + 7, 400); await page.mouse.down(); await page.mouse.move(bar.x - 193, 400, { steps: 6 }); await page.mouse.up();
    await page.waitForTimeout(500);
    yes(Math.abs(start - 200 - await left()) < 12, `끌기: ${start} → ${await left()}`);
    yes(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '가로로 넘침');
    await page.reload();
    await page.waitForTimeout(2500);
    await page.evaluate(() => showTab('commonValues'));
    await page.waitForTimeout(600);
    const split = () => page.evaluate(() => document.querySelector('#commonValues > .table-container').classList.contains('split'));
    yes(Math.abs(start - 200 - await left()) < 12, '다시 열어도 그대로');
    await page.click('[data-view=fields]');
    same(await split(), false, '다른 보기는 제 너비');
    await page.click('[data-view=map]');
    same(await split(), true, '돌아오면 정한 너비');
    await page.dblclick('#valueSplitter');
    await page.waitForTimeout(500);
    same(await split(), false, '두 번 누르면 처음 너비');
    same(page.failed, [], '오류');
});

test('변경 이력은 시작한 확정본이 기준이고, 시작 버전을 직접 정할 수 있다', async () => {
    // A에는 옛 기준(7학점)이 저장돼 있다
    const a = JSON.parse(JSON.stringify(FIXTURE.versions[VERSION])), clone = x => JSON.parse(JSON.stringify(x));
    a.coursesTab.initialCourses = clone(a.coursesTab.courses);
    a.matrixTab.initialMatrixData = clone(a.matrixTab.matrixData);
    Object.values(a.coursesTab.initialCourses)[0].credits = 7;
    const b = clone(a); Object.values(b.coursesTab.courses)[1].credits = 8;
    for (const [i, [name, data]] of [['A안', a], ['B안', b]].entries()) await api('PUT', `versions/${name}`, { ...data, metadata: { status: 'final', timestamp: 1.7e12 + i } });
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), 'A안', 'B안']);
    const kept = await api('GET', 'versions/A안');
    const page = await openApp();
    await unlock(page);
    const changes = () => page.evaluate(() => listPendingChanges().flatMap(x => (x.changes || []).map(c => `${c[1]}→${c[2]}`)));
    const first = () => page.evaluate(() => document.querySelector('#baselineBar option').textContent);
    await page.evaluate(() => { restoreVersion('A안'); toggleChangeHistoryPanel(); });
    await page.waitForTimeout(400);
    same([await changes(), await first(), await page.evaluate(() => hasUnsavedChanges())], [[], '시작 버전 (A안)', false], '확정본을 열면');
    await page.selectOption('#baselineBar select', '@stored');
    same((await changes())[0].slice(0, 2), '7→', '옛 기준도 볼 수 있다');
    await page.selectOption('#baselineBar select', '');
    const old = await page.evaluate(() => String(courses[2].credits));
    await page.evaluate(() => { courses[2].credits = 5; });
    await page.evaluate(() => saveCurrentVersion());
    same([await changes(), await first()], [[`${old}→5`], '시작 버전 (A안)'], '고친 것만');
    same(await api('GET', 'versions/A안'), kept, 'A안은 그대로');
    // 시작 버전을 B로
    await page.selectOption('#baselineBar select', 'B안');
    await page.click('#adoptBaseline');
    const wanted = await changes();
    same([wanted.length, await first(), await page.evaluate(() => hasUnsavedChanges())], [2, '시작 버전 (B안)', true], '바꾼 뒤');
    await page.evaluate(() => saveCurrentVersion());
    const name = await page.evaluate(() => currentVersion);
    same((await api('GET', `versions/${name}/metadata`)).startedFrom, 'B안', '저장');
    await page.reload(); await page.waitForTimeout(2500);
    await page.evaluate(v => { restoreVersion(v); toggleChangeHistoryPanel(); }, name);
    await page.waitForTimeout(400);
    same([await changes(), await first()], [wanted, '시작 버전 (B안)'], '다시 열어도');
    same(page.failed, [], '오류');
});

test('수정중 안의 기록끼리 비교하고, 넘기면 바로 앞 기록과의 차이가 따라온다', async () => {
    const at = (n, credits) => { const v = JSON.parse(JSON.stringify(FIXTURE.versions[VERSION])); Object.values(v.coursesTab.courses)[0].credits = credits[0]; Object.values(v.coursesTab.courses)[1].credits = credits[1]; v.metadata = { status: n ? 'draft' : 'final', timestamp: Date.now() - 60000 + n }; return v; };
    const names = ['A안', '20270101_10:00:00 수정중', '20270102_10:00:00 수정중', '20270103_10:00:00 수정중'];
    for (const [i, credits] of [[1, 1], [7, 1], [7, 8], [9, 8]].entries()) await api('PUT', `versions/${names[i]}`, at(i, credits));
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), ...names]);
    const page = await openApp();
    await unlock(page);
    const changes = () => page.evaluate(() => listPendingChanges().flatMap(x => (x.changes || []).map(c => `${c[1]}→${c[2]}`)));
    const settle = () => page.waitForTimeout(500);
    await page.evaluate(v => restoreVersion(v), names[3]);
    await settle();
    await page.evaluate(() => toggleChangeHistoryPanel());
    await page.selectOption('#baselineBar select', '@previous');
    same(await changes(), ['7→9'], '바로 앞 기록');
    await page.click('#baselineBar [data-step="1"]'); await settle();
    same([await page.evaluate(() => currentVersion), await changes()], [names[2], ['1→8']], '넘기면 따라온다');
    // 고쳐서 새 기록이 생기면 방금 보던 기록이 바로 앞이 되는 것은 맨 위 기록일 때다
    await page.click('#baselineBar [data-step="-1"]'); await settle();
    await page.evaluate(() => { courses[0].credits = 4; });
    await page.evaluate(() => saveCurrentVersion()); await settle();
    same(await changes(), ['9→4'], '새 기록');
    // 기록 창에서 골라 비교
    await page.click('#draftRecordButton');
    await page.click('#draftRecords [data-tool=compare]'); await settle();
    same([await changes(), await page.isVisible('#draftRecords'), await page.isVisible('#changeHistoryPanel')], [['9→4'], false, true], '앞 기록과 비교');
    same(await page.evaluate(() => hasUnsavedChanges()), false, '비교는 수정이 아니다');
    // 표에서 과목을 가리키면 그 과목의 줄이 마우스 높이에 온다. 한 과목의 줄은 붙어 있다
    await page.evaluate(() => { showTab('curriculum'); courses.forEach((c, i) => { if (i > 2) c.professor = `교수 ${i}`; }); const c = courses[12]; toggleCourseValue(c.id, 'value1'); toggleCourseValue(c.id, 'value2'); renderChangeHistoryPanel(); });
    await settle();
    for (const at of [12, 25]) {
        const id = await page.evaluate(i => courses[i].id, at), block = page.locator(`.curriculum-table .course-block[data-course-id="${id}"]:not(.ghost)`).first();
        await block.scrollIntoViewIfNeeded(); await block.dispatchEvent('mouseenter', { clientY: 330 }); await page.waitForTimeout(100);
        const seen = await page.evaluate(id => { const all = [...document.querySelectorAll('#changeHistoryPanelList li')], on = all.filter(l => l.classList.contains('pointed')), box = document.getElementById('changeHistoryPanelList').parentElement.getBoundingClientRect(), r = on.map(l => l.getBoundingClientRect()); return [on.every(l => l.dataset.id === id), on.length === all.filter(l => l.dataset.id === id).length && on.length > 0, all.indexOf(on.at(-1)) - all.indexOf(on[0]) === on.length - 1, r[0].top <= 332 && r.at(-1).bottom >= 328 || Math.abs(r.at(-1).bottom - box.bottom) < 3, r.at(-1).bottom <= box.bottom + 2]; }, id);
        same(seen, [true, true, true, true, true], `가리킨 과목 ${at}`);
        await block.dispatchEvent('mouseleave');
    }
    await page.evaluate(() => { courses.forEach((c, i) => { if (i > 2) c.professor = initialCourses.find(o => o.id === c.id).professor; }); const c = courses[12]; toggleCourseValue(c.id, 'value1'); toggleCourseValue(c.id, 'value2'); });
    // 견주는 중에도 한 줄씩 취소할 수 있다: 앞 기록의 값으로 돌아간다
    await page.evaluate(() => { courses[0].professor = '새 교수'; const id = courses[1].id; matrixData[id] = matrixData[id].map((v, i) => i < 2 ? (v ? 0 : 1) : v); courses.push({ ...courses[2], id: 'new-one', courseName: '새 과목' }); renderChangeHistoryPanel(); });
    const marksBefore = await page.evaluate(() => initialMatrixData[courses[1].id].slice(0, 2));
    page.accept = true;
    for (let left = 3; left; left--) {
        same(await page.locator('#changeHistoryPanelList .change-history-delete-btn').count(), left, '취소 단추');
        const shown = () => page.evaluate(() => Number(getComputedStyle(document.querySelector('#changeHistoryPanelList .change-history-delete-btn')).opacity));
        await page.mouse.move(2, 2); await settle();
        same(await shown(), 0, '평소에는 숨는다');
        await page.locator('#changeHistoryPanelList li').first().hover(); await settle();
        same(await shown(), 1, '마우스를 올리면 나온다');
        await page.locator('#changeHistoryPanelList .change-history-delete-btn').first().click(); await settle();
    }
    same(await page.evaluate(() => [Number(courses[0].credits), courses[0].professor === '새 교수', matrixData[courses[1].id].slice(0, 2), courses.some(c => c.id === 'new-one')]), [9, false, marksBefore, false], '한 줄씩 취소');
    await page.click('#endCompare'); await settle();
    same(await page.evaluate(() => [baselineVersion, document.getElementById('changeHistoryActions').style.display]), ['', 'block'], '비교 끝내기');
    same(page.failed, [], '오류');
});

test('확정은 버전 관리, 기록 창, 변경 이력에 있고, 달라진 것이 없어도 남아 있다', async () => {
    const start = 'A 확정본';
    await api('PUT', `versions/${start}`, { ...FIXTURE.versions[VERSION], metadata: { status: 'final', timestamp: 1.79e12 } });
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), start]);
    const page = await openApp();
    await unlock(page);
    await page.evaluate(v => restoreVersion(v), start);
    await page.evaluate(() => { autoSaveOn = false; toggleChangeHistoryPanel(); });
    const box = '#changeHistoryActions', confirm = page.locator('#confirmChangesBtn');
    same(await page.locator(box).isVisible(), false, '확정본에서는 확정할 것이 없다');
    const edit = async n => { await page.evaluate(k => { courses[0].credits = k; renderChangeHistoryPanel(); recordUndo(); }, n); };
    await edit(7);
    await page.evaluate(() => saveCurrentVersion());
    await page.waitForTimeout(600);
    same(await page.locator('#changeHistoryPanelList .change-history-apply-btn').count(), 0, '줄마다 반영하는 단추는 없다');
    page.accept = true;
    await page.locator('#changeHistoryPanelList .change-history-delete-btn').first().click();
    await page.waitForTimeout(400);
    same([await page.locator('#changeHistoryPanelList .change-history-delete-btn').count(), await confirm.isVisible(), await page.locator('#resetChangesBtn').isVisible()], [0, true, false], '달라진 것이 없을 때');
    await page.evaluate(() => { toggleChangeHistoryPanel(); showVersionManager(); });
    yes(await page.locator('#versionActions [data-action=confirm]').isVisible(), '버전 관리');
    await page.evaluate(() => { closeVersionManager(); autoSaveOn = true; AUTO_SAVE.wait = 300; });
    await edit(5);
    await page.waitForTimeout(1300);
    same(await page.evaluate(() => isPending(currentVersion)), true, '자동 저장');
    await page.click('#draftRecordButton');
    same(await page.locator('#draftRecords footer button').allInnerTexts().then(t => t.includes('확정') && !t.includes('삭제')), true, '자동 저장을 볼 때의 기록 창');
    await page.keyboard.press('Escape');
    await page.evaluate(() => showVersionManager());
    await page.click('#versionActions [data-action=confirm]');
    await nameIt(page, start);
    yes((await page.innerText('#versionRenameDialog .edit-lock-error')).includes('이미 있습니다'), '같은 이름');
    await nameIt(page, '2027 최종');
    const made = await api('GET', 'versions/2027 최종');
    same([made.metadata.status, made.metadata.startedFrom, Object.values(made.coursesTab.courses)[0].credits, await page.evaluate(() => [currentVersion, getPendingRecord(), hasUnsavedChanges(), document.querySelectorAll('dialog[open]').length])], ['final', start, 5, ['2027 최종', '', false, 0]], '이름 붙여 확정');
    same(page.failed, [], '오류');
});

test('예전에 한 줄만 반영한(✓) 것도 시작 버전과의 차이로 나오고, 지난 확정 기록은 확정본에서만 보인다', async () => {
    const start = 'A 확정본', draft = '한 줄 반영', base = structuredClone(FIXTURE.versions[VERSION]), list = c => Object.values(c);
    base.coursesTab.initialCourses = base.coursesTab.courses;
    base.metadata = { status: 'final', timestamp: 1.79e12 };
    base.settings = { ...base.settings, confirmLog: [{ at: 1, single: true, items: [{ type: '수정', name: '옛 확정', changes: [] }] }] };
    const edited = structuredClone(base), [one, two] = list(edited.coursesTab.courses);
    edited.coursesTab.initialCourses = structuredClone(edited.coursesTab.courses);
    one.credits = 7; two.credits = 8;
    list(edited.coursesTab.initialCourses)[0].credits = 7; // ✓로 반영된 과목은 기준도 바뀌어 있다
    edited.metadata = { status: 'draft', startedFrom: start, timestamp: 1.791e12 };
    edited.settings.confirmLog = [{ at: 2, single: true, items: [{ type: '수정', name: one.courseName, changes: [['학점', '3', '7']] }] }, ...edited.settings.confirmLog];
    await api('PUT', `versions/${start}`, base);
    await api('PUT', `versions/${draft}`, edited);
    await api('PUT', 'versionList', [...await api('GET', 'versionList'), start, draft]);
    await api('PUT', 'currentVersion', draft);
    const kept = await api('GET', '');
    const page = await openApp();
    const seen = () => page.evaluate(() => [currentVersion, listPendingChanges().filter(x => x.changes.some(c => c[0] === '학점')).map(x => x.changes.find(c => c[0] === '학점')[2]), confirmLog.map(l => l.at), document.getElementById('confirmLog').hidden]);
    await page.evaluate(() => toggleChangeHistoryPanel());
    same(await seen(), [draft, ['7', '8'], [1], true], '처음 열 때');
    await unlock(page);
    await page.evaluate(v => restoreVersion(v), start);
    same(await seen(), [start, [], [1], false], '확정본');
    await page.evaluate(v => restoreVersion(v), draft);
    same([await seen(), await page.evaluate(() => hasUnsavedChanges())], [[draft, ['7', '8'], [1], true], false], '다시 열 때');
    same((await api('GET', '')).versions, kept.versions, '여는 것만으로는 아무것도 쓰지 않는다');
    same(page.failed, [], '오류');
});

test('저장을 누르면 이름을 묻고, 그대로 두면 날짜와 시각으로 남는다', async () => {
    const page = await openApp();
    await unlock(page);
    await page.evaluate(() => { autoSaveOn = false; });
    await page.click('.btn-save');
    same(await page.locator('#versionRenameDialog').count(), 0, '바뀐 것이 없으면 묻지 않는다');
    const edit = n => page.evaluate(k => { courses[0].credits = k; recordUndo(); }, n), credits = async name => (await api('GET', `versions/${name}/coursesTab/courses/0/credits`));
    await edit(7);
    await page.click('.btn-save');
    yes(/^\d{4}\.\d\d\.\d\d \d\d:\d\d$/.test(await page.inputValue('#versionRenameDialog [name=name]')), '기본 이름');
    await page.keyboard.press('Escape');
    same(await page.evaluate(() => hasUnsavedChanges()), true, '취소하면 저장하지 않는다');
    await page.keyboard.press('Control+s');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
    const plain = await page.evaluate(() => currentVersion);
    yes(/^\d{8}_\d\d:\d\d:\d\d 수정중$/.test(plain), plain);
    same([await credits(plain), await page.evaluate(() => [hasUnsavedChanges(), isNamedProposal(currentVersion), document.querySelectorAll('dialog[open], #globalToast button').length])], [7, [false, false, 0]], '그대로 저장');
    // 자동 저장된 것을 이름 붙여 저장하면 그리로 옮겨 가고, 마침표도 적을 수 있다
    await page.evaluate(() => { autoSaveOn = true; AUTO_SAVE.wait = 300; });
    await edit(8);
    await page.waitForTimeout(1300);
    const auto = await page.evaluate(() => [currentVersion, isPending(currentVersion)]);
    same(auto[1], true, '자동 저장');
    await page.click('.btn-save');
    await nameIt(page, '2026.12.26 회의안');
    const named = await page.evaluate(() => currentVersion);
    same([named.normalize('NFKC'), await credits(named), await api('GET', `versions/${auto[0]}`), await page.evaluate(() => isNamedProposal(currentVersion))], ['2026.12.26 회의안', 8, null, true], '이름 붙여 저장');
    same(page.failed, [], '오류');
});

test('매트릭스에서 고친 여러 점을 변경 이력에서 한 번에 취소하고, 확정본을 안으로 바꾸면 시작 버전이 남는다', async () => {
    const page = await openApp();
    await unlock(page);
    await page.evaluate(() => { autoSaveOn = false; showTab('matrix'); });
    const id = await page.evaluate(() => document.querySelector('#matrixTableBody tr[data-course-id]').dataset.courseId), marks = () => page.evaluate(id => JSON.stringify(matrixData[id]), id), old = await marks();
    for (const i of [0, 1, 2]) await page.locator(`#matrixTableBody tr[data-course-id="${id}"] td[data-course-name]`).nth(i).click();
    yes(await marks() !== old, '고침');
    await page.evaluate(() => toggleChangeHistoryPanel());
    page.accept = true;
    const name = await page.evaluate(id => courses.find(c => c.id === id).courseName, id);
    await page.locator('#changeHistoryPanelList li', { has: page.locator('b', { hasText: name }) }).filter({ hasText: 'SPC' }).locator('.change-history-delete-btn').click();
    await page.waitForTimeout(400);
    same(await marks(), old, '모두 취소');
    const start = 'A 확정본';
    await page.evaluate(() => { courses[0].credits = 9; });
    await page.evaluate(() => confirmAllChanges());
    await page.waitForTimeout(1200);
    await page.evaluate(v => renameVersion(currentVersion, v, ''), start);
    await page.evaluate(() => { courses[0].credits = 5; });
    await page.evaluate(() => confirmAllChanges());
    await page.waitForTimeout(1200);
    const final = await page.evaluate(() => currentVersion);
    await page.evaluate(v => setVersionStatus(v, 'draft'), final);
    await page.waitForTimeout(600);
    const meta = await api('GET', `versions/${final}/metadata`);
    same([meta.status, meta.startedFrom, await page.evaluate(v => /^\d{4}\.\d\d\.\d\d \d\d:\d\d$/.test(getReadableName(v)), final)], ['draft', start, true], '안으로 바꾼 확정본');
    same(page.failed, [], '오류');
});

/* ---------- 실행 ---------- */
let stored;
const before = () => stored;
let failures = 0;
const chosen = tests.filter(([name]) => name.includes(process.env.ONLY || ''));
for (const [name, run] of chosen) { // ONLY=낱말 이면 그 시험만
    await api('PUT', '', FIXTURE);
    stored = await api('GET', '');
    try {
        await run();
        console.log(`통과  ${name}`);
    } catch (error) {
        failures++;
        console.log(`실패  ${name}\n      ${error.message}`);
    }
    for (const context of browser.contexts()) await context.close();
}
await browser.close();
server.close();
console.log(failures ? `\n${chosen.length}개 중 ${failures}개 실패` : `\n${chosen.length}개 모두 통과`);
process.exit(failures ? 1 : 0);
