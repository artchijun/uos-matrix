/* 저장소 imports/ 폴더의 버전 묶음을 한 번에 넣는다. 주소 뒤에 #import=20261225 처럼 붙여 열 때만 움직인다.
   편집이 열려 있어야 하고, 이름과 내용을 보여 주고 물은 뒤 없는 이름만 새로 넣는다. 이미 있는 버전은 덮어쓰지 않는다. */
async function importVersions(file) {
    if (!requireEditor()) return;
    try {
        const response = await fetch(`imports/${file}.json`, { cache: 'no-store' });
        if (!response.ok) throw new Error('버전 묶음을 찾을 수 없습니다.');
        const bundle = await response.json();
        if (bundle.commonValues) return await fillCommonValues(bundle.commonValues);
        if (bundle.arrange) return await arrangeVersions(bundle.arrange);
        const list = await loadServerVersionList();
        const order = await loadDataFromFirebase('versionOrder');
        const names = [];
        for (const name of Object.keys(bundle)) {
            if (getVersionNameError(name)) throw new Error(`'${name}'은 버전 이름으로 쓸 수 없습니다.`);
            if (!list.includes(name) && !await loadDataFromFirebase(`versions/${name}/metadata`)) names.push(name);
        }
        const skipped = Object.keys(bundle).length - names.length;
        if (!names.length) return tellUser('넣을 버전이 없습니다.\n같은 이름의 버전이 이미 모두 있습니다.');
        const lines = names.map(name => `· ${name}: 교과목 ${bundle[name].coursesTab.courses.length}개`).join('\n');
        if (!await askUser(`버전 ${names.length}개를 넣을까요?\n${lines}${skipped ? `\n\n이미 있는 ${skipped}개는 건너뜁니다.` : ''}\n\n지금 있는 버전은 바뀌지 않습니다.`, { yes: '넣기' })) return;

        // 순서: 문서 날짜에 맞는 자리에 끼운다. 저보다 이른 첫 버전의 바로 위. 이미 있는 버전끼리의 순서는 그대로다
        const newOrder = (Array.isArray(order) ? order : getVersionOrder()).filter(name => !names.includes(name));
        const time = name => (bundle[name] || versions[name])?.metadata?.timestamp || 0;
        [...names].sort((a, b) => time(b) - time(a)).forEach(name => {
            const at = newOrder.findIndex(other => time(other) < time(name));
            newOrder.splice(at < 0 ? newOrder.length : at, 0, name);
        });
        await updateFirebase({
            ...Object.fromEntries(names.map(name => [`versions/${name}`, bundle[name]])),
            versionList: [...list, ...names],
            versionOrder: newOrder
        });
        history.replaceState(null, '', location.pathname);
        await tellUser(`버전 ${names.length}개를 넣었습니다.\n확인을 누르면 새로 불러옵니다.`);
        location.reload();
    } catch (error) {
        tellUser(`버전을 넣지 못했습니다.\n${error.message}`);
    }
}

/* 있는 버전의 상태와 자리만 정리한다. 내용은 건드리지 않는다.
   { finals: [{ name, proposals: [위에서부터] }], archive: [이름] } proposals는 그 확정본 바로 아래로 옮긴다 */
async function arrangeVersions({ finals, archive }) {
    if (hasUnsavedChanges()) return tellUser('저장되지 않은 수정이 있습니다.\n저장된 뒤 주소를 다시 열어 주세요.');
    const list = await loadServerVersionList(), saved = await loadDataFromFirebase('versionOrder');
    let order = Array.isArray(saved) ? [...saved] : getVersionOrder();
    const changes = {}, lines = [], here = name => list.includes(name);
    const groups = finals.filter(({ name }) => here(name)).map(({ name, proposals }) => ({ name, proposals: proposals.filter(here) }));
    for (const { name, proposals } of groups) {
        changes[`versions/${name}/metadata/status`] = 'final';
        proposals.forEach(p => { changes[`versions/${p}/metadata/status`] = 'draft'; });
        order = order.filter(n => !proposals.includes(n));
        if (!order.includes(name)) order.unshift(name);
        order.splice(order.indexOf(name) + 1, 0, ...proposals);
        if (proposals.length) lines.push(`${name} (확정)`, ...proposals.map(p => `   └ ${p} (안)`));
    }
    // 새 버전으로 저장했는데 상태가 안 적힌 최근 버전도 안이다 (v2.18.18까지는 확정으로 보였다)
    const listed = [...finals.flatMap(f => [f.name, ...f.proposals]), ...archive], base = groups[0]?.name;
    const outline = list => JSON.stringify(Object.values(list || {}).map(c => [c.courseName, c.yearSemester, c.credits, c.isRequired, c.subjectType]).sort());
    const recent = list.filter(name => base && versions[name] && !listed.includes(name) && !versions[name].metadata?.status && !isArchived(name) && versions[name].metadata?.timestamp > versions[base].metadata?.timestamp);
    recent.forEach(name => {
        changes[`versions/${name}/metadata/status`] = 'draft';
        if (outline(versions[name].coursesTab.initialCourses) === outline(versions[base].coursesTab.courses)) changes[`versions/${name}/metadata/startedFrom`] = base;
    });
    if (recent.length) lines.unshift('지금 고치는 중', ...recent.map(name => `   └ ${name} (안)`));
    const hidden = archive.filter(name => here(name) && name !== currentVersion);
    hidden.forEach(name => { changes[`versions/${name}/metadata/archived`] = true; });
    if (hidden.length) lines.push('', '보관함으로', ...hidden.map(name => `· ${name}`));
    if (!await askUser(`버전을 이렇게 정리할까요?\n${lines.join('\n')}\n\n내용은 바뀌지 않고, 지우는 것도 없습니다.`, { yes: '정리하기' })) return;
    await updateFirebase({ ...changes, versionOrder: order });
    history.replaceState(null, '', location.pathname);
    await tellUser('버전을 정리했습니다.\n확인을 누르면 새로 불러옵니다.');
    location.reload();
}

/* 있는 버전에 공통가치 배정만 채운다. 대상은 into 버전과, 거기서 시작한 가장 최근 수정중 기록.
   이미 배정이 있는 버전은 건드리지 않고, 채우기 전 내용은 그 버전의 '기록'에 남긴다. */
async function fillCommonValues({ into, note, courses: wanted, activities }) {
    if (hasUnsavedChanges()) return tellUser('저장되지 않은 수정이 있습니다.\n저장된 뒤 주소를 다시 열어 주세요.');
    const list = await loadServerVersionList();
    const data = {};
    for (const name of list) {
        const metadata = await loadDataFromFirebase(`versions/${name}/metadata`);
        if (name === into || (metadata?.status === 'draft' && metadata.startedFrom === into)) data[name] = await loadDataFromFirebase(`versions/${name}`);
    }
    if (!data[into]) throw new Error(`'${into}' 버전이 없습니다.`);
    const time = name => data[name].metadata?.timestamp || 0;
    const draft = Object.keys(data).filter(name => name !== into).sort((a, b) => time(b) - time(a))[0];
    const isAssigned = name => Object.values(data[name].commonValuesTab?.commonValuesCopiedBlocks || {}).some(cells => Object.values(cells || {}).some(ids => ids?.length));
    const targets = [into, draft].filter(name => name && !isAssigned(name));
    if (!targets.length) return tellUser('채울 버전이 없습니다.\n공통가치 배정이 이미 있습니다.');

    const changes = {}, lines = [];
    for (const name of targets) {
        const blocks = {}, missing = [];
        const put = (field, key, id) => { ((blocks[field] ||= {})[key] ||= []).push(id); };
        const own = Object.values(data[name].coursesTab.courses);
        let count = 0;
        for (const [key, items] of Object.entries(wanted)) {
            for (const [id, courseName] of Object.entries(items)) {
                const course = own.find(c => c.id === id);
                if (course) { put(course.subjectType, key, id); count++; } else missing.push(courseName);
            }
        }
        for (const [key, names] of Object.entries(activities)) names.forEach(text => put('비교과', key, `extracurricular-${text}`));
        const old = data[name].metadata || {};
        Object.assign(changes, await getBackupChanges(name, 'overwrite'), {
            [`versions/${name}/commonValuesTab/commonValuesCopiedBlocks`]: blocks,
            [`versions/${name}/metadata/description`]: [old.description, note].filter(Boolean).join(' · ')
        });
        // 다른 창에 열어 둔 수정중이 모르고 덮어쓰지 않게 한다
        if (name !== into) changes[`versions/${name}/metadata/timestamp`] = Date.now();
        lines.push(`· ${name}: 교과목 배정 ${count}개, 비교과 ${Object.values(activities).flat().length}개${missing.length ? ` (없는 과목 ${missing.join(', ')})` : ''}`);
    }
    if (!await askUser(`공통가치 배정을 채울까요?\n${lines.join('\n')}\n\n교과목·매트릭스·이수모형은 바뀌지 않습니다.\n채우기 전 내용은 각 버전의 '기록'에 남습니다.`, { yes: '채우기' })) return;
    await updateFirebase(changes);
    history.replaceState(null, '', location.pathname);
    await tellUser(`버전 ${targets.length}개에 공통가치 배정을 채웠습니다.\n확인을 누르면 새로 불러옵니다.`);
    location.reload();
}

let importing = false; // 신호가 겹쳐 와도 한 번만 묻고 넣는다
async function checkImportLink() {
    const file = location.hash.match(/^#import=([\w-]+)$/)?.[1];
    if (!file || importing) return;
    importing = true;
    try { await importVersions(file); } finally { importing = false; }
}
window.addEventListener('hashchange', checkImportLink);
window.addEventListener('editoropen', checkImportLink); // 비밀번호를 넣어 편집이 열린 뒤 이어서 묻는다
