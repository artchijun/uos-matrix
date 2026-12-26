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

/* ---------- 저장 옆 ▾: 어떻게 저장할지 고르기 ---------- */
window.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('saveMenuButton');
    const menu = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'saveMenu', hidden: true }));
    menu.setAttribute('role', 'menu');
    menu.innerHTML = `<button type="button" role="menuitem"><b>저장</b><small>수정중의 한 기록으로 남깁니다</small></button>
        <button type="button" role="menuitem"><b>새 버전으로 저장</b><small>이름을 붙인 안으로 따로 남깁니다</small></button>`;
    const items = [...menu.children], actions = [() => saveCurrentVersion(), () => saveVersion()];
    const show = open => {
        menu.hidden = !open;
        button.setAttribute('aria-expanded', open);
        if (!open) return;
        const box = button.getBoundingClientRect();
        menu.style.top = `${box.bottom + 6}px`;
        menu.style.left = `${Math.max(8, box.right - menu.offsetWidth)}px`;
    };
    button.onclick = () => { show(menu.hidden); if (!menu.hidden) items[0].focus(); };
    items.forEach((item, i) => { item.onclick = () => { show(false); actions[i](); }; });
    menu.onkeydown = event => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (step) { event.preventDefault(); items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus(); }
        if (event.key === 'Escape') { event.stopPropagation(); show(false); button.focus(); }
        if (event.key === 'Tab') show(false);
    };
    document.addEventListener('pointerdown', event => { if (!event.target.closest('#saveMenu, #saveMenuButton')) show(false); });
    window.addEventListener('resize', () => show(false));
});
