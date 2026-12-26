/* 탭마다 있는 기능 단추(교과목 추가, 변경 표시, 내보내기, 전체 화면)를 표 바로 위, 필터·범례 줄의 오른쪽에 모은다 (컴퓨터).
   그 줄이 없는 분석 탭의 단추만 탭 줄 오른쪽에 둔다. 단추는 원래 것을 그대로 옮기고, 전체 화면이거나 휴대폰 폭이면 원래 자리로 돌려놓는다. */
window.addEventListener('DOMContentLoaded', () => {
    const row = document.querySelector('.tabs'), groups = {};
    document.querySelectorAll('.content > :is(.matrix-controls, .courses-controls, .report-bar)').forEach(home => {
        const id = home.parentElement.id, inTabs = id === 'analysis';
        const line = inTabs ? row : id === 'courses' ? home.parentElement.querySelector('.filters') : home;
        const parts = [...home.children].filter(e => !e.matches('.color-mode-switch, .matrix-filters'));
        const box = Object.assign(document.createElement('div'), { className: `${home.classList[0]} tab-tools${inTabs ? '' : ' table-tools'}`, hidden: true });
        line.insertBefore(box, inTabs ? row.querySelector('.fit-font') : null);
        groups[id] = { home, box, parts, inTabs };
    });
    const place = () => Object.entries(groups).forEach(([id, { home, box, parts, inTabs }]) => {
        const tab = document.getElementById(id), target = fitScreen.matches && !tab.classList.contains('fullscreen-active') ? box : home;
        if (parts[0].parentElement !== target) target.append(...parts);
        box.hidden = target !== box || inTabs && !tab.classList.contains('active');
        home.classList.toggle('empty', !home.children.length);
    });
    const watch = new MutationObserver(place);
    Object.keys(groups).forEach(id => watch.observe(document.getElementById(id), { attributes: true, attributeFilter: ['class'] }));
    fitScreen.addEventListener('change', place);
    place();
});
