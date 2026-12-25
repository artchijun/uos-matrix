/* 저장소 imports/ 폴더의 버전 묶음을 한 번에 넣는다. 주소 뒤에 #import=20261225 처럼 붙여 열 때만 움직인다.
   편집이 열려 있어야 하고, 이름과 내용을 보여 주고 물은 뒤 없는 이름만 새로 넣는다. 이미 있는 버전은 덮어쓰지 않는다. */
async function importVersions(file) {
    if (!requireEditor()) return;
    try {
        const response = await fetch(`imports/${file}.json`, { cache: 'no-store' });
        if (!response.ok) throw new Error('버전 묶음을 찾을 수 없습니다.');
        const bundle = await response.json();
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

        // 순서: 문서 날짜가 지금 버전들보다 늦으면 맨 위, 이르면 맨 아래. 각각 최신이 위
        const old = (Array.isArray(order) ? order : getVersionOrder()).filter(name => !names.includes(name));
        const time = name => bundle[name].metadata.timestamp;
        const newest = Math.max(0, ...old.map(name => versions[name]?.metadata?.timestamp || 0));
        const sorted = [...names].sort((a, b) => time(b) - time(a));
        const newOrder = [...sorted.filter(n => time(n) > newest), ...old, ...sorted.filter(n => time(n) <= newest)];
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

function checkImportLink() {
    const file = location.hash.match(/^#import=([\w-]+)$/)?.[1];
    if (file) importVersions(file);
}
window.addEventListener('hashchange', checkImportLink);
window.addEventListener('editoropen', checkImportLink); // 비밀번호를 넣어 편집이 열린 뒤 이어서 묻는다
