/* 수행평가 매트릭스의 본표와 아래 표(교양·타과 인정과목)를 한 표처럼 잇는다.
   아래 표의 세로선 여섯 개를 본표의 세로선에 맞춘다. 사이 틈과 둥근 모서리는 style.css에서 없앤다. 내보내기도 이 함수를 쓴다. */
const JOIN_AT = [1, 2, 4, 9, 15]; // 본표의 몇 번째 평가기준이 시작하는 자리인가 (0부터)

function joinMatrixTables(root) {
    const main = root.querySelector('.matrix-table'), extra = root.querySelector('.matrix-extra-table');
    if (!main?.offsetWidth || !extra) return;
    let group = extra.querySelector('colgroup');
    if (!group) { group = document.createElement('colgroup'); group.innerHTML = '<col>'.repeat(7); extra.prepend(group); }
    const box = main.getBoundingClientRect(), scale = box.width / main.offsetWidth || 1;
    const names = main.querySelectorAll('thead tr:nth-child(4) th'), first = main.querySelector('thead tr:nth-child(2) th:nth-child(3)');
    const edges = [box.left, first.getBoundingClientRect().left, ...JOIN_AT.map(i => names[i].getBoundingClientRect().left), box.right];
    [...group.children].forEach((col, i) => { const w = `${((edges[i + 1] - edges[i]) / scale).toFixed(2)}px`; if (col.style.width !== w) col.style.width = w; });
}

window.addEventListener('DOMContentLoaded', () => {
    const tab = document.getElementById('matrix');
    joinMatrixTables(tab);
    const watch = new ResizeObserver(() => joinMatrixTables(tab));
    document.querySelectorAll('#matrixTable, #matrixTable thead th').forEach(e => watch.observe(e));
});
