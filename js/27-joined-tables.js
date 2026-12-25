/* 수행평가 매트릭스의 본표와 아래 표(교양·타과 인정과목)를 한 표처럼 잇는다.
   아래 표의 세로선 여섯 개를 본표의 세로선에 맞춘다. 사이 틈과 둥근 모서리는 style.css에서 없앤다. 내보내기도 이 함수를 쓴다. */
function joinMatrixTables(root) {
    const main = root.querySelector('.matrix-table'), extra = root.querySelector('.matrix-extra-table');
    if (!main?.offsetWidth || !extra) return;
    let group = extra.querySelector('colgroup');
    if (!group) { group = document.createElement('colgroup'); group.innerHTML = '<col>'.repeat(7); extra.prepend(group); }
    const box = main.getBoundingClientRect(), scale = box.width / main.offsetWidth || 1;
    const names = main.querySelectorAll('thead tr:nth-child(4) th'), first = main.querySelector('thead tr:nth-child(2) th:nth-child(3)');
    const edges = [box.left, first.getBoundingClientRect().left, ...CRITERIA_SETS[criteriaSet].joinAt.map(i => names[i].getBoundingClientRect().left), box.right];
    // 글자를 키우면 본표가 창보다 넓어진다. 아래 표도 같은 폭으로 둔다
    const whole = `${Math.round(box.width / scale) - 1}px`;
    if (extra.style.width !== whole) extra.style.setProperty('width', whole, 'important');
    const at = i => Math.round((edges[i] - edges[0]) / scale); // 소수 폭은 칸마다 반올림되어 어긋남이 쌓인다. 끝에서는 겹친 테두리 몫 1px을 뺀다
    [...group.children].forEach((col, i) => { const w = `${at(i + 1) - at(i) - (i === 6 ? 1 : 0)}px`; if (col.style.width !== w) col.style.width = w; });
}

window.addEventListener('DOMContentLoaded', () => {
    const tab = document.getElementById('matrix');
    joinMatrixTables(tab);
    const watch = new ResizeObserver(() => joinMatrixTables(tab));
    const observe = () => { watch.disconnect(); document.querySelectorAll('#matrixTable, #matrixTable thead th').forEach(e => watch.observe(e)); };
    observe();
    window.addEventListener('criteriachange', observe);
});
