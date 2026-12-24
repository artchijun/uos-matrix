/* 탭마다 있는 기능 단추(변경 표시, 전체 화면, 내보내기, 표 수정, 교과목 추가)를 글자 크기·한 화면 맞춤과 함께 탭 줄 오른쪽에 둔다 (컴퓨터).
   단추는 원래 것을 그대로 옮긴다. 전체 화면이거나 휴대폰 폭이면 원래 자리로 돌려놓는다. */
window.addEventListener('DOMContentLoaded', () => {
    const row = document.querySelector('.tabs'), groups = {};
    document.querySelectorAll('.content > :is(.matrix-controls, .courses-controls, .report-bar)').forEach(home => {
        const box = Object.assign(document.createElement('div'), { className: `${home.classList[0]} tab-tools` });
        box.hidden = true;
        row.insertBefore(box, row.querySelector('.fit-font'));
        groups[home.parentElement.id] = { home, box, parts: [...home.children].filter(e => !e.matches('.color-mode-switch, .matrix-filters')) };
    });
    const place = () => Object.entries(groups).forEach(([id, { home, box, parts }]) => {
        const tab = document.getElementById(id), target = fitScreen.matches && !tab.classList.contains('fullscreen-active') ? box : home;
        if (parts[0].parentElement !== target) target.append(...parts);
        box.hidden = target !== box || !tab.classList.contains('active');
        home.classList.toggle('empty', !home.children.length);
    });
    // 버전 표시는 화면 아래 자리를 차지하지 않게 제목 옆에 둔다
    const badge = document.getElementById('appVersionBadge'), badgeHome = badge.parentElement, title = document.querySelector('.main-header-content h1');
    const placeBadge = () => (fitScreen.matches ? title.after(badge) : badgeHome.append(badge));
    fitScreen.addEventListener('change', placeBadge);
    placeBadge();
    const watch = new MutationObserver(place);
    Object.keys(groups).forEach(id => watch.observe(document.getElementById(id), { attributes: true, attributeFilter: ['class'] }));
    fitScreen.addEventListener('change', place);
    place();
});
